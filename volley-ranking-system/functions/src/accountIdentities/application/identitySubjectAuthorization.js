"use strict";

const { FieldPath } = require("firebase-admin/firestore");
const {
  isExactAccountIdentity,
  isExactAssignment,
} = require("../domain/accountIdentity");

const PAGE_SIZE_MAX = 20;
const PLURAL_STATES = new Set(["READY", "MERGING"]);
const ASSIGNED_STATES = new Set(["ACTIVE", "PENDING_MERGE"]);

function validId(value) {
  return typeof value === "string" && Boolean(value) && value === value.trim() && !value.includes("/");
}

function validTimestamp(value) {
  return value && typeof value.toDate === "function" && !Number.isNaN(value.toDate().getTime());
}

function validCanonicalAccount(snapshot) {
  const value = snapshot.data();
  return snapshot.exists && validId(snapshot.id) && typeof value?.email === "string" && Boolean(value.email.trim());
}

function pluralIdentity(snapshot, accountId, legacyPersonId) {
  if (!snapshot.exists) return null;
  const value = snapshot.data();
  if (!value || value.accountId !== accountId || !validId(value.primaryPersonId)
    || value.primaryPersonId !== legacyPersonId || !PLURAL_STATES.has(value.state)
    || !Number.isSafeInteger(value.identityRevision) || value.identityRevision < 2
    || value.schemaVersion !== 1 || !validTimestamp(value.createdAt) || !validTimestamp(value.updatedAt)) {
    return false;
  }
  if (value.state === "MERGING" && !validId(value.activeMergeId)) return false;
  return Object.freeze({
    accountId,
    primaryPersonId: value.primaryPersonId,
    state: value.state,
    identityRevision: value.identityRevision,
  });
}

function pluralAssignment(snapshot, accountId, personId, identityState) {
  if (!snapshot.exists) return null;
  const value = snapshot.data();
  if (!value || value.accountId !== accountId || value.personId !== personId
    || !ASSIGNED_STATES.has(value.state) || value.schemaVersion !== 1 || !validTimestamp(value.assignedAt)) {
    return false;
  }
  if (value.state === "PENDING_MERGE" && identityState !== "MERGING") return false;
  return Object.freeze({ personId, accountId, state: value.state });
}

function assignmentOwner(snapshot, personId) {
  if (!snapshot.exists) return null;
  const value = snapshot.data();
  if (!value || !validId(value.accountId) || value.personId !== personId
    || !ASSIGNED_STATES.has(value.state) || value.schemaVersion !== 1 || !validTimestamp(value.assignedAt)) {
    return false;
  }
  return Object.freeze({ accountId: value.accountId, personId, state: value.state });
}

function encodeCursor({ accountId, identityRevision, personId }) {
  return Buffer.from(JSON.stringify({ accountId, identityRevision, personId, version: 1 })).toString("base64url");
}

function decodeCursor(cursor, { accountId, identityRevision }) {
  try {
    const value = JSON.parse(Buffer.from(cursor, "base64url").toString("utf8"));
    if (value.version !== 1 || value.accountId !== accountId || value.identityRevision !== identityRevision
      || !validId(value.personId) || Object.keys(value).sort().join(",") !== "accountId,identityRevision,personId,version") {
      throw new Error();
    }
    return value.personId;
  } catch {
    throw new TypeError("identity assignment cursor is invalid or stale");
  }
}

function createIdentitySubjectAuthorization({ db, observer = () => {} }) {
  if (!db || typeof observer !== "function") throw new TypeError("db and observer are required");
  const users = db.collection("users");
  const identities = db.collection("accountIdentities");
  const assignments = db.collection("personIdentityAssignments");

  const read = (unitOfWork, target) => unitOfWork ? unitOfWork.get(target) : target.get();

  async function accountContext({ unitOfWork = null, accountId, subjectPersonId = null }) {
    if (!validId(accountId) || (subjectPersonId !== null && !validId(subjectPersonId))) {
      throw new TypeError("valid accountId and subjectPersonId are required");
    }
    const [userSnapshot, identitySnapshot] = await Promise.all([
      read(unitOfWork, users.doc(accountId)),
      read(unitOfWork, identities.doc(accountId)),
    ]);
    if (!userSnapshot.exists) return Object.freeze({ status: "MISSING", missing: "ACCOUNT", reads: 2 });
    if (!validCanonicalAccount(userSnapshot)) return Object.freeze({ status: "INCOMPATIBLE", reads: 2 });
    const legacyPersonId = userSnapshot.data().personaId;
    if (legacyPersonId !== undefined && !validId(legacyPersonId)) {
      return Object.freeze({ status: "INCOMPATIBLE", reads: 2 });
    }
    if (!identitySnapshot.exists) {
      if (!legacyPersonId) return Object.freeze({ status: "MISSING", missing: "PERSON", reads: 2 });
      const assignmentSnapshot = await read(unitOfWork, assignments.doc(subjectPersonId || legacyPersonId));
      if (assignmentSnapshot.exists) return Object.freeze({ status: "INCOMPATIBLE", primaryPersonId: legacyPersonId, reads: 3 });
      return Object.freeze({
        status: "LEGACY_SINGLE",
        accountId,
        primaryPersonId: legacyPersonId,
        subjectAssigned: (subjectPersonId || legacyPersonId) === legacyPersonId,
        identityRevision: 0,
        reads: 3,
      });
    }
    if (!legacyPersonId) return Object.freeze({ status: "INCOMPATIBLE", reads: 2 });
    if (identitySnapshot.data()?.state === "MIRRORED_SINGLE") {
      const assignmentPersonId = subjectPersonId || legacyPersonId;
      const assignmentSnapshot = await read(unitOfWork, assignments.doc(assignmentPersonId));
      const exactIdentity = isExactAccountIdentity(identitySnapshot.data(), accountId, legacyPersonId);
      const subjectAssigned = assignmentPersonId === legacyPersonId
        && isExactAssignment(assignmentSnapshot.exists ? assignmentSnapshot.data() : null, accountId, legacyPersonId);
      if (!exactIdentity || (assignmentPersonId === legacyPersonId && !subjectAssigned)
        || (assignmentPersonId !== legacyPersonId && assignmentSnapshot.exists)) {
        return Object.freeze({ status: "INCOMPATIBLE", primaryPersonId: legacyPersonId, reads: 3 });
      }
      return Object.freeze({
        status: "MIRRORED_SINGLE",
        accountId,
        primaryPersonId: legacyPersonId,
        subjectAssigned,
        identityRevision: 1,
        reads: 3,
      });
    }
    const identity = pluralIdentity(identitySnapshot, accountId, legacyPersonId);
    if (!identity) return Object.freeze({ status: "INCOMPATIBLE", primaryPersonId: legacyPersonId, reads: 2 });
    const assignmentPersonId = subjectPersonId || identity.primaryPersonId;
    const assignmentSnapshot = await read(unitOfWork, assignments.doc(assignmentPersonId));
    const owner = assignmentOwner(assignmentSnapshot, assignmentPersonId);
    if (owner === false) return Object.freeze({ status: "INCOMPATIBLE", primaryPersonId: legacyPersonId, reads: 3 });
    if (!owner || owner.accountId !== accountId) {
      if (assignmentPersonId === identity.primaryPersonId) {
        return Object.freeze({ status: "INCOMPATIBLE", primaryPersonId: legacyPersonId, reads: 3 });
      }
      return Object.freeze({
        status: identity.state,
        accountId,
        primaryPersonId: identity.primaryPersonId,
        subjectAssigned: false,
        identityRevision: identity.identityRevision,
        reads: 3,
      });
    }
    const assignment = pluralAssignment(assignmentSnapshot, accountId, assignmentPersonId, identity.state);
    if (!assignment) return Object.freeze({ status: "INCOMPATIBLE", primaryPersonId: legacyPersonId, reads: 3 });
    return Object.freeze({
      status: identity.state,
      accountId,
      primaryPersonId: identity.primaryPersonId,
      subjectAssigned: true,
      subjectAssignmentState: assignment.state,
      identityRevision: identity.identityRevision,
      reads: 3,
    });
  }

  function observe(operation, context, legacyDecision, identityDecision) {
    const event = Object.freeze({
      contract: "IUX11C1_SHADOW_V1",
      operation,
      equivalent: legacyDecision === identityDecision,
      legacyDecision,
      identityDecision,
      identityState: context.status,
      identityRevision: context.identityRevision || 0,
      reads: context.reads,
    });
    try { observer(event); } catch { /* observability must never change authorization */ }
    return event;
  }

  async function compareSubject({ unitOfWork = null, accountId, personId, operation = "SUBJECT" }) {
    const context = await accountContext({ unitOfWork, accountId, subjectPersonId: personId });
    const legacyDecision = context.primaryPersonId === personId ? "ALLOW" : "DENY";
    const identityDecision = context.subjectAssigned === true ? "ALLOW" : "DENY";
    const comparison = observe(operation, context, legacyDecision, identityDecision);
    return Object.freeze({
      allowed: legacyDecision === "ALLOW",
      identityAllowed: identityDecision === "ALLOW",
      comparison,
      status: context.status,
      identityRevision: context.identityRevision || 0,
    });
  }

  async function getPrincipalPerson({ unitOfWork = null, accountId }) {
    const context = await accountContext({ unitOfWork, accountId });
    if (["MISSING", "INCOMPATIBLE"].includes(context.status)) return context;
    return Object.freeze({
      status: context.status,
      accountId,
      personId: context.primaryPersonId,
      identityRevision: context.identityRevision,
      reads: context.reads,
    });
  }

  async function resolveAccountForPerson({ unitOfWork = null, personId }) {
    if (!validId(personId)) throw new TypeError("personId is required");
    const assignmentSnapshot = await read(unitOfWork, assignments.doc(personId));
    if (assignmentSnapshot.exists) {
      const accountId = assignmentSnapshot.data()?.accountId;
      if (!validId(accountId)) return Object.freeze({ status: "INCOMPATIBLE", reads: 1 });
      const context = await accountContext({ unitOfWork, accountId, subjectPersonId: personId });
      if (context.status === "INCOMPATIBLE" || !context.subjectAssigned) {
        return Object.freeze({ status: "INCOMPATIBLE", reads: context.reads + 1 });
      }
      return Object.freeze({
        status: context.status,
        accountId,
        personId,
        identityRevision: context.identityRevision,
        reads: context.reads + 1,
      });
    }
    const legacy = await read(unitOfWork, users.where("personaId", "==", personId).limit(2));
    if (legacy.empty) return Object.freeze({ status: "MISSING", reads: 2 });
    if (legacy.size !== 1) return Object.freeze({ status: "AMBIGUOUS", reads: legacy.size + 1 });
    const context = await accountContext({ unitOfWork, accountId: legacy.docs[0].id, subjectPersonId: personId });
    return context.status === "LEGACY_SINGLE"
      ? Object.freeze({ status: context.status, accountId: legacy.docs[0].id, personId, identityRevision: 0, reads: context.reads + 2 })
      : Object.freeze({ status: "INCOMPATIBLE", reads: context.reads + 2 });
  }

  async function compareResolvedAccountForPerson({ unitOfWork = null, personId, operation = "RESOLVE_ACCOUNT" }) {
    const [legacy, identity] = await Promise.all([
      read(unitOfWork, users.where("personaId", "==", personId).limit(2)),
      resolveAccountForPerson({ unitOfWork, personId }),
    ]);
    const legacyStatus = legacy.size === 1 && validCanonicalAccount(legacy.docs[0]) ? "READY"
      : legacy.empty ? "MISSING" : legacy.size > 1 ? "AMBIGUOUS" : "INCOMPATIBLE";
    const identityStatus = ["LEGACY_SINGLE", "MIRRORED_SINGLE", "READY", "MERGING"].includes(identity.status)
      ? "READY" : identity.status;
    const event = Object.freeze({
      contract: "IUX11C1_SHADOW_V1",
      operation,
      equivalent: legacyStatus === identityStatus
        && (legacyStatus !== "READY" || legacy.docs[0].id === identity.accountId),
      legacyDecision: legacyStatus,
      identityDecision: identityStatus,
      identityState: identity.status,
      identityRevision: identity.identityRevision || 0,
      reads: identity.reads + legacy.size,
    });
    try { observer(event); } catch { /* observability must never change authorization */ }
    return Object.freeze({
      status: legacyStatus,
      ...(legacyStatus === "READY" ? { accountId: legacy.docs[0].id, personId } : {}),
      shadow: identity,
      comparison: event,
    });
  }

  async function listAssignedPersons({ unitOfWork = null, accountId, pageSize = PAGE_SIZE_MAX, cursor = null }) {
    if (!validId(accountId) || !Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > PAGE_SIZE_MAX) {
      throw new TypeError("valid accountId and pageSize between 1 and 20 are required");
    }
    const identitySnapshot = await read(unitOfWork, identities.doc(accountId));
    if (!identitySnapshot.exists) {
      const userSnapshot = await read(unitOfWork, users.doc(accountId));
      if (!validCanonicalAccount(userSnapshot) || !validId(userSnapshot.data().personaId)) {
        return Object.freeze({ status: userSnapshot.exists ? "INCOMPATIBLE" : "MISSING", items: Object.freeze([]), coverage: "UNKNOWN", measurement: Object.freeze({ reads: 2, ceiling: 22 }) });
      }
      const assignmentSnapshot = await read(unitOfWork, assignments.doc(userSnapshot.data().personaId));
      if (assignmentSnapshot.exists) {
        return Object.freeze({ status: "INCOMPATIBLE", items: Object.freeze([]), coverage: "UNKNOWN", measurement: Object.freeze({ reads: 3, ceiling: 22 }) });
      }
      if (cursor) throw new TypeError("identity assignment cursor is stale");
      return Object.freeze({ status: "LEGACY_SINGLE", items: Object.freeze([{ personId: userSnapshot.data().personaId, state: "ACTIVE" }]), coverage: "COMPLETE", identityRevision: 0, measurement: Object.freeze({ reads: 3, ceiling: 22 }) });
    }
    const value = identitySnapshot.data();
    const revision = value.state === "MIRRORED_SINGLE" ? 1 : value.identityRevision;
    const identityShapeValid = value.state === "MIRRORED_SINGLE"
      ? isExactAccountIdentity(value, accountId, value.primaryPersonId)
      : Boolean(pluralIdentity(identitySnapshot, accountId, value.primaryPersonId));
    if (!identityShapeValid || !Number.isSafeInteger(revision) || revision < 1) {
      return Object.freeze({ status: "INCOMPATIBLE", items: Object.freeze([]), coverage: "UNKNOWN", measurement: Object.freeze({ reads: 1, ceiling: 22 }) });
    }
    const anchor = cursor ? decodeCursor(cursor, { accountId, identityRevision: revision }) : null;
    let query = assignments.where("accountId", "==", accountId).orderBy(FieldPath.documentId()).limit(pageSize + 1);
    if (anchor) query = query.startAfter(anchor);
    const snapshot = await read(unitOfWork, query);
    if (value.state === "MIRRORED_SINGLE"
      && (!isExactAccountIdentity(value, accountId, value.primaryPersonId)
        || snapshot.size !== 1 || snapshot.docs[0]?.id !== value.primaryPersonId)) {
      return Object.freeze({ status: "INCOMPATIBLE", items: Object.freeze([]), coverage: "UNKNOWN", identityRevision: revision, measurement: Object.freeze({ reads: snapshot.size + 1, ceiling: 22 }) });
    }
    const docs = snapshot.docs.slice(0, pageSize);
    const items = [];
    for (const document of docs) {
      const parsed = value.state === "MIRRORED_SINGLE"
        ? (isExactAssignment(document.data(), accountId, document.id) ? Object.freeze({ personId: document.id, state: "ACTIVE" }) : false)
        : pluralAssignment(document, accountId, document.id, value.state);
      if (!parsed) return Object.freeze({ status: "INCOMPATIBLE", items: Object.freeze([]), coverage: "UNKNOWN", identityRevision: revision, measurement: Object.freeze({ reads: snapshot.size + 1, ceiling: 22 }) });
      items.push(Object.freeze({ personId: parsed.personId, state: parsed.state }));
    }
    const hasMore = snapshot.size > pageSize;
    const last = docs.at(-1);
    return Object.freeze({
      status: value.state,
      items: Object.freeze(items),
      coverage: hasMore ? "PARTIAL" : "COMPLETE",
      identityRevision: revision,
      ...(hasMore && last ? { nextCursor: encodeCursor({ accountId, identityRevision: revision, personId: last.id }) } : {}),
      measurement: Object.freeze({ reads: snapshot.size + 1, ceiling: 22 }),
    });
  }

  return Object.freeze({
    assertPersonInIdentity: async (args) => {
      const context = await accountContext({ ...args, subjectPersonId: args.personId });
      return Object.freeze({ status: context.status, allowed: context.subjectAssigned === true, identityRevision: context.identityRevision || 0, reads: context.reads });
    },
    compareResolvedAccountForPerson,
    compareSubject,
    getPrincipalPerson,
    listAssignedPersons,
    resolveAccountForPerson,
  });
}

module.exports = {
  PAGE_SIZE_MAX,
  createIdentitySubjectAuthorization,
  decodeCursor,
  encodeCursor,
};
