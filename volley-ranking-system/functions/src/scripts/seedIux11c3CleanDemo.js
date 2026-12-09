"use strict";

const { createHash } = require("node:crypto");
const { requireLocal } = require("./seedIux11bUat");
const { emailLookup } = require("../administrativePersonLinks/infrastructure/administrativePersonLinkCandidateProjection");
const { decisionId } = require("../administrativePersonLinks/infrastructure/administrativePersonLinkModule");
const { buildMembership } = require("../memberships/domain/membership");
const { activeMembershipGuardId, membershipLifecycleGuardId, hashMembershipIdempotencyKey, hashMembershipRequest } = require("../memberships/application/membershipHashing");
const { createFirestoreMembershipRepository } = require("../memberships/infrastructure/firestoreMembershipRepository");
const { createFirestoreActiveMembershipGuard } = require("../memberships/infrastructure/firestoreActiveMembershipGuard");
const { createFirestoreMembershipLifecycleGuard } = require("../memberships/infrastructure/firestoreMembershipLifecycleGuard");
const { createFirestoreActiveRosterCounter, activeRosterSummaryId } = require("../memberships/infrastructure/firestoreActiveRosterCounter");
const { createFirestoreActiveRosterSearchProjection } = require("../memberships/infrastructure/firestoreActiveRosterSearchProjection");
const { createFirestoreGroupRepository } = require("../groups/infrastructure/firestoreGroupRepository");
const { createGroupJoinRequestSeasonCapability } = require("../groups/public/groupJoinRequestSeasonCapability");
const { createGroupRosterContextCapability } = require("../groups/public/groupRosterContextCapability");
const { createActiveGroupMemberPersonCapability } = require("../persons/public/activeGroupMemberPersonCapability");
const { slotId: treasurySlotId } = require("../treasury/domain/treasury");
const { slotId: directPaymentSlotId } = require("../administrativeReceipts/domain/administrativeReceipt");

const PROJECT_ID = "demo-sportexa-iux11c3-clean";
const REVIEW_PROJECT_ID = "demo-sportexa-iux11c3-review";
const ALLOWED_PROJECT_IDS = new Set([PROJECT_ID, REVIEW_PROJECT_ID]);
const ACCOUNT = Object.freeze({ uid: "iux11c3-clean-merge", email: "iux11c3-clean-merge@example.invalid" });
const OWNER = Object.freeze({ uid: "iux11c3-clean-owner", email: "iux11c3-clean-owner@example.invalid" });
const FOREIGN = Object.freeze({ uid: "iux11c3-clean-foreign", email: "iux11c3-clean-foreign@example.invalid" });

async function upsertGoogleAuth(admin, actor) {
  const providerToLink = { providerId: "google.com", uid: actor.email, email: actor.email, displayName: actor.uid };
  try {
    await admin.auth().getUser(actor.uid);
    return admin.auth().updateUser(actor.uid, { email: actor.email, emailVerified: true, displayName: actor.uid, providerToLink });
  } catch (error) {
    if (error.code !== "auth/user-not-found") throw error;
    await admin.auth().createUser({ uid: actor.uid, email: actor.email, emailVerified: true, displayName: actor.uid });
    return admin.auth().updateUser(actor.uid, { providerToLink });
  }
}

function anchor(membershipId, periodId) {
  return createHash("sha256").update(["membership-period", membershipId, periodId].join("\u0000")).digest("hex");
}

async function main(argv = process.argv.slice(2), env = process.env) {
  const projectId = requireLocal(argv, env);
  if (!ALLOWED_PROJECT_IDS.has(projectId)) throw new Error(`IUX-11C3 review demo requires one of: ${[...ALLOWED_PROJECT_IDS].join(", ")}`);
  env.GCLOUD_PROJECT = projectId;
  env.GOOGLE_CLOUD_PROJECT = projectId;
  const { admin, db } = require("../firebase");
  const T = admin.firestore.Timestamp;
  const at = T.fromDate(new Date("2026-11-01T12:00:00.000Z"));
  const ids = Object.freeze({
    pA: "iux11c3-clean-person-a", pB: "iux11c3-clean-person-b", pC: "iux11c3-clean-person-c",
    pOwner: "iux11c3-clean-person-owner", pForeign: "iux11c3-clean-person-foreign",
    group: "iux11c3-clean-group", season: "iux11c3-clean-season",
    selfGroup: "iux11c3-clean-self-group", selfSeason: "iux11c3-clean-self-season",
    historyGroup: "iux11c3-clean-history-group", historySeason: "iux11c3-clean-history-season",
    mA: "iux11c3-clean-membership-a", mB: "iux11c3-clean-membership-b",
    mSelf: "iux11c3-clean-membership-self", mHistory: "iux11c3-clean-membership-history",
  });

  await Promise.all([upsertGoogleAuth(admin, ACCOUNT), upsertGoogleAuth(admin, OWNER), upsertGoogleAuth(admin, FOREIGN)]);
  await Promise.all([
    db.doc(`users/${ACCOUNT.uid}`).create({ nombre: "Cuenta limpia C3", email: ACCOUNT.email, photoURL: "", personaId: ids.pA, createdAt: at }),
    db.doc(`iux11MergeRolloutAccounts/${ACCOUNT.uid}`).create({ accountId: ACCOUNT.uid, enabled: true, environment: projectId, revision: 1, schemaVersion: 1 }),
    db.doc(`users/${OWNER.uid}`).create({ nombre: "Owner limpio C3", email: OWNER.email, photoURL: "", personaId: ids.pOwner, createdAt: at }),
    db.doc(`users/${FOREIGN.uid}`).create({ nombre: "Cuenta ajena C3", email: FOREIGN.email, photoURL: "", personaId: ids.pForeign, createdAt: at }),
    db.doc(`personas/${ids.pA}`).create({ nombre: "Ana", apellido: "Canónica", emailContacto: ACCOUNT.email, createdAt: at }),
    db.doc(`personas/${ids.pB}`).create({ nombre: "Bea", apellido: "Canónica", emailContacto: ACCOUNT.email, createdAt: at }),
    db.doc(`personas/${ids.pC}`).create({ nombre: "Carla", apellido: "Sucesiva", emailContacto: ACCOUNT.email, createdAt: at }),
    db.doc(`personas/${ids.pOwner}`).create({ nombre: "Olga", apellido: "Owner", emailContacto: OWNER.email, createdAt: at }),
    db.doc(`personas/${ids.pForeign}`).create({ nombre: "Fina", apellido: "Ajena", emailContacto: FOREIGN.email, createdAt: at }),
    db.doc(`accountIdentities/${ACCOUNT.uid}`).create({ accountId: ACCOUNT.uid, primaryPersonId: ids.pA, state: "MIRRORED_SINGLE", identityRevision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 }),
    db.doc(`personIdentityAssignments/${ids.pA}`).create({ personId: ids.pA, accountId: ACCOUNT.uid, state: "ACTIVE", source: "SELF_BOOTSTRAP", assignedAt: at, schemaVersion: 1 }),
    db.doc(`groups/${ids.group}`).create({ nombre: "Club conflicto canónico", deporte: "voleibol", ownerId: OWNER.uid, estado: "activo", ownershipRevision: 1, createdAt: at, schemaVersion: 3 }),
    db.doc(`seasons/${ids.season}`).create({ nombre: "Temporada canónica", groupId: ids.group, fechaInicio: "2026-11-01", estado: "abierta", createdAt: at, schemaVersion: 1 }),
    db.doc(`openSeasonGuards/${ids.group}`).create({ seasonId: ids.season, openedAt: at, guardVersion: 2 }),
    db.doc(`groups/${ids.selfGroup}`).create({ nombre: "Club permiso compatible", deporte: "voleibol", ownerId: OWNER.uid, estado: "activo", ownershipRevision: 1, createdAt: at, schemaVersion: 3 }),
    db.doc(`seasons/${ids.selfSeason}`).create({ nombre: "Temporada permiso", groupId: ids.selfGroup, fechaInicio: "2026-11-01", estado: "abierta", createdAt: at, schemaVersion: 1 }),
    db.doc(`openSeasonGuards/${ids.selfGroup}`).create({ seasonId: ids.selfSeason, openedAt: at, guardVersion: 2 }),
    db.doc(`groups/${ids.historyGroup}`).create({ nombre: "Club histórico", deporte: "voleibol", ownerId: OWNER.uid, estado: "archivado", ownershipRevision: 1, createdAt: at, archivedAt: at, schemaVersion: 4 }),
    db.doc(`seasons/${ids.historySeason}`).create({ nombre: "Temporada histórica", groupId: ids.historyGroup, fechaInicio: "2025-01-01", estado: "cerrada", createdAt: at, closedAt: at, closedBy: OWNER.uid, schemaVersion: 2 }),
  ]);

  const membershipRepository = createFirestoreMembershipRepository({ db });
  const groupRepository = createFirestoreGroupRepository({ db });
  const seasonCapability = createGroupJoinRequestSeasonCapability({ db });
  const rosterGroup = createGroupRosterContextCapability({ db });
  const rosterPerson = createActiveGroupMemberPersonCapability({ db });
  const counter = createFirestoreActiveRosterCounter({ db, membershipRepository, groupCapability: rosterGroup, now: () => at });
  const search = createFirestoreActiveRosterSearchProjection({ db, membershipRepository, groupCapability: rosterGroup, personCapability: rosterPerson, now: () => at });
  const lifecycle = createFirestoreMembershipLifecycleGuard({ db, groupRepository, seasonCapability, activeRosterCounter: counter, activeRosterSearchProjection: search, now: () => at });
  const writer = createFirestoreActiveMembershipGuard({ db, groupRepository, seasonCapability, activeRosterCounter: counter, activeRosterSearchProjection: search, now: () => at });

  async function createCanonicalMembership(membershipId, personId, groupId, seasonId) {
    const membership = buildMembership({ membershipId, personId, groupId, seasonId });
    const idempotencyKey = `seed-${membershipId}`;
    const result = await writer.confirmActiveMembership({
      userId: OWNER.uid,
      membership,
      guardId: activeMembershipGuardId(groupId, personId),
      lifecycleGuardId: membershipLifecycleGuardId(groupId, personId),
      idempotencyKeyHash: hashMembershipIdempotencyKey(OWNER.uid, groupId, personId, idempotencyKey),
      requestHash: hashMembershipRequest(OWNER.uid, personId, groupId, seasonId),
      membershipRepository,
      lifecycleGuard: lifecycle,
    });
    if (result.outcome !== "CREATED_ACTIVE") throw new Error(`Unexpected membership fixture outcome: ${result.outcome}`);
  }

  await createCanonicalMembership(ids.mA, ids.pA, ids.group, ids.season);
  await createCanonicalMembership(ids.mB, ids.pB, ids.group, ids.season);
  await createCanonicalMembership(ids.mSelf, ids.pB, ids.selfGroup, ids.selfSeason);
  const groupRoster = await counter.readOrBuild({ userId: OWNER.uid, groupId: ids.group, force: false });
  const selfRoster = await counter.readOrBuild({ userId: OWNER.uid, groupId: ids.selfGroup, force: false });
  if (groupRoster.status !== "READY" || groupRoster.total !== 2 || selfRoster.status !== "READY" || selfRoster.total !== 1) {
    throw new Error("Canonical roster fixture invariant failed");
  }

  const historyPeriod = membershipRepository.periodId(ids.mHistory, 1);
  await db.doc(`memberships/${ids.mHistory}`).create({ personId: ids.pC, groupId: ids.historyGroup, seasonId: ids.historySeason,
    estado: "finalizada", fechaIngreso: at, createdAt: at, fechaEgreso: T.fromDate(new Date("2026-11-02T12:00:00.000Z")), latestPeriodId: historyPeriod, periodCount: 1, schemaVersion: 3 });
  await db.doc(`memberships/${ids.mHistory}/validityPeriods/${historyPeriod}`).create({ ordinal: 1, estado: "cerrado", startedAt: at, endedAt: T.fromDate(new Date("2026-11-02T12:00:00.000Z")), periodSchemaVersion: 1 });
  await db.doc(`membershipLifecycleGuards/${membershipLifecycleGuardId(ids.historyGroup, ids.pC)}`).create({ membershipId: ids.mHistory, personId: ids.pC, groupId: ids.historyGroup, seasonId: ids.historySeason, rootState: "finalized", lastActivationOrdinal: 1, finalizedAt: T.fromDate(new Date("2026-11-02T12:00:00.000Z")), lifecycleGuardVersion: 3 });

  const paymentBase = (_paymentId, membershipId, personId, amountMinor, paidMinor) => ({ groupId: ids.group, seasonId: ids.season,
    membershipId, personId, conceptId: "iux11c3-clean-concept", conceptSnapshot: { version: 1, name: "Cuota demo", kind: "MONTHLY", currency: "ARS", defaultAmountMinor: amountMinor },
    amountMinor, dueDate: "2026-12-15", generationIntentId: "iux11c3-clean-generation", payloadHash: "a".repeat(64), periodKey: "2026-12",
    createdAt: at, estado: paidMinor ? "PARTIAL" : "PENDING", economicState: paidMinor ? "PARTIAL" : "PENDING",
    confirmedIncomeMinor: paidMinor, reversedIncomeMinor: 0, netConfirmedIncomeMinor: paidMinor, balanceMinor: amountMinor - paidMinor, economicRevision: 2, schemaVersion: 2 });
  const paymentA = "iux11c3-clean-payment-a"; const paymentB = "iux11c3-clean-payment-b";
  const receiptA = "iux11c3-clean-receipt-a"; const lineA = "iux11c3-clean-line-a";
  await Promise.all([
    db.doc("groupChargeConcepts/iux11c3-clean-concept").create({ groupId: ids.group, name: "Cuota demo", kind: "MONTHLY", currency: "ARS", defaultAmountMinor: 10000, estado: "ACTIVE", version: 1, createdAt: at, updatedAt: at, schemaVersion: 1 }),
    db.doc(`payments/${paymentA}`).create(paymentBase(paymentA, ids.mA, ids.pA, 10000, 4000)),
    db.doc(`payments/${paymentB}`).create(paymentBase(paymentB, ids.mB, ids.pB, 12000, 0)),
    db.doc(`paymentDeliveries/${receiptA}`).create({ receiptId: receiptA, origin: "ADMINISTRATIVE", groupId: ids.group, seasonId: ids.season, membershipId: ids.mA, personId: ids.pA,
      recordedByAccountId: OWNER.uid, recordedByKind: "OWNER", receivedOn: "2026-11-15", lines: [{ lineId: lineA, paymentId: paymentA, allocationMode: "PARTIAL", amountMinor: 4000, expectedBalanceMinor: 10000, expectedEconomicRevision: 1, conceptName: "Cuota demo", dueDate: "2026-12-15" }],
      totalMinor: 4000, applicationState: "APPLIED", resolvedNoticeIds: [], recordedAt: at, revision: 1, requestHash: "b".repeat(64), schemaVersion: 2 }),
    db.doc(`payments/${paymentA}/deliveryApplications/${lineA}`).create({ applicationId: lineA, paymentId: paymentA, source: { kind: "ADMINISTRATIVE", receiptId: receiptA }, lineId: lineA,
      appliedAmountMinor: 4000, applicationState: "APPLIED", appliedAt: at, appliedByAccountId: OWNER.uid, schemaVersion: 2 }),
  ]);

  for (const membershipId of [ids.mA, ids.mB, ids.mSelf]) {
    const root = await membershipRepository.getById(membershipId);
    if (!root || root.estado !== "activa" || root.schemaVersion !== 5 || root.periodCount !== 1) throw new Error(`Canonical Membership invariant failed: ${membershipId}`);
  }

  const grantA = "iux11c3-clean-treasury-grant"; const slotA = treasurySlotId(ids.group, ACCOUNT.uid);
  const selfGrant = "iux11c3-clean-self-grant"; const selfSlot = directPaymentSlotId(ids.selfGroup, ACCOUNT.uid);
  const mARoot = await membershipRepository.getById(ids.mA); const mSelfRoot = await membershipRepository.getById(ids.mSelf);
  await Promise.all([
    db.doc(`groupCapabilityGrants/${grantA}`).create({ grantId: grantA, capabilityId: "GROUP_TREASURY", groupId: ids.group, membershipId: ids.mA, validityAnchor: anchor(ids.mA, mARoot.latestPeriodId), personId: ids.pA, accountId: ACCOUNT.uid, ownerIdAtGrant: OWNER.uid, ownershipRevisionAtGrant: 1, state: "ACTIVE", grantedAt: at, grantedByAccountId: OWNER.uid, schemaVersion: 1 }),
    db.doc(`groupCapabilityGrantSlots/${slotA}`).create({ slotId: slotA, groupId: ids.group, capabilityId: "GROUP_TREASURY", accountId: ACCOUNT.uid, currentGrantId: grantA, membershipId: ids.mA, validityAnchor: anchor(ids.mA, mARoot.latestPeriodId), ownershipRevision: 1, updatedAt: at, schemaVersion: 1 }),
    db.doc(`groupCapabilityGrants/${selfGrant}`).create({ grantId: selfGrant, capabilityId: "GROUP_DIRECT_PAYMENT_RECORD", groupId: ids.selfGroup, membershipId: ids.mSelf, validityAnchor: anchor(ids.mSelf, mSelfRoot.latestPeriodId), personId: ids.pB, accountId: ACCOUNT.uid, ownerIdAtGrant: OWNER.uid, ownershipRevisionAtGrant: 1, state: "ACTIVE", grantedAt: at, grantedByAccountId: OWNER.uid, schemaVersion: 1 }),
    db.doc(`groupCapabilityGrantSlots/${selfSlot}`).create({ slotId: selfSlot, groupId: ids.selfGroup, capabilityId: "GROUP_DIRECT_PAYMENT_RECORD", accountId: ACCOUNT.uid, currentGrantId: selfGrant, membershipId: ids.mSelf, validityAnchor: anchor(ids.mSelf, mSelfRoot.latestPeriodId), ownershipRevision: 1, updatedAt: at, schemaVersion: 1 }),
  ]);

  async function candidate(personId, originGroupId, firstName, lastName) {
    await Promise.all([
      db.doc(`administrativePersonCustodies/${personId}`).create({ personId, state: "UNLINKED", originGroupId, emailRevision: 1, revision: 1, updatedAt: at, schemaVersion: 2 }),
      db.doc(`administrativePersonLinkCandidates/${personId}`).create({ personId, emailLookup: emailLookup(ACCOUNT.email), emailRevision: 1, firstName, lastName, originGroupId, custodyRevision: 1, updatedAt: at, schemaVersion: 1 }),
      db.doc(`administrativePersonLinkDecisions/${decisionId(ACCOUNT.uid, personId)}`).create({ accountId: ACCOUNT.uid, personId, decision: "RECOGNIZED_PENDING_MERGE", observedEmailRevision: 1, observedAccountEmailRevision: 1, decisionRevision: 1, decidedAt: at, schemaVersion: 1 }),
    ]);
  }
  await candidate(ids.pB, ids.group, "Bea", "Canónica");
  await candidate(ids.pC, ids.historyGroup, "Carla", "Sucesiva");

  const summary = (await db.doc(`activeRosterSummaries/${activeRosterSummaryId(ids.group, ids.season)}`).get()).data();
  const directPreparation = ["users/personas/identity/candidates", "groups/seasons/open-season guards", "finalized historical Membership", "economic obligations/receipt", "capability grants"];
  await db.doc("demoScenarios/iux11c3-clean").create({ projectId, accountId: ACCOUNT.uid, ownerId: OWNER.uid, foreignAccountId: FOREIGN.uid, ids, summary,
    preparation: { canonicalWriters: ["active Membership writer", "validity period/lifecycle guards", "roster counter", "roster search projection"], directFixtures: directPreparation }, createdAt: at, schemaVersion: 1 });

  console.log(JSON.stringify({ projectId, googleAccounts: { merge: ACCOUNT.email, owner: OWNER.email, foreign: FOREIGN.email }, ids,
    expected: { initialPrimary: ids.pA, selectedPrimary: ids.pB, retainedMembership: ids.mA, finalizedMembership: ids.mB, initialRoster: 2, finalRoster: 1, paymentABalance: 6000, paymentBBalance: 12000 },
    preparation: { canonicalWriters: ["Membership/period/guards/counter/search"], directFixtures: directPreparation }, passwordLogin: false }, null, 2));
}

if (require.main === module) main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });

module.exports = { main, PROJECT_ID, REVIEW_PROJECT_ID, ACCOUNT, OWNER, FOREIGN };
