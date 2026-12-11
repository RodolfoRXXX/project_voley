"use strict";

const { FieldPath } = require("firebase-admin/firestore");
const { createIdentitySubjectAuthorization } = require("./identitySubjectAuthorization");

const PAGE_SIZE_MAX = 20;
const ENTRY_COLLECTION = "accountIdentityResourceEntries";
const COVERAGE_COLLECTION = "accountIdentityResourceCoverage";

function validId(value) {
  return typeof value === "string" && Boolean(value) && value === value.trim() && !value.includes("/");
}

function validTimestamp(value) {
  return value && typeof value.toDate === "function" && !Number.isNaN(value.toDate().getTime());
}

function coverageId(accountId, resourceType) {
  return `${accountId}:${resourceType}`;
}

function encodeCursor({ accountId, identityRevision, resourceType, generationId = null, sortKey, entryId, seen }) {
  return Buffer.from(JSON.stringify({ accountId, identityRevision, resourceType, generationId, sortKey, entryId, seen, version: 2 })).toString("base64url");
}

function decodeCursor(cursor, context) {
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    const keys = Object.keys(value).sort().join(",");
    const legacy = value.version === 1 && !context.generationId
      && keys === "accountId,entryId,identityRevision,resourceType,seen,sortKey,version";
    const current = value.version === 2
      && keys === "accountId,entryId,generationId,identityRevision,resourceType,seen,sortKey,version"
      && value.generationId === (context.generationId || null);
    if ((!legacy && !current) || value.accountId !== context.accountId || value.identityRevision !== context.identityRevision
      || value.resourceType !== context.resourceType || !validId(value.entryId) || !validId(value.sortKey)
      || !Number.isSafeInteger(value.seen) || value.seen < 1) throw new Error();
    return value;
  } catch {
    throw new TypeError("identity resource cursor is invalid or stale");
  }
}

function entryShape(snapshot, context) {
  const value = snapshot.data();
  if (!snapshot.exists || !value || value.accountId !== context.accountId || value.resourceType !== context.resourceType
    || value.identityRevision !== context.identityRevision || !validId(value.personId) || !validId(value.resourceId)
    || !validId(value.sortKey) || ![1, 2].includes(value.schemaVersion) || !validTimestamp(value.updatedAt)
    || (context.generationId && value.generationId !== context.generationId)) return null;
  return Object.freeze({ entryId: snapshot.id, resourceId: value.resourceId, personId: value.personId, sortKey: value.sortKey });
}

function createIdentityResourceShadowReader({ db, observer = () => {} }) {
  if (!db || typeof observer !== "function") throw new TypeError("db and observer are required");
  const identities = createIdentitySubjectAuthorization({ db });
  const entries = db.collection(ENTRY_COLLECTION);
  const coverage = db.collection(COVERAGE_COLLECTION);
  const read = (unitOfWork, target) => unitOfWork ? unitOfWork.get(target) : target.get();

  async function readPage({ unitOfWork = null, accountId, resourceType, pageSize = PAGE_SIZE_MAX, cursor = null }) {
    if (!validId(accountId) || !validId(resourceType) || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > PAGE_SIZE_MAX) {
      throw new TypeError("valid shadow resource query is required");
    }
    const principal = await identities.getPrincipalPerson({ unitOfWork, accountId });
    if (["MISSING", "INCOMPATIBLE"].includes(principal.status)) {
      return Object.freeze({ status: principal.status, coverage: "UNKNOWN", items: Object.freeze([]), measurement: Object.freeze({ reads: principal.reads || 0, ceiling: 25 }) });
    }
    const identityRevision = principal.identityRevision;
    const coverageSnapshot = await read(unitOfWork, coverage.doc(coverageId(accountId, resourceType)));
    const marker = coverageSnapshot.data();
    const cursorGeneration = marker?.schemaVersion === 2 && validId(marker.activeGenerationId)
      ? marker.activeGenerationId : null;
    const anchor = cursor ? decodeCursor(cursor, { accountId, identityRevision, resourceType, generationId: cursorGeneration }) : null;
    const markerValid = coverageSnapshot.exists && marker?.accountId === accountId && marker.resourceType === resourceType
      && Number.isSafeInteger(marker.identityRevision) && marker.identityRevision === identityRevision
      && ["READY", "REPROJECTING"].includes(marker.state) && Number.isSafeInteger(marker.projectedCount)
      && marker.projectedCount >= 0 && [1, 2].includes(marker.schemaVersion) && validTimestamp(marker.updatedAt)
      && (marker.schemaVersion === 1 || (validId(marker.generationId)
        && typeof marker.sourceRevision === "string" && /^[a-f0-9]{64}$/i.test(marker.sourceRevision)
        && (marker.state === "REPROJECTING" || marker.activeGenerationId === marker.generationId)));
    if (!markerValid || marker.state !== "READY") {
      return Object.freeze({
        status: markerValid ? "REPROJECTING" : "INCOMPATIBLE",
        coverage: "UNKNOWN",
        items: Object.freeze([]),
        identityRevision,
        measurement: Object.freeze({ reads: (principal.reads || 0) + 1, ceiling: 25 }),
      });
    }
    const generationId = marker.schemaVersion === 2 ? marker.activeGenerationId : null;
    let query = entries.where("accountId", "==", accountId).where("resourceType", "==", resourceType)
      .where("identityRevision", "==", identityRevision);
    if (generationId) query = query.where("generationId", "==", generationId);
    query = query.orderBy("sortKey", "asc").orderBy(FieldPath.documentId(), "asc");
    if (anchor) query = query.startAfter(anchor.sortKey, anchor.entryId);
    const snapshot = await read(unitOfWork, query.limit(pageSize + 1));
    const raw = snapshot.docs.slice(0, pageSize);
    const byResource = new Map();
    for (const document of raw) {
      const entry = entryShape(document, { accountId, resourceType, identityRevision, generationId });
      if (!entry) return Object.freeze({ status: "INCOMPATIBLE", coverage: "UNKNOWN", items: Object.freeze([]), identityRevision, measurement: Object.freeze({ reads: (principal.reads || 0) + 1 + snapshot.size, ceiling: 25 }) });
      const existing = byResource.get(entry.resourceId);
      if (existing && existing.personId !== entry.personId) {
        return Object.freeze({ status: "INCOMPATIBLE", coverage: "UNKNOWN", items: Object.freeze([]), identityRevision, measurement: Object.freeze({ reads: (principal.reads || 0) + 1 + snapshot.size, ceiling: 25 }) });
      }
      byResource.set(entry.resourceId, entry);
    }
    const items = Object.freeze([...byResource.values()]);
    const hasMore = snapshot.size > pageSize;
    const seen = (anchor?.seen || 0) + raw.length;
    if (seen > marker.projectedCount || (!hasMore && seen !== marker.projectedCount)) {
      return Object.freeze({ status: "REPROJECTING", coverage: "UNKNOWN", items: Object.freeze([]), identityRevision, measurement: Object.freeze({ reads: (principal.reads || 0) + 1 + snapshot.size, resources: marker.projectedCount, ceiling: 25 }) });
    }
    const last = raw.at(-1);
    const lastValue = last?.data();
    return Object.freeze({
      status: "READY",
      coverage: hasMore ? "PARTIAL" : "COMPLETE",
      sourceCoverage: "COMPLETE",
      identityRevision,
      items,
      ...(hasMore ? { nextCursor: encodeCursor({ accountId, identityRevision, resourceType, generationId, sortKey: lastValue.sortKey, entryId: last.id, seen }) } : {}),
      measurement: Object.freeze({ reads: (principal.reads || 0) + 1 + snapshot.size, resources: marker.projectedCount, ceiling: 25 }),
    });
  }

  function compare({ operation, legacyItems, shadowPage }) {
    if (!validId(operation) || !Array.isArray(legacyItems) || !shadowPage) throw new TypeError("valid shadow comparison is required");
    const legacy = [...new Set(legacyItems.map((item) => item.resourceId))].sort();
    const candidate = [...new Set(shadowPage.items.map((item) => item.resourceId))].sort();
    const event = Object.freeze({
      contract: "IUX11C1_RESOURCE_SHADOW_V1",
      operation,
      comparable: shadowPage.sourceCoverage === "COMPLETE",
      equivalent: shadowPage.sourceCoverage === "COMPLETE" && JSON.stringify(legacy) === JSON.stringify(candidate),
      legacyCount: legacy.length,
      identityCount: candidate.length,
      coverage: shadowPage.coverage,
      identityRevision: shadowPage.identityRevision || 0,
      reads: shadowPage.measurement?.reads || 0,
    });
    try { observer(event); } catch { /* shadow diagnostics cannot alter the legacy response */ }
    return event;
  }

  return Object.freeze({ compare, readPage });
}

module.exports = {
  COVERAGE_COLLECTION, ENTRY_COLLECTION, PAGE_SIZE_MAX, coverageId,
  createIdentityResourceShadowReader, decodeCursor, encodeCursor,
};
