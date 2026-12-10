"use strict";

const crypto = require("node:crypto");
const { FieldValue, Timestamp } = require("firebase-admin/firestore");
const { admin, db } = require("../../firebase");
const { decodeCandidateReference, decisionId, verifiedEmail } = require("../../administrativePersonLinks/infrastructure/administrativePersonLinkModule");
const { emailLookup, isEmulator } = require("../../administrativePersonLinks/infrastructure/administrativePersonLinkCandidateProjection");
const { createFirestoreMembershipRepository } = require("../../memberships/infrastructure/firestoreMembershipRepository");
const { createFirestoreActiveRosterCounter } = require("../../memberships/infrastructure/firestoreActiveRosterCounter");
const { createFirestoreActiveRosterSearchProjection, normalizeSearchText, searchPrefixes, searchProjectionEntryId } = require("../../memberships/infrastructure/firestoreActiveRosterSearchProjection");
const { createFirestoreProfileMergeMembershipWriter } = require("../../memberships/infrastructure/firestoreProfileMergeMembershipWriter");
const { createTreasuryMembershipAuthorizationCapability } = require("../../memberships/public/treasuryMembershipAuthorizationCapability");
const { createFirestoreIdentityMergeEffectWriters } = require("./firestoreIdentityMergeEffectWriters");
const { createFirestorePersonMergeCoordinator } = require("./firestorePersonMergeCoordinator");
const { digest, stable, validId } = require("../domain/personMerge");
const { createIdentityMergeActivationPolicy } = require("../application/identityMergeActivationPolicy");

const PREVIEW_MS = 24 * 60 * 60 * 1000;
const COORDINATION_RETENTION_MS = 30 * 24 * 60 * 60 * 1000;
const SECTIONS = ["PERSONS", "MEMBERSHIPS", "ADMISSIONS", "CAPABILITIES"];

class PersonMergeError extends Error {
  constructor(reason, message = reason) { super(message); this.name = "PersonMergeError"; this.reason = reason; }
}

const refs = {
  manifests: db.collection("personMergeManifests"),
  confirmations: db.collection("personMergeConfirmations"),
  evidence: db.collection("personMergeEvidence"),
  identities: db.collection("accountIdentities"),
  assignments: db.collection("personIdentityAssignments"),
  users: db.collection("users"),
  people: db.collection("personas"),
  candidates: db.collection("administrativePersonLinkCandidates"),
  credentials: db.collection("accountVerifiedEmailCredentials"),
  decisions: db.collection("administrativePersonLinkDecisions"),
  custodies: db.collection("administrativePersonCustodies"),
  memberships: db.collection("memberships"),
  requests: db.collection("groupJoinRequests"),
  invitations: db.collection("groupInvitations"),
  grants: db.collection("groupCapabilityGrants"),
  slots: db.collection("groupCapabilityGrantSlots"),
  groups: db.collection("groups"),
  seasons: db.collection("seasons"),
};

function secret() {
  if (process.env.IUX11C_CURSOR_SECRET) return process.env.IUX11C_CURSOR_SECRET;
  if (isEmulator()) return "iux11c-local-cursor-secret-not-for-production";
  throw new PersonMergeError("INCOMPATIBLE_STATE");
}
function sign(body) { return crypto.createHmac("sha256", secret()).update(body).digest("base64url"); }
function encode(value) { const body = Buffer.from(JSON.stringify(value)).toString("base64url"); return `${body}.${sign(body)}`; }
function decode(value, kind, actorUserId) {
  try {
    const [body, signature, extra] = value.split("."); const expected = sign(body);
    if (extra || !signature || signature.length !== expected.length || !crypto.timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) throw new Error();
    const parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8"));
    if (parsed.kind !== kind || parsed.actorUserId !== actorUserId) throw new Error();
    return parsed;
  } catch { throw new PersonMergeError("NOT_FOUND"); }
}
function mergeRef(actorUserId, manifestId) { return encode({ kind: "MERGE", actorUserId, manifestId }); }
function operationRef(actorUserId, operationId) { return encode({ kind: "OPERATION", actorUserId, operationId }); }
function timestampMillis(value) { return value?.toMillis ? value.toMillis() : null; }
function resourceRef(kind, id) { return encode({ kind: `RESOURCE_${kind}`, actorUserId: "public", id }); }
function resourceId(value, kind) { return decode(value, `RESOURCE_${kind}`, "public").id; }
function exactChoiceMap(items, conflicts, retainedKey) {
  if (items.length !== conflicts.length) throw new PersonMergeError("MANIFEST_STALE");
  const map = new Map();
  for (const item of items) {
    const conflictId = resourceId(item.conflictRef, "CONFLICT");
    if (map.has(conflictId)) throw new PersonMergeError("MANIFEST_STALE");
    map.set(conflictId, item[retainedKey] ? resourceId(item[retainedKey], retainedKey === "retainedMembershipRef" ? "MEMBERSHIP" : "ADMISSION") : null);
  }
  if (conflicts.some((conflict) => !map.has(conflict.conflictId))) throw new PersonMergeError("MANIFEST_STALE");
  return map;
}
function safePerson(personId, snapshot, primaryPersonId, candidatePersonId, source) {
  return {
    personRef: resourceRef("PERSON", personId),
    firstName: snapshot.data().nombre || "Sin nombre",
    lastName: snapshot.data().apellido || "",
    isCurrentPrimary: personId === primaryPersonId,
    isCandidate: personId === candidatePersonId,
    source,
  };
}
function stateRecord(kind, id, value, effectiveState = null) {
  if (kind === "MEMBERSHIP") return { kind, id, personId: value.personId, groupId: value.groupId, seasonId: value.seasonId || null, state: value.estado, periodCount: value.periodCount || 0, latestPeriodId: value.latestPeriodId || null };
  if (kind === "REQUEST") return { kind, id, personId: value.personId, groupId: value.groupId, seasonId: value.seasonId || null, state: value.estado };
  if (kind === "INVITATION") return { kind, id, personId: value.personId, groupId: value.groupId, seasonId: value.seasonId || null, state: value.status };
  return { kind, id, personId: value.personId, accountId: value.accountId, groupId: value.groupId, membershipId: value.membershipId || null,
    capabilityId: value.capabilityId, state: value.state, validityAnchor: value.validityAnchor || null,
    ownerIdAtGrant: value.ownerIdAtGrant || null, ownershipRevisionAtGrant: value.ownershipRevisionAtGrant || null,
    effectiveState };
}

function generationRef(manifestId, consequenceDigest) {
  return refs.manifests.doc(manifestId).collection("generations").doc(consequenceDigest);
}

async function writeInBatches(documents) {
  for (let offset = 0; offset < documents.length; offset += 400) {
    const batch = db.batch();
    for (const item of documents.slice(offset, offset + 400)) batch.set(item.ref, item.value);
    await batch.commit();
  }
}

async function persistGeneration(manifestId, consequenceDigest, snapshot) {
  const generation = generationRef(manifestId, consequenceDigest);
  const documents = [];
  for (const section of SECTIONS) snapshot.entries[section].forEach((item, ordinal) => documents.push({
    ref: generation.collection("entries").doc(`${section}-${String(ordinal).padStart(12, "0")}`),
    value: { section, ordinal, item },
  }));
  snapshot.sourceRecords.forEach((record) => documents.push({
    ref: generation.collection("sources").doc(digest([record.kind, record.id])), value: record,
  }));
  snapshot.membershipConflicts.forEach((conflict) => documents.push({
    ref: generation.collection("conflicts").doc(`MEMBERSHIP-${conflict.conflictId}`), value: { type: "MEMBERSHIP", ...conflict },
  }));
  snapshot.admissionConflicts.forEach((conflict) => documents.push({
    ref: generation.collection("conflicts").doc(`ADMISSION-${conflict.conflictId}`), value: { type: "ADMISSION", ...conflict },
  }));
  await writeInBatches(documents);
  await generation.set({ consequenceDigest, entryCount: Object.values(snapshot.entries).reduce((total, items) => total + items.length, 0),
    sourceRecordCount: snapshot.sourceRecords.length, conflictCount: snapshot.membershipConflicts.length + snapshot.admissionConflicts.length,
    coverage: "READY", completedAt: Timestamp.now(), schemaVersion: 1 });
}

async function readAll(query, pageSize = 200) {
  const values = []; let cursor = null;
  do {
    let pageQuery = query.orderBy("__name__").limit(pageSize);
    if (cursor) pageQuery = pageQuery.startAfter(cursor);
    const page = await pageQuery.get();
    values.push(...page.docs.map((doc) => doc.data()));
    cursor = page.size === pageSize ? page.docs[page.docs.length - 1] : null;
  } while (cursor);
  return values;
}

async function purgeGeneration(manifestId, consequenceDigest) {
  const generation = generationRef(manifestId, consequenceDigest);
  for (const name of ["entries", "sources", "conflicts"]) {
    while (true) {
      const page = await generation.collection(name).limit(400).get();
      if (page.empty) break;
      const batch = db.batch(); page.docs.forEach((doc) => batch.delete(doc.ref)); await batch.commit();
    }
  }
  await generation.delete();
}
async function documentsForPeople(collection, personIds) {
  const pages = await Promise.all(personIds.map((personId) => collection.where("personId", "==", personId).get()));
  const byId = new Map();
  pages.forEach((page) => page.docs.forEach((doc) => byId.set(doc.id, doc)));
  return [...byId.values()];
}
async function labels(ids, collection, field, fallback) {
  const unique = [...new Set(ids.filter(Boolean))];
  const snapshots = unique.length ? await db.getAll(...unique.map((id) => collection.doc(id))) : [];
  return new Map(snapshots.map((snapshot) => [snapshot.id, snapshot.exists ? (snapshot.data()[field] || fallback) : fallback]));
}

const membershipAuthorization = createTreasuryMembershipAuthorizationCapability({ db });
const directUnitOfWork = Object.freeze({ get: (reference) => reference.get() });

async function capabilityStates(grants, actorUserId, personIds) {
  const active = grants.filter((doc) => doc.data().state === "ACTIVE");
  if (!active.length) return new Map();
  const [slots, ...groups] = await Promise.all([
    refs.slots.where("accountId", "==", actorUserId).get(),
    ...[...new Set(active.map((doc) => doc.data().groupId))].map((groupId) => refs.groups.doc(groupId).get()),
  ]);
  const slotByGrant = new Map(slots.docs.map((doc) => [doc.data().currentGrantId, doc]));
  const groupById = new Map(groups.map((snapshot) => [snapshot.id, snapshot]));
  const values = await Promise.all(active.map(async (doc) => {
    const grant = doc.data(); const groupSnapshot = groupById.get(grant.groupId); const group = groupSnapshot?.data();
    const slotSnapshot = slotByGrant.get(doc.id); const slot = slotSnapshot?.data();
    const activation = await membershipAuthorization.getActiveAuthorizationContext({ unitOfWork: directUnitOfWork,
      membershipId: grant.membershipId, groupId: grant.groupId });
    let valid = doc.id === grant.grantId && grant.accountId === actorUserId && personIds.includes(grant.personId)
      && groupSnapshot?.exists && group.estado === "activo" && group.ownerId === grant.ownerIdAtGrant
      && group.ownershipRevision === grant.ownershipRevisionAtGrant && activation.status === "READY"
      && activation.personId === grant.personId && activation.validityAnchor === grant.validityAnchor
      && slotSnapshot?.exists && slot.currentGrantId === doc.id && slot.groupId === grant.groupId
      && slot.capabilityId === grant.capabilityId && slot.accountId === actorUserId
      && slot.membershipId === grant.membershipId && slot.validityAnchor === grant.validityAnchor
      && slot.ownershipRevision === group.ownershipRevision;
    if (valid && ["GROUP_PAYMENT_NOTICE_REVIEW", "GROUP_DIRECT_PAYMENT_RECORD"].includes(grant.capabilityId)) {
      valid = (await membershipAuthorization.requireOpenSeasonContext({ unitOfWork: directUnitOfWork,
        groupId: grant.groupId, seasonId: activation.seasonId })).status === "OPEN";
    }
    return [doc.id, valid ? "ACTIVE" : "LAPSED"];
  }));
  return new Map(values);
}

async function buildSnapshot({ actorUserId, candidatePersonId, identity }) {
  const assignmentPage = await refs.assignments.where("accountId", "==", actorUserId).where("state", "==", "ACTIVE").get();
  const assigned = assignmentPage.docs.map((doc) => doc.id);
  if (!assigned.includes(identity.primaryPersonId)) throw new PersonMergeError("INCOMPATIBLE_STATE");
  const personIds = [...new Set([...assigned, candidatePersonId])].sort();
  const personSnapshots = await db.getAll(...personIds.map((id) => refs.people.doc(id)));
  if (personSnapshots.some((snapshot) => !snapshot.exists)) throw new PersonMergeError("INCOMPATIBLE_STATE");
  const [memberships, requests, invitations, grants] = await Promise.all([
    documentsForPeople(refs.memberships, personIds), documentsForPeople(refs.requests, personIds),
    documentsForPeople(refs.invitations, personIds), documentsForPeople(refs.grants, personIds),
  ]);
  const capabilityStateById = await capabilityStates(grants, actorUserId, personIds);
  const groupLabels = await labels([
    ...memberships.map((doc) => doc.data().groupId), ...requests.map((doc) => doc.data().groupId),
    ...invitations.map((doc) => doc.data().groupId), ...grants.map((doc) => doc.data().groupId),
  ], refs.groups, "nombre", "Grupo");
  const seasonLabels = await labels([
    ...memberships.map((doc) => doc.data().seasonId), ...requests.map((doc) => doc.data().seasonId),
    ...invitations.map((doc) => doc.data().seasonId),
  ], refs.seasons, "nombre", "Temporada");
  const activeMemberships = memberships.filter((doc) => doc.data().estado === "activa");
  const membershipGroups = new Map();
  activeMemberships.forEach((doc) => {
    const value = doc.data(); const key = `${value.groupId}\0${value.seasonId || ""}`;
    if (!membershipGroups.has(key)) membershipGroups.set(key, []);
    membershipGroups.get(key).push(doc);
  });
  const membershipConflicts = [...membershipGroups.entries()].filter(([, docs]) => docs.length > 1).map(([key, docs]) => {
    const conflictId = digest(["membership-conflict", key, ...docs.map((doc) => doc.id).sort()]);
    return { conflictId, key, membershipIds: docs.map((doc) => doc.id).sort() };
  });
  const activeKeys = new Set(membershipGroups.keys());
  const activeGroups = new Set(activeMemberships.map((doc) => doc.data().groupId));
  const pendingAdmissions = [
    ...requests.filter((doc) => doc.data().estado === "pendiente").map((doc) => ({ doc, type: "REQUEST" })),
    ...invitations.filter((doc) => doc.data().status === "pending").map((doc) => ({ doc, type: "INVITATION" })),
  ];
  const admissionGroups = new Map();
  pendingAdmissions.forEach((item) => {
    const value = item.doc.data(); const key = value.groupId;
    if (!admissionGroups.has(key)) admissionGroups.set(key, []);
    admissionGroups.get(key).push(item);
  });
  const admissionConflicts = [...admissionGroups.entries()].filter(([key, items]) => activeGroups.has(key) || items.length > 1).map(([key, items]) => {
    const conflictId = digest(["admission-conflict", key, ...items.map((item) => item.doc.id).sort()]);
    return { conflictId, key, activeMembershipExists: activeGroups.has(key), admissions: items.map((item) => ({ id: item.doc.id, type: item.type })).sort((a, b) => a.id.localeCompare(b.id)) };
  });
  const membershipConflictById = new Map(membershipConflicts.flatMap((conflict) => conflict.membershipIds.map((id) => [id, conflict.conflictId])));
  const admissionConflictById = new Map(admissionConflicts.flatMap((conflict) => conflict.admissions.map((item) => [item.id, conflict.conflictId])));
  const admissionConflictByRef = new Map(admissionConflicts.map((conflict) => [conflict.conflictId, conflict]));
  const entries = {
    PERSONS: personSnapshots.map((snapshot) => safePerson(snapshot.id, snapshot, identity.primaryPersonId, candidatePersonId, snapshot.id === candidatePersonId ? "FICHA_RECONOCIDA" : "IDENTIDAD_ACTUAL")),
    MEMBERSHIPS: memberships.map((doc) => { const value = doc.data(); return {
      membershipRef: resourceRef("MEMBERSHIP", doc.id), personRef: resourceRef("PERSON", value.personId),
      groupName: groupLabels.get(value.groupId),
      ...(value.seasonId ? { seasonName: seasonLabels.get(value.seasonId) || "Temporada" } : {}),
      status: value.estado,
      periodCount: value.periodCount || (value.estado === "activa" ? 1 : 0),
      classification: membershipConflictById.has(doc.id) ? "CONFLICT" : value.estado === "activa" ? "COMPATIBLE" : "HISTORY",
      ...(membershipConflictById.has(doc.id) ? { conflictRef: resourceRef("CONFLICT", membershipConflictById.get(doc.id)) } : {}),
    }; }),
    ADMISSIONS: pendingAdmissions.map((item) => { const value = item.doc.data(); const conflictId = admissionConflictById.get(item.doc.id); return {
      admissionRef: resourceRef("ADMISSION", item.doc.id), admissionType: item.type,
      personRef: resourceRef("PERSON", value.personId), groupName: groupLabels.get(value.groupId),
      ...(value.seasonId ? { seasonName: seasonLabels.get(value.seasonId) || "Temporada" } : {}), outcome: conflictId
        ? admissionConflictByRef.get(conflictId).activeMembershipExists ? "WILL_END" : "CHOOSE_ONE"
        : "RETAINED",
      ...(conflictId ? { conflictRef: resourceRef("CONFLICT", conflictId) } : {}),
    }; }),
    CAPABILITIES: grants.filter((doc) => capabilityStateById.get(doc.id) === "ACTIVE").map((doc) => { const value = doc.data();
      const membershipConflict = membershipConflictById.get(value.membershipId); const selfConflictOnRetention = !assigned.includes(value.personId);
      return {
      capabilityRef: resourceRef("CAPABILITY", doc.id), personRef: resourceRef("PERSON", value.personId),
      capabilityId: value.capabilityId, groupName: groupLabels.get(value.groupId), anchor: value.validityAnchor || value.membershipId || "Vigente",
      ...(value.membershipId ? { anchorMembershipRef: resourceRef("MEMBERSHIP", value.membershipId) } : {}),
      outcome: membershipConflict ? "DEPENDS_ON_MEMBERSHIP_CHOICE" : selfConflictOnRetention ? "REVOKE_SELF_CONFLICT" : "RETAINED",
      ...(membershipConflict ? { conflictRef: resourceRef("CONFLICT", membershipConflict) } : {}),
      ...(selfConflictOnRetention ? { selfConflictOnRetention: true } : {}),
    }; }),
  };
  const sourceRecords = [
    ...memberships.map((doc) => stateRecord("MEMBERSHIP", doc.id, doc.data())),
    ...requests.map((doc) => stateRecord("REQUEST", doc.id, doc.data())),
    ...invitations.map((doc) => stateRecord("INVITATION", doc.id, doc.data())),
    ...grants.map((doc) => stateRecord("CAPABILITY", doc.id, doc.data(), capabilityStateById.get(doc.id) || "INACTIVE")),
  ].sort((a, b) => `${a.kind}:${a.id}`.localeCompare(`${b.kind}:${b.id}`));
  return { personIds, assignedPersonIds: assigned.sort(), entries, membershipConflicts, admissionConflicts, sourceRecords };
}

async function currentSourceRecords(records, actorUserId, personIds) {
  if (!records.length) return [];
  const collections = { MEMBERSHIP: refs.memberships, REQUEST: refs.requests, INVITATION: refs.invitations, CAPABILITY: refs.grants };
  const snapshots = await db.getAll(...records.map((record) => collections[record.kind].doc(record.id)));
  const grantSnapshots = snapshots.filter((snapshot, index) => snapshot.exists && records[index].kind === "CAPABILITY");
  const capabilityStateById = await capabilityStates(grantSnapshots, actorUserId, personIds);
  return snapshots.map((snapshot, index) => snapshot.exists ? stateRecord(records[index].kind, snapshot.id, snapshot.data(),
    records[index].kind === "CAPABILITY" ? (capabilityStateById.get(snapshot.id) || "INACTIVE") : null)
    : { kind: records[index].kind, id: snapshot.id, missing: true });
}

async function prepare({ actorUserId, input }) {
  const candidateReference = decodeCandidateReference({ actorUserId, candidateRef: input.candidateRef });
  if (candidateReference.candidateEmailRevision !== input.expectedEmailRevision) throw new PersonMergeError("MANIFEST_STALE");
  const manifestId = digest(["iux11c3-manifest", actorUserId, input.idempotencyKey]);
  const requestHash = digest(["prepare", actorUserId, input.candidateRef, input.expectedEmailRevision]);
  const manifestRef = refs.manifests.doc(manifestId);
  const existing = await manifestRef.get();
  if (existing.exists) {
    if (existing.data().requestHash !== requestHash) throw new PersonMergeError("IDEMPOTENCY_CONFLICT");
    if (existing.data().state !== "PREPARED") throw new PersonMergeError("MANIFEST_STALE");
    return publicManifest(existing.data(), actorUserId, manifestId, true);
  }
  const admission = await activationPolicy.newMergeAdmission({ accountId: actorUserId });
  if (admission.decision !== "ALLOW") throw new PersonMergeError("FEATURE_DISABLED");
  const accreditation = await verifiedEmail(actorUserId);
  const [user, identity, credential, candidate, custody, decision, candidateAssignment] = await Promise.all([
    refs.users.doc(actorUserId).get(), refs.identities.doc(actorUserId).get(), refs.credentials.doc(actorUserId).get(),
    refs.candidates.doc(candidateReference.personId).get(), refs.custodies.doc(candidateReference.personId).get(),
    refs.decisions.doc(decisionId(actorUserId, candidateReference.personId)).get(), refs.assignments.doc(candidateReference.personId).get(),
  ]);
  if (!user.exists || !identity.exists || !credential.exists || !candidate.exists || !custody.exists || !decision.exists
    || user.data().personaId !== identity.data().primaryPersonId || !["MIRRORED_SINGLE", "READY"].includes(identity.data().state)
    || credential.data().fingerprint !== digestWithBEmail(accreditation.email)
    || candidate.data().emailLookup !== emailLookup(accreditation.email) || candidate.data().emailRevision !== input.expectedEmailRevision
    || custody.data().state !== "UNLINKED" || decision.data().decision !== "RECOGNIZED_PENDING_MERGE"
    || decision.data().observedEmailRevision !== input.expectedEmailRevision) throw new PersonMergeError("MANIFEST_STALE");
  if (candidateAssignment.exists && candidateAssignment.data().accountId !== actorUserId) throw new PersonMergeError("ALREADY_CLAIMED");
  const snapshot = await buildSnapshot({ actorUserId, candidatePersonId: candidateReference.personId, identity: identity.data() });
  const preparedAt = Timestamp.now(); const expiresAt = Timestamp.fromMillis(preparedAt.toMillis() + PREVIEW_MS);
  const consequenceDigest = digest({ personIds: snapshot.personIds, assignedPersonIds: snapshot.assignedPersonIds,
    membershipConflicts: snapshot.membershipConflicts, admissionConflicts: snapshot.admissionConflicts, sourceRecords: snapshot.sourceRecords });
  const manifest = {
    manifestId, accountId: actorUserId, candidatePersonId: candidateReference.personId,
    previousPrimaryPersonId: identity.data().primaryPersonId, identityRevision: identity.data().identityRevision,
    candidateEmailRevision: input.expectedEmailRevision, accountEmailRevision: credential.data().emailRevision,
    custodyRevision: custody.data().revision, decisionRevision: decision.data().decisionRevision,
    personIds: snapshot.personIds, previousAssignedPersonIds: snapshot.assignedPersonIds,
    consequenceDigest, manifestRevision: 1, state: "PREPARED", requestHash, preparedAt, expiresAt,
    sectionCounts: Object.fromEntries(SECTIONS.map((section) => [section, snapshot.entries[section].length])), schemaVersion: 1,
  };
  await persistGeneration(manifestId, consequenceDigest, snapshot);
  try { await manifestRef.create(manifest); }
  catch (error) {
    if (String(error?.code).toUpperCase() !== "6" && String(error?.code).toUpperCase() !== "ALREADY_EXISTS") throw error;
    const recovered = await manifestRef.get();
    if (!recovered.exists || recovered.data().requestHash !== requestHash) throw new PersonMergeError("IDEMPOTENCY_CONFLICT");
    if (recovered.data().state !== "PREPARED") throw new PersonMergeError("MANIFEST_STALE");
    return publicManifest(recovered.data(), actorUserId, manifestId, true);
  }
  return publicManifest(manifest, actorUserId, manifestId, false);
}

function digestWithBEmail(email) {
  const { sha256LengthPrefixed } = require("../../memberships/application/membershipHashing");
  return sha256LengthPrefixed(["sportexa:IUX-11B:v1", "verified-email", email]);
}
function publicManifest(value, actorUserId, manifestId, recovered) {
  return Object.freeze({ mergeRef: mergeRef(actorUserId, manifestId), manifestRevision: value.manifestRevision,
    consequenceDigest: value.consequenceDigest, preparedAt: value.preparedAt.toDate().toISOString(),
    expiresAt: value.expiresAt.toDate().toISOString(), coverage: "READY", sectionCounts: value.sectionCounts, recovered });
}

async function preview({ actorUserId, input }) {
  const reference = decode(input.mergeRef, "MERGE", actorUserId);
  const snapshot = await refs.manifests.doc(reference.manifestId).get();
  if (!snapshot.exists || snapshot.data().accountId !== actorUserId) throw new PersonMergeError("NOT_FOUND");
  const manifest = snapshot.data();
  if (manifest.expiresAt.toMillis() <= Date.now()) throw new PersonMergeError("PREVIEW_EXPIRED");
  if (!["PREPARED", "CONFIRMING"].includes(manifest.state)) throw new PersonMergeError("MANIFEST_STALE");
  let afterId = null;
  if (input.cursor) {
    const cursor = decode(input.cursor, "PAGE", actorUserId);
    if (cursor.manifestId !== reference.manifestId || cursor.section !== input.section || cursor.digest !== manifest.consequenceDigest || cursor.revision !== manifest.manifestRevision) throw new PersonMergeError("MANIFEST_STALE");
    afterId = cursor.afterId;
  }
  let query = generationRef(reference.manifestId, manifest.consequenceDigest).collection("entries")
    .where("section", "==", input.section).orderBy("__name__").limit(input.pageSize + 1);
  if (afterId) query = query.startAfter(afterId);
  const page = await query.get(); const visible = page.docs.slice(0, input.pageSize); const items = visible.map((doc) => doc.data().item);
  const lastVisible = visible[visible.length - 1];
  return Object.freeze({ items, ...(page.size > input.pageSize ? { nextCursor: encode({ kind: "PAGE", actorUserId, manifestId: reference.manifestId, section: input.section, digest: manifest.consequenceDigest, revision: manifest.manifestRevision, afterId: lastVisible.id }) } : {}),
    manifestRevision: manifest.manifestRevision, consequenceDigest: manifest.consequenceDigest, coverage: "READY" });
}

const membershipRepository = createFirestoreMembershipRepository({ db });
const activeRosterCounter = createFirestoreActiveRosterCounter({ db, membershipRepository, groupCapability: {} });
const activeRosterSearchProjection = createFirestoreActiveRosterSearchProjection({ db, membershipRepository, groupCapability: {}, personCapability: {} });
const membershipWriter = createFirestoreProfileMergeMembershipWriter({ db, membershipRepository, activeRosterCounter, activeRosterSearchProjection });
const effectWriters = createFirestoreIdentityMergeEffectWriters({ db, membershipWriter });

async function prepareGuard({ transaction, plan, planHash, preparedAt, guardContext }) {
  if (!guardContext || guardContext.operationId !== plan.operationRef) throw new PersonMergeError("INCOMPATIBLE_STATE");
  const manifestRef = refs.manifests.doc(guardContext.manifestId); const confirmationRef = refs.confirmations.doc(plan.operationRef);
  const candidateRef = refs.candidates.doc(guardContext.candidatePersonId); const custodyRef = refs.custodies.doc(guardContext.candidatePersonId);
  const decisionRef = refs.decisions.doc(decisionId(plan.accountId, guardContext.candidatePersonId));
  const [manifest, confirmation, candidate, custody, decision] = await transaction.getAll(manifestRef, confirmationRef, candidateRef, custodyRef, decisionRef);
  if (confirmation.exists) {
    if (confirmation.data().requestHash !== guardContext.requestHash) throw new PersonMergeError("IDEMPOTENCY_CONFLICT");
    return;
  }
  if (!manifest.exists || manifest.data().state !== "PREPARED" || manifest.data().consequenceDigest !== guardContext.consequenceDigest
    || manifest.data().expiresAt.toMillis() <= preparedAt.toMillis() || !candidate.exists || !custody.exists || !decision.exists
    || custody.data().state !== "UNLINKED" || custody.data().revision !== guardContext.custodyRevision
    || decision.data().decision !== "RECOGNIZED_PENDING_MERGE" || decision.data().decisionRevision !== guardContext.decisionRevision) {
    throw new PersonMergeError("MANIFEST_STALE");
  }
  transaction.create(confirmationRef, { operationId: plan.operationRef, accountId: plan.accountId, manifestId: guardContext.manifestId,
    requestHash: guardContext.requestHash, planHash, state: "PROCESSING", createdAt: preparedAt, schemaVersion: 1 });
  transaction.update(custodyRef, { state: "MERGING", activeMergeId: plan.operationRef, revision: custody.data().revision + 1, updatedAt: preparedAt });
  transaction.update(decisionRef, { decision: "MERGE_IN_PROGRESS", activeMergeId: plan.operationRef, decisionRevision: decision.data().decisionRevision + 1, decidedAt: preparedAt });
  transaction.update(manifestRef, { state: "CONFIRMING", operationId: plan.operationRef, confirmedAt: preparedAt, updatedAt: preparedAt });
}

async function commitGuard({ transaction, plan, operationRef: operationId, committedAt }) {
  const confirmationRef = refs.confirmations.doc(operationId); const confirmation = await transaction.get(confirmationRef);
  if (!confirmation.exists || confirmation.data().accountId !== plan.accountId) throw new PersonMergeError("INCOMPATIBLE_STATE");
  const manifestRef = refs.manifests.doc(confirmation.data().manifestId); const manifest = await transaction.get(manifestRef);
  if (!manifest.exists || manifest.data().operationId !== operationId) throw new PersonMergeError("INCOMPATIBLE_STATE");
  const value = manifest.data(); const custodyRef = refs.custodies.doc(value.candidatePersonId);
  const decisionRef = refs.decisions.doc(decisionId(plan.accountId, value.candidatePersonId));
  const [custody, decision] = await transaction.getAll(custodyRef, decisionRef);
  if (!custody.exists || custody.data().state !== "MERGING" || custody.data().activeMergeId !== operationId
    || !decision.exists || decision.data().decision !== "MERGE_IN_PROGRESS" || decision.data().activeMergeId !== operationId) throw new PersonMergeError("INCOMPATIBLE_STATE");
  const primarySnapshot = await transaction.get(refs.people.doc(plan.primaryPersonId));
  if (!primarySnapshot.exists || typeof primarySnapshot.data()?.nombre !== "string" || typeof primarySnapshot.data()?.apellido !== "string") {
    throw new PersonMergeError("INCOMPATIBLE_STATE");
  }
  const primaryPresentation = { firstName: primarySnapshot.data().nombre, lastName: primarySnapshot.data().apellido };
  const activeMemberships = [];
  for (const personId of plan.personIds) {
    const snapshot = await transaction.get(db.collection("memberships").where("personId", "==", personId));
    activeMemberships.push(...snapshot.docs.filter((document) => document.data()?.estado === "activa"));
  }
  const entryRefs = activeMemberships.map((document) => {
    const membership = document.data();
    return db.collection("activeRosterSearchEntries").doc(searchProjectionEntryId(membership.groupId, membership.seasonId, document.id));
  });
  const entrySnapshots = entryRefs.length ? await transaction.getAll(...entryRefs) : [];
  const rosterEntries = entrySnapshots.filter((snapshot) => snapshot.exists);
  const purgeAfter = Timestamp.fromMillis(committedAt.toMillis() + COORDINATION_RETENTION_MS);
  transaction.update(custodyRef, { state: "MERGED", linkedAccountId: plan.accountId, mergedAt: committedAt, activeMergeId: FieldValue.delete(), revision: custody.data().revision + 1, updatedAt: committedAt });
  transaction.update(decisionRef, { decision: "MERGED", activeMergeId: FieldValue.delete(), decisionRevision: decision.data().decisionRevision + 1, decidedAt: committedAt });
  transaction.delete(refs.candidates.doc(value.candidatePersonId));
  transaction.update(confirmationRef, { state: "COMMITTED", committedAt, purgeAfter });
  transaction.update(manifestRef, { state: "CONFIRMED", entries: FieldValue.delete(), sourceRecords: FieldValue.delete(), previewPurgeAfter: committedAt, updatedAt: committedAt });
  const sortName = normalizeSearchText(`${primaryPresentation.firstName} ${primaryPresentation.lastName}`).trim();
  const prefixes = searchPrefixes(primaryPresentation.firstName, primaryPresentation.lastName);
  for (const entry of rosterEntries) transaction.update(entry.ref, {
    firstName: primaryPresentation.firstName, lastName: primaryPresentation.lastName,
    searchPrefixes: prefixes, sortName, updatedAt: committedAt,
  });
  transaction.create(refs.evidence.doc(operationId), { mergeId: operationId, accountId: plan.accountId, personIds: plan.personIds,
    previousPrimaryPersonId: value.previousPrimaryPersonId, selectedPrimaryPersonId: plan.primaryPersonId,
    membershipOutcomes: plan.effects.filter((effect) => effect.kind === "MEMBERSHIP").map((effect) => ({ finalizedMembershipId: effect.targetId, retainedMembershipId: effect.survivingMembershipId })),
    admissionOutcomes: plan.effects.filter((effect) => effect.kind === "ADMISSION").map((effect) => ({ admissionId: effect.targetId, outcome: "IDENTITY_CONSOLIDATED" })),
    capabilityOutcomes: plan.effects.filter((effect) => effect.kind === "CAPABILITY").map((effect) => ({ capabilityGrantId: effect.targetId, outcome: "PROFILE_MERGE_SELF_CONFLICT" })),
    manifestDigest: value.consequenceDigest, identityRevisionBefore: value.identityRevision, actorAccountId: plan.accountId,
    reason: "PROFILE_MERGE", confirmedAt: value.confirmedAt, completedAt: committedAt, schemaVersion: 1 });
}

const injectedFailures = new Set();
async function localFailureHook(point, { operationRef: operationId }) {
  const requestedPoint = process.env.IUX11C3_TEST_FAILURE_POINT;
  const key = `${operationId}:${point}`;
  if (isEmulator() && requestedPoint === point && !injectedFailures.has(key)) {
    injectedFailures.add(key);
    throw new Error(`synthetic IUX-11C3 interruption at ${point}`);
  }
}

const coordinator = createFirestorePersonMergeCoordinator({ db, effectWriters, prepareGuard, commitGuard, failureHook: localFailureHook });
const activationPolicy = createIdentityMergeActivationPolicy({ db });

async function confirm({ actorUserId, input }) {
  const reference = decode(input.mergeRef, "MERGE", actorUserId);
  const snapshot = await refs.manifests.doc(reference.manifestId).get();
  if (!snapshot.exists || snapshot.data().accountId !== actorUserId) throw new PersonMergeError("NOT_FOUND");
  const manifest = snapshot.data();
  if (!["PREPARED", "CONFIRMING", "CONFIRMED"].includes(manifest.state) || manifest.manifestRevision !== input.manifestRevision || manifest.consequenceDigest !== input.expectedConsequenceDigest) throw new PersonMergeError("MANIFEST_STALE");
  const primaryPersonId = resourceId(input.primaryPersonRef, "PERSON");
  if (!manifest.personIds.includes(primaryPersonId)) throw new PersonMergeError("MANIFEST_STALE");
  const operationId = digest(["iux11c3-confirm", actorUserId, input.idempotencyKey]);
  const canonicalChoices = (items, retainedKey) => [...items].map((item) => ({ conflictRef: item.conflictRef,
    ...(item[retainedKey] ? { [retainedKey]: item[retainedKey] } : {}) })).sort((a, b) => stable(a).localeCompare(stable(b)));
  const requestHash = digest({ operationId, manifestId: reference.manifestId, digest: manifest.consequenceDigest, primaryPersonId,
    membershipChoices: canonicalChoices(input.membershipChoices, "retainedMembershipRef"),
    admissionChoices: canonicalChoices(input.admissionChoices, "retainedAdmissionRef") });
  const existing = await refs.confirmations.doc(operationId).get();
  if (existing.exists) {
    if (existing.data().requestHash !== requestHash) throw new PersonMergeError("IDEMPOTENCY_CONFLICT");
    const recovered = await coordinator.execute({ operationRef: operationId });
    if (recovered.status === "COMMITTED") await purgeGeneration(reference.manifestId, manifest.consequenceDigest);
    return Object.freeze({ operationRef: operationRef(actorUserId, operationId), status: recovered.status,
      primaryPersonRef: resourceRef("PERSON", recovered.primaryPersonId), recovered: true });
  }
  const admission = await activationPolicy.newMergeAdmission({ accountId: actorUserId });
  if (admission.decision !== "ALLOW") throw new PersonMergeError("FEATURE_DISABLED");
  if (manifest.state !== "PREPARED") throw new PersonMergeError("MANIFEST_STALE");
  const generation = generationRef(reference.manifestId, manifest.consequenceDigest);
  const [generationSnapshot, sourceRecords, conflicts] = await Promise.all([
    generation.get(), readAll(generation.collection("sources")), readAll(generation.collection("conflicts")),
  ]);
  if (!generationSnapshot.exists || generationSnapshot.data().coverage !== "READY"
    || generationSnapshot.data().sourceRecordCount !== sourceRecords.length
    || generationSnapshot.data().conflictCount !== conflicts.length) throw new PersonMergeError("MANIFEST_STALE");
  const membershipConflicts = conflicts.filter((conflict) => conflict.type === "MEMBERSHIP");
  const admissionConflicts = conflicts.filter((conflict) => conflict.type === "ADMISSION");
  const membershipChoices = exactChoiceMap(input.membershipChoices, membershipConflicts, "retainedMembershipRef");
  const admissionChoices = exactChoiceMap(input.admissionChoices, admissionConflicts, "retainedAdmissionRef");
  for (const conflict of membershipConflicts) if (!conflict.membershipIds.includes(membershipChoices.get(conflict.conflictId))) throw new PersonMergeError("MANIFEST_STALE");
  for (const conflict of admissionConflicts) {
    const retained = admissionChoices.get(conflict.conflictId);
    if (conflict.activeMembershipExists ? retained !== null : !conflict.admissions.some((item) => item.id === retained)) throw new PersonMergeError("MANIFEST_STALE");
  }
  if (manifest.expiresAt.toMillis() <= Date.now()) throw new PersonMergeError("PREVIEW_EXPIRED");
  const accreditation = await verifiedEmail(actorUserId);
  const [identity, credential, candidate, custody, decision, candidateAssignment] = await Promise.all([
    refs.identities.doc(actorUserId).get(), refs.credentials.doc(actorUserId).get(), refs.candidates.doc(manifest.candidatePersonId).get(),
    refs.custodies.doc(manifest.candidatePersonId).get(), refs.decisions.doc(decisionId(actorUserId, manifest.candidatePersonId)).get(), refs.assignments.doc(manifest.candidatePersonId).get(),
  ]);
  if (!identity.exists || identity.data().identityRevision !== manifest.identityRevision || identity.data().state === "MERGING") throw new PersonMergeError("MERGE_IN_PROGRESS");
  if (!credential.exists || credential.data().emailRevision !== manifest.accountEmailRevision || credential.data().fingerprint !== digestWithBEmail(accreditation.email)
    || !candidate.exists || candidate.data().emailLookup !== emailLookup(accreditation.email) || candidate.data().emailRevision !== manifest.candidateEmailRevision
    || !custody.exists || custody.data().state !== "UNLINKED" || custody.data().revision !== manifest.custodyRevision
    || !decision.exists || decision.data().decision !== "RECOGNIZED_PENDING_MERGE" || decision.data().decisionRevision !== manifest.decisionRevision) throw new PersonMergeError("MANIFEST_STALE");
  if (candidateAssignment.exists && candidateAssignment.data().accountId !== actorUserId) throw new PersonMergeError("ALREADY_CLAIMED");
  const currentRecords = await currentSourceRecords(sourceRecords, actorUserId, manifest.personIds);
  if (stable(currentRecords) !== stable(sourceRecords)) throw new PersonMergeError("MANIFEST_STALE");
  const losingMembershipIds = new Set(); const effects = [];
  for (const conflict of membershipConflicts) {
    const retained = membershipChoices.get(conflict.conflictId);
    const retainedRecord = sourceRecords.find((record) => record.kind === "MEMBERSHIP" && record.id === retained);
    for (const losing of conflict.membershipIds.filter((id) => id !== retained)) {
      const record = sourceRecords.find((item) => item.kind === "MEMBERSHIP" && item.id === losing); losingMembershipIds.add(losing);
      effects.push({ effectId: digest(["membership-effect", reference.manifestId, losing]), kind: "MEMBERSHIP", targetId: losing,
        personId: record.personId, groupId: record.groupId, seasonId: record.seasonId, survivingMembershipId: retainedRecord.id });
    }
  }
  for (const conflict of admissionConflicts) {
    const retained = admissionChoices.get(conflict.conflictId);
    for (const item of conflict.admissions.filter((admission) => admission.id !== retained)) {
      const record = sourceRecords.find((candidateRecord) => candidateRecord.id === item.id && candidateRecord.kind === item.type);
      effects.push({ effectId: digest(["admission-effect", reference.manifestId, item.id]), kind: "ADMISSION", targetId: item.id,
        admissionType: item.type, personId: record.personId, groupId: record.groupId,
        resolution: "TERMINATE_REDUNDANT", conflictRef: conflict.conflictId });
    }
  }
  for (const record of sourceRecords.filter((item) => item.kind === "CAPABILITY" && item.effectiveState === "ACTIVE"
    && !losingMembershipIds.has(item.membershipId) && !manifest.previousAssignedPersonIds.includes(item.personId))) {
    effects.push({ effectId: digest(["capability-effect", reference.manifestId, record.id]), kind: "CAPABILITY", targetId: record.id,
      accountId: actorUserId, groupId: record.groupId, capabilityId: record.capabilityId });
  }
  const plan = { operationRef: operationId, accountId: actorUserId, expectedIdentityRevision: manifest.identityRevision,
    primaryPersonId, personIds: manifest.personIds, effects, resourceTypes: ["MEMBERSHIP", "ADMISSION", "CAPABILITY", "ECONOMY"] };
  await coordinator.prepare(plan, { guardContext: { operationId, manifestId: reference.manifestId, candidatePersonId: manifest.candidatePersonId,
    consequenceDigest: manifest.consequenceDigest, custodyRevision: manifest.custodyRevision, decisionRevision: manifest.decisionRevision, requestHash } });
  const result = await coordinator.execute({ operationRef: operationId });
  if (result.status === "COMMITTED") await purgeGeneration(reference.manifestId, manifest.consequenceDigest);
  return Object.freeze({ operationRef: operationRef(actorUserId, operationId), status: result.status,
    primaryPersonRef: resourceRef("PERSON", result.primaryPersonId), recovered: false });
}

async function result({ actorUserId, input }) {
  const reference = decode(input.operationRef, "OPERATION", actorUserId);
  const confirmation = await refs.confirmations.doc(reference.operationId).get();
  if (!confirmation.exists || confirmation.data().accountId !== actorUserId) throw new PersonMergeError("NOT_FOUND");
  const outcome = await coordinator.execute({ operationRef: reference.operationId });
  return Object.freeze({ operationRef: input.operationRef, status: outcome.status,
    ...(outcome.primaryPersonId ? { primaryPersonRef: resourceRef("PERSON", outcome.primaryPersonId) } : {}), recovered: true });
}

async function recover({ actorUserId, input }) {
  const candidate = decodeCandidateReference({ actorUserId, candidateRef: input.candidateRef });
  const [decision, custody] = await Promise.all([
    refs.decisions.doc(decisionId(actorUserId, candidate.personId)).get(),
    refs.custodies.doc(candidate.personId).get(),
  ]);
  const operationId = decision.data()?.activeMergeId;
  if (!decision.exists || decision.data().accountId !== actorUserId || decision.data().personId !== candidate.personId
    || decision.data().decision !== "MERGE_IN_PROGRESS" || !validId(operationId)
    || !custody.exists || custody.data().state !== "MERGING" || custody.data().activeMergeId !== operationId) {
    throw new PersonMergeError("NOT_FOUND");
  }
  const confirmation = await refs.confirmations.doc(operationId).get();
  if (!confirmation.exists || confirmation.data().accountId !== actorUserId) throw new PersonMergeError("NOT_FOUND");
  const outcome = await coordinator.execute({ operationRef: operationId });
  return Object.freeze({ operationRef: operationRef(actorUserId, operationId), status: outcome.status,
    ...(outcome.primaryPersonId ? { primaryPersonRef: resourceRef("PERSON", outcome.primaryPersonId) } : {}), recovered: true });
}

module.exports = { PersonMergeError, PREVIEW_MS, confirm, operationalCoordinator: coordinator, prepare, preview, recover, result };
