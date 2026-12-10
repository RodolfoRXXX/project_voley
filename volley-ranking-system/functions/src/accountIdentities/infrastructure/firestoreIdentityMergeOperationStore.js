"use strict";

const crypto = require("node:crypto");
const { FieldPath, Timestamp } = require("firebase-admin/firestore");
const { validId } = require("../domain/personMerge");

const OPERATOR_LEASE_MS = 60_000;

function hash(value) {
  return crypto.createHash("sha256").update(String(value)).digest("hex");
}

function millis(value) {
  return value?.toMillis ? value.toMillis() : null;
}
function revision(value) {
  return value && Number.isSafeInteger(value.seconds) && Number.isSafeInteger(value.nanoseconds)
    ? `${value.seconds}:${value.nanoseconds}` : null;
}

function createFirestoreIdentityMergeOperationStore({ db, now = () => Timestamp.now() }) {
  if (!db || typeof now !== "function") throw new TypeError("operation store dependencies are required");
  const operations = db.collection("identityMergeCoordinations");
  const locks = db.collection("personIdentityMergeLocks");
  const leases = db.collection("identityMergeOperatorLeases");
  const audits = db.collection("identityMergeOperatorAudit");

  async function detail(operationRef) {
    if (!validId(operationRef)) throw new TypeError("operationRef is required");
    const snapshot = await operations.doc(operationRef).get();
    if (!snapshot.exists) return null;
    const value = snapshot.data();
    const personIds = Array.isArray(value.plan?.personIds) ? value.plan.personIds : [];
    const lockSnapshots = personIds.length
      ? await db.getAll(...personIds.map((personId) => locks.doc(personId)))
      : [];
    const lockSummary = { expected: personIds.length, owned: 0, foreign: 0, missing: 0 };
    for (const lockSnapshot of lockSnapshots) {
      if (!lockSnapshot.exists) lockSummary.missing += 1;
      else if (lockSnapshot.data()?.mergeId === operationRef) lockSummary.owned += 1;
      else lockSummary.foreign += 1;
    }
    return Object.freeze({
      operationRef,
      state: value.state,
      accountHash: hash(value.accountId),
      planHash: value.planHash || null,
      revision: revision(snapshot.updateTime || value.updatedAt),
      preparedAt: millis(value.preparedAt),
      updatedAt: millis(value.updatedAt),
      committedAt: millis(value.committedAt),
      acquiredCount: value.acquiredCount || 0,
      effectIndex: value.effectIndex || 0,
      effectCount: Array.isArray(value.plan?.effects) ? value.plan.effects.length : 0,
      releasedCount: value.releasedCount || 0,
      personCount: personIds.length,
      lockSummary,
      plan: value.plan,
    });
  }

  async function list({ pageSize, cursor = null }) {
    if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 20) throw new TypeError("pageSize must be between 1 and 20");
    let query = operations.orderBy(FieldPath.documentId()).limit(pageSize + 1);
    if (cursor) query = query.startAfter(cursor);
    const snapshot = await query.get();
    const visible = snapshot.docs.slice(0, pageSize);
    const items = await Promise.all(visible.map((item) => detail(item.id)));
    return Object.freeze({
      items,
      nextCursor: snapshot.docs.length > pageSize ? visible.at(-1).id : null,
      reads: snapshot.size + items.length + items.reduce((total, item) => total + item.personCount, 0),
    });
  }

  async function acquireLease({ operationRef, operatorId, runId, expectedRevision }) {
    const at = now();
    const expiresAt = Timestamp.fromMillis(at.toMillis() + OPERATOR_LEASE_MS);
    return db.runTransaction(async (transaction) => {
      const operation = await transaction.get(operations.doc(operationRef));
      if (!operation.exists) throw new Error("OPERATION_NOT_FOUND");
      const value = operation.data();
      const currentRevision = revision(operation.updateTime || value.updatedAt);
      if (value.state === "COMMITTED") return Object.freeze({ outcome: "ALREADY_COMMITTED", revision: currentRevision });
      if (currentRevision !== expectedRevision) throw new Error("OPERATION_CHANGED");
      if (!["PREPARED", "MERGING", "FINALIZING", "COMMITTING", "FAILED_RECOVERABLE"].includes(value.state)) {
        throw new Error("OPERATION_INCOMPATIBLE");
      }
      const ref = leases.doc(operationRef);
      const existing = await transaction.get(ref);
      if (existing.exists && existing.data().state === "ACTIVE" && existing.data().expiresAt?.toMillis() > at.toMillis()
        && existing.data().runId !== runId) throw new Error("OPERATOR_LEASE_ACTIVE");
      transaction.set(ref, {
        operationRef, operationHash: hash(operationRef), operatorHash: hash(operatorId), runId,
        state: "ACTIVE", acquiredAt: at, expiresAt, schemaVersion: 1,
      });
      return Object.freeze({ outcome: "ACQUIRED", revision: expectedRevision, expiresAt: expiresAt.toMillis() });
    });
  }

  async function finish({ operationRef, operatorId, runId, outcome, beforeState, afterState }) {
    const at = now();
    const auditId = hash([operationRef, runId].join(":"));
    await db.runTransaction(async (transaction) => {
      const leaseRef = leases.doc(operationRef);
      const lease = await transaction.get(leaseRef);
      if (!lease.exists || lease.data().runId !== runId || lease.data().operatorHash !== hash(operatorId)) {
        throw new Error("OPERATOR_LEASE_LOST");
      }
      transaction.update(leaseRef, { state: "RELEASED", releasedAt: at, outcome });
      transaction.set(audits.doc(auditId), {
        auditId, operationHash: hash(operationRef), operatorHash: hash(operatorId), runId,
        action: "RECOVER", outcome, beforeState, afterState, occurredAt: at, schemaVersion: 1,
      }, { merge: false });
    });
    return Object.freeze({ auditRef: auditId });
  }

  return Object.freeze({ acquireLease, detail, finish, list });
}

module.exports = { OPERATOR_LEASE_MS, createFirestoreIdentityMergeOperationStore, hash };
