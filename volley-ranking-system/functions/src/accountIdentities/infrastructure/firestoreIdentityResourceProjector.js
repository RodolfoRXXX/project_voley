"use strict";

const { Timestamp } = require("firebase-admin/firestore");
const { coverageId } = require("../application/identityResourceShadowReader");
const { digest, IdentityMergeIncompatibleStateError, validId } = require("../domain/personMerge");

const PAGE_SIZE = 20;

function entryId(accountId, resourceType, resourceId) {
  return digest(["identity-resource", accountId, resourceType, resourceId]);
}

function createFirestoreIdentityResourceProjector({ db, now = () => Timestamp.now() }) {
  if (!db || typeof now !== "function") throw new TypeError("db and now are required");
  const entries = db.collection("accountIdentityResourceEntries");
  const coverage = db.collection("accountIdentityResourceCoverage");

  async function begin({ accountId, resourceType, identityRevision, generationId, sourceCount }) {
    if (![accountId, resourceType, generationId].every(validId) || !Number.isSafeInteger(identityRevision)
      || identityRevision < 1 || !Number.isSafeInteger(sourceCount) || sourceCount < 0) throw new TypeError("projection scope is invalid");
    return db.runTransaction(async (transaction) => {
      const ref = coverage.doc(coverageId(accountId, resourceType));
      const snapshot = await transaction.get(ref);
      if (snapshot.exists) {
        const value = snapshot.data();
        if (value.accountId !== accountId || value.resourceType !== resourceType || value.identityRevision !== identityRevision
          || value.generationId !== generationId || value.sourceCount !== sourceCount || value.schemaVersion !== 1) {
          throw new IdentityMergeIncompatibleStateError("Projection generation conflicts with existing coverage");
        }
        return Object.freeze({ state: value.state, nextOffset: value.nextOffset, recovered: true });
      }
      transaction.create(ref, {
        accountId, resourceType, identityRevision, generationId, sourceCount,
        state: "REPROJECTING", projectedCount: 0, nextOffset: 0, updatedAt: now(), schemaVersion: 1,
      });
      return Object.freeze({ state: "REPROJECTING", nextOffset: 0, recovered: false });
    });
  }

  async function writePage({ accountId, resourceType, identityRevision, generationId, offset, items }) {
    if (![accountId, resourceType, generationId].every(validId) || !Number.isSafeInteger(identityRevision)
      || !Number.isSafeInteger(offset) || offset < 0 || !Array.isArray(items) || items.length > PAGE_SIZE) {
      throw new TypeError("projection page is invalid");
    }
    for (const item of items) {
      if (!validId(item.resourceId) || !validId(item.personId) || !validId(item.sortKey)) throw new TypeError("projection item is invalid");
    }
    return db.runTransaction(async (transaction) => {
      const markerRef = coverage.doc(coverageId(accountId, resourceType));
      const markerSnapshot = await transaction.get(markerRef);
      const marker = markerSnapshot.data();
      if (!markerSnapshot.exists || marker.state !== "REPROJECTING" || marker.accountId !== accountId
        || marker.resourceType !== resourceType || marker.identityRevision !== identityRevision
        || marker.generationId !== generationId) throw new IdentityMergeIncompatibleStateError("Projection coverage is stale");
      if (marker.nextOffset > offset) return Object.freeze({ nextOffset: marker.nextOffset, recovered: true });
      if (marker.nextOffset !== offset || offset + items.length > marker.sourceCount) {
        throw new IdentityMergeIncompatibleStateError("Projection page is out of sequence");
      }
      const entryRefs = items.map((item) => entries.doc(entryId(accountId, resourceType, item.resourceId)));
      const existingEntries = entryRefs.length ? await transaction.getAll(...entryRefs) : [];
      for (let index = 0; index < items.length; index += 1) {
        const item = items[index];
        const ref = entryRefs[index];
        const existing = existingEntries[index];
        const value = {
          accountId, resourceType, identityRevision, resourceId: item.resourceId,
          personId: item.personId, sortKey: item.sortKey, updatedAt: now(), schemaVersion: 1,
        };
        if (existing.exists) {
          const current = existing.data();
          if (current.accountId !== accountId || current.resourceType !== resourceType
            || current.resourceId !== item.resourceId || current.personId !== item.personId) {
            throw new IdentityMergeIncompatibleStateError("Projection entry conflicts with canonical resource");
          }
          transaction.set(ref, value);
        } else transaction.create(ref, value);
      }
      const nextOffset = offset + items.length;
      transaction.update(markerRef, { projectedCount: nextOffset, nextOffset, updatedAt: now() });
      return Object.freeze({ nextOffset, recovered: false });
    });
  }

  async function complete({ accountId, resourceType, identityRevision, generationId }) {
    return db.runTransaction(async (transaction) => {
      const ref = coverage.doc(coverageId(accountId, resourceType));
      const snapshot = await transaction.get(ref);
      const value = snapshot.data();
      if (!snapshot.exists || value.accountId !== accountId || value.resourceType !== resourceType
        || value.identityRevision !== identityRevision || value.generationId !== generationId) {
        throw new IdentityMergeIncompatibleStateError("Projection completion is stale");
      }
      if (value.state === "READY") return Object.freeze({ projectedCount: value.projectedCount, recovered: true });
      if (value.state !== "REPROJECTING" || value.nextOffset !== value.sourceCount
        || value.projectedCount !== value.sourceCount) {
        throw new IdentityMergeIncompatibleStateError("Projection coverage is incomplete");
      }
      transaction.update(ref, { state: "READY", updatedAt: now() });
      return Object.freeze({ projectedCount: value.projectedCount, recovered: false });
    });
  }

  return Object.freeze({ begin, complete, writePage });
}

module.exports = { PAGE_SIZE, createFirestoreIdentityResourceProjector, entryId };
