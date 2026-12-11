"use strict";

const { Timestamp } = require("firebase-admin/firestore");
const { coverageId } = require("../application/identityResourceShadowReader");
const { digest, IdentityMergeIncompatibleStateError, validId } = require("../domain/personMerge");

const PAGE_SIZE = 20;

function normalizedSourceRevision(value, generationId, sourceCount) {
  if (value === undefined) return digest(["legacy-source", generationId, sourceCount]);
  if (typeof value !== "string" || !/^[a-f0-9]{64}$/i.test(value)) throw new TypeError("sourceRevision must be sha256");
  return value.toLowerCase();
}

function entryId(accountId, resourceType, resourceId, generationId = "legacy") {
  return digest(["identity-resource", accountId, resourceType, generationId, resourceId]);
}

function createFirestoreIdentityResourceProjector({ db, now = () => Timestamp.now() }) {
  if (!db || typeof now !== "function") throw new TypeError("db and now are required");
  const entries = db.collection("accountIdentityResourceEntries");
  const coverage = db.collection("accountIdentityResourceCoverage");

  async function inspect({ accountId, resourceType }) {
    if (![accountId, resourceType].every(validId)) throw new TypeError("projection scope is invalid");
    const snapshot = await coverage.doc(coverageId(accountId, resourceType)).get();
    return Object.freeze({ exists: snapshot.exists, value: snapshot.exists ? snapshot.data() : null, reads: 1 });
  }

  async function begin({ accountId, resourceType, identityRevision, generationId, sourceCount,
    sourceRevision: rawSourceRevision, expectedCoverageRevision = null, expectedGenerationId = null }) {
    if (![accountId, resourceType, generationId].every(validId) || !Number.isSafeInteger(identityRevision)
      || identityRevision < 1 || !Number.isSafeInteger(sourceCount) || sourceCount < 0
      || (expectedCoverageRevision !== null && (!Number.isSafeInteger(expectedCoverageRevision) || expectedCoverageRevision < 0))
      || (expectedGenerationId !== null && (!validId(expectedGenerationId) || expectedCoverageRevision === null))) {
      throw new TypeError("projection scope is invalid");
    }
    const sourceRevision = normalizedSourceRevision(rawSourceRevision, generationId, sourceCount);
    return db.runTransaction(async (transaction) => {
      const ref = coverage.doc(coverageId(accountId, resourceType)); const snapshot = await transaction.get(ref);
      if (snapshot.exists) {
        const current = snapshot.data(); const revision = Number.isSafeInteger(current.coverageRevision) ? current.coverageRevision : 0;
        const exact = current.accountId === accountId && current.resourceType === resourceType
          && current.identityRevision === identityRevision && current.generationId === generationId
          && current.sourceCount === sourceCount && current.sourceRevision === sourceRevision;
        if (exact) return Object.freeze({ state: current.state, nextOffset: current.nextOffset, coverageRevision: revision,
          recovered: true, reads: 1, writes: 0 });
        if (rawSourceRevision === undefined) {
          throw new IdentityMergeIncompatibleStateError("Projection generation conflicts with existing coverage");
        }
        if (expectedCoverageRevision !== null && revision !== expectedCoverageRevision) {
          throw new IdentityMergeIncompatibleStateError("Projection coverage revision changed");
        }
        if (current.state === "REPROJECTING" && expectedGenerationId !== current.generationId) {
          throw new IdentityMergeIncompatibleStateError("Another projection generation is active");
        }
        transaction.set(ref, {
          accountId, resourceType, identityRevision, generationId, sourceCount, sourceRevision,
          state: "REPROJECTING", projectedCount: 0, nextOffset: 0, coverageRevision: revision + 1,
          previousGenerationId: current.generationId || null, updatedAt: now(), schemaVersion: 2,
        });
        return Object.freeze({ state: "REPROJECTING", nextOffset: 0, coverageRevision: revision + 1,
          recovered: false, reads: 1, writes: 1 });
      }
      transaction.create(ref, {
        accountId, resourceType, identityRevision, generationId, sourceCount, sourceRevision,
        state: "REPROJECTING", projectedCount: 0, nextOffset: 0, coverageRevision: 1,
        previousGenerationId: null, updatedAt: now(), schemaVersion: 2,
      });
      return Object.freeze({ state: "REPROJECTING", nextOffset: 0, coverageRevision: 1,
        recovered: false, reads: 1, writes: 1 });
    });
  }

  async function writePage({ accountId, resourceType, identityRevision, generationId, sourceRevision: rawSourceRevision,
    offset, items }) {
    if (![accountId, resourceType, generationId].every(validId) || !Number.isSafeInteger(identityRevision)
      || !Number.isSafeInteger(offset) || offset < 0 || !Array.isArray(items) || items.length > PAGE_SIZE) {
      throw new TypeError("projection page is invalid");
    }
    const unique = new Set();
    for (const item of items) {
      if (!validId(item.resourceId) || !validId(item.personId) || !validId(item.sortKey) || unique.has(item.resourceId)) {
        throw new TypeError("projection item is invalid or duplicated");
      }
      unique.add(item.resourceId);
    }
    return db.runTransaction(async (transaction) => {
      const markerRef = coverage.doc(coverageId(accountId, resourceType)); const markerSnapshot = await transaction.get(markerRef);
      const marker = markerSnapshot.data();
      const sourceRevision = normalizedSourceRevision(rawSourceRevision, generationId, marker?.sourceCount ?? 0);
      if (!markerSnapshot.exists || marker.state !== "REPROJECTING" || marker.accountId !== accountId
        || marker.resourceType !== resourceType || marker.identityRevision !== identityRevision
        || marker.generationId !== generationId || marker.sourceRevision !== sourceRevision) {
        throw new IdentityMergeIncompatibleStateError("Projection coverage is stale");
      }
      if (marker.nextOffset > offset) return Object.freeze({ nextOffset: marker.nextOffset, recovered: true, reads: 1, writes: 0 });
      if (marker.nextOffset !== offset || offset + items.length > marker.sourceCount) {
        throw new IdentityMergeIncompatibleStateError("Projection page is out of sequence");
      }
      const refs = items.map((item) => entries.doc(entryId(accountId, resourceType, item.resourceId, generationId)));
      const existing = refs.length ? await transaction.getAll(...refs) : [];
      let createdCount = 0;
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index]; const snapshot = existing[index];
        const data = { accountId, resourceType, identityRevision, generationId, resourceId: item.resourceId,
          personId: item.personId, sortKey: item.sortKey, updatedAt: now(), schemaVersion: 2 };
        if (snapshot.exists) {
          const current = snapshot.data();
          if (current.accountId !== accountId || current.resourceType !== resourceType || current.generationId !== generationId
            || current.resourceId !== item.resourceId || current.personId !== item.personId || current.sortKey !== item.sortKey) {
            throw new IdentityMergeIncompatibleStateError("Projection entry conflicts with canonical resource");
          }
        } else { transaction.create(refs[index], data); createdCount += 1; }
      }
      const nextOffset = offset + items.length;
      transaction.update(markerRef, { projectedCount: nextOffset, nextOffset, updatedAt: now() });
      return Object.freeze({ nextOffset, recovered: false, reads: 1 + existing.length, writes: 1 + createdCount });
    });
  }

  async function complete({ accountId, resourceType, identityRevision, generationId, sourceRevision: rawSourceRevision }) {
    const ref = coverage.doc(coverageId(accountId, resourceType)); const before = await ref.get();
    if (!before.exists) throw new IdentityMergeIncompatibleStateError("Projection completion is stale");
    const expected = before.data(); const sourceRevision = normalizedSourceRevision(rawSourceRevision, generationId, expected.sourceCount);
    const projected = await entries.where("accountId", "==", accountId).where("resourceType", "==", resourceType)
      .where("generationId", "==", generationId).where("identityRevision", "==", identityRevision)
      .limit(expected.sourceCount + 1).get();
    if (projected.size !== expected.sourceCount) throw new IdentityMergeIncompatibleStateError("Projection entry count diverged");
    return db.runTransaction(async (transaction) => {
      const snapshot = await transaction.get(ref); const value = snapshot.data();
      if (!snapshot.exists || value.accountId !== accountId || value.resourceType !== resourceType
        || value.identityRevision !== identityRevision || value.generationId !== generationId
        || value.sourceRevision !== sourceRevision) throw new IdentityMergeIncompatibleStateError("Projection completion is stale");
      if (value.state === "READY") return Object.freeze({ projectedCount: value.projectedCount, recovered: true,
        reads: projected.size + 2, writes: 0 });
      if (value.state !== "REPROJECTING" || value.nextOffset !== value.sourceCount || value.projectedCount !== value.sourceCount) {
        throw new IdentityMergeIncompatibleStateError("Projection coverage is incomplete");
      }
      transaction.update(ref, { state: "READY", activeGenerationId: generationId, completedAt: now(), updatedAt: now() });
      return Object.freeze({ projectedCount: value.projectedCount, recovered: false,
        reads: projected.size + 2, writes: 1 });
    });
  }

  return Object.freeze({ begin, complete, inspect, writePage });
}

module.exports = { PAGE_SIZE, createFirestoreIdentityResourceProjector, entryId, normalizedSourceRevision };
