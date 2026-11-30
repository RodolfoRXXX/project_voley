"use strict";

const { FieldPath, Timestamp } = require("firebase-admin/firestore");
const { InvalidGroupJoinRequestStateError, buildGroupJoinRequest } = require("../domain/groupJoinRequest");
const { isTransientDependencyError } = require("../../shared/application/transientDependencyError");
const { createDashboardTaskOutboxCapability } = require("../../dashboardTasks/public/dashboardTaskOutboxCapability");
const errors = require("../application/groupJoinRequestErrors");
const { decodeGroupJoinRequestCursor, encodeGroupJoinRequestCursor } = require("../application/groupJoinRequestCursor");
const { decodeOwnGroupJoinRequestCursor, encodeOwnGroupJoinRequestCursor } = require("../application/ownGroupJoinRequestCursor");
const {
  groupJoinRequestDecisionHash, groupJoinRequestDecisionIntentId, groupJoinRequestHash,
  groupJoinRequestIntentId, groupJoinRequestActivationIdempotencyHash,
  groupJoinRequestReactivationHash, pendingGroupJoinRequestGuardId,
  groupJoinRequestRenewalHash,
} = require("../application/groupJoinRequestHashing");

const {
  GroupJoinRequestActiveMembershipExistsError, GroupJoinRequestApprovalInProgressError,
  GroupJoinRequestConflictError, GroupJoinRequestDecisionAlreadyApprovedError,
  GroupJoinRequestDecisionAlreadyRejectedError, GroupJoinRequestDependencyUnavailableError,
  GroupJoinRequestError, GroupJoinRequestGroupIncompatibleError, GroupJoinRequestGroupNotAvailableError,
  GroupJoinRequestIdempotencyConflictError, GroupJoinRequestIncompatibleStateError,
  GroupJoinRequestMembershipReactivationRequiredError, GroupJoinRequestNotAuthorizedError,
  GroupJoinRequestMembershipSeasonNotReactivatableError, GroupJoinRequestMembershipReactivationSupersededError,
  GroupJoinRequestOpenSeasonRequiredError, GroupJoinRequestOwnerCannotRequestError,
  GroupJoinRequestInvitationPendingError,
  GroupJoinRequestRequestAlreadyPendingError, GroupJoinRequestRequestCancelledError,
  GroupJoinRequestRequestNotFoundError, GroupJoinRequestRequestNotPendingError,
  GroupJoinRequestSeasonIncompatibleError,
} = errors;

const GUARD_FIELDS = Object.freeze(["requestId", "personId", "groupId", "createdAt", "guardVersion"]);
const INTENT_FIELDS = Object.freeze(["requestId", "personId", "groupId", "requestHash", "createdAt", "intentVersion"]);
const DECISION_INTENT_V1_FIELDS = Object.freeze(["requestId", "personId", "groupId", "action", "requestedBy", "requestHash", "createdAt", "intentVersion"]);
const DECISION_INTENT_FIELDS = Object.freeze([...DECISION_INTENT_V1_FIELDS, "intentStatus"]);
const CONSUMED_DECISION_INTENT_FIELDS = Object.freeze([...DECISION_INTENT_FIELDS, "outcome", "consumedAt"]);
const COORDINATION_FIELDS = Object.freeze(["requestId", "personId", "groupId", "seasonId", "decisionIntentId", "requestedBy", "approvalEffect", "membershipId", "expectedActivationOrdinal", "createdAt", "coordinationVersion"]);
const RENEWAL_COORDINATION_FIELDS = Object.freeze([...COORDINATION_FIELDS.slice(0, -1), "previousMembershipId", "coordinationVersion"]);
const HASH = /^[a-f0-9]{64}$/;
function exact(data, expected) { if (!data || typeof data !== "object" || Array.isArray(data)) return false; const a = Object.keys(data).sort(); const b = [...expected].sort(); return a.length === b.length && !a.some((key, i) => key !== b[i]); }
function validId(value) { return typeof value === "string" && value && value.trim() === value && !value.includes("/") && Buffer.byteLength(value, "utf8") <= 1500; }
function validTimestamp(value) { return value && typeof value.toDate === "function" && !Number.isNaN(value.toDate().getTime()); }
function sameTime(a, b) { return validTimestamp(a) && validTimestamp(b) && a.toDate().getTime() === b.toDate().getTime(); }

function hydrateGuard(snapshot, { guardId, personId, groupId }) {
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  if (!exact(data, GUARD_FIELDS) || !validId(data.requestId) || data.personId !== personId || data.groupId !== groupId || !validTimestamp(data.createdAt) || data.guardVersion !== 1 || snapshot.id !== guardId || guardId !== pendingGroupJoinRequestGuardId(groupId, personId)) throw new GroupJoinRequestIncompatibleStateError();
  return Object.freeze(data);
}
function isInvitationGuard(snapshot, { guardId, personId, groupId }) {
  if (!snapshot.exists) return false;
  const data = snapshot.data();
  return snapshot.id === guardId && guardId === pendingGroupJoinRequestGuardId(groupId, personId)
    && data?.guardVersion === 2 && data.kind === "GROUP_INVITATION" && validId(data.resourceId)
    && data.personId === personId && data.groupId === groupId && validTimestamp(data.createdAt);
}
function hydrateIntent(snapshot) {
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  if (!exact(data, INTENT_FIELDS) || !validId(data.requestId) || !validId(data.personId) || !validId(data.groupId) || !HASH.test(data.requestHash || "") || !validTimestamp(data.createdAt) || data.intentVersion !== 1) throw new GroupJoinRequestIncompatibleStateError();
  return Object.freeze(data);
}
function hydrateDecisionIntent(snapshot) {
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  const v1 = data?.intentVersion === 1 && exact(data, DECISION_INTENT_V1_FIELDS);
  const pendingV2 = data?.intentVersion === 2 && data?.intentStatus === "pending" && exact(data, DECISION_INTENT_FIELDS);
  const consumedV2 = data?.intentVersion === 2 && data?.intentStatus === "consumed" && exact(data, CONSUMED_DECISION_INTENT_FIELDS);
  const pendingV3 = data?.intentVersion === 3 && data?.intentStatus === "pending" && exact(data, DECISION_INTENT_FIELDS);
  const consumedV3 = data?.intentVersion === 3 && data?.intentStatus === "consumed" && exact(data, CONSUMED_DECISION_INTENT_FIELDS);
  if ((!v1 && !pendingV2 && !consumedV2 && !pendingV3 && !consumedV3) || !validId(data.requestId) || !validId(data.personId) || !validId(data.groupId) || !["approve", "reject"].includes(data.action) || !validId(data.requestedBy) || !HASH.test(data.requestHash || "") || !validTimestamp(data.createdAt)
    || ((pendingV2 || consumedV2 || pendingV3 || consumedV3) && data.action !== "approve")
    || ((consumedV2 || consumedV3) && (!["APPROVED", "MEMBERSHIP_SEASON_NOT_REACTIVATABLE", "MEMBERSHIP_REACTIVATION_SUPERSEDED", "MEMBERSHIP_RENEWAL_SUPERSEDED"].includes(data.outcome) || !validTimestamp(data.consumedAt) || data.consumedAt.toDate().getTime() < data.createdAt.toDate().getTime()))) throw new GroupJoinRequestIncompatibleStateError();
  return Object.freeze(data);
}
function hydrateCoordination(snapshot) {
  if (!snapshot.exists) return null;
  const data = snapshot.data();
  const legacy = data?.coordinationVersion === 2 && exact(data, COORDINATION_FIELDS) && ["CREATE_MEMBERSHIP", "REACTIVATE_MEMBERSHIP"].includes(data.approvalEffect);
  const renewal = data?.coordinationVersion === 3 && exact(data, RENEWAL_COORDINATION_FIELDS) && data.approvalEffect === "RENEW_MEMBERSHIP" && validId(data.previousMembershipId) && data.previousMembershipId !== data.membershipId;
  if ((!legacy && !renewal) || snapshot.id !== data.requestId || !validId(data.requestId) || !validId(data.personId) || !validId(data.groupId) || !validId(data.seasonId) || !validId(data.decisionIntentId) || !validId(data.requestedBy) || !validId(data.membershipId) || !Number.isSafeInteger(data.expectedActivationOrdinal) || data.expectedActivationOrdinal < 1 || (["CREATE_MEMBERSHIP", "RENEW_MEMBERSHIP"].includes(data.approvalEffect) && data.expectedActivationOrdinal !== 1) || !validTimestamp(data.createdAt)) throw new GroupJoinRequestIncompatibleStateError();
  return Object.freeze(data);
}
function resolvePending(snapshot, guard, context) {
  if (snapshot.size > 1) throw new GroupJoinRequestIncompatibleStateError();
  const request = snapshot.empty ? null : context.repository.fromSnapshot(snapshot.docs[0]);
  if (!request && !guard) return null;
  if (!request || !guard || request.requestId !== guard.requestId || request.personId !== guard.personId || request.groupId !== guard.groupId || request.personId !== context.personId || request.groupId !== context.groupId || !sameTime(request.createdAt, guard.createdAt)) throw new GroupJoinRequestIncompatibleStateError();
  return request;
}
function assertDecisionIntent(intent, id, request, action, requestedBy) {
  if (!intent || !id || intent.requestId !== request.requestId || intent.personId !== request.personId || intent.groupId !== request.groupId || intent.action !== action || (requestedBy && intent.requestedBy !== requestedBy) || intent.requestHash !== groupJoinRequestDecisionHash(request.requestId, request.personId, request.groupId, action)) throw new GroupJoinRequestIncompatibleStateError();
}
function assertCoordination(coordination, request, intent, intentId) {
  if (!coordination || coordination.requestId !== request.requestId || coordination.personId !== request.personId || coordination.groupId !== request.groupId || coordination.decisionIntentId !== intentId || coordination.requestedBy !== intent.requestedBy || ![2, 3].includes(intent.intentVersion) || intent.intentVersion !== coordination.coordinationVersion || intent.intentStatus !== "pending" || coordination.createdAt.toDate().getTime() < intent.createdAt.toDate().getTime()) throw new GroupJoinRequestIncompatibleStateError();
}
function assertAlias(intent, request, action, userId) {
  if (!intent) return;
  if (intent.requestId !== request.requestId || intent.personId !== request.personId || intent.groupId !== request.groupId || intent.action !== action || intent.requestedBy !== userId || intent.requestHash !== groupJoinRequestDecisionHash(request.requestId, request.personId, request.groupId, action)) throw new GroupJoinRequestIdempotencyConflictError();
}
function mapFailure(error) {
  if (error instanceof GroupJoinRequestError) return error;
  if (error instanceof InvalidGroupJoinRequestStateError) return new GroupJoinRequestIncompatibleStateError({ cause: error });
  const reason = error?.reason;
  if (reason === "MEMBERSHIP_ALREADY_EXISTS") return new GroupJoinRequestActiveMembershipExistsError({ cause: error });
  if (reason === "MEMBERSHIP_REACTIVATION_REQUIRED") return new GroupJoinRequestMembershipReactivationRequiredError({ cause: error });
  if (reason === "MEMBERSHIP_SEASON_NOT_REACTIVATABLE") return new GroupJoinRequestMembershipSeasonNotReactivatableError({ cause: error });
  if (reason === "MEMBERSHIP_REACTIVATION_SUPERSEDED") return new GroupJoinRequestMembershipReactivationSupersededError({ cause: error });
  if (reason === "MEMBERSHIP_RENEWAL_SUPERSEDED") return new errors.GroupJoinRequestMembershipRenewalSupersededError({ cause: error });
  if (reason === "MEMBERSHIP_PREDECESSOR_INCOMPATIBLE") return new errors.GroupJoinRequestMembershipPredecessorIncompatibleError({ cause: error });
  if (reason === "OPEN_SEASON_REQUIRED") return new GroupJoinRequestOpenSeasonRequiredError({ cause: error });
  if (reason === "SEASON_INCOMPATIBLE") return new GroupJoinRequestSeasonIncompatibleError({ cause: error });
  if (reason === "GROUP_INCOMPATIBLE" || reason === "GROUP_NOT_FOUND") return new GroupJoinRequestGroupIncompatibleError({ cause: error });
  if (reason === "NOT_AUTHORIZED") return new errors.GroupJoinRequestGroupNotAccessibleError({ cause: error });
  if (reason === "INCOMPATIBLE_STATE") return new errors.GroupJoinRequestMembershipIncompatibleStateError({ cause: error });
  if (reason === "CONFLICT") return new GroupJoinRequestConflictError({ cause: error });
  if (reason === "DEPENDENCY_UNAVAILABLE" || isTransientDependencyError(error)) return new GroupJoinRequestDependencyUnavailableError({ cause: error });
  if ([10, "10", "aborted", "ABORTED"].includes(error?.code)) return new GroupJoinRequestConflictError({ cause: error });
  return error;
}

function createFirestoreGroupJoinRequestStore({ db, groupCapability, publicationCapability, seasonCapability, personCapability, membershipCapability, repository }) {
  if (!db || !groupCapability || !publicationCapability || !seasonCapability || !personCapability || !membershipCapability || !repository) throw new TypeError("Group join request store dependencies are required");
  const guardRef = (groupId, personId) => db.collection("pendingGroupJoinRequestGuards").doc(pendingGroupJoinRequestGuardId(groupId, personId));
  const intentRef = (userId, key) => db.collection("groupJoinRequestIntents").doc(groupJoinRequestIntentId(userId, key));
  const decisionIntentRef = (userId, key) => db.collection("groupJoinRequestDecisionIntents").doc(groupJoinRequestDecisionIntentId(userId, key));
  const coordinationRef = (requestId) => db.collection("groupJoinRequestApprovalCoordinations").doc(requestId);
  const dashboardTasks = createDashboardTaskOutboxCapability({ db });
  const membershipInput = (request, coordination, authorizedBy) => ({
    requestId: request.requestId, decisionIntentId: coordination.decisionIntentId, authorizedBy,
    personId: request.personId, groupId: request.groupId, seasonId: coordination.seasonId,
    membershipId: coordination.membershipId, expectedActivationOrdinal: coordination.expectedActivationOrdinal,
    idempotencyKeyHash: groupJoinRequestActivationIdempotencyHash(coordination.decisionIntentId, coordination.membershipId, coordination.expectedActivationOrdinal),
    approvalEffect: coordination.approvalEffect,
    requestHash: coordination.approvalEffect === "RENEW_MEMBERSHIP"
      ? groupJoinRequestRenewalHash(request.requestId, request.personId, request.groupId, coordination.seasonId, coordination.membershipId, coordination.previousMembershipId, coordination.expectedActivationOrdinal)
      : groupJoinRequestReactivationHash(request.requestId, request.personId, request.groupId, coordination.seasonId, coordination.membershipId, coordination.expectedActivationOrdinal),
    ...(coordination.approvalEffect === "RENEW_MEMBERSHIP" ? { previousMembershipId: coordination.previousMembershipId } : {}),
  });
  const createDecisionIntent = (transaction, ref, request, action, userId, createdAt, intentVersion = 2) => transaction.create(ref, action === "approve"
    ? { requestId: request.requestId, personId: request.personId, groupId: request.groupId, action, requestedBy: userId, requestHash: groupJoinRequestDecisionHash(request.requestId, request.personId, request.groupId, action), createdAt, intentStatus: "pending", intentVersion }
    : { requestId: request.requestId, personId: request.personId, groupId: request.groupId, action, requestedBy: userId, requestHash: groupJoinRequestDecisionHash(request.requestId, request.personId, request.groupId, action), createdAt, intentVersion: 1 });
  const consumeDecisionIntent = (transaction, ref, intent, outcome, consumedAt) => transaction.set(ref, { requestId: intent.requestId, personId: intent.personId, groupId: intent.groupId, action: "approve", requestedBy: intent.requestedBy, requestHash: intent.requestHash, createdAt: intent.createdAt, intentStatus: "consumed", outcome, consumedAt, intentVersion: intent.intentVersion || 2 });

  async function candidateGroup(unitOfWork, groupId, userId) {
    const context = await groupCapability.getCandidateContext({ unitOfWork, groupId, userId });
    if (context?.status !== "available") throw new GroupJoinRequestGroupNotAvailableError();
    if (context.isOwner) throw new GroupJoinRequestOwnerCannotRequestError();
    return context.group;
  }
  async function ownedGroup(unitOfWork, groupId, userId) {
    const context = await groupCapability.getOwnedContext({ unitOfWork, groupId, userId });
    if (context?.status === "incompatible") throw new GroupJoinRequestGroupIncompatibleError();
    if (context?.status !== "owned") throw new errors.GroupJoinRequestGroupNotAccessibleError();
  }
  async function ownedGroupForHistory(unitOfWork, groupId, userId) {
    const context = await groupCapability.getOwnedHistoricalContext({ unitOfWork, groupId, userId });
    if (context?.status === "incompatible") throw new GroupJoinRequestGroupIncompatibleError();
    if (context?.status !== "owned") throw new errors.GroupJoinRequestGroupNotAccessibleError();
  }
  async function assertNoActiveMembership(unitOfWork, personId, groupId) {
    const context = await membershipCapability.getActiveContext({ unitOfWork, personId, groupId });
    if (context?.status === "incompatible") throw new GroupJoinRequestIncompatibleStateError();
    if (context?.status !== "absent") throw new GroupJoinRequestActiveMembershipExistsError();
  }
  async function assertExplorePublished(unitOfWork, groupId) {
    const context = await publicationCapability.getExploreContext({ unitOfWork, groupId });
    if (context?.status === "incompatible") throw new GroupJoinRequestGroupIncompatibleError();
    if (context?.status !== "published") throw new GroupJoinRequestGroupNotAvailableError();
  }
  async function readCanonicalIntent(transaction, request) {
    if (!["aprobada", "rechazada"].includes(request.estado)) return null;
    const ref = db.collection("groupJoinRequestDecisionIntents").doc(request.decisionIntentId);
    const intent = hydrateDecisionIntent(await transaction.get(ref));
    assertDecisionIntent(intent, request.decisionIntentId, request, request.estado === "aprobada" ? "approve" : "reject", request.decidedBy);
    if (intent.createdAt.toDate().getTime() > request.decidedAt.toDate().getTime()) throw new GroupJoinRequestIncompatibleStateError();
    if (request.estado === "aprobada" && [3, 4].includes(request.schemaVersion) && (![2, 3].includes(intent.intentVersion) || intent.intentStatus !== "consumed" || intent.outcome !== "APPROVED" || intent.consumedAt.toDate().getTime() < request.decidedAt.toDate().getTime())) throw new GroupJoinRequestIncompatibleStateError();
    return intent;
  }
  async function assertTerminal(transaction, request, guard, pending, coordination) {
    if (guard || pending || coordination) throw new GroupJoinRequestIncompatibleStateError();
    await readCanonicalIntent(transaction, request);
    if (request.estado === "aprobada") {
      if ([3, 4].includes(request.schemaVersion)) return Object.freeze({ membershipId: request.membershipId, seasonId: request.seasonId });
      const member = await membershipCapability.getHistoricalMembershipContext({ unitOfWork: transaction, personId: request.personId, groupId: request.groupId, membershipId: request.membershipId });
      if (member?.status !== "found") throw new GroupJoinRequestIncompatibleStateError();
      return member;
    }
    return null;
  }
  async function readCoordinationIntent(transaction, request, coordination) {
    if (!coordination) return null;
    const intent = hydrateDecisionIntent(await transaction.get(db.collection("groupJoinRequestDecisionIntents").doc(coordination.decisionIntentId)));
    assertDecisionIntent(intent, coordination.decisionIntentId, request, "approve", coordination.requestedBy);
    assertCoordination(coordination, request, intent, coordination.decisionIntentId);
    return intent;
  }
  async function composeOwnedPending(transaction, request, groupId) {
    const gRef = guardRef(groupId, request.personId); const cRef = coordinationRef(request.requestId);
    const [guardSnapshot, coordinationSnapshot] = await transaction.getAll(gRef, cRef);
    const pendingSnapshot = await transaction.get(repository.pendingPairQuery({ personId: request.personId, groupId }));
    const personContext = await personCapability.getOwnerProjection({ unitOfWork: transaction, personId: request.personId });
    const guard = hydrateGuard(guardSnapshot, { guardId: gRef.id, personId: request.personId, groupId });
    const authoritative = resolvePending(pendingSnapshot, guard, { repository, personId: request.personId, groupId });
    const coordination = hydrateCoordination(coordinationSnapshot);
    if (!authoritative || authoritative.requestId !== request.requestId || personContext?.status !== "found") throw new GroupJoinRequestIncompatibleStateError();
    let approvalEffect;
    if (coordination) { await readCoordinationIntent(transaction, request, coordination); approvalEffect = coordination.approvalEffect; }
    else {
      const membership = await membershipCapability.prepareForGroupJoinRequest({ unitOfWork: transaction, personId: request.personId, groupId });
      if (membership?.status === "absent") approvalEffect = "CREATE_MEMBERSHIP";
      else if (membership?.status === "finalized") {
        const openSeason = await seasonCapability.getOpenContextForOwnedGroup({ unitOfWork: transaction, groupId });
        if (openSeason?.status !== "open") throw new GroupJoinRequestIncompatibleStateError();
        if (openSeason.seasonId === membership.seasonId) approvalEffect = "REACTIVATE_MEMBERSHIP";
        else {
          const predecessorSeason = await seasonCapability.getSeasonContext({ unitOfWork: transaction, groupId, seasonId: membership.seasonId });
          if (predecessorSeason?.status !== "closed") throw new GroupJoinRequestIncompatibleStateError();
          approvalEffect = "RENEW_MEMBERSHIP";
        }
      }
      else throw new GroupJoinRequestIncompatibleStateError();
    }
    return { request, person: personContext.person, decisionStatus: coordination ? "APPROVAL_IN_PROGRESS" : "PENDING", approvalEffect };
  }

  async function phaseA({ userId, groupId, requestId, idempotencyKey, observe }) {
    return db.runTransaction(async (transaction) => {
      observe({ stage: "authorization", classification: "first-attempt" });
      await ownedGroup(transaction, groupId, userId);
      const requestSnapshot = await transaction.get(repository.reference(requestId));
      if (!requestSnapshot.exists || requestSnapshot.data()?.groupId !== groupId) throw new GroupJoinRequestRequestNotFoundError();
      const request = repository.fromSnapshot(requestSnapshot);
      const aliasRef = decisionIntentRef(userId, idempotencyKey);
      const gRef = guardRef(groupId, request.personId);
      const cRef = coordinationRef(requestId);
      const [aliasSnapshot, guardSnapshot, coordinationSnapshot] = await transaction.getAll(aliasRef, gRef, cRef);
      const pendingSnapshot = await transaction.get(repository.pendingPairQuery({ personId: request.personId, groupId }));
      const alias = hydrateDecisionIntent(aliasSnapshot);
      const guard = hydrateGuard(guardSnapshot, { guardId: gRef.id, personId: request.personId, groupId });
      const pending = resolvePending(pendingSnapshot, guard, { repository, personId: request.personId, groupId });
      const coordination = hydrateCoordination(coordinationSnapshot);
      if (request.estado !== "pendiente") {
        if (alias) assertAlias(alias, request, "approve", userId);
        const membership = await assertTerminal(transaction, request, guard, pending, coordination);
        if (request.estado === "aprobada") {
          return { terminal: true, outcome: "ALREADY_APPROVED", request, membership };
        }
        if (request.estado === "rechazada") throw new GroupJoinRequestDecisionAlreadyRejectedError();
        throw new GroupJoinRequestRequestCancelledError();
      }
      assertAlias(alias, request, "approve", userId);
      if (!pending || pending.requestId !== requestId || !guard) throw new GroupJoinRequestIncompatibleStateError();
      if (alias?.intentVersion === 2 && alias.intentStatus === "consumed") {
        if (coordination) throw new GroupJoinRequestIncompatibleStateError();
        if (alias.outcome === "MEMBERSHIP_SEASON_NOT_REACTIVATABLE") throw new GroupJoinRequestMembershipSeasonNotReactivatableError();
        if (alias.outcome === "MEMBERSHIP_REACTIVATION_SUPERSEDED") throw new GroupJoinRequestMembershipReactivationSupersededError();
        if (alias.outcome === "MEMBERSHIP_RENEWAL_SUPERSEDED") throw new errors.GroupJoinRequestMembershipRenewalSupersededError();
        throw new GroupJoinRequestIncompatibleStateError();
      }
      if (coordination) {
        const intent = await readCoordinationIntent(transaction, request, coordination);
        const activation = await membershipCapability.getActivationContext({
          unitOfWork: transaction,
          personId: request.personId,
          groupId,
          seasonId: coordination.seasonId,
          membershipId: coordination.membershipId,
          expectedActivationOrdinal: coordination.expectedActivationOrdinal,
          ...(coordination.approvalEffect === "RENEW_MEMBERSHIP" ? { previousMembershipId: coordination.previousMembershipId } : {}),
        });
        if (!["activation-absent", "activation-open", "activation-closed"].includes(activation?.status)) {
          throw new GroupJoinRequestIncompatibleStateError();
        }
        if (activation.status !== "activation-absent") {
          observe({ stage: "claim", classification: "recovery" });
          return { terminal: false, request, coordination };
        }
        const season = await seasonCapability.assertOpenSeasonForMembership({ unitOfWork: transaction, groupId, seasonId: coordination.seasonId });
        const releaseProjection = season?.status === "open" ? null : await dashboardTasks.prepare(transaction, { kind: "N20_COORDINATION_RELEASED",
          idempotencyIdentity: `${coordination.decisionIntentId}:season:${season?.status || "unknown"}`, groupId,
          resourceType: "GROUP_JOIN_REQUEST", resourceIds: [requestId], fingerprintParts: [requestId, "pendiente"] });
        if (season?.status === "absent") {
          if (coordination.approvalEffect === "REACTIVATE_MEMBERSHIP") {
            consumeDecisionIntent(transaction, aliasRef, intent, "MEMBERSHIP_SEASON_NOT_REACTIVATABLE", Timestamp.now());
            transaction.delete(cRef);
            releaseProjection.commit();
            return { terminal: false, failure: "MEMBERSHIP_SEASON_NOT_REACTIVATABLE" };
          }
          transaction.delete(cRef);
          releaseProjection.commit();
          return { terminal: false, failure: "OPEN_SEASON_REQUIRED" };
        }
        if (season?.status !== "open") {
          if (coordination.approvalEffect === "REACTIVATE_MEMBERSHIP") {
            consumeDecisionIntent(transaction, aliasRef, intent, "MEMBERSHIP_SEASON_NOT_REACTIVATABLE", Timestamp.now());
            transaction.delete(cRef);
            releaseProjection.commit();
            return { terminal: false, failure: "MEMBERSHIP_SEASON_NOT_REACTIVATABLE" };
          }
          transaction.delete(cRef);
          releaseProjection.commit();
          return { terminal: false, failure: "SEASON_INCOMPATIBLE" };
        }
        observe({ stage: "claim", classification: "recovery" });
        return { terminal: false, request, coordination };
      }
      const membership = await membershipCapability.prepareForGroupJoinRequest({ unitOfWork: transaction, personId: request.personId, groupId });
      if (membership?.status === "active") throw new GroupJoinRequestActiveMembershipExistsError();
      if (!membership || !["absent", "finalized"].includes(membership.status)) throw new GroupJoinRequestIncompatibleStateError();
      let seasonId; let approvalEffect; let membershipId = membership.membershipId; let expectedActivationOrdinal = membership.nextActivationOrdinal; let previousMembershipId;
      if (membership.status === "absent") {
        const season = await seasonCapability.getOpenContextForOwnedGroup({ unitOfWork: transaction, groupId });
        if (season?.status === "absent") throw new GroupJoinRequestOpenSeasonRequiredError();
        if (season?.status !== "open") throw new GroupJoinRequestSeasonIncompatibleError();
        seasonId = season.seasonId; approvalEffect = "CREATE_MEMBERSHIP";
      } else {
        const openSeason = await seasonCapability.getOpenContextForOwnedGroup({ unitOfWork: transaction, groupId });
        if (openSeason?.status === "absent") throw new GroupJoinRequestOpenSeasonRequiredError();
        if (openSeason?.status !== "open") throw new GroupJoinRequestSeasonIncompatibleError();
        if (openSeason.seasonId === membership.seasonId) {
          seasonId = membership.seasonId; approvalEffect = "REACTIVATE_MEMBERSHIP";
        } else {
          const predecessorSeason = await seasonCapability.getSeasonContext({ unitOfWork: transaction, groupId, seasonId: membership.seasonId });
          if (predecessorSeason?.status !== "closed") throw new errors.GroupJoinRequestMembershipPredecessorIncompatibleError();
          seasonId = openSeason.seasonId; approvalEffect = "RENEW_MEMBERSHIP"; previousMembershipId = membership.membershipId;
          membershipId = membership.renewalMembershipId; expectedActivationOrdinal = 1;
        }
      }
      const createdAt = Timestamp.now();
      const coordinationVersion = approvalEffect === "RENEW_MEMBERSHIP" ? 3 : 2;
      const projection = await dashboardTasks.prepare(transaction, { kind: "N20_COORDINATION_STARTED", idempotencyIdentity: aliasRef.id,
        groupId, resourceType: "GROUP_JOIN_REQUEST", resourceIds: [requestId], fingerprintParts: [requestId, "approval-in-progress"] });
      if (!alias) createDecisionIntent(transaction, aliasRef, request, "approve", userId, createdAt, coordinationVersion);
      else if (alias.intentVersion === 1) transaction.set(aliasRef, { ...alias, intentStatus: "pending", intentVersion: coordinationVersion });
      const coordinationData = { requestId, personId: request.personId, groupId, seasonId, decisionIntentId: aliasRef.id, requestedBy: userId, approvalEffect, membershipId, expectedActivationOrdinal, createdAt, ...(previousMembershipId ? { previousMembershipId } : {}), coordinationVersion };
      transaction.create(cRef, coordinationData);
      projection.commit();
      observe({ stage: "claim", classification: alias ? "retry" : "first-attempt" });
      return { terminal: false, request, coordination: coordinationData };
    });
  }

  async function phaseC({ userId, requestId, receipt, observe }) {
    return db.runTransaction(async (transaction) => {
      const requestSnapshot = await transaction.get(repository.reference(requestId));
      if (!requestSnapshot.exists) throw new GroupJoinRequestIncompatibleStateError();
      const request = repository.fromSnapshot(requestSnapshot);
      await ownedGroup(transaction, request.groupId, userId);
      const gRef = guardRef(request.groupId, request.personId);
      const cRef = coordinationRef(requestId);
      const [guardSnapshot, coordinationSnapshot] = await transaction.getAll(gRef, cRef);
      const pendingSnapshot = await transaction.get(repository.pendingPairQuery({ personId: request.personId, groupId: request.groupId }));
      const guard = hydrateGuard(guardSnapshot, { guardId: gRef.id, personId: request.personId, groupId: request.groupId });
      const pending = resolvePending(pendingSnapshot, guard, { repository, personId: request.personId, groupId: request.groupId });
      const coordination = hydrateCoordination(coordinationSnapshot);
      if (request.estado === "aprobada") {
        const membership = await assertTerminal(transaction, request, guard, pending, coordination);
        observe({ stage: "authoritative-reread", classification: "recovery" });
        return { outcome: "ALREADY_APPROVED", request, membership };
      }
      if (request.estado !== "pendiente" || !pending || !guard || !coordination) throw new GroupJoinRequestIncompatibleStateError();
      const intent = await readCoordinationIntent(transaction, request, coordination);
      if (receipt.membershipId !== coordination.membershipId || receipt.activationOrdinal !== coordination.expectedActivationOrdinal) throw new GroupJoinRequestIncompatibleStateError();
      const activation = await membershipCapability.getActivationContext({ unitOfWork: transaction, personId: request.personId, groupId: request.groupId, seasonId: coordination.seasonId, membershipId: coordination.membershipId, expectedActivationOrdinal: coordination.expectedActivationOrdinal, ...(coordination.approvalEffect === "RENEW_MEMBERSHIP" ? { previousMembershipId: coordination.previousMembershipId } : {}) });
      if (receipt.outcome === "REACTIVATION_SUPERSEDED" || activation?.status === "activation-closed") {
        const superseded = coordination.approvalEffect === "RENEW_MEMBERSHIP" ? "MEMBERSHIP_RENEWAL_SUPERSEDED" : "MEMBERSHIP_REACTIVATION_SUPERSEDED";
        const consumedAt = Timestamp.now(); const projection = await dashboardTasks.prepare(transaction, { kind: "N20_COORDINATION_RELEASED", idempotencyIdentity: `${coordination.decisionIntentId}:superseded`,
          groupId: request.groupId, resourceType: "GROUP_JOIN_REQUEST", resourceIds: [requestId], fingerprintParts: [requestId, "pendiente"] }); consumeDecisionIntent(transaction, db.collection("groupJoinRequestDecisionIntents").doc(coordination.decisionIntentId), intent, superseded, consumedAt); transaction.delete(cRef); projection.commit();
        observe({ stage: "release", classification: "recovery" });
        return { failure: superseded };
      }
      if (activation?.status !== "activation-open") throw new GroupJoinRequestIncompatibleStateError();
      const decidedAt = Timestamp.now();
      const approved = request.approveAfterMembership({ decisionIntentId: coordination.decisionIntentId, decidedBy: intent.requestedBy, decidedAt, membershipId: coordination.membershipId, seasonId: coordination.seasonId, approvalEffect: coordination.approvalEffect, membershipActivationOrdinal: coordination.expectedActivationOrdinal });
      const projection = await dashboardTasks.prepare(transaction, { kind: "N20_RESOLVED", idempotencyIdentity: coordination.decisionIntentId,
        groupId: request.groupId, resourceType: "GROUP_JOIN_REQUEST", resourceIds: [requestId], fingerprintParts: [requestId, "aprobada"] });
      repository.updateApproved(transaction, approved);
      consumeDecisionIntent(transaction, db.collection("groupJoinRequestDecisionIntents").doc(coordination.decisionIntentId), intent, "APPROVED", decidedAt);
      transaction.delete(gRef);
      transaction.delete(cRef);
      projection.commit();
      observe({ stage: "finalize", classification: receipt.outcome === "RECOVERED_ACTIVE" ? "recovery" : "first-attempt" });
      return { outcome: "APPROVED", request: approved, membership: { membershipId: coordination.membershipId, seasonId: coordination.seasonId } };
    });
  }

  async function releaseClaim({ userId, request, coordination, outcome, observe }) {
    return db.runTransaction(async (transaction) => {
      const currentSnapshot = await transaction.get(repository.reference(request.requestId));
      if (!currentSnapshot.exists) throw new GroupJoinRequestIncompatibleStateError();
      const current = repository.fromSnapshot(currentSnapshot);
      await ownedGroup(transaction, current.groupId, userId);
      const gRef = guardRef(current.groupId, current.personId);
      const cRef = coordinationRef(current.requestId);
      const [guardSnapshot, coordinationSnapshot] = await transaction.getAll(gRef, cRef);
      const pendingSnapshot = await transaction.get(repository.pendingPairQuery({ personId: current.personId, groupId: current.groupId }));
      const guard = hydrateGuard(guardSnapshot, { guardId: gRef.id, personId: current.personId, groupId: current.groupId });
      const pending = resolvePending(pendingSnapshot, guard, { repository, personId: current.personId, groupId: current.groupId });
      const persistedCoordination = hydrateCoordination(coordinationSnapshot);
      if (current.estado !== "pendiente" || !pending || !guard || !persistedCoordination || persistedCoordination.decisionIntentId !== coordination.decisionIntentId) throw new GroupJoinRequestIncompatibleStateError();
      const intent = await readCoordinationIntent(transaction, current, persistedCoordination);
      const membership = await membershipCapability.getActivationContext({ unitOfWork: transaction, personId: current.personId, groupId: current.groupId, seasonId: persistedCoordination.seasonId, membershipId: persistedCoordination.membershipId, expectedActivationOrdinal: persistedCoordination.expectedActivationOrdinal, ...(persistedCoordination.approvalEffect === "RENEW_MEMBERSHIP" ? { previousMembershipId: persistedCoordination.previousMembershipId } : {}) });
      if (membership?.status !== "activation-absent") throw new GroupJoinRequestIncompatibleStateError();
      const projection = await dashboardTasks.prepare(transaction, { kind: "N20_COORDINATION_RELEASED", idempotencyIdentity: `${persistedCoordination.decisionIntentId}:release:${outcome || "retry"}`,
        groupId: current.groupId, resourceType: "GROUP_JOIN_REQUEST", resourceIds: [current.requestId], fingerprintParts: [current.requestId, "pendiente"] });
      if (outcome) consumeDecisionIntent(transaction, db.collection("groupJoinRequestDecisionIntents").doc(persistedCoordination.decisionIntentId), intent, outcome, Timestamp.now());
      transaction.delete(cRef);
      projection.commit();
      observe({ stage: "release", classification: "recovery" });
    });
  }

  return {
    async releaseExpiredInvitation({ personId, groupId }) {
      return db.runTransaction(async (transaction) => {
        const gRef = guardRef(groupId, personId); const guardSnapshot = await transaction.get(gRef);
        if (!isInvitationGuard(guardSnapshot, { guardId: gRef.id, personId, groupId })) return false;
        const invitationRef = db.collection("groupInvitations").doc(guardSnapshot.data().resourceId);
        const invitation = await transaction.get(invitationRef);
        if (!invitation.exists || invitation.data().status !== "pending" || invitation.data().personId !== personId || invitation.data().groupId !== groupId) throw new GroupJoinRequestIncompatibleStateError();
        const season = await transaction.get(db.collection("seasons").doc(invitation.data().seasonId));
        if (season.exists && season.data().estado === "abierta") return false;
        const coordination = await transaction.get(db.collection("groupInvitationAcceptanceCoordinations").doc(invitation.id));
        if (coordination.exists) throw new GroupJoinRequestApprovalInProgressError();
        transaction.update(invitationRef, { status: "expired", expiredAt: Timestamp.now(), expireReason: "SEASON_CLOSED", schemaVersion: 2 });
        transaction.delete(gRef); return true;
      });
    },
    async preview({ userId, personId, groupId, source, observe = () => {} }) {
      try { return await db.runTransaction(async (transaction) => { observe({ stage: "candidate-context-check", classification: "first-attempt" }); if (source === "EXPLORE") await assertExplorePublished(transaction, groupId); const group = await candidateGroup(transaction, groupId, userId); if (personId) await assertNoActiveMembership(transaction, personId, groupId); observe({ stage: "context-confirmed", classification: "first-attempt" }); return group; }); }
      catch (error) { throw mapFailure(error); }
    },
    async create({ userId, personId, groupId, idempotencyKey, source, observe = () => {} }) {
      const requestId = repository.newId(); const requestedHash = groupJoinRequestHash(personId, groupId);
      try {
        return await db.runTransaction(async (transaction) => {
          observe({ stage: "candidate-context-check", classification: "first-attempt" });
          if (source === "EXPLORE") await assertExplorePublished(transaction, groupId);
          await candidateGroup(transaction, groupId, userId); await assertNoActiveMembership(transaction, personId, groupId);
          const iRef = intentRef(userId, idempotencyKey); const gRef = guardRef(groupId, personId);
          const [intentSnapshot, guardSnapshot] = await transaction.getAll(iRef, gRef);
          const pendingSnapshot = await transaction.get(repository.pendingPairQuery({ personId, groupId }));
          if (isInvitationGuard(guardSnapshot, { guardId: gRef.id, personId, groupId })) throw new GroupJoinRequestInvitationPendingError();
          const intent = hydrateIntent(intentSnapshot); const guard = hydrateGuard(guardSnapshot, { guardId: gRef.id, personId, groupId });
          const pending = resolvePending(pendingSnapshot, guard, { repository, personId, groupId });
          const referencedSnapshot = intent ? await transaction.get(repository.reference(intent.requestId)) : null;
          const referenced = referencedSnapshot ? repository.fromSnapshot(referencedSnapshot) : null;
          if (intent) {
            if (intent.requestHash !== requestedHash || intent.personId !== personId || intent.groupId !== groupId) throw new GroupJoinRequestIdempotencyConflictError();
            if (!referenced || referenced.personId !== personId || referenced.groupId !== groupId || !sameTime(referenced.createdAt, intent.createdAt)) throw new GroupJoinRequestIncompatibleStateError();
            if (referenced.estado === "pendiente" && (!pending || pending.requestId !== referenced.requestId)) throw new GroupJoinRequestIncompatibleStateError();
            const outcomes = { pendiente: "EXISTING_PENDING", cancelada: "EXISTING_CANCELLED", aprobada: "EXISTING_APPROVED", rechazada: "EXISTING_REJECTED", identity_consolidated: "EXISTING_CONSOLIDATED" };
            return { outcome: outcomes[referenced.estado], request: referenced, decisionStatus: referenced.estado === "pendiente" ? await this.readPendingDecisionStatus(transaction, referenced) : undefined };
          }
          if (pending) throw new GroupJoinRequestRequestAlreadyPendingError();
          const createdAt = Timestamp.now(); const request = buildGroupJoinRequest({ requestId, personId, groupId, createdAt });
          const projection = await dashboardTasks.prepare(transaction, { kind: "N20_CREATED", idempotencyIdentity: requestId,
            groupId, resourceType: "GROUP_JOIN_REQUEST", resourceIds: [requestId], fingerprintParts: [requestId, "pendiente"] });
          repository.createInitial(transaction, request); transaction.create(gRef, { requestId, personId, groupId, createdAt, guardVersion: 1 }); transaction.create(iRef, { requestId, personId, groupId, requestHash: requestedHash, createdAt, intentVersion: 1 });
          projection.commit();
          return { outcome: "CREATED_PENDING", request, decisionStatus: "PENDING" };
        });
      } catch (error) { throw mapFailure(error); }
    },
    async readPendingDecisionStatus(transaction, request) {
      const coordination = hydrateCoordination(await transaction.get(coordinationRef(request.requestId)));
      if (!coordination) return "PENDING";
      await readCoordinationIntent(transaction, request, coordination);
      return "APPROVAL_IN_PROGRESS";
    },
    async getCurrent({ personId, groupId, observe = () => {} }) {
      try { return await db.runTransaction(async (transaction) => { const gRef = guardRef(groupId, personId); const guardSnapshot = await transaction.get(gRef); const pendingSnapshot = await transaction.get(repository.pendingPairQuery({ personId, groupId })); if (isInvitationGuard(guardSnapshot, { guardId: gRef.id, personId, groupId })) { if (!pendingSnapshot.empty) throw new GroupJoinRequestIncompatibleStateError(); return null; } const guard = hydrateGuard(guardSnapshot, { guardId: gRef.id, personId, groupId }); const request = resolvePending(pendingSnapshot, guard, { repository, personId, groupId }); const decisionStatus = request ? await this.readPendingDecisionStatus(transaction, request) : null; observe({ stage: "authoritative-state-confirmed", classification: "first-attempt" }); return request ? { request, decisionStatus } : null; }); }
      catch (error) { throw mapFailure(error); }
    },
    async listMine({ userId, personId, pageSize, cursor, observe = () => {} }) {
      try {
        return await db.runTransaction(async (transaction) => {
          const position = cursor ? decodeOwnGroupJoinRequestCursor(cursor, personId) : null;
          let query = db.collection("groupJoinRequests").where("personId", "==", personId).where("estado", "==", "pendiente")
            .orderBy("createdAt", "desc").orderBy(FieldPath.documentId(), "desc");
          if (position) query = query.startAfter(new Timestamp(position.seconds, position.nanoseconds), position.requestId);
          const snapshot = await transaction.get(query.limit(pageSize + 1));
          const delivered = snapshot.docs.slice(0, pageSize).map(repository.fromSnapshot);
          const rows = [];
          for (const request of delivered) {
            const context = await groupCapability.getCandidateContext({ unitOfWork: transaction, groupId: request.groupId, userId });
            if (context?.status !== "available") throw new GroupJoinRequestGroupIncompatibleError();
            rows.push(Object.freeze({ request, group: context.group }));
          }
          const last = delivered.at(-1);
          observe({ stage: "own-pending-confirmed", classification: "first-attempt" });
          return Object.freeze({ rows: Object.freeze(rows), nextCursor: snapshot.size > pageSize && last ? encodeOwnGroupJoinRequestCursor({ personId, createdAt: last.createdAt, requestId: last.requestId }) : null });
        });
      } catch (error) { throw mapFailure(error); }
    },
    async cancel({ personId, groupId, requestId, observe = () => {} }) {
      try {
        return await db.runTransaction(async (transaction) => {
          const group = await groupCapability.getGroupContextForMembership({ unitOfWork: transaction, groupId });
          if (group?.status !== "active") throw new GroupJoinRequestGroupIncompatibleError();
          const requestSnapshot = await transaction.get(repository.reference(requestId));
          const raw = requestSnapshot.exists ? requestSnapshot.data() : null;
          if (!raw || raw.personId !== personId || raw.groupId !== groupId) throw new GroupJoinRequestRequestNotFoundError();
          const request = repository.fromSnapshot(requestSnapshot); const gRef = guardRef(groupId, personId); const cRef = coordinationRef(requestId);
          const [guardSnapshot, coordinationSnapshot] = await transaction.getAll(gRef, cRef);
          const pendingSnapshot = await transaction.get(repository.pendingPairQuery({ personId, groupId }));
          const guard = hydrateGuard(guardSnapshot, { guardId: gRef.id, personId, groupId }); const pending = resolvePending(pendingSnapshot, guard, { repository, personId, groupId }); const coordination = hydrateCoordination(coordinationSnapshot);
          if (coordination) await readCoordinationIntent(transaction, request, coordination);
          if (request.estado === "cancelada") { if (guard || pending || coordination) throw new GroupJoinRequestIncompatibleStateError(); return { outcome: "ALREADY_CANCELLED", request }; }
          if (request.estado === "aprobada") throw new GroupJoinRequestDecisionAlreadyApprovedError();
          if (request.estado === "rechazada") throw new GroupJoinRequestDecisionAlreadyRejectedError();
          if (request.estado !== "pendiente") throw new GroupJoinRequestRequestNotPendingError();
          if (!guard || !pending || pending.requestId !== requestId) throw new GroupJoinRequestIncompatibleStateError();
          if (coordination) throw new GroupJoinRequestApprovalInProgressError();
          const cancelled = request.cancel(Timestamp.now());
          const projection = await dashboardTasks.prepare(transaction, { kind: "N20_RESOLVED", idempotencyIdentity: `${requestId}:cancel`,
            groupId, resourceType: "GROUP_JOIN_REQUEST", resourceIds: [requestId], fingerprintParts: [requestId, "cancelada"] });
          repository.updateCancelled(transaction, cancelled); transaction.delete(gRef); projection.commit(); return { outcome: "CANCELLED", request: cancelled };
        });
      } catch (error) { throw mapFailure(error); }
    },
    async reject({ userId, groupId, requestId, idempotencyKey, observe = () => {} }) {
      try {
        return await db.runTransaction(async (transaction) => {
          await ownedGroup(transaction, groupId, userId);
          const requestSnapshot = await transaction.get(repository.reference(requestId));
          if (!requestSnapshot.exists || requestSnapshot.data()?.groupId !== groupId) throw new GroupJoinRequestRequestNotFoundError();
          const request = repository.fromSnapshot(requestSnapshot); const aliasRef = decisionIntentRef(userId, idempotencyKey); const gRef = guardRef(groupId, request.personId); const cRef = coordinationRef(requestId);
          const [aliasSnapshot, guardSnapshot, coordinationSnapshot] = await transaction.getAll(aliasRef, gRef, cRef);
          const pendingSnapshot = await transaction.get(repository.pendingPairQuery({ personId: request.personId, groupId }));
          const alias = hydrateDecisionIntent(aliasSnapshot); const guard = hydrateGuard(guardSnapshot, { guardId: gRef.id, personId: request.personId, groupId }); const pending = resolvePending(pendingSnapshot, guard, { repository, personId: request.personId, groupId }); const coordination = hydrateCoordination(coordinationSnapshot);
          assertAlias(alias, request, "reject", userId);
          if (request.estado !== "pendiente") {
            await assertTerminal(transaction, request, guard, pending, coordination);
            if (request.estado === "rechazada") { if (!alias) createDecisionIntent(transaction, aliasRef, request, "reject", userId, Timestamp.now()); return { outcome: "ALREADY_REJECTED", request }; }
            if (request.estado === "aprobada") throw new GroupJoinRequestDecisionAlreadyApprovedError();
            throw new GroupJoinRequestRequestCancelledError();
          }
          if (!pending || pending.requestId !== requestId || !guard) throw new GroupJoinRequestIncompatibleStateError();
          if (coordination) { await readCoordinationIntent(transaction, request, coordination); throw new GroupJoinRequestApprovalInProgressError(); }
          const decidedAt = Timestamp.now();
          const rejected = request.reject({ decisionIntentId: aliasRef.id, decidedBy: userId, decidedAt });
          const projection = await dashboardTasks.prepare(transaction, { kind: "N20_RESOLVED", idempotencyIdentity: aliasRef.id,
            groupId, resourceType: "GROUP_JOIN_REQUEST", resourceIds: [requestId], fingerprintParts: [requestId, "rechazada"] });
          if (!alias) createDecisionIntent(transaction, aliasRef, request, "reject", userId, decidedAt);
          repository.updateRejected(transaction, rejected); transaction.delete(gRef); projection.commit(); observe({ stage: "finalize", classification: alias ? "retry" : "first-attempt" }); return { outcome: "REJECTED", request: rejected };
        });
      } catch (error) { throw mapFailure(error); }
    },
    async approve(args) {
      const observe = args.observe || (() => {});
      let claimed;
      try {
        claimed = await phaseA({ ...args, observe });
        if (claimed.terminal) return claimed;
        if (claimed.failure === "MEMBERSHIP_SEASON_NOT_REACTIVATABLE") throw new GroupJoinRequestMembershipSeasonNotReactivatableError();
        if (claimed.failure === "OPEN_SEASON_REQUIRED") throw new GroupJoinRequestOpenSeasonRequiredError();
        if (claimed.failure === "SEASON_INCOMPATIBLE") throw new GroupJoinRequestSeasonIncompatibleError();
      }
      catch (error) { throw mapFailure(error); }
      let receipt;
      try { receipt = await membershipCapability.createOrRecoverForGroupJoinRequest(membershipInput(claimed.request, claimed.coordination, args.userId)); observe({ stage: "membership", classification: receipt.outcome === "RECOVERED_ACTIVE" ? "recovery" : "first-attempt" }); }
      catch (error) {
        const mapped = mapFailure(error);
        if (mapped.reason === "MEMBERSHIP_SEASON_NOT_REACTIVATABLE") {
          try { await releaseClaim({ userId: args.userId, request: claimed.request, coordination: claimed.coordination, outcome: mapped.reason, observe }); } catch (releaseError) { throw mapFailure(releaseError); }
        } else if (["ACTIVE_MEMBERSHIP_EXISTS", "OPEN_SEASON_REQUIRED", "SEASON_INCOMPATIBLE", "GROUP_INCOMPATIBLE"].includes(mapped.reason)) {
          try { await releaseClaim({ userId: args.userId, request: claimed.request, coordination: claimed.coordination, observe }); } catch (releaseError) { throw mapFailure(releaseError); }
        }
        throw mapped;
      }
      try { const result = await phaseC({ userId: args.userId, requestId: args.requestId, receipt, observe }); if (result.failure === "MEMBERSHIP_REACTIVATION_SUPERSEDED") throw new GroupJoinRequestMembershipReactivationSupersededError(); if (result.failure === "MEMBERSHIP_RENEWAL_SUPERSEDED") throw new errors.GroupJoinRequestMembershipRenewalSupersededError(); return result; }
      catch (error) { throw mapFailure(error); }
    },
    async getDecisionResult({ userId, groupId, requestId, observe = () => {} }) {
      try {
        return await db.runTransaction(async (transaction) => {
          await ownedGroupForHistory(transaction, groupId, userId);
          const requestSnapshot = await transaction.get(repository.reference(requestId));
          if (!requestSnapshot.exists || requestSnapshot.data()?.groupId !== groupId) throw new GroupJoinRequestRequestNotFoundError();
          const request = repository.fromSnapshot(requestSnapshot); const gRef = guardRef(groupId, request.personId); const cRef = coordinationRef(requestId);
          const [guardSnapshot, coordinationSnapshot] = await transaction.getAll(gRef, cRef);
          const pendingSnapshot = await transaction.get(repository.pendingPairQuery({ personId: request.personId, groupId }));
          const guard = hydrateGuard(guardSnapshot, { guardId: gRef.id, personId: request.personId, groupId }); const pending = resolvePending(pendingSnapshot, guard, { repository, personId: request.personId, groupId }); const coordination = hydrateCoordination(coordinationSnapshot);
          if (request.estado === "pendiente") {
            if (!guard || !pending || pending.requestId !== requestId) throw new GroupJoinRequestIncompatibleStateError();
            if (!coordination) return { status: "PENDING", request };
            await readCoordinationIntent(transaction, request, coordination);
            const membership = await membershipCapability.getActivationContext({ unitOfWork: transaction, personId: request.personId, groupId, seasonId: coordination.seasonId, membershipId: coordination.membershipId, expectedActivationOrdinal: coordination.expectedActivationOrdinal, ...(coordination.approvalEffect === "RENEW_MEMBERSHIP" ? { previousMembershipId: coordination.previousMembershipId } : {}) });
            if (!["activation-absent", "activation-open", "activation-closed"].includes(membership?.status)) throw new GroupJoinRequestIncompatibleStateError();
            observe({ stage: "authoritative-reread", classification: "recovery" }); return { status: "APPROVAL_IN_PROGRESS", request, coordination };
          }
          const membership = await assertTerminal(transaction, request, guard, pending, coordination);
          return { status: request.estado === "cancelada" ? "CANCELLED" : request.estado === "rechazada" ? "REJECTED" : request.estado === "identity_consolidated" ? "IDENTITY_CONSOLIDATED" : "APPROVED", request, membership };
        });
      } catch (error) { throw mapFailure(error); }
    },
    async listOwned({ userId, groupId, pageSize, cursor, observe = () => {} }) {
      const position = cursor ? decodeGroupJoinRequestCursor(cursor, groupId) : null;
      try {
        return await db.runTransaction(async (transaction) => {
          await ownedGroup(transaction, groupId, userId);
          const pageSnapshot = await transaction.get(repository.pendingGroupQuery({ groupId, pageSize, cursor: position, FieldPath, Timestamp })); const requests = pageSnapshot.docs.slice(0, pageSize).map((snapshot) => repository.fromSnapshot(snapshot)); const composed = [];
          for (const request of requests) composed.push(await composeOwnedPending(transaction, request, groupId));
          let nextCursor = null; if (pageSnapshot.size > pageSize && requests.length) { const last = requests[requests.length - 1]; nextCursor = encodeGroupJoinRequestCursor({ groupId, seconds: last.createdAt.seconds, nanoseconds: last.createdAt.nanoseconds, lastRequestId: last.requestId }); }
          observe({ stage: "authoritative-reread", classification: "first-attempt" }); return { composed, nextCursor };
        });
      } catch (error) { throw mapFailure(error); }
    },
    async getOwnedPending({ userId, groupId, requestId, observe = () => {} }) {
      try {
        return await db.runTransaction(async (transaction) => {
          await ownedGroup(transaction, groupId, userId);
          const snapshot = await transaction.get(repository.reference(requestId));
          if (!snapshot.exists || snapshot.data()?.groupId !== groupId) throw new GroupJoinRequestRequestNotFoundError();
          const request = repository.fromSnapshot(snapshot);
          if (request.estado !== "pendiente") throw new GroupJoinRequestRequestNotPendingError();
          const composed = await composeOwnedPending(transaction, request, groupId);
          observe({ stage: "authoritative-reread", classification: "first-attempt" });
          return composed;
        });
      } catch (error) { throw mapFailure(error); }
    },
  };
}

module.exports = { COORDINATION_FIELDS, DECISION_INTENT_FIELDS, GUARD_FIELDS, INTENT_FIELDS, createFirestoreGroupJoinRequestStore, hydrateCoordination, hydrateDecisionIntent, hydrateGuard, hydrateIntent, resolvePending };
