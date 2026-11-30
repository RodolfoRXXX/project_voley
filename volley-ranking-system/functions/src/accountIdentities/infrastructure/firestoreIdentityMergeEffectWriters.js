"use strict";

const { Timestamp } = require("firebase-admin/firestore");
const { digest, validId, IdentityMergeIncompatibleStateError } = require("../domain/personMerge");
const { pendingGroupJoinRequestGuardId } = require("../../groupJoinRequests/application/groupJoinRequestHashing");

const RECEIPTS = "identityMergeEffectReceipts";

function validTimestamp(value) {
  return value && typeof value.toDate === "function" && !Number.isNaN(value.toDate().getTime());
}

function createFirestoreIdentityMergeEffectWriters({ db, membershipWriter = null, now = () => Timestamp.now() }) {
  if (!db || typeof now !== "function") throw new TypeError("db and now are required");
  const receipts = db.collection(RECEIPTS);

  function receiptData({ mergeId, effect, completedAt, outcome }) {
    return {
      receiptId: effect.effectId,
      mergeId,
      effectKind: effect.kind,
      targetId: effect.targetId,
      requestHash: digest(effect),
      outcome,
      completedAt,
      schemaVersion: 1,
    };
  }

  function recoverReceipt(snapshot, mergeId, effect) {
    if (!snapshot.exists) return null;
    const value = snapshot.data();
    if (value?.receiptId !== effect.effectId || value.mergeId !== mergeId || value.effectKind !== effect.kind
      || value.targetId !== effect.targetId || value.requestHash !== digest(effect)
      || !validTimestamp(value.completedAt) || value.schemaVersion !== 1) {
      throw new IdentityMergeIncompatibleStateError("Merge effect receipt is incompatible");
    }
    return Object.freeze({ outcome: value.outcome, recovered: true });
  }

  async function terminalizeAdmission({ mergeId, effect }) {
    if (!["REQUEST", "INVITATION"].includes(effect.admissionType) || !validId(effect.targetId)
      || !validId(effect.personId) || !validId(effect.groupId)
      || effect.resolution !== "TERMINATE_REDUNDANT" || !validId(effect.conflictRef)) {
      throw new TypeError("admission effect is invalid");
    }
    return db.runTransaction(async (transaction) => {
      const receiptRef = receipts.doc(effect.effectId);
      const existing = recoverReceipt(await transaction.get(receiptRef), mergeId, effect);
      if (existing) return existing;
      const collection = effect.admissionType === "REQUEST" ? "groupJoinRequests" : "groupInvitations";
      const rootRef = db.collection(collection).doc(effect.targetId);
      const guardRef = db.collection("pendingGroupJoinRequestGuards").doc(pendingGroupJoinRequestGuardId(effect.groupId, effect.personId));
      const coordinationRef = db.collection(effect.admissionType === "REQUEST"
        ? "groupJoinRequestApprovalCoordinations" : "groupInvitationAcceptanceCoordinations").doc(effect.targetId);
      const [root, guard, coordination] = await transaction.getAll(rootRef, guardRef, coordinationRef);
      const value = root.data();
      const pending = effect.admissionType === "REQUEST" ? value?.estado === "pendiente" : value?.status === "pending";
      if (!root.exists || value.personId !== effect.personId || value.groupId !== effect.groupId || !pending) {
        throw new IdentityMergeIncompatibleStateError("Admission changed before consolidation");
      }
      const guardValue = guard.data();
      const guardMatches = guard.exists && guardValue.personId === effect.personId && guardValue.groupId === effect.groupId
        && (effect.admissionType === "REQUEST"
          ? guardValue.requestId === effect.targetId && guardValue.guardVersion === 1
          : guardValue.resourceId === effect.targetId && guardValue.guardVersion === 2 && guardValue.kind === "GROUP_INVITATION");
      if (!guardMatches) throw new IdentityMergeIncompatibleStateError("Admission guard is incompatible");
      if (coordination.exists) throw new IdentityMergeIncompatibleStateError("Admission decision is already in progress");
      const completedAt = now();
      if (effect.admissionType === "REQUEST") {
        transaction.update(rootRef, {
          estado: "identity_consolidated", consolidatedAt: completedAt, consolidationMergeId: mergeId,
          consolidationReason: "IDENTITY_CONSOLIDATED", schemaVersion: 5,
        });
      } else {
        transaction.update(rootRef, {
          status: "identity_consolidated", consolidatedAt: completedAt, consolidationMergeId: mergeId,
          consolidationReason: "IDENTITY_CONSOLIDATED", schemaVersion: 3,
        });
      }
      transaction.delete(guardRef);
      transaction.create(receiptRef, receiptData({ mergeId, effect, completedAt, outcome: "IDENTITY_CONSOLIDATED" }));
      return Object.freeze({ outcome: "IDENTITY_CONSOLIDATED", recovered: false });
    });
  }

  async function revokeCapability({ mergeId, effect }) {
    if (!validId(effect.targetId) || !validId(effect.accountId) || !validId(effect.groupId)
      || !validId(effect.capabilityId)) throw new TypeError("capability effect is invalid");
    return db.runTransaction(async (transaction) => {
      const receiptRef = receipts.doc(effect.effectId);
      const existing = recoverReceipt(await transaction.get(receiptRef), mergeId, effect);
      if (existing) return existing;
      const grantRef = db.collection("groupCapabilityGrants").doc(effect.targetId);
      const grant = await transaction.get(grantRef);
      const value = grant.data();
      if (!grant.exists || value.grantId !== effect.targetId || value.accountId !== effect.accountId
        || value.groupId !== effect.groupId || value.capabilityId !== effect.capabilityId || value.state !== "ACTIVE") {
        throw new IdentityMergeIncompatibleStateError("Capability changed before consolidation");
      }
      const slotQuery = db.collection("groupCapabilityGrantSlots")
        .where("currentGrantId", "==", effect.targetId).limit(2);
      const slots = await transaction.get(slotQuery);
      if (slots.size > 1) throw new IdentityMergeIncompatibleStateError("Capability has multiple active slots");
      const completedAt = now();
      transaction.update(grantRef, { state: "REVOKED", revokedAt: completedAt, revokedByAccountId: effect.accountId });
      if (!slots.empty) transaction.delete(slots.docs[0].ref);
      transaction.create(receiptRef, receiptData({ mergeId, effect, completedAt, outcome: "PROFILE_MERGE_SELF_CONFLICT" }));
      return Object.freeze({ outcome: "PROFILE_MERGE_SELF_CONFLICT", recovered: false });
    });
  }

  async function execute({ mergeId, effect }) {
    if (!validId(mergeId) || !effect || !validId(effect.effectId) || !validId(effect.targetId)) {
      throw new TypeError("valid merge effect is required");
    }
    if (effect.kind === "ADMISSION") return terminalizeAdmission({ mergeId, effect });
    if (effect.kind === "CAPABILITY") return revokeCapability({ mergeId, effect });
    if (effect.kind === "MEMBERSHIP" && membershipWriter?.finalizeForProfileMerge) {
      return membershipWriter.finalizeForProfileMerge({ mergeId, effect });
    }
    throw new TypeError("merge effect writer is unavailable");
  }

  return Object.freeze({ execute, recoverReceipt, revokeCapability, terminalizeAdmission });
}

module.exports = { RECEIPTS, createFirestoreIdentityMergeEffectWriters };
