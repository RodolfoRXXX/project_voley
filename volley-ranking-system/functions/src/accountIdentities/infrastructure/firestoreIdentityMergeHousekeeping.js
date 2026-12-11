"use strict";

const crypto = require("node:crypto");
const { FieldPath, Timestamp } = require("firebase-admin/firestore");

const CHILD_COLLECTIONS = ["entries", "sources", "conflicts"];
function hash(value) { return crypto.createHash("sha256").update(String(value)).digest("hex"); }
function millis(value) { return value?.toMillis ? value.toMillis() : null; }
function assertPageSize(pageSize) {
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 20) throw new TypeError("pageSize must be between 1 and 20");
}
function assertPreviewEligibility(value, related, atMillis) {
  const expired = millis(value.expiresAt) !== null && millis(value.expiresAt) <= atMillis;
  const previewPurgeAt = millis(value.previewPurgeAfter);
  if (!((value.state === "PREPARED" && expired)
    || (value.state === "CONFIRMED" && previewPurgeAt !== null && previewPurgeAt <= atMillis))) {
    throw new Error("PREVIEW_NOT_ELIGIBLE");
  }
  if (value.state === "PREPARED" && !related.empty) throw new Error("PREVIEW_REFERENCED");
  if (value.state === "CONFIRMED"
    && (related.size !== 1 || related.docs[0].data().state !== "COMMITTED" || related.docs[0].id !== value.operationId)) {
    throw new Error("PREVIEW_REFERENCE_INCOMPATIBLE");
  }
}

function createFirestoreIdentityMergeHousekeeping({ db, now = () => Timestamp.now(), beforeCommitHook = async () => {} }) {
  const manifests = db.collection("personMergeManifests");
  const confirmations = db.collection("personMergeConfirmations");
  const coordinations = db.collection("identityMergeCoordinations");
  const locks = db.collection("personIdentityMergeLocks");
  const leases = db.collection("identityMergeOperatorLeases");
  const evidence = db.collection("personMergeEvidence");
  const audits = db.collection("identityMergeHousekeepingAudit");

  async function listPreviews({ pageSize, cursor = null }) {
    assertPageSize(pageSize);
    let query = manifests.orderBy(FieldPath.documentId()).limit(pageSize + 1);
    if (cursor) query = query.startAfter(cursor);
    const snapshot = await query.get(); const visible = snapshot.docs.slice(0, pageSize); const at = now().toMillis();
    return Object.freeze({ items: visible.map((doc) => {
      const value = doc.data(); const expired = millis(value.expiresAt) !== null && millis(value.expiresAt) <= at;
      const previewPurgeAt = millis(value.previewPurgeAfter);
      const classification = value.previewPurgedAt ? "PURGED" : value.state === "CONFIRMED" && previewPurgeAt !== null && previewPurgeAt <= at
        ? "CONFIRMED_PREVIEW" : value.state === "PREPARED" && expired ? "EXPIRED_PREVIEW" : "INELIGIBLE";
      return Object.freeze({ targetRef: doc.id, targetHash: hash(doc.id), classification,
        revision: value.housekeepingRevision || 0, state: value.state || "UNKNOWN", ageMs: Math.max(0, at - (millis(value.updatedAt) || millis(value.preparedAt) || at)) });
    }), nextCursor: snapshot.size > pageSize ? visible.at(-1).id : null, reads: snapshot.size });
  }

  async function listCoverages({ pageSize, cursor = null }) {
    assertPageSize(pageSize);
    let query = db.collection("accountIdentityResourceCoverage").orderBy(FieldPath.documentId()).limit(pageSize + 1);
    if (cursor) query = query.startAfter(cursor);
    const snapshot = await query.get(); const visible = snapshot.docs.slice(0, pageSize); const at = now().toMillis();
    return Object.freeze({ items: visible.map((doc) => { const value = doc.data(); return Object.freeze({
      state: value.state || "UNKNOWN", resourceType: value.resourceType || "UNKNOWN", sourceCount: value.sourceCount || 0,
      ageMs: Math.max(0, at - (millis(value.updatedAt) || at)),
    }); }), nextCursor: snapshot.size > pageSize ? visible.at(-1).id : null, reads: snapshot.size });
  }

  async function listOperations({ pageSize, cursor = null }) {
    assertPageSize(pageSize);
    let query = coordinations.orderBy(FieldPath.documentId()).limit(pageSize + 1);
    if (cursor) query = query.startAfter(cursor);
    const snapshot = await query.get(); const visible = snapshot.docs.slice(0, pageSize); const at = now().toMillis();
    const items = await Promise.all(visible.map(async (doc) => {
      const value = doc.data(); const personIds = Array.isArray(value.plan?.personIds) ? value.plan.personIds : [];
      const supportedIds = personIds.slice(0, 30);
      const [lockSnapshots, lease] = await Promise.all([
        supportedIds.length ? db.getAll(...supportedIds.map((personId) => locks.doc(personId))) : [],
        leases.doc(doc.id).get(),
      ]);
      const lockSummary = { expected: personIds.length, owned: 0, foreign: 0, missing: 0,
        cardinalityExceeded: personIds.length > supportedIds.length };
      for (const lockSnapshot of lockSnapshots) {
        if (!lockSnapshot.exists) lockSummary.missing += 1;
        else if (lockSnapshot.data()?.mergeId === doc.id) lockSummary.owned += 1;
        else lockSummary.foreign += 1;
      }
      const leaseValue = lease.exists ? lease.data() : null;
      return Object.freeze({ state: value.state || "UNKNOWN", ageMs: Math.max(0, at - (millis(value.updatedAt) || at)),
        locks: Object.freeze(lockSummary), operatorLease: Object.freeze({ state: leaseValue?.state || "MISSING",
          expired: leaseValue?.state === "ACTIVE" && millis(leaseValue.expiresAt) !== null && millis(leaseValue.expiresAt) <= at }) });
    }));
    return Object.freeze({ items, nextCursor: snapshot.size > pageSize ? visible.at(-1).id : null,
      reads: snapshot.size + visible.length + items.reduce((total, item) => total + Math.min(item.locks.expected, 30), 0) });
  }

  async function acquirePreview({ targetRef, expectedRevision, runId }) {
    const at = now();
    return db.runTransaction(async (transaction) => {
      const ref = manifests.doc(targetRef); const manifest = await transaction.get(ref);
      if (!manifest.exists) return Object.freeze({ outcome: "MISSING", revision: expectedRevision, reads: 1, writes: 0 });
      const value = manifest.data(); const revision = value.housekeepingRevision || 0;
      const sameRunRecovery = value.housekeepingRunId === runId && revision >= expectedRevision;
      if (!sameRunRecovery && revision !== expectedRevision) throw new Error("HOUSEKEEPING_CHANGED");
      if (value.previewPurgedAt) return Object.freeze({ outcome: "ALREADY_PURGED", revision, state: value.state, reads: 1, writes: 0 });
      const related = await transaction.get(confirmations.where("manifestId", "==", targetRef).limit(2));
      assertPreviewEligibility(value, related, at.toMillis());
      const nextRevision = Math.max(revision, expectedRevision) + 1;
      transaction.update(ref, { housekeepingRunId: runId, housekeepingRevision: nextRevision, housekeepingStartedAt: at });
      return Object.freeze({ outcome: sameRunRecovery ? "RECOVERED" : "ACQUIRED", revision: nextRevision,
        state: value.state, reads: 1 + related.size, writes: 1 });
    });
  }

  async function purgePreviewPage({ targetRef, expectedRevision, runId, operatorId, pageSize }) {
    assertPageSize(pageSize);
    const acquired = await acquirePreview({ targetRef, expectedRevision, runId });
    if (["MISSING", "ALREADY_PURGED"].includes(acquired.outcome)) return Object.freeze({ done: true, deleted: 0, ...acquired });
    const root = manifests.doc(targetRef); const generations = await root.collection("generations").orderBy(FieldPath.documentId()).limit(1).get();
    let done = false; let scanReads = generations.size; let action = Object.freeze({ kind: "COMPLETE" });
    if (!generations.empty) {
      const generation = generations.docs[0]; let childFound = false;
      for (const name of CHILD_COLLECTIONS) {
        const page = await generation.ref.collection(name).orderBy(FieldPath.documentId()).limit(pageSize).get();
        scanReads += page.size;
        if (page.empty) continue;
        childFound = true; action = Object.freeze({ kind: "DELETE_CHILDREN", refs: page.docs.map((doc) => doc.ref) }); break;
      }
      if (!childFound) action = Object.freeze({ kind: "DELETE_GENERATION", ref: generation.ref });
    } else done = true;
    await beforeCommitHook(Object.freeze({ targetRef, action: action.kind }));
    const at = now(); const auditId = hash(`${targetRef}:${runId}:${acquired.revision}`);
    const committed = await db.runTransaction(async (transaction) => {
      const current = await transaction.get(root);
      if (!current.exists) return Object.freeze({ deleted: 0, reads: 1, writes: 0 });
      const value = current.data();
      if (value.housekeepingRunId !== runId || value.housekeepingRevision !== acquired.revision) throw new Error("HOUSEKEEPING_LEASE_LOST");
      const related = await transaction.get(confirmations.where("manifestId", "==", targetRef).limit(2));
      assertPreviewEligibility(value, related, at.toMillis());
      let targets = [];
      if (action.kind === "DELETE_CHILDREN") {
        const snapshots = await Promise.all(action.refs.map((ref) => transaction.get(ref)));
        if (snapshots.some((snapshot) => !snapshot.exists)) throw new Error("HOUSEKEEPING_CHANGED");
        targets = snapshots.map((snapshot) => snapshot.ref);
      } else if (action.kind === "DELETE_GENERATION") {
        const generation = await transaction.get(action.ref);
        const children = await Promise.all(CHILD_COLLECTIONS.map((name) => transaction.get(
          action.ref.collection(name).orderBy(FieldPath.documentId()).limit(1))));
        if (!generation.exists || children.some((snapshot) => !snapshot.empty)) throw new Error("HOUSEKEEPING_CHANGED");
        targets = [action.ref];
      } else {
        const remaining = await transaction.get(root.collection("generations").orderBy(FieldPath.documentId()).limit(1));
        if (!remaining.empty) throw new Error("HOUSEKEEPING_CHANGED");
      }
      const nextRevision = acquired.revision + 1;
      if (done && value.state === "PREPARED") transaction.delete(root);
      else transaction.update(root, { housekeepingRevision: nextRevision,
        ...(done ? { previewPurgedAt: at } : {}), updatedAt: value.updatedAt || at });
      targets.forEach((ref) => transaction.delete(ref));
      transaction.set(audits.doc(auditId), { auditId, targetHash: hash(targetRef), operatorHash: hash(operatorId),
        category: "PREVIEW", outcome: done ? "PURGED" : "PAGE_PURGED", deletedCount: targets.length, occurredAt: at, schemaVersion: 1 });
      return Object.freeze({ deleted: targets.length,
        reads: 1 + related.size + (action.kind === "DELETE_CHILDREN" ? targets.length
          : action.kind === "DELETE_GENERATION" ? 1 : 0), writes: targets.length + 2 });
    });
    return Object.freeze({ done, deleted: committed.deleted, outcome: acquired.outcome, revision: acquired.revision + 1,
      reads: acquired.reads + scanReads + committed.reads, writes: acquired.writes + committed.writes });
  }

  async function inspectCoordination(operationId) {
    const [confirmation, coordination, proof] = await Promise.all([
      confirmations.doc(operationId).get(), coordinations.doc(operationId).get(), evidence.doc(operationId).get(),
    ]);
    if (!confirmation.exists || !coordination.exists) return Object.freeze({ eligible: false, reason: "MISSING", reads: 3 });
    const value = confirmation.data(); const at = now().toMillis(); const purgeAt = millis(value.purgeAfter);
    if (value.state !== "COMMITTED" || coordination.data().state !== "COMMITTED" || purgeAt === null || purgeAt > at) {
      return Object.freeze({ eligible: false, reason: "ACTIVE_OR_RETAINED", reads: 3 });
    }
    if (!proof.exists) return Object.freeze({ eligible: false, reason: "EVIDENCE_MISSING", reads: 3 });
    return Object.freeze({ eligible: false, reason: "REPROJECTION_COMPLETION_POLICY_UNDEFINED", reads: 3 });
  }

  return Object.freeze({ inspectCoordination, listCoverages, listOperations, listPreviews, purgePreviewPage });
}

module.exports = { CHILD_COLLECTIONS, createFirestoreIdentityMergeHousekeeping, hash };
