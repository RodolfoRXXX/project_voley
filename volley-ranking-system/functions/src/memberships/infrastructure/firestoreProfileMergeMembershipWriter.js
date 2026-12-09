"use strict";

const { Timestamp } = require("firebase-admin/firestore");
const { finalizeMembership, hasPeriodMetadata } = require("../domain/membership");
const {
  activeMembershipGuardId,
  membershipLifecycleGuardId,
  membershipValidityPeriodId,
} = require("../application/membershipHashing");
const { assertMembershipCorrelated, hydrateActiveMembershipGuard } = require("./firestoreActiveMembershipGuard");
const { assertActiveLifecycleCorrelated, hydrateMembershipLifecycleGuard } = require("./firestoreMembershipLifecycleGuard");
const { createDashboardTaskOutboxCapability } = require("../../dashboardTasks/public/dashboardTaskOutboxCapability");
const { digest, IdentityMergeIncompatibleStateError, validId } = require("../../accountIdentities/domain/personMerge");

const RECEIPTS = "identityMergeEffectReceipts";

function createFirestoreProfileMergeMembershipWriter({
  db,
  membershipRepository,
  activeRosterCounter = null,
  activeRosterSearchProjection = null,
  now = () => Timestamp.now(),
}) {
  if (!db || !membershipRepository || typeof now !== "function") throw new TypeError("membership merge writer dependencies are required");
  const dashboardTasks = createDashboardTaskOutboxCapability({ db, now });

  async function finalizeForProfileMerge({ mergeId, effect }) {
    if (!validId(mergeId) || !effect || effect.kind !== "MEMBERSHIP" || !validId(effect.effectId)
      || !validId(effect.targetId) || !validId(effect.personId) || !validId(effect.groupId)
      || !validId(effect.seasonId) || !validId(effect.survivingMembershipId)) {
      throw new TypeError("membership merge effect is invalid");
    }
    return db.runTransaction(async (transaction) => {
      const receiptRef = db.collection(RECEIPTS).doc(effect.effectId);
      const receipt = await transaction.get(receiptRef);
      if (receipt.exists) {
        const value = receipt.data();
        if (value.mergeId !== mergeId || value.effectKind !== "MEMBERSHIP" || value.targetId !== effect.targetId
          || value.requestHash !== digest(effect) || value.outcome !== "PROFILE_MERGE_FINALIZED") {
          throw new IdentityMergeIncompatibleStateError("Membership merge receipt is incompatible");
        }
        return Object.freeze({ outcome: value.outcome, recovered: true });
      }
      const [rootSnapshot, survivingSnapshot] = await transaction.getAll(
        membershipRepository.reference(effect.targetId),
        membershipRepository.reference(effect.survivingMembershipId),
      );
      const membership = membershipRepository.fromSnapshot(rootSnapshot);
      const surviving = membershipRepository.fromSnapshot(survivingSnapshot);
      if (!membership || membership.estado !== "activa" || membership.personId !== effect.personId
        || membership.groupId !== effect.groupId || membership.seasonId !== effect.seasonId
        || membership.membershipId === effect.survivingMembershipId || !surviving
        || surviving.estado !== "activa" || surviving.groupId !== effect.groupId
        || surviving.seasonId !== effect.seasonId || surviving.personId === effect.personId) {
        throw new IdentityMergeIncompatibleStateError("Membership changed before profile merge finalization");
      }
      const activeId = activeMembershipGuardId(effect.groupId, effect.personId);
      const lifecycleId = membershipLifecycleGuardId(effect.groupId, effect.personId);
      const activeRef = db.collection("activeMembershipGuards").doc(activeId);
      const lifecycleRef = db.collection("membershipLifecycleGuards").doc(lifecycleId);
      const [activeSnapshot, lifecycleSnapshot] = await transaction.getAll(activeRef, lifecycleRef);
      const active = hydrateActiveMembershipGuard(activeSnapshot, { guardId: activeId, personId: effect.personId, groupId: effect.groupId });
      const lifecycle = hydrateMembershipLifecycleGuard(lifecycleSnapshot, { guardId: lifecycleId, personId: effect.personId, groupId: effect.groupId });
      const activePair = await transaction.get(membershipRepository.activePairQuery({ personId: effect.personId, groupId: effect.groupId }));
      if (activePair.size !== 1 || activePair.docs[0].id !== effect.targetId) {
        throw new IdentityMergeIncompatibleStateError("Active Membership exclusivity is incompatible");
      }
      const periods = await membershipRepository.requirePeriodIntegrity({ transaction, membership });
      const legacyRootWithoutGuard = !hasPeriodMetadata(membership) && !active && !lifecycle;
      if (!active && !legacyRootWithoutGuard) throw new IdentityMergeIncompatibleStateError("Active Membership guard is missing");
      if (active) {
        assertMembershipCorrelated(membership, active, periods.latestPeriod);
        if (lifecycle) assertActiveLifecycleCorrelated(membership, lifecycle, active, periods.latestPeriod);
      }
      const activationOrdinal = hasPeriodMetadata(membership) ? membership.periodCount : 1;
      const completedAt = now();
      const transition = finalizeMembership({
        membership,
        finalizedAt: completedAt,
        firstPeriodId: membershipValidityPeriodId(membership.membershipId, 1),
        firstPeriod: periods.firstPeriod,
        latestPeriod: periods.latestPeriod,
      });
      const dashboard = await dashboardTasks.prepare(transaction, {
        kind: "N31_AUDIENCE_CHANGED",
        idempotencyIdentity: effect.effectId,
        groupId: effect.groupId,
        resourceType: "MEMBERSHIP",
        resourceIds: [effect.targetId],
        fingerprintParts: [effect.targetId, "finalizada", "PROFILE_MERGE"],
      });
      const counter = activeRosterCounter ? await activeRosterCounter.prepareFinalization(transaction, membership, {
        legacyRootWithoutContribution: legacyRootWithoutGuard,
      }) : null;
      const search = activeRosterSearchProjection ? activeRosterSearchProjection.prepareFinalization(transaction, membership) : null;
      membershipRepository.persistTransition(transaction, transition);
      transaction.delete(activeRef);
      const lifecycleValue = {
        membershipId: membership.membershipId,
        personId: membership.personId,
        groupId: membership.groupId,
        seasonId: membership.seasonId,
        rootState: "finalized",
        lastActivationOrdinal: activationOrdinal,
        finalizedAt: completedAt,
        lifecycleGuardVersion: 3,
      };
      if (lifecycle) transaction.set(lifecycleRef, lifecycleValue);
      else transaction.create(lifecycleRef, lifecycleValue);
      transaction.create(receiptRef, {
        receiptId: effect.effectId,
        mergeId,
        effectKind: "MEMBERSHIP",
        targetId: effect.targetId,
        requestHash: digest(effect),
        outcome: "PROFILE_MERGE_FINALIZED",
        publicReason: "Fusión de fichas",
        survivingMembershipId: effect.survivingMembershipId,
        sourceIntegrity: legacyRootWithoutGuard ? "LEGACY_ROOT_EXCLUSIVE" : "CANONICAL_GUARDS",
        completedAt,
        schemaVersion: 1,
      });
      dashboard.commit();
      counter?.commit();
      search?.commit();
      return Object.freeze({ outcome: "PROFILE_MERGE_FINALIZED", recovered: false });
    });
  }

  return Object.freeze({ finalizeForProfileMerge });
}

module.exports = { createFirestoreProfileMergeMembershipWriter };
