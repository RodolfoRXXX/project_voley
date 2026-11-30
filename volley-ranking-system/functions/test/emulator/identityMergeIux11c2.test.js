"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { assertSafeFirebaseTestEnvironment } = require("../guards/firebaseTestGuard");
const { SYNTHETIC_DATA } = require("../fixtures/syntheticData");
const { createFirestoreMembershipRepository } = require("../../src/memberships/infrastructure/firestoreMembershipRepository");
const { createFirestoreProfileMergeMembershipWriter } = require("../../src/memberships/infrastructure/firestoreProfileMergeMembershipWriter");
const { createFirestoreActiveRosterCounter, activeRosterContributionId, activeRosterSummaryId } = require("../../src/memberships/infrastructure/firestoreActiveRosterCounter");
const { createFirestoreActiveRosterSearchProjection, searchProjectionEntryId } = require("../../src/memberships/infrastructure/firestoreActiveRosterSearchProjection");
const { createFirestoreIdentityMergeEffectWriters } = require("../../src/accountIdentities/infrastructure/firestoreIdentityMergeEffectWriters");
const { createFirestorePersonMergeCoordinator } = require("../../src/accountIdentities/infrastructure/firestorePersonMergeCoordinator");
const { createFirestoreIdentityResourceProjector } = require("../../src/accountIdentities/infrastructure/firestoreIdentityResourceProjector");
const { createIdentityResourceShadowReader } = require("../../src/accountIdentities/application/identityResourceShadowReader");
const { activeMembershipGuardId, membershipValidityPeriodId } = require("../../src/memberships/application/membershipHashing");
const { pendingGroupJoinRequestGuardId } = require("../../src/groupJoinRequests/application/groupJoinRequestHashing");

async function json(response) { const body = await response.text(); return body ? JSON.parse(body) : null; }
async function signUp(host) {
  const response = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=iux11c2`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "iux11c2-rules@example.invalid", password: "Iux11c2-password!", returnSecureToken: true }),
  });
  const body = await json(response); assert.equal(response.status, 200, JSON.stringify(body)); return body.idToken;
}

test("IUX-11C2 coordina fusión recuperable, canónica y deshabilitada para clientes", async (t) => {
  const { projectId } = assertSafeFirebaseTestEnvironment(process.env); assert.equal(projectId, SYNTHETIC_DATA.projectId);
  const admin = require("firebase-admin");
  const app = admin.initializeApp({ projectId }, "iux-11c2-merge");
  const db = app.firestore(); const T = admin.firestore.Timestamp;
  const at = T.fromDate(new Date("2026-11-30T12:00:00.000Z"));
  const accountId = "iux11c2-account"; const p1 = "iux11c2-person-a"; const p2 = "iux11c2-person-b"; const p3 = "iux11c2-person-c";
  const groupId = "iux11c2-group"; const seasonId = "iux11c2-season";
  const losingMembership = "iux11c2-membership-losing"; const survivingMembership = "iux11c2-membership-surviving";
  const requestId = "iux11c2-request"; const invitationId = "iux11c2-invitation"; const capabilityId = "GROUP_TREASURY"; const grantId = "iux11c2-grant";
  const compatibleRequestId = "iux11c2-compatible-request"; const compatibleGroupId = "iux11c2-compatible-group";
  const assignment = (personId) => ({ personId, accountId, state: "ACTIVE", source: "SELF_BOOTSTRAP", assignedAt: at, schemaVersion: 1 });
  const person = (name) => ({ nombre: name, apellido: "Synthetic", emailContacto: `${name.toLowerCase()}@example.invalid`, createdAt: at });
  const membershipRepository = createFirestoreMembershipRepository({ db });
  const activeRosterCounter = createFirestoreActiveRosterCounter({ db, membershipRepository, groupCapability: {}, now: () => at });
  const activeRosterSearchProjection = createFirestoreActiveRosterSearchProjection({ db, membershipRepository, groupCapability: {}, personCapability: {}, now: () => at });
  const membershipWriter = createFirestoreProfileMergeMembershipWriter({ db, membershipRepository, activeRosterCounter, activeRosterSearchProjection, now: () => at });
  const writers = createFirestoreIdentityMergeEffectWriters({ db, membershipWriter, now: () => at });

  await Promise.all([
    db.doc(`users/${accountId}`).set({ nombre: "Cuenta", email: "iux11c2@example.invalid", photoURL: "", personaId: p1, createdAt: at }),
    db.doc(`personas/${p1}`).set(person("Alpha")), db.doc(`personas/${p2}`).set(person("Beta")), db.doc(`personas/${p3}`).set(person("Gamma")),
    db.doc(`accountIdentities/${accountId}`).set({ accountId, primaryPersonId: p1, state: "MIRRORED_SINGLE", identityRevision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 }),
    db.doc(`personIdentityAssignments/${p1}`).set(assignment(p1)),
  ]);

  await t.test("principal y Membresía sobreviviente son independientes; historia y economía permanecen", async () => {
    const periodId = membershipValidityPeriodId(losingMembership, 1);
    const guardId = activeMembershipGuardId(groupId, p1);
    const requestGuardId = pendingGroupJoinRequestGuardId(groupId, p2);
    await Promise.all([
      db.doc(`memberships/${losingMembership}`).set({ personId: p1, groupId, seasonId, estado: "activa", fechaIngreso: at, createdAt: at, latestPeriodId: periodId, periodCount: 1, schemaVersion: 3 }),
      db.doc(`memberships/${losingMembership}/validityPeriods/${periodId}`).set({ ordinal: 1, estado: "abierto", startedAt: at, periodSchemaVersion: 1 }),
      db.doc(`activeMembershipGuards/${guardId}`).set({ membershipId: losingMembership, personId: p1, groupId, seasonId, activationOrdinal: 1, activatedAt: at, activationIdempotencyHash: "a".repeat(64), activationRequestHash: "b".repeat(64), guardVersion: 2 }),
      db.doc(`activeRosterSummaries/${activeRosterSummaryId(groupId, seasonId)}`).set({ groupId, seasonId, status: "READY", activeMembershipCount: 1, generation: 1, updatedAt: at, schemaVersion: 1 }),
      db.doc(`activeRosterContributions/${activeRosterContributionId(groupId, seasonId, losingMembership)}`).set({ groupId, seasonId, membershipId: losingMembership, personId: p1, activationOrdinal: 1, generation: 1, updatedAt: at, schemaVersion: 1 }),
      db.doc(`activeRosterSearchEntries/${searchProjectionEntryId(groupId, seasonId, losingMembership)}`).set({ marker: "must-be-removed" }),
      db.doc(`memberships/${survivingMembership}`).set({ personId: p2, groupId, seasonId, estado: "activa", fechaIngreso: at, createdAt: at, schemaVersion: 1 }),
      db.doc(`payments/iux11c2-payment`).set({ membershipId: losingMembership, personId: p1, balanceMinor: 2750, marker: "untouched" }),
      db.doc(`groupJoinRequests/${requestId}`).set({ personId: p2, groupId, estado: "pendiente", createdAt: at, schemaVersion: 1 }),
      db.doc(`pendingGroupJoinRequestGuards/${requestGuardId}`).set({ requestId, personId: p2, groupId, createdAt: at, guardVersion: 1 }),
      db.doc(`groupJoinRequests/${compatibleRequestId}`).set({ personId: p2, groupId: compatibleGroupId, estado: "pendiente", createdAt: at, schemaVersion: 1 }),
      db.doc(`pendingGroupJoinRequestGuards/${pendingGroupJoinRequestGuardId(compatibleGroupId, p2)}`).set({ requestId: compatibleRequestId, personId: p2, groupId: compatibleGroupId, createdAt: at, guardVersion: 1 }),
      db.doc(`groupInvitations/${invitationId}`).set({ personId: p1, groupId: `${groupId}-invited`, seasonId, invitedBy: accountId, status: "pending", createdAt: at, schemaVersion: 1 }),
      db.doc(`pendingGroupJoinRequestGuards/${pendingGroupJoinRequestGuardId(`${groupId}-invited`, p1)}`).set({ resourceId: invitationId, personId: p1, groupId: `${groupId}-invited`, kind: "GROUP_INVITATION", createdAt: at, guardVersion: 2 }),
      db.doc(`groupCapabilityGrants/${grantId}`).set({ grantId, capabilityId, groupId, membershipId: losingMembership, validityAnchor: "anchor", personId: p1, accountId, ownerIdAtGrant: accountId, ownershipRevisionAtGrant: 1, state: "ACTIVE", grantedAt: at, grantedByAccountId: accountId, schemaVersion: 1 }),
      db.doc("groupCapabilityGrantSlots/iux11c2-slot").set({ slotId: "iux11c2-slot", groupId, capabilityId, accountId, currentGrantId: grantId, membershipId: losingMembership, validityAnchor: "anchor", ownershipRevision: 1, updatedAt: at, schemaVersion: 1 }),
      db.doc("groupCapabilityGrants/iux11c2-valid-grant").set({ grantId: "iux11c2-valid-grant", capabilityId, groupId: `${groupId}-other`, membershipId: survivingMembership, validityAnchor: "anchor-valid", personId: p2, accountId, ownerIdAtGrant: accountId, ownershipRevisionAtGrant: 1, state: "ACTIVE", grantedAt: at, grantedByAccountId: accountId, schemaVersion: 1 }),
    ]);
    const effects = [
      { effectId: "iux11c2-effect-membership", kind: "MEMBERSHIP", targetId: losingMembership, personId: p1, groupId, seasonId, survivingMembershipId: survivingMembership },
      { effectId: "iux11c2-effect-request", kind: "ADMISSION", targetId: requestId, admissionType: "REQUEST", personId: p2, groupId, resolution: "TERMINATE_REDUNDANT", conflictRef: "iux11c2-conflict-request" },
      { effectId: "iux11c2-effect-invitation", kind: "ADMISSION", targetId: invitationId, admissionType: "INVITATION", personId: p1, groupId: `${groupId}-invited`, resolution: "TERMINATE_REDUNDANT", conflictRef: "iux11c2-conflict-invitation" },
      { effectId: "iux11c2-effect-capability", kind: "CAPABILITY", targetId: grantId, accountId, groupId, capabilityId },
    ];
    let interrupted = false;
    const failing = createFirestorePersonMergeCoordinator({ db, effectWriters: writers, now: () => at, failureHook: async (point) => {
      if (point === "AFTER_EFFECT" && !interrupted) { interrupted = true; throw new Error("synthetic interruption"); }
    } });
    const plan = { operationRef: "iux11c2-merge-1", accountId, expectedIdentityRevision: 1, primaryPersonId: p1, personIds: [p1, p2], effects, resourceTypes: ["MEMBERSHIP", "PAYMENT"] };
    assert.equal((await failing.prepare(plan)).state, "PREPARED");
    await assert.rejects(() => failing.execute({ operationRef: plan.operationRef }), /synthetic interruption/);
    assert.equal((await failing.getResult({ operationRef: plan.operationRef })).status, "FAILED_RECOVERABLE");
    const coordinator = createFirestorePersonMergeCoordinator({ db, effectWriters: writers, now: () => at });
    const concurrentRetries = await Promise.all([
      coordinator.execute({ operationRef: plan.operationRef }),
      coordinator.execute({ operationRef: plan.operationRef }),
    ]);
    const recovered = concurrentRetries[0];
    assert.deepEqual(concurrentRetries[1], recovered);
    assert.deepEqual(recovered, { status: "COMMITTED", operationRef: plan.operationRef, accountId, primaryPersonId: p1, identityRevision: 3 });
    assert.deepEqual(await coordinator.execute({ operationRef: plan.operationRef }), recovered);
    assert.equal((await db.doc(`memberships/${losingMembership}`).get()).data().estado, "finalizada");
    assert.equal((await db.doc(`memberships/${survivingMembership}`).get()).data().estado, "activa");
    assert.equal((await db.doc(`activeRosterSummaries/${activeRosterSummaryId(groupId, seasonId)}`).get()).data().activeMembershipCount, 0);
    assert.equal((await db.doc(`activeRosterContributions/${activeRosterContributionId(groupId, seasonId, losingMembership)}`).get()).exists, false);
    assert.equal((await db.doc(`activeRosterSearchEntries/${searchProjectionEntryId(groupId, seasonId, losingMembership)}`).get()).exists, false);
    assert.equal((await db.doc("payments/iux11c2-payment").get()).data().balanceMinor, 2750);
    assert.equal((await db.doc("payments/iux11c2-payment").get()).data().marker, "untouched");
    assert.equal((await db.doc(`groupJoinRequests/${requestId}`).get()).data().estado, "identity_consolidated");
    assert.equal((await db.doc(`groupJoinRequests/${compatibleRequestId}`).get()).data().estado, "pendiente");
    assert.equal((await db.doc(`pendingGroupJoinRequestGuards/${pendingGroupJoinRequestGuardId(compatibleGroupId, p2)}`).get()).exists, true);
    assert.equal((await db.doc(`groupInvitations/${invitationId}`).get()).data().status, "identity_consolidated");
    assert.equal((await db.doc(`groupCapabilityGrants/${grantId}`).get()).data().state, "REVOKED");
    assert.equal((await db.doc("groupCapabilityGrants/iux11c2-valid-grant").get()).data().state, "ACTIVE");
    assert.equal((await db.collection("identityMergeEffectReceipts").get()).size, 4);
    assert.equal((await db.collection("identityReprojectionOutbox").get()).size, 2);
    assert.equal((await db.collection("personIdentityMergeLocks").get()).empty, true);
    assert.equal((await db.doc(`users/${accountId}`).get()).data().personaId, p1);
    assert.equal((await db.doc(`personIdentityAssignments/${p1}`).get()).data().source, "SELF_BOOTSTRAP");
    assert.equal((await db.doc(`personIdentityAssignments/${p2}`).get()).data().source, "PROFILE_MERGE");
  });

  await t.test("fusión sucesiva incorpora tercera ficha y recupera respuesta perdida", async () => {
    let lost = false;
    const coordinator = createFirestorePersonMergeCoordinator({ db, effectWriters: writers, now: () => at, failureHook: async (point) => {
      if (point === "AFTER_COMMIT_BATCH" && !lost) { lost = true; throw new Error("lost response"); }
    } });
    const plan = { operationRef: "iux11c2-merge-2", accountId, expectedIdentityRevision: 3, primaryPersonId: p2, personIds: [p1, p2, p3], effects: [], resourceTypes: [] };
    await coordinator.prepare(plan);
    await assert.rejects(() => coordinator.execute({ operationRef: plan.operationRef }), /lost response/);
    const recovered = await coordinator.execute({ operationRef: plan.operationRef });
    assert.equal(recovered.status, "COMMITTED"); assert.equal(recovered.identityRevision, 5); assert.equal(recovered.primaryPersonId, p2);
    assert.equal((await db.doc(`users/${accountId}`).get()).data().personaId, p2);
    assert.equal((await db.doc(`personIdentityAssignments/${p3}`).get()).data().state, "ACTIVE");
    assert.equal((await db.collection("personIdentityMergeLocks").get()).empty, true);
    const foreignAccount = "iux11c2-foreign";
    await Promise.all([
      db.doc(`users/${foreignAccount}`).set({ nombre: "Foreign", email: "foreign@example.invalid", personaId: "iux11c2-foreign-person", createdAt: at }),
      db.doc("personas/iux11c2-foreign-person").set(person("Foreign")),
      db.doc(`accountIdentities/${foreignAccount}`).set({ accountId: foreignAccount, primaryPersonId: "iux11c2-foreign-person", state: "MIRRORED_SINGLE", identityRevision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 }),
      db.doc("personIdentityAssignments/iux11c2-foreign-person").set({ personId: "iux11c2-foreign-person", accountId: foreignAccount, state: "ACTIVE", source: "SELF_BOOTSTRAP", assignedAt: at, schemaVersion: 1 }),
    ]);
    await assert.rejects(() => coordinator.prepare({ operationRef: "iux11c2-isolation", accountId: foreignAccount, expectedIdentityRevision: 1, primaryPersonId: "iux11c2-foreign-person", personIds: ["iux11c2-foreign-person", p3], effects: [] }));
    assert.equal((await db.doc(`accountIdentities/${foreignAccount}`).get()).data().identityRevision, 1);
  });

  await t.test("reproyección pagina, reanuda, deduplica y no acredita cobertura prematura", async () => {
    const projector = createFirestoreIdentityResourceProjector({ db, now: () => at });
    const resourceType = "OBLIGATION"; const revision = 5; const generationId = "iux11c2-generation";
    const items = Array.from({ length: 41 }, (_, index) => ({ resourceId: `iux11c2-obligation-${String(index).padStart(2, "0")}`, personId: index % 2 ? p1 : p2, sortKey: `sort-${String(index).padStart(2, "0")}` }));
    await projector.begin({ accountId, resourceType, identityRevision: revision, generationId, sourceCount: items.length });
    await assert.rejects(() => projector.complete({ accountId, resourceType, identityRevision: revision, generationId }));
    await projector.writePage({ accountId, resourceType, identityRevision: revision, generationId, offset: 0, items: items.slice(0, 20) });
    const resumed = createFirestoreIdentityResourceProjector({ db, now: () => at });
    const concurrent = await Promise.all([
      resumed.writePage({ accountId, resourceType, identityRevision: revision, generationId, offset: 20, items: items.slice(20, 40) }),
      resumed.writePage({ accountId, resourceType, identityRevision: revision, generationId, offset: 20, items: items.slice(20, 40) }),
    ]);
    assert.equal(concurrent.some((value) => value.recovered), true);
    await resumed.writePage({ accountId, resourceType, identityRevision: revision, generationId, offset: 40, items: items.slice(40) });
    await resumed.complete({ accountId, resourceType, identityRevision: revision, generationId });
    const reader = createIdentityResourceShadowReader({ db });
    let cursor = null; let count = 0; const sizes = [];
    do { const page = await reader.readPage({ accountId, resourceType, pageSize: 20, cursor }); assert.equal(page.status, "READY"); sizes.push(page.items.length); count += page.items.length; cursor = page.nextCursor || null; } while (cursor);
    assert.deepEqual(sizes, [20, 20, 1]); assert.equal(count, 41);
    await assert.rejects(() => resumed.begin({ accountId, resourceType, identityRevision: 6, generationId: "iux11c2-conflict", sourceCount: 0 }));
  });

  await t.test("una admisión en fase de decisión se rechaza sin efectos parciales", async () => {
    const racedId = "iux11c2-raced-invitation"; const racedGroup = "iux11c2-raced-group";
    const guardRef = db.doc(`pendingGroupJoinRequestGuards/${pendingGroupJoinRequestGuardId(racedGroup, p3)}`);
    await Promise.all([
      db.doc(`groupInvitations/${racedId}`).set({ personId: p3, groupId: racedGroup, seasonId, invitedBy: accountId, status: "pending", createdAt: at, schemaVersion: 1 }),
      guardRef.set({ resourceId: racedId, personId: p3, groupId: racedGroup, kind: "GROUP_INVITATION", createdAt: at, guardVersion: 2 }),
      db.doc(`groupInvitationAcceptanceCoordinations/${racedId}`).set({ marker: "acceptance-in-progress" }),
    ]);
    await assert.rejects(() => writers.execute({ mergeId: "iux11c2-race-merge", effect: {
      effectId: "iux11c2-race-effect", kind: "ADMISSION", targetId: racedId,
      admissionType: "INVITATION", personId: p3, groupId: racedGroup,
      resolution: "TERMINATE_REDUNDANT", conflictRef: "iux11c2-conflict-race",
    } }), /already in progress/);
    assert.equal((await db.doc(`groupInvitations/${racedId}`).get()).data().status, "pending");
    assert.equal((await guardRef.get()).exists, true);
    assert.equal((await db.doc("identityMergeEffectReceipts/iux11c2-race-effect").get()).exists, false);
  });

  await t.test("Rules bloquean acceso directo a coordinación y receipts", async () => {
    const token = await signUp(process.env.FIREBASE_AUTH_EMULATOR_HOST);
    for (const collection of ["identityMergeCoordinations", "personIdentityMergeLocks", "identityMergeEffectReceipts", "identityReprojectionOutbox"]) {
      const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/${collection}/blocked`;
      const read = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      const write = await fetch(url, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ fields: { state: { stringValue: "changed" } } }) });
      assert.equal(read.status, 403, collection); assert.equal(write.status, 403, collection);
    }
  });

  await app.delete();
});
