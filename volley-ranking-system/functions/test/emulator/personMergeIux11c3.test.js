"use strict";

const assert = require("node:assert/strict");
const { createHash } = require("node:crypto");
const test = require("node:test");
const { assertSafeFirebaseTestEnvironment } = require("../guards/firebaseTestGuard");
const { SYNTHETIC_DATA } = require("../fixtures/syntheticData");
const { emailLookup } = require("../../src/administrativePersonLinks/infrastructure/administrativePersonLinkCandidateProjection");
const { decisionId, detail, list, reject } = require("../../src/administrativePersonLinks/infrastructure/administrativePersonLinkModule");
const merge = require("../../src/accountIdentities/infrastructure/personMergeModule");
const { activeMembershipGuardId, membershipValidityPeriodId } = require("../../src/memberships/application/membershipHashing");
const { activeRosterSummaryId, activeRosterContributionId } = require("../../src/memberships/infrastructure/firestoreActiveRosterCounter");
const { searchProjectionEntryId } = require("../../src/memberships/infrastructure/firestoreActiveRosterSearchProjection");
const { pendingGroupJoinRequestGuardId } = require("../../src/groupJoinRequests/application/groupJoinRequestHashing");
const { createIdentitySubjectAuthorization } = require("../../src/accountIdentities/application/identitySubjectAuthorization");
const { createFirestoreIdentityResourceProjector } = require("../../src/accountIdentities/infrastructure/firestoreIdentityResourceProjector");
const { createIdentityResourceShadowReader } = require("../../src/accountIdentities/application/identityResourceShadowReader");
const { createFirestoreAccountIdentityStore } = require("../../src/accountIdentities/infrastructure/firestoreAccountIdentityStore");
const { createFirestoreSelfPersonReader } = require("../../src/infrastructure/firestoreSelfPersonReader");
const { createFirestorePersonRepository } = require("../../src/persons/infrastructure/firestorePersonRepository");
const { createFirestoreUserPersonLinkRepository } = require("../../src/users/infrastructure/firestoreUserPersonLinkRepository");
const { createFirestoreMembershipRepository } = require("../../src/memberships/infrastructure/firestoreMembershipRepository");
const { createFirestoreProfileMergeMembershipWriter } = require("../../src/memberships/infrastructure/firestoreProfileMergeMembershipWriter");
const membershipService = require("../../src/memberships/infrastructure/membershipModule");
const { createFirestorePaymentStore } = require("../../src/payments/infrastructure/firestorePaymentStore");

async function signUp(host) {
  const response = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=iux11c3`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "iux11c3-rules@example.invalid", password: "Iux11c3-password!", returnSecureToken: true }),
  });
  const body = await response.json(); assert.equal(response.status, 200, JSON.stringify(body)); return body.idToken;
}

test("IUX-11C3 prepara, revalida y confirma fusión completa en demo dedicado", async (t) => {
  const { projectId } = assertSafeFirebaseTestEnvironment(process.env);
  assert.ok(["demo-sportexa-iux11c3", "demo-sportexa-iux11c4a", SYNTHETIC_DATA.projectId].includes(projectId));
  if (process.env.IUX_11C3_FOCAL === "1") assert.equal(projectId, "demo-sportexa-iux11c3");
  if (process.env.IUX_11C4A_FOCAL === "1") assert.equal(projectId, "demo-sportexa-iux11c4a");
  const admin = require("firebase-admin"); const db = admin.firestore(); const T = admin.firestore.Timestamp;
  const at = T.fromMillis(Date.now() - 60 * 60 * 1000);
  const accountId = "iux11c3-account"; const foreignAccount = "iux11c3-foreign";
  const p1 = "iux11c3-person-a"; const p2 = "iux11c3-person-b"; const p3 = "iux11c3-person-c"; const p4 = "iux11c3-person-d"; const p5 = "iux11c3-person-e";
  const email = "iux11c3@example.invalid"; const groupId = "iux11c3-group"; const seasonId = "iux11c3-season";
  const m1 = "iux11c3-membership-a"; const m2 = "iux11c3-membership-b"; const invitationId = "iux11c3-invitation";
  const compatibleRequestId = "iux11c3-compatible-request"; const compatibleGroup = "iux11c3-compatible-group";
  const redundantRequestId = "iux11c3-redundant-request"; const redundantGroup = "iux11c3-redundant-group";
  const redundantSeason = "iux11c3-redundant-season";
  const archivedGroup = "iux11c3-archived-group"; const closedSeason = "iux11c3-closed-season";
  const grantId = "iux11c3-grant";
  const selfGroup = "iux11c3-self-group"; const selfSeason = "iux11c3-self-season";
  const selfMembership = "iux11c3-self-membership"; const selfGrant = "iux11c3-self-grant";
  const person = (name) => ({ nombre: name, apellido: "Sintética", emailContacto: email, createdAt: at });
  const assignment = (personId, source = "SELF_BOOTSTRAP") => ({ personId, accountId, state: "ACTIVE", source, assignedAt: at, schemaVersion: 1 });

  await admin.auth().createUser({ uid: accountId, email, emailVerified: true, password: "Iux11c3-demo!" });
  await admin.auth().createUser({ uid: foreignAccount, email: "foreign-iux11c3@example.invalid", emailVerified: true, password: "Iux11c3-demo!" });
  const p1Period = membershipValidityPeriodId(m1, 1);
  const p1Anchor = createHash("sha256").update(["membership-period", m1, p1Period].join("\u0000")).digest("hex");
  const selfAnchor = createHash("sha256").update(["legacy-membership-activation", selfMembership, String(at.toMillis())].join("\u0000")).digest("hex");
  const preservedPayment = { groupId, membershipId: m1, personId: p1, seasonId, conceptId: "iux11c3-concept",
    conceptSnapshot: { version: 1, name: "Cuota C3", kind: "MONTHLY", currency: "ARS", defaultAmountMinor: 4800 },
    amountMinor: 4800, dueDate: "2026-12-20", estado: "PENDING", generationIntentId: "iux11c3-generation",
    payloadHash: "c".repeat(64), periodKey: "2026-12", createdAt: at, schemaVersion: 1 };
  const historyMemberships = Array.from({ length: 21 }, (_, index) => `iux11c3-history-${String(index).padStart(2, "0")}`);
  await Promise.all([
    db.doc(`users/${accountId}`).set({ nombre: "Cuenta C3", email, photoURL: "", personaId: p1, createdAt: at }),
    db.doc(`iux11MergeRolloutAccounts/${accountId}`).set({ accountId, enabled: true, environment: projectId, revision: 1, schemaVersion: 1 }),
    db.doc(`personas/${p1}`).set(person("Ana")), db.doc(`personas/${p2}`).set(person("Bea")), db.doc(`personas/${p3}`).set(person("Carla")), db.doc(`personas/${p4}`).set(person("Dora")), db.doc(`personas/${p5}`).set(person("Elena")),
    db.doc(`accountIdentities/${accountId}`).set({ accountId, primaryPersonId: p1, state: "MIRRORED_SINGLE", identityRevision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 }),
    db.doc(`personIdentityAssignments/${p1}`).set(assignment(p1)),
    db.doc(`groups/${groupId}`).set({ nombre: "Club C3", deporte: "voleibol", ownerId: "owner", estado: "activo", createdAt: at, ownershipRevision: 1, schemaVersion: 3 }),
    db.doc(`groups/${compatibleGroup}`).set({ nombre: "Club compatible", ownerId: "owner", estado: "activo", ownershipRevision: 1 }),
    db.doc(`groups/${redundantGroup}`).set({ nombre: "Club redundante", ownerId: "owner", estado: "activo", ownershipRevision: 1 }),
    db.doc(`groups/${archivedGroup}`).set({ nombre: "Club archivado", ownerId: "owner", estado: "archivado", ownershipRevision: 1, archivedAt: at, schemaVersion: 2 }),
    db.doc(`groups/${selfGroup}`).set({ nombre: "Club self", ownerId: "owner", estado: "activo", ownershipRevision: 1 }),
    db.doc(`seasons/${seasonId}`).set({ nombre: "Temporada C3", groupId, fechaInicio: "2026-01-01", estado: "abierta", createdAt: at, schemaVersion: 1 }),
    db.doc(`openSeasonGuards/${groupId}`).set({ seasonId, idempotencyKeyHash: "d".repeat(64), requestHash: "e".repeat(64), createdAt: at, guardVersion: 1 }),
    db.doc(`seasons/${redundantSeason}`).set({ nombre: "Temporada redundante", groupId: redundantGroup, estado: "abierta" }),
    db.doc(`seasons/${closedSeason}`).set({ nombre: "Temporada cerrada", groupId: archivedGroup, estado: "cerrada", closedAt: at, schemaVersion: 1 }),
    db.doc(`seasons/${selfSeason}`).set({ nombre: "Temporada self", groupId: selfGroup, estado: "abierta", schemaVersion: 1 }),
    db.doc(`memberships/${m1}`).set({ personId: p1, groupId, seasonId, estado: "activa", fechaIngreso: at, createdAt: at, latestPeriodId: p1Period, periodCount: 1, schemaVersion: 3 }),
    db.doc(`memberships/${m1}/validityPeriods/${p1Period}`).set({ ordinal: 1, estado: "abierto", startedAt: at, periodSchemaVersion: 1 }),
    db.doc(`activeMembershipGuards/${activeMembershipGuardId(groupId, p1)}`).set({ membershipId: m1, personId: p1, groupId, seasonId, activationOrdinal: 1, activatedAt: at, activationIdempotencyHash: "a".repeat(64), activationRequestHash: "b".repeat(64), guardVersion: 2 }),
    db.doc(`memberships/${m2}`).set({ personId: p2, groupId, seasonId, estado: "activa", fechaIngreso: at, createdAt: at, schemaVersion: 1 }),
    db.doc("memberships/iux11c3-membership-compatible").set({ personId: p1, groupId: redundantGroup, seasonId: redundantSeason, estado: "activa", fechaIngreso: at, createdAt: at, schemaVersion: 1 }),
    db.doc("memberships/iux11c3-membership-archived-history").set({ personId: p3, groupId: archivedGroup, seasonId: closedSeason,
      estado: "finalizada", fechaIngreso: at, createdAt: at, finalizedAt: at, schemaVersion: 1 }),
    db.doc(`memberships/${selfMembership}`).set({ personId: p2, groupId: selfGroup, seasonId: selfSeason,
      estado: "activa", fechaIngreso: at, createdAt: at, schemaVersion: 1 }),
    db.doc(`activeRosterSummaries/${activeRosterSummaryId(groupId, seasonId)}`).set({ groupId, seasonId, status: "READY", activeMembershipCount: 2, generation: 1, updatedAt: at, schemaVersion: 1 }),
    db.doc(`activeRosterContributions/${activeRosterContributionId(groupId, seasonId, m1)}`).set({ groupId, seasonId, membershipId: m1, personId: p1, activationOrdinal: 1, generation: 1, updatedAt: at, schemaVersion: 1 }),
    db.doc(`activeRosterSearchEntries/${searchProjectionEntryId(groupId, seasonId, m1)}`).set({ marker: "losing" }),
    db.doc("payments/iux11c3-payment").set(preservedPayment),
    db.doc(`groupInvitations/${invitationId}`).set({ personId: p2, groupId, seasonId, invitedBy: "owner", status: "pending", createdAt: at, schemaVersion: 1 }),
    db.doc(`pendingGroupJoinRequestGuards/${pendingGroupJoinRequestGuardId(groupId, p2)}`).set({ resourceId: invitationId, personId: p2, groupId, kind: "GROUP_INVITATION", createdAt: at, guardVersion: 2 }),
    db.doc(`groupJoinRequests/${compatibleRequestId}`).set({ personId: p2, groupId: compatibleGroup, estado: "pendiente", createdAt: at, schemaVersion: 1 }),
    db.doc(`pendingGroupJoinRequestGuards/${pendingGroupJoinRequestGuardId(compatibleGroup, p2)}`).set({ requestId: compatibleRequestId, personId: p2, groupId: compatibleGroup, createdAt: at, guardVersion: 1 }),
    db.doc(`groupJoinRequests/${redundantRequestId}`).set({ personId: p2, groupId: redundantGroup, estado: "pendiente", createdAt: at, schemaVersion: 1 }),
    db.doc(`pendingGroupJoinRequestGuards/${pendingGroupJoinRequestGuardId(redundantGroup, p2)}`).set({ requestId: redundantRequestId, personId: p2, groupId: redundantGroup, createdAt: at, guardVersion: 1 }),
    db.doc(`groupCapabilityGrants/${grantId}`).set({ grantId, capabilityId: "GROUP_TREASURY", groupId, membershipId: m1, validityAnchor: p1Anchor, personId: p1, accountId, ownerIdAtGrant: "owner", ownershipRevisionAtGrant: 1, state: "ACTIVE", grantedAt: at, grantedByAccountId: "owner", schemaVersion: 1 }),
    db.doc("groupCapabilityGrantSlots/iux11c3-slot").set({ slotId: "iux11c3-slot", groupId, capabilityId: "GROUP_TREASURY", accountId, currentGrantId: grantId, membershipId: m1, validityAnchor: p1Anchor, ownershipRevision: 1, updatedAt: at, schemaVersion: 1 }),
    db.doc(`groupCapabilityGrants/${selfGrant}`).set({ grantId: selfGrant, capabilityId: "GROUP_DIRECT_PAYMENT_RECORD",
      groupId: selfGroup, membershipId: selfMembership, validityAnchor: selfAnchor, personId: p2, accountId,
      ownerIdAtGrant: "owner", ownershipRevisionAtGrant: 1, state: "ACTIVE", grantedAt: at, grantedByAccountId: "owner", schemaVersion: 1 }),
    db.doc("groupCapabilityGrantSlots/iux11c3-self-slot").set({ slotId: "iux11c3-self-slot", groupId: selfGroup,
      capabilityId: "GROUP_DIRECT_PAYMENT_RECORD", accountId, currentGrantId: selfGrant, membershipId: selfMembership,
      validityAnchor: selfAnchor, ownershipRevision: 1, updatedAt: at, schemaVersion: 1 }),
    ...historyMemberships.map((membershipId) => db.doc(`memberships/${membershipId}`).set({ personId: p1,
      groupId: compatibleGroup, seasonId: `history-${membershipId}`, estado: "finalizada", fechaIngreso: at, createdAt: at, schemaVersion: 1 })),
  ]);

  async function registerCandidate(personId, revision) {
    const originGroupId = personId === p3 ? archivedGroup : groupId;
    await Promise.all([
      db.doc(`administrativePersonCustodies/${personId}`).set({ personId, state: "UNLINKED", originGroupId, emailRevision: revision, revision: 1, updatedAt: at, schemaVersion: 2 }),
      db.doc(`administrativePersonLinkCandidates/${personId}`).set({ personId, emailLookup: emailLookup(email), emailRevision: revision, firstName: (await db.doc(`personas/${personId}`).get()).data().nombre, lastName: "Sintética", originGroupId, custodyRevision: 1, updatedAt: at, schemaVersion: 1 }),
      db.doc(`administrativePersonLinkDecisions/${decisionId(accountId, personId)}`).set({ accountId, personId, decision: "RECOGNIZED_PENDING_MERGE", observedEmailRevision: revision, observedAccountEmailRevision: 1, decisionRevision: 1, decidedAt: at, schemaVersion: 1 }),
    ]);
    const page = await list({ actorUserId: accountId, input: { bucket: "PENDING_MERGE", pageSize: 10 } });
    const expectedName = (await db.doc(`personas/${personId}`).get()).data().nombre;
    return page.items.find((item) => item.firstName === expectedName);
  }
  const candidate = await registerCandidate(p2, 1); assert.ok(candidate);

  await db.doc(`iux11MergeRolloutAccounts/${accountId}`).delete();
  await assert.rejects(() => merge.prepare({ actorUserId: accountId, input: { candidateRef: candidate.candidateRef, expectedEmailRevision: 1, idempotencyKey: "prepare-iux11c3-outside-cohort" } }),
    (error) => error.reason === "FEATURE_DISABLED");
  assert.equal((await db.collection("personMergeManifests").get()).empty, true);
  await db.doc(`iux11MergeRolloutAccounts/${accountId}`).set({ accountId, enabled: true, environment: projectId, revision: 1, schemaVersion: 1 });
  const prepared = await merge.prepare({ actorUserId: accountId, input: { candidateRef: candidate.candidateRef, expectedEmailRevision: 1, idempotencyKey: "prepare-iux11c3-0001" } });
  assert.equal(prepared.coverage, "READY"); assert.equal(prepared.sectionCounts.PERSONS, 2);
  const firstPersonPage = await merge.preview({ actorUserId: accountId, input: { mergeRef: prepared.mergeRef, section: "PERSONS", pageSize: 1 } });
  assert.equal(firstPersonPage.items.length, 1); assert.ok(firstPersonPage.nextCursor);
  const secondPersonPage = await merge.preview({ actorUserId: accountId, input: { mergeRef: prepared.mergeRef, section: "PERSONS", pageSize: 1, cursor: firstPersonPage.nextCursor } });
  assert.equal(secondPersonPage.items.length, 1); assert.equal(secondPersonPage.nextCursor, undefined);
  const personPage = await merge.preview({ actorUserId: accountId, input: { mergeRef: prepared.mergeRef, section: "PERSONS", pageSize: 20 } });
  const membershipPages = []; let membershipCursor;
  do {
    const page = await merge.preview({ actorUserId: accountId, input: { mergeRef: prepared.mergeRef, section: "MEMBERSHIPS", pageSize: 20, ...(membershipCursor ? { cursor: membershipCursor } : {}) } });
    membershipPages.push(...page.items); membershipCursor = page.nextCursor;
  } while (membershipCursor);
  const admissionPage = await merge.preview({ actorUserId: accountId, input: { mergeRef: prepared.mergeRef, section: "ADMISSIONS", pageSize: 20 } });
  const capabilityPage = await merge.preview({ actorUserId: accountId, input: { mergeRef: prepared.mergeRef, section: "CAPABILITIES", pageSize: 20 } });
  assert.equal(membershipPages.length, prepared.sectionCounts.MEMBERSHIPS); assert.ok(membershipPages.length > 21);
  const conflictMemberships = membershipPages.filter((item) => item.classification === "CONFLICT");
  assert.equal(conflictMemberships.length, 2); assert.equal(admissionPage.items.find((item) => item.admissionType === "INVITATION").outcome, "WILL_END");
  assert.equal(admissionPage.items.find((item) => item.groupName === "Club compatible").outcome, "RETAINED");
  assert.equal(admissionPage.items.find((item) => item.groupName === "Club redundante").outcome, "WILL_END");
  assert.equal(capabilityPage.items.find((item) => item.capabilityId === "GROUP_TREASURY").outcome, "DEPENDS_ON_MEMBERSHIP_CHOICE");
  assert.equal(capabilityPage.items.find((item) => item.capabilityId === "GROUP_DIRECT_PAYMENT_RECORD").outcome, "REVOKE_SELF_CONFLICT");
  await assert.rejects(() => merge.preview({ actorUserId: foreignAccount, input: { mergeRef: prepared.mergeRef, section: "PERSONS", pageSize: 20 } }), /NOT_FOUND/);
  const firstManifestRef = (await db.collection("personMergeManifests").get()).docs[0].ref;
  const originalExpiry = (await firstManifestRef.get()).data().expiresAt;
  await firstManifestRef.update({ expiresAt: T.fromMillis(Date.now() - 1) });
  await assert.rejects(() => merge.preview({ actorUserId: accountId, input: { mergeRef: prepared.mergeRef, section: "PERSONS", pageSize: 20 } }), /PREVIEW_EXPIRED/);
  await firstManifestRef.update({ expiresAt: originalExpiry });

  await db.doc(`memberships/${m2}`).update({ estado: "finalizada" });
  const membershipConflictRef = conflictMemberships[0].conflictRef;
  const confirmInput = { mergeRef: prepared.mergeRef, manifestRevision: prepared.manifestRevision, expectedConsequenceDigest: prepared.consequenceDigest,
    primaryPersonRef: personPage.items.find((item) => item.isCurrentPrimary).personRef,
    membershipChoices: [{ conflictRef: membershipConflictRef, retainedMembershipRef: conflictMemberships.find((item) => item.membershipRef.endsWith ? item.membershipRef : false)?.membershipRef || conflictMemberships[1].membershipRef }],
    admissionChoices: admissionPage.items.filter((item) => item.outcome === "WILL_END").map((item) => ({ conflictRef: item.conflictRef })), idempotencyKey: "confirm-iux11c3-0001" };
  await assert.rejects(() => merge.confirm({ actorUserId: accountId, input: confirmInput }), /MANIFEST_STALE/);
  await db.doc(`memberships/${m2}`).update({ estado: "activa" });
  await db.doc(`groups/${groupId}`).update({ ownershipRevision: 2 });
  await assert.rejects(() => merge.confirm({ actorUserId: accountId, input: confirmInput }), /MANIFEST_STALE/);
  await db.doc(`groups/${groupId}`).update({ ownershipRevision: 1 });
  const currentPerson = personPage.items.find((personItem) => personItem.isCurrentPrimary);
  const candidatePerson = personPage.items.find((personItem) => personItem.isCandidate);
  confirmInput.primaryPersonRef = candidatePerson.personRef;
  confirmInput.membershipChoices[0].retainedMembershipRef = conflictMemberships.find((item) => item.personRef === currentPerson.personRef).membershipRef;
  await db.doc(`iux11MergeRolloutAccounts/${accountId}`).delete();
  await assert.rejects(() => merge.confirm({ actorUserId: accountId, input: confirmInput }), (error) => error.reason === "FEATURE_DISABLED");
  assert.equal((await firstManifestRef.get()).data().state, "PREPARED");
  await db.doc(`iux11MergeRolloutAccounts/${accountId}`).set({ accountId, enabled: true, environment: projectId, revision: 2, schemaVersion: 1 });
  process.env.IUX11C3_TEST_FAILURE_POINT = "AFTER_EFFECT";
  await assert.rejects(() => merge.confirm({ actorUserId: accountId, input: confirmInput }), /synthetic IUX-11C3 interruption/);
  delete process.env.IUX11C3_TEST_FAILURE_POINT;
  await db.doc(`iux11MergeRolloutAccounts/${accountId}`).delete();
  await assert.rejects(() => merge.confirm({ actorUserId: accountId, input: { ...confirmInput, primaryPersonRef: currentPerson.personRef } }),
    (error) => error.reason === "IDEMPOTENCY_CONFLICT", "recovery cannot expand or replace the confirmed choices");
  const ownReader = createFirestoreSelfPersonReader({
    personRepository: createFirestorePersonRepository({ db }),
    userRepository: createFirestoreUserPersonLinkRepository({ db }),
    accountIdentityStore: createFirestoreAccountIdentityStore({ db }),
  });
  assert.equal((await ownReader.getByUserId(accountId)).personId, p1, "MERGING keeps the previous public primary until commit");
  const pending = await list({ actorUserId: accountId, input: { bucket: "PENDING", pageSize: 10 } });
  assert.equal(pending.items.some((item) => item.firstName === "Bea"), false);
  const recovering = await list({ actorUserId: accountId, input: { bucket: "PENDING_MERGE", pageSize: 10 } });
  const recoveringCandidate = recovering.items.find((item) => item.firstName === "Bea");
  assert.equal(recoveringCandidate.decision, "MERGE_IN_PROGRESS");
  await assert.rejects(() => reject({ actorUserId: accountId, input: { candidateRef: recoveringCandidate.candidateRef,
    expectedEmailRevision: recoveringCandidate.emailRevision, idempotencyKey: "reject-in-progress-iux11c3-0001" } }),
  (error) => error.reason === "MERGE_IN_PROGRESS");
  const recoveringDetail = await detail({ actorUserId: accountId, input: { candidateRef: recoveringCandidate.candidateRef } });
  assert.equal(recoveringDetail.candidate.mergeInProgress, true);
  assert.equal(recoveringDetail.candidate.mergeAvailability, "RECOVERY_ONLY");
  const confirmed = await merge.recover({ actorUserId: accountId, input: { candidateRef: recoveringCandidate.candidateRef } });
  const repeated = await merge.confirm({ actorUserId: accountId, input: confirmInput });
  assert.equal(confirmed.status, "COMMITTED"); assert.equal(repeated.status, "COMMITTED"); assert.equal(repeated.recovered, true);
  assert.equal((await db.doc(`accountIdentities/${accountId}`).get()).data().primaryPersonId, p2);
  assert.equal((await ownReader.getByUserId(accountId)).personId, p2);
  assert.equal((await db.doc(`memberships/${m1}`).get()).data().estado, "activa"); assert.equal((await db.doc(`memberships/${m2}`).get()).data().estado, "finalizada");
  assert.equal((await db.doc(`activeRosterSummaries/${activeRosterSummaryId(groupId, seasonId)}`).get()).data().activeMembershipCount, 1);
  assert.equal((await db.doc(`groupInvitations/${invitationId}`).get()).data().status, "identity_consolidated");
  assert.equal((await db.doc(`groupJoinRequests/${compatibleRequestId}`).get()).data().estado, "pendiente");
  assert.equal((await db.doc(`groupJoinRequests/${redundantRequestId}`).get()).data().estado, "identity_consolidated");
  assert.equal((await db.doc(`groupCapabilityGrants/${grantId}`).get()).data().state, "ACTIVE");
  assert.equal((await db.doc(`groupCapabilityGrants/${selfGrant}`).get()).data().state, "REVOKED");
  assert.deepEqual((await db.doc("payments/iux11c3-payment").get()).data(), preservedPayment);
  assert.equal((await db.doc(`personIdentityAssignments/${p2}`).get()).data().state, "ACTIVE");
  const subjectAuthorization = createIdentitySubjectAuthorization({ db });
  assert.equal((await subjectAuthorization.assertPersonInIdentity({ accountId, personId: p1 })).allowed, true);
  assert.equal((await subjectAuthorization.assertPersonInIdentity({ accountId, personId: p2 })).allowed, true);
  assert.equal((await subjectAuthorization.assertPersonInIdentity({ accountId, personId: "iux11c3-unrelated-person" })).allowed, false);
  const currentContext = await membershipService.getMyCurrentGroupMembershipContext({ userId: accountId }, { groupId });
  assert.equal(currentContext.group.id, groupId, "plural READY keeps access through a non-primary Person");
  const ownObligations = await createFirestorePaymentStore({ db }).listMyObligations(accountId, { pageSize: 20 });
  assert.equal(ownObligations.items.some((item) => item.paymentId === "iux11c3-payment" && item.balanceMinor === 4800), true,
    "plural READY keeps historical economy after cohort removal");
  const identityRevision = (await db.doc(`accountIdentities/${accountId}`).get()).data().identityRevision;
  const projector = createFirestoreIdentityResourceProjector({ db }); const reader = createIdentityResourceShadowReader({ db });
  const projected = [
    { resourceType: "MEMBERSHIP", items: [{ resourceId: m1, personId: p1, sortKey: "membership-a" }, { resourceId: m2, personId: p2, sortKey: "membership-b" }] },
    { resourceType: "PAYMENT", items: [{ resourceId: "iux11c3-payment", personId: p1, sortKey: "payment-a" }] },
  ];
  for (const resource of projected) {
    const generationId = `iux11c3-${resource.resourceType.toLowerCase()}-generation`;
    await projector.begin({ accountId, resourceType: resource.resourceType, identityRevision, generationId, sourceCount: resource.items.length });
    await projector.writePage({ accountId, resourceType: resource.resourceType, identityRevision, generationId, offset: 0, items: resource.items });
    await projector.complete({ accountId, resourceType: resource.resourceType, identityRevision, generationId });
    const page = await reader.readPage({ accountId, resourceType: resource.resourceType, pageSize: 20 });
    assert.equal(page.status, "READY"); assert.equal(page.coverage, "COMPLETE"); assert.equal(page.items.length, resource.items.length);
  }
  assert.equal((await merge.result({ actorUserId: accountId, input: { operationRef: confirmed.operationRef } })).status, "COMMITTED");
  assert.equal((await db.collection("personMergeEvidence").get()).size, 1);
  const manifestAfter = (await db.collection("personMergeManifests").get()).docs[0].data(); assert.equal(manifestAfter.entries, undefined); assert.equal(manifestAfter.sourceRecords, undefined);
  assert.equal((await firstManifestRef.collection("generations").get()).empty, true);
  await db.doc(`iux11MergeRolloutAccounts/${accountId}`).set({ accountId, enabled: true, environment: projectId, revision: 3, schemaVersion: 1 });

  await t.test("descarte reconocido invalida el preview sin borrar ficha ni historia", async () => {
    const fourth = await registerCandidate(p4, 1); assert.ok(fourth);
    const fourthPreview = await merge.prepare({ actorUserId: accountId, input: { candidateRef: fourth.candidateRef, expectedEmailRevision: 1, idempotencyKey: "prepare-iux11c3-reject-0001" } });
    const peopleBeforeReject = await merge.preview({ actorUserId: accountId, input: { mergeRef: fourthPreview.mergeRef, section: "PERSONS", pageSize: 20 } });
    const outcome = await reject({ actorUserId: accountId, input: { candidateRef: fourth.candidateRef, expectedEmailRevision: 1, idempotencyKey: "reject-recognized-iux11c3-0001" } });
    assert.equal(outcome.outcome, "REJECTED");
    assert.equal((await db.doc(`personas/${p4}`).get()).exists, true);
    assert.equal((await db.doc(`administrativePersonCustodies/${p4}`).get()).data().state, "UNLINKED");
    const rejectedManifest = (await db.collection("personMergeManifests").where("candidatePersonId", "==", p4).get()).docs[0];
    assert.equal(rejectedManifest.data().state, "INVALIDATED");
    await assert.rejects(() => merge.preview({ actorUserId: accountId, input: { mergeRef: fourthPreview.mergeRef, section: "PERSONS", pageSize: 20 } }), /MANIFEST_STALE/);
    await assert.rejects(() => merge.confirm({ actorUserId: accountId, input: { mergeRef: fourthPreview.mergeRef, manifestRevision: fourthPreview.manifestRevision,
      expectedConsequenceDigest: fourthPreview.consequenceDigest, primaryPersonRef: peopleBeforeReject.items[0].personRef,
      membershipChoices: [], admissionChoices: [], idempotencyKey: "confirm-invalidated-iux11c3-0001" } }), /MANIFEST_STALE/);
    const rejectedPage = await list({ actorUserId: accountId, input: { bucket: "REJECTED", pageSize: 10 } });
    assert.equal(rejectedPage.items.some((item) => item.firstName === "Dora"), true);
  });

  await t.test("fusión sucesiva incorpora tercera ficha y permite cambiar principal", async () => {
    const third = await registerCandidate(p3, 1); assert.ok(third);
    const next = await merge.prepare({ actorUserId: accountId, input: { candidateRef: third.candidateRef, expectedEmailRevision: 1, idempotencyKey: "prepare-iux11c3-0002" } });
    const nextPeople = await merge.preview({ actorUserId: accountId, input: { mergeRef: next.mergeRef, section: "PERSONS", pageSize: 20 } });
    const nextMemberships = []; let nextMembershipCursor;
    do {
      const page = await merge.preview({ actorUserId: accountId, input: { mergeRef: next.mergeRef, section: "MEMBERSHIPS", pageSize: 20,
        ...(nextMembershipCursor ? { cursor: nextMembershipCursor } : {}) } });
      nextMemberships.push(...page.items); nextMembershipCursor = page.nextCursor;
    } while (nextMembershipCursor);
    assert.ok(nextMemberships.some((item) => item.groupName === "Club archivado" && item.seasonName === "Temporada cerrada" && item.classification === "HISTORY"));
    const p3Ref = nextPeople.items.find((item) => item.isCandidate).personRef;
    const nextInput = { mergeRef: next.mergeRef, manifestRevision: next.manifestRevision,
      expectedConsequenceDigest: next.consequenceDigest, primaryPersonRef: p3Ref, membershipChoices: [], admissionChoices: [], idempotencyKey: "confirm-iux11c3-0002" };
    process.env.IUX11C3_TEST_FAILURE_POINT = "AFTER_ACQUIRE";
    await assert.rejects(() => merge.confirm({ actorUserId: accountId, input: nextInput }), /synthetic IUX-11C3 interruption/);
    delete process.env.IUX11C3_TEST_FAILURE_POINT;
    const outcome = await merge.confirm({ actorUserId: accountId, input: nextInput });
    assert.equal(outcome.status, "COMMITTED"); assert.equal((await db.doc(`users/${accountId}`).get()).data().personaId, p3);
    assert.equal((await db.doc(`personIdentityAssignments/${p3}`).get()).data().state, "ACTIVE");
  });

  await t.test("descarte y confirmación concurrentes dejan un solo resultado autoritativo", async () => {
    const fifth = await registerCandidate(p5, 1); assert.ok(fifth);
    const fifthPreview = await merge.prepare({ actorUserId: accountId, input: { candidateRef: fifth.candidateRef, expectedEmailRevision: 1, idempotencyKey: "prepare-iux11c3-race-0001" } });
    const fifthPeople = await merge.preview({ actorUserId: accountId, input: { mergeRef: fifthPreview.mergeRef, section: "PERSONS", pageSize: 20 } });
    const race = await Promise.allSettled([
      reject({ actorUserId: accountId, input: { candidateRef: fifth.candidateRef, expectedEmailRevision: 1, idempotencyKey: "reject-race-iux11c3-0001" } }),
      merge.confirm({ actorUserId: accountId, input: { mergeRef: fifthPreview.mergeRef, manifestRevision: fifthPreview.manifestRevision,
        expectedConsequenceDigest: fifthPreview.consequenceDigest, primaryPersonRef: fifthPeople.items.find((item) => item.isCurrentPrimary).personRef,
        membershipChoices: [], admissionChoices: [], idempotencyKey: "confirm-race-iux11c3-0001" } }),
    ]);
    assert.equal(race.filter((entry) => entry.status === "fulfilled").length, 1);
    const finalDecision = (await db.doc(`administrativePersonLinkDecisions/${decisionId(accountId, p5)}`).get()).data();
    const finalCustody = (await db.doc(`administrativePersonCustodies/${p5}`).get()).data();
    if (finalDecision.decision === "REJECTED") {
      assert.equal(finalCustody.state, "UNLINKED");
      assert.equal((await db.collection("personMergeManifests").where("candidatePersonId", "==", p5).get()).docs[0].data().state, "INVALIDATED");
      assert.equal((await db.doc(`personIdentityAssignments/${p5}`).get()).exists, false);
    } else {
      assert.equal(finalDecision.decision, "MERGED");
      assert.equal(finalCustody.state, "MERGED");
      assert.equal((await db.doc(`personIdentityAssignments/${p5}`).get()).data().state, "ACTIVE");
    }
  });

  await t.test("compatibilidad legacy rechaza ambiguedad, guards contradictorios y periodos parciales", async () => {
    const repository = createFirestoreMembershipRepository({ db });
    const writer = createFirestoreProfileMergeMembershipWriter({ db, membershipRepository: repository, now: () => at });
    const cases = [
      { suffix: "ambiguous", extraActive: true },
      { suffix: "guarded", guard: true },
      { suffix: "period", period: true },
    ];
    for (const scenario of cases) {
      const group = `iux11c3-legacy-${scenario.suffix}-group`;
      const season = `iux11c3-legacy-${scenario.suffix}-season`;
      const personA = `iux11c3-legacy-${scenario.suffix}-a`;
      const personB = `iux11c3-legacy-${scenario.suffix}-b`;
      const target = `iux11c3-legacy-${scenario.suffix}-target`;
      const survivor = `iux11c3-legacy-${scenario.suffix}-survivor`;
      const effectId = `iux11c3-legacy-${scenario.suffix}-effect`;
      await Promise.all([
        db.doc(`memberships/${target}`).set({ personId: personA, groupId: group, seasonId: season, estado: "activa", fechaIngreso: at, createdAt: at, schemaVersion: 1 }),
        db.doc(`memberships/${survivor}`).set({ personId: personB, groupId: group, seasonId: season, estado: "activa", fechaIngreso: at, createdAt: at, schemaVersion: 1 }),
      ]);
      if (scenario.extraActive) {
        await db.doc(`memberships/${target}-duplicate`).set({ personId: personA, groupId: group, seasonId: season, estado: "activa", fechaIngreso: at, createdAt: at, schemaVersion: 1 });
      }
      if (scenario.guard) {
        await db.doc(`activeMembershipGuards/${activeMembershipGuardId(group, personA)}`).set({ membershipId: target, personId: personA, groupId: group, seasonId: season,
          activationOrdinal: 1, activatedAt: at, activationIdempotencyHash: "c".repeat(64), activationRequestHash: "d".repeat(64), guardVersion: 2 });
      }
      if (scenario.period) {
        await db.doc(`memberships/${target}/validityPeriods/${membershipValidityPeriodId(target, 1)}`).set({ ordinal: 1, estado: "abierto", startedAt: at, periodSchemaVersion: 1 });
      }
      const effect = { effectId, kind: "MEMBERSHIP", targetId: target, personId: personA, groupId: group, seasonId: season, survivingMembershipId: survivor };
      await assert.rejects(() => writer.finalizeForProfileMerge({ mergeId: `iux11c3-legacy-${scenario.suffix}-merge`, effect }));
      assert.equal((await db.doc(`memberships/${target}`).get()).data().estado, "activa");
      assert.equal((await db.doc(`memberships/${survivor}`).get()).data().estado, "activa");
      assert.equal((await db.doc(`identityMergeEffectReceipts/${effectId}`).get()).exists, false);
    }
  });

  await t.test("Rules niegan manifests, confirmaciones y evidencia al cliente", async () => {
    const token = await signUp(process.env.FIREBASE_AUTH_EMULATOR_HOST);
    for (const collection of ["personMergeManifests", "personMergeConfirmations", "personMergeEvidence", "iux11MergeRolloutAccounts", "iux11MergeRollouts"]) {
      const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/${collection}/blocked`;
      const read = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      const write = await fetch(url, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ fields: { state: { stringValue: "changed" } } }) });
      assert.equal(read.status, 403, collection); assert.equal(write.status, 403, collection);
    }
    const nestedUrl = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/personMergeManifests/blocked/generations/blocked/entries/blocked`;
    const nestedRead = await fetch(nestedUrl, { headers: { Authorization: `Bearer ${token}` } });
    const nestedWrite = await fetch(nestedUrl, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { state: { stringValue: "changed" } } }) });
    assert.equal(nestedRead.status, 403); assert.equal(nestedWrite.status, 403);
    const rolloutUrl = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/iux11MergeRollouts/current/accounts/blocked`;
    const rolloutRead = await fetch(rolloutUrl, { headers: { Authorization: `Bearer ${token}` } });
    const rolloutWrite = await fetch(rolloutUrl, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { enabled: { booleanValue: true } } }) });
    assert.equal(rolloutRead.status, 403); assert.equal(rolloutWrite.status, 403);
  });
});
