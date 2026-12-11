"use strict";

const { FieldPath } = require("firebase-admin/firestore");
const { createIdentitySubjectAuthorization } = require("../application/identitySubjectAuthorization");
const { digest, IdentityMergeIncompatibleStateError, validId } = require("../domain/personMerge");

const SOURCE_PAGE_SIZE = 100;
const SOURCE_MAX = 5000;
const SOURCE_SCAN_MAX = 5000;
const DEFINITIONS = Object.freeze({
  MEMBERSHIP: Object.freeze([{ collection: "memberships", prefix: "MEMBERSHIP" }]),
  ADMISSION: Object.freeze([
    { collection: "groupJoinRequests", prefix: "REQUEST" },
    { collection: "groupInvitations", prefix: "INVITATION" },
  ]),
  CAPABILITY: Object.freeze([{ collection: "groupCapabilityGrants", prefix: "CAPABILITY", include: (value) => value.state === "ACTIVE" }]),
  ECONOMY: Object.freeze([{ collection: "payments", prefix: "PAYMENT" }]),
  PAYMENT: Object.freeze([{ collection: "payments", prefix: "PAYMENT" }]),
});

function publicResourceId(definition, id) {
  return definition.collection === "groupJoinRequests" || definition.collection === "groupInvitations"
    ? `${definition.prefix}:${id}` : id;
}

function createFirestoreIdentityResourceCanonicalSource({ db, queryPageSize = SOURCE_PAGE_SIZE,
  maxResources = SOURCE_MAX, maxScannedDocuments = SOURCE_SCAN_MAX }) {
  if (!db || !Number.isSafeInteger(queryPageSize) || queryPageSize < 1 || queryPageSize > SOURCE_PAGE_SIZE
    || !Number.isSafeInteger(maxResources) || maxResources < 1
    || !Number.isSafeInteger(maxScannedDocuments) || maxScannedDocuments < 1) {
    throw new TypeError("canonical source dependencies are invalid");
  }
  const identities = createIdentitySubjectAuthorization({ db });

  async function assigned(accountId) {
    let cursor = null; let revision = null; let status = null; let reads = 0; const personIds = [];
    do {
      const page = await identities.listAssignedPersons({ accountId, pageSize: 20, cursor });
      reads += page.measurement?.reads || 0;
      if (!["LEGACY_SINGLE", "MIRRORED_SINGLE", "READY", "MERGING"].includes(page.status)
        || page.coverage === "UNKNOWN" || (revision !== null && revision !== page.identityRevision)) {
        throw new IdentityMergeIncompatibleStateError("Identity assignment coverage is not authoritative");
      }
      revision = page.identityRevision; status = page.status;
      for (const item of page.items) {
        if (item.state !== "ACTIVE" && !(status === "MERGING" && item.state === "PENDING_MERGE")) {
          throw new IdentityMergeIncompatibleStateError("Identity assignment state is not projectable");
        }
        if (personIds.includes(item.personId)) throw new IdentityMergeIncompatibleStateError("Identity assignment is duplicated");
        personIds.push(item.personId);
      }
      cursor = page.nextCursor || null;
    } while (cursor);
    if (!personIds.length || personIds.length > 30) throw new IdentityMergeIncompatibleStateError("Identity cardinality is not supported");
    return { identityRevision: revision, identityState: status, personIds: personIds.sort(), reads };
  }

  async function documents(definition, personIds, scanBudget) {
    const result = []; let anchor = null; let reads = 0;
    do {
      const remaining = scanBudget - reads;
      if (remaining < 1) throw new IdentityMergeIncompatibleStateError("Canonical source scan limit exceeded");
      const requested = Math.min(queryPageSize + 1, remaining + 1);
      let query = db.collection(definition.collection).where("personId", "in", personIds)
        .orderBy(FieldPath.documentId()).limit(requested);
      if (anchor) query = query.startAfter(anchor);
      const page = await query.get();
      if (page.size > remaining) throw new IdentityMergeIncompatibleStateError("Canonical source scan limit exceeded");
      reads += page.size;
      const docs = page.docs.slice(0, Math.min(queryPageSize, remaining));
      for (const document of docs) {
        const value = document.data();
        if (!validId(document.id) || !validId(value?.personId) || !personIds.includes(value.personId)) {
          throw new IdentityMergeIncompatibleStateError("Canonical resource is incompatible");
        }
        if (!definition.include || definition.include(value)) {
          const resourceId = publicResourceId(definition, document.id);
          result.push({ resourceId, personId: value.personId, sortKey: `${definition.prefix}:${document.id}` });
        }
        if (result.length > maxResources) throw new IdentityMergeIncompatibleStateError("Canonical resource limit exceeded");
      }
      anchor = page.size > docs.length ? docs.at(-1)?.id || null : null;
    } while (anchor);
    return { items: result, reads };
  }

  async function snapshot({ accountId, resourceType }) {
    if (!validId(accountId) || !DEFINITIONS[resourceType]) throw new TypeError("supported projection scope is required");
    const identity = await assigned(accountId); const items = []; let reads = identity.reads; let scannedDocuments = 0;
    for (const definition of DEFINITIONS[resourceType]) {
      const page = await documents(definition, identity.personIds, maxScannedDocuments - scannedDocuments);
      reads += page.reads; scannedDocuments += page.reads; items.push(...page.items);
      if (items.length > maxResources) throw new IdentityMergeIncompatibleStateError("Canonical resource limit exceeded");
    }
    items.sort((left, right) => left.sortKey.localeCompare(right.sortKey) || left.resourceId.localeCompare(right.resourceId));
    const seen = new Set();
    for (const item of items) {
      if (seen.has(item.resourceId)) throw new IdentityMergeIncompatibleStateError("Canonical resource identity is ambiguous");
      seen.add(item.resourceId);
    }
    const sourceRevision = digest(["identity-resource-source-v1", accountId, resourceType,
      identity.identityRevision, ...items.flatMap((item) => [item.resourceId, item.personId, item.sortKey])]);
    const sourceBytes = Buffer.byteLength(JSON.stringify(items), "utf8");
    return Object.freeze({ accountId, resourceType, identityRevision: identity.identityRevision,
      identityState: identity.identityState, personIds: Object.freeze(identity.personIds), items: Object.freeze(items),
      sourceCount: items.length, sourceRevision, sourceBytes, scannedDocuments, reads });
  }

  return Object.freeze({ snapshot });
}

module.exports = { DEFINITIONS, SOURCE_MAX, SOURCE_PAGE_SIZE, SOURCE_SCAN_MAX,
  createFirestoreIdentityResourceCanonicalSource };
