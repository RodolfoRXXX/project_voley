"use strict";

const { createHash } = require("node:crypto");
const { requireLocal } = require("./seedIux11bUat");
const { emailLookup } = require("../administrativePersonLinks/infrastructure/administrativePersonLinkCandidateProjection");
const { activeMembershipGuardId, membershipValidityPeriodId, sha256LengthPrefixed } = require("../memberships/application/membershipHashing");
const { activeRosterSummaryId, activeRosterContributionId } = require("../memberships/infrastructure/firestoreActiveRosterCounter");
const { searchProjectionEntryId } = require("../memberships/infrastructure/firestoreActiveRosterSearchProjection");
const { pendingGroupJoinRequestGuardId } = require("../groupJoinRequests/application/groupJoinRequestHashing");

const PROJECT_ID = "demo-sportexa-iux11c3-uat";
const PASSWORD = "Sportexa-IUX11C3-UAT!";
const decisionId = (accountId, personId) => sha256LengthPrefixed(["sportexa:IUX-11B:v1", "decision", accountId, personId]);

async function upsertAuth(admin, uid, email) {
  const providerToLink = { providerId: "google.com", uid: email, email, displayName: uid };
  try {
    await admin.auth().getUser(uid);
    return admin.auth().updateUser(uid, { email, password: PASSWORD, emailVerified: true, displayName: uid, providerToLink });
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
    return admin.auth().createUser({ uid, email, password: PASSWORD, emailVerified: true, displayName: uid, providerToLink });
  }
}

async function main(argv = process.argv.slice(2), env = process.env) {
  const projectId = requireLocal(argv, env);
  if (projectId !== PROJECT_ID) throw new Error(`IUX-11C3 demo requires exactly ${PROJECT_ID}`);
  env.GCLOUD_PROJECT = projectId; env.GOOGLE_CLOUD_PROJECT = projectId;
  const { admin, db } = require("../firebase");
  const at = admin.firestore.Timestamp.fromMillis(Date.now() - 24 * 60 * 60 * 1000);
  const accountId = "iux11c3-uat-merge"; const ownerId = "iux11c3-uat-owner";
  const email = "iux11c3-merge@example.invalid"; const ownerEmail = "iux11c3-owner@example.invalid";
  const p1 = "iux11c3-uat-person-a"; const p2 = "iux11c3-uat-person-b"; const p3 = "iux11c3-uat-person-c";
  const groupId = "iux11c3-uat-group"; const seasonId = "iux11c3-uat-season";
  const archivedGroupId = "iux11c3-uat-archived-group"; const closedSeasonId = "iux11c3-uat-closed-season";
  const selfGroupId = "iux11c3-uat-self-group"; const selfSeasonId = "iux11c3-uat-self-season";
  const m1 = "iux11c3-uat-membership-a"; const m2 = "iux11c3-uat-membership-b";
  const periodId = membershipValidityPeriodId(m1, 1);
  const periodId2 = membershipValidityPeriodId(m2, 1);
  const validityAnchor = createHash("sha256").update(["membership-period", m1, periodId].join("\u0000")).digest("hex");
  const selfMembershipId = "iux11c3-uat-self-membership";
  const selfValidityAnchor = createHash("sha256").update(["legacy-membership-activation", selfMembershipId, String(at.toMillis())].join("\u0000")).digest("hex");

  await Promise.all([upsertAuth(admin, accountId, email), upsertAuth(admin, ownerId, ownerEmail)]);
  await Promise.all([
    db.doc(`users/${accountId}`).set({ nombre: "Cuenta C3", email, photoURL: "", personaId: p1, createdAt: at }),
    db.doc(`iux11MergeRolloutAccounts/${accountId}`).set({ accountId, enabled: true, environment: projectId, revision: 1, schemaVersion: 1 }),
    db.doc(`users/${ownerId}`).set({ nombre: "Owner C3", email: ownerEmail, photoURL: "", createdAt: at }),
    db.doc(`personas/${p1}`).set({ nombre: "Ana", apellido: "Principal", emailContacto: email, createdAt: at }),
    db.doc(`personas/${p2}`).set({ nombre: "Bea", apellido: "Histórica", emailContacto: email, createdAt: at }),
    db.doc(`personas/${p3}`).set({ nombre: "Carla", apellido: "Tercera", emailContacto: email, createdAt: at }),
    db.doc(`accountIdentities/${accountId}`).set({ accountId, primaryPersonId: p1, state: "MIRRORED_SINGLE", identityRevision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 }),
    db.doc(`personIdentityAssignments/${p1}`).set({ personId: p1, accountId, state: "ACTIVE", source: "SELF_BOOTSTRAP", assignedAt: at, schemaVersion: 1 }),
    db.doc(`groups/${groupId}`).set({ nombre: "Club demo C3", deporte: "voleibol", ownerId, estado: "activo", ownershipRevision: 1, createdAt: at, schemaVersion: 1 }),
    db.doc(`seasons/${seasonId}`).set({ nombre: "Temporada demo C3", groupId, estado: "abierta", createdAt: at, schemaVersion: 1 }),
    db.doc(`groups/${archivedGroupId}`).set({ nombre: "Archivo historico C3", deporte: "voleibol", ownerId,
      estado: "archivado", ownershipRevision: 1, createdAt: at, archivedAt: at, schemaVersion: 2 }),
    db.doc(`seasons/${closedSeasonId}`).set({ nombre: "Temporada cerrada C3", groupId: archivedGroupId,
      estado: "cerrada", createdAt: at, closedAt: at, schemaVersion: 1 }),
    db.doc(`groups/${selfGroupId}`).set({ nombre: "Club permiso propio C3", deporte: "voleibol", ownerId,
      estado: "activo", ownershipRevision: 1, createdAt: at, schemaVersion: 1 }),
    db.doc(`seasons/${selfSeasonId}`).set({ nombre: "Temporada permiso propio C3", groupId: selfGroupId,
      estado: "abierta", createdAt: at, schemaVersion: 1 }),
    db.doc(`memberships/${m1}`).set({ personId: p1, groupId, seasonId, estado: "activa", fechaIngreso: at, createdAt: at, latestPeriodId: periodId, periodCount: 1, schemaVersion: 3 }),
    db.doc(`memberships/${m1}/validityPeriods/${periodId}`).set({ ordinal: 1, estado: "abierto", startedAt: at, periodSchemaVersion: 1 }),
    db.doc(`activeMembershipGuards/${activeMembershipGuardId(groupId, p1)}`).set({ membershipId: m1, personId: p1, groupId, seasonId, activationOrdinal: 1, activatedAt: at, activationIdempotencyHash: "a".repeat(64), activationRequestHash: "b".repeat(64), guardVersion: 2 }),
    db.doc(`memberships/${m2}`).set({ personId: p2, groupId, seasonId, estado: "activa", fechaIngreso: at, createdAt: at, latestPeriodId: periodId2, periodCount: 1, schemaVersion: 3 }),
    db.doc(`memberships/${m2}/validityPeriods/${periodId2}`).set({ ordinal: 1, estado: "abierto", startedAt: at, periodSchemaVersion: 1 }),
    db.doc(`activeMembershipGuards/${activeMembershipGuardId(groupId, p2)}`).set({ membershipId: m2, personId: p2, groupId, seasonId, activationOrdinal: 1, activatedAt: at, activationIdempotencyHash: "c".repeat(64), activationRequestHash: "d".repeat(64), guardVersion: 2 }),
    db.doc("memberships/iux11c3-uat-membership-history").set({ personId: p3, groupId: archivedGroupId,
      seasonId: closedSeasonId, estado: "finalizada", fechaIngreso: at, createdAt: at, finalizedAt: at, schemaVersion: 1 }),
    db.doc(`memberships/${selfMembershipId}`).set({ personId: p2, groupId: selfGroupId, seasonId: selfSeasonId,
      estado: "activa", fechaIngreso: at, createdAt: at, schemaVersion: 1 }),
    db.doc(`activeRosterSummaries/${activeRosterSummaryId(groupId, seasonId)}`).set({ groupId, seasonId, status: "READY", activeMembershipCount: 2, generation: 1, updatedAt: at, schemaVersion: 1 }),
    db.doc(`activeRosterContributions/${activeRosterContributionId(groupId, seasonId, m1)}`).set({ groupId, seasonId, membershipId: m1, personId: p1, activationOrdinal: 1, generation: 1, updatedAt: at, schemaVersion: 1 }),
    db.doc(`activeRosterContributions/${activeRosterContributionId(groupId, seasonId, m2)}`).set({ groupId, seasonId, membershipId: m2, personId: p2, activationOrdinal: 1, generation: 1, updatedAt: at, schemaVersion: 1 }),
    db.doc(`activeRosterSearchEntries/${searchProjectionEntryId(groupId, seasonId, m1)}`).set({ marker: "c3-losing" }),
    db.doc(`activeRosterSearchEntries/${searchProjectionEntryId(groupId, seasonId, m2)}`).set({ marker: "c3-alternative" }),
    db.doc("payments/iux11c3-uat-payment").set({ membershipId: m1, personId: p1, balanceMinor: 4800, marker: "preservar" }),
  ]);

  const invitationId = "iux11c3-uat-invitation"; const requestId = "iux11c3-uat-compatible-request";
  const compatibleGroup = "iux11c3-uat-compatible-group"; const grantId = "iux11c3-uat-grant";
  await Promise.all([
    db.doc(`groups/${compatibleGroup}`).set({ nombre: "Club compatible C3", deporte: "voleibol", ownerId, estado: "activo", ownershipRevision: 1, createdAt: at, schemaVersion: 1 }),
    db.doc(`groupInvitations/${invitationId}`).set({ personId: p2, groupId, seasonId, invitedBy: ownerId, status: "pending", createdAt: at, schemaVersion: 1 }),
    db.doc(`pendingGroupJoinRequestGuards/${pendingGroupJoinRequestGuardId(groupId, p2)}`).set({ resourceId: invitationId, personId: p2, groupId, kind: "GROUP_INVITATION", createdAt: at, guardVersion: 2 }),
    db.doc(`groupJoinRequests/${requestId}`).set({ personId: p2, groupId: compatibleGroup, estado: "pendiente", createdAt: at, schemaVersion: 1 }),
    db.doc(`pendingGroupJoinRequestGuards/${pendingGroupJoinRequestGuardId(compatibleGroup, p2)}`).set({ requestId, personId: p2, groupId: compatibleGroup, createdAt: at, guardVersion: 1 }),
    db.doc(`groupCapabilityGrants/${grantId}`).set({ grantId, capabilityId: "GROUP_TREASURY", groupId, membershipId: m1, validityAnchor, personId: p1, accountId, ownerIdAtGrant: ownerId, ownershipRevisionAtGrant: 1, state: "ACTIVE", grantedAt: at, grantedByAccountId: ownerId, schemaVersion: 1 }),
    db.doc("groupCapabilityGrantSlots/iux11c3-uat-slot").set({ slotId: "iux11c3-uat-slot", groupId, capabilityId: "GROUP_TREASURY", accountId, currentGrantId: grantId, membershipId: m1, validityAnchor, ownershipRevision: 1, updatedAt: at, schemaVersion: 1 }),
    db.doc("groupCapabilityGrants/iux11c3-uat-self-grant").set({ grantId: "iux11c3-uat-self-grant",
      capabilityId: "GROUP_DIRECT_PAYMENT_RECORD", groupId: selfGroupId, membershipId: selfMembershipId,
      validityAnchor: selfValidityAnchor, personId: p2, accountId, ownerIdAtGrant: ownerId,
      ownershipRevisionAtGrant: 1, state: "ACTIVE", grantedAt: at, grantedByAccountId: ownerId, schemaVersion: 1 }),
    db.doc("groupCapabilityGrantSlots/iux11c3-uat-self-slot").set({ slotId: "iux11c3-uat-self-slot",
      groupId: selfGroupId, capabilityId: "GROUP_DIRECT_PAYMENT_RECORD", accountId,
      currentGrantId: "iux11c3-uat-self-grant", membershipId: selfMembershipId,
      validityAnchor: selfValidityAnchor, ownershipRevision: 1, updatedAt: at, schemaVersion: 1 }),
  ]);

  for (const [personId, firstName] of [[p2, "Bea"], [p3, "Carla"]]) {
    const originGroupId = personId === p3 ? archivedGroupId : groupId;
    await Promise.all([
      db.doc(`administrativePersonCustodies/${personId}`).set({ personId, state: "UNLINKED", originGroupId, emailRevision: 1, revision: 1, updatedAt: at, schemaVersion: 2 }),
      db.doc(`administrativePersonLinkCandidates/${personId}`).set({ personId, emailLookup: emailLookup(email), emailRevision: 1, firstName, lastName: personId === p2 ? "Histórica" : "Tercera", originGroupId, custodyRevision: 1, updatedAt: at, schemaVersion: 1 }),
      db.doc(`administrativePersonLinkDecisions/${decisionId(accountId, personId)}`).set({ accountId, personId, decision: "RECOGNIZED_PENDING_MERGE", observedEmailRevision: 1, observedAccountEmailRevision: 1, decisionRevision: 1, decidedAt: at, schemaVersion: 1 }),
    ]);
  }

  console.log(JSON.stringify({ projectId, account: { uid: accountId, email, password: PASSWORD }, owner: { uid: ownerId, email: ownerEmail, password: PASSWORD }, scenarios: ["conflicto de Membresías con principal independiente", "admisión redundante y compatible", "permiso ligado a la Membresía que finalizará", "revocación de permiso para impedir operar sobre la propia identidad consolidada", "segunda fusión con Carla desde Grupo archivado, Temporada cerrada y Membresía finalizada"], writes: "emulator-only synthetic fixtures" }, null, 2));
}

if (require.main === module) main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });

module.exports = { main, PROJECT_ID };
