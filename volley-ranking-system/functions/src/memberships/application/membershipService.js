"use strict";

const { buildMembership, InvalidMembershipStateError } = require("../domain/membership");
const { toAdministrativeFinalizationPreparation, toAdministrativeFinalizationResult, toFinalizedMembershipDto, toMembershipCargoDetail, toMembershipCargoUpdateResult, toMembershipDto, toMembershipSelfExitDto, toMyCurrentGroupMembershipContext, toMyCurrentGroupMembershipItem, toOwnGroupMembershipHistoryItem, toOwnerActiveGroupMemberItem } = require("./membershipDto");
const { decodeMyGroupsCursor, encodeMyGroupsCursor } = require("./membershipCursor");
const { decodeOwnerGroupMembersCursor, decodeOwnerGroupMembersSearchCursor, encodeOwnerGroupMembersCursor, encodeOwnerGroupMembersSearchCursor } = require("./ownerGroupMembersCursor");
const { encodeOwnGroupMembershipHistoryCursor } = require("./ownGroupMembershipHistoryCursor");
const {
  MembershipAccountRequiredError,
  MembershipCurrentNotAccessibleError,
  MembershipDependencyUnavailableError,
  MembershipError,
  MembershipInternalError,
  MembershipOpenSeasonRequiredError,
  MembershipPersonRequiredError,
  MembershipSeasonIncompatibleError,
  MembershipUnauthenticatedError,
  MembershipValidationError,
} = require("./membershipErrors");
const { activeMembershipGuardId, hashMembershipAdministrativeActivationRef, hashMembershipAdministrativeFinalizationKey, hashMembershipAdministrativeFinalizationRequest, hashMembershipCargoUpdateKey, hashMembershipCargoUpdateRequest, hashMembershipIdempotencyKey, hashMembershipRequest, hashMembershipSelfExitIdempotencyKey, hashMembershipSelfExitRequest, membershipAdministrativeFinalizationIntentId, membershipCargoUpdateReceiptId, membershipLifecycleGuardId, membershipSelfExitIntentId } = require("./membershipHashing");
const { isTransientDependencyError } = require("../../shared/application/transientDependencyError");
const { annotateMembershipError, inheritMembershipDiagnostic } = require("./membershipObservability");

function requireActor(identity) {
  if (!identity || typeof identity.userId !== "string" || !identity.userId.trim()) throw new MembershipUnauthenticatedError();
  return identity.userId.trim();
}

function createMembershipService({ selfAccountReader, selfPersonContext, ownedGroupContext, openSeasonContext, membershipRepository, activeMembershipGuard, lifecycleGuard, selfExitStore, administrativeFinalizationStore, membershipCargoStore, myMembershipReader, myCurrentGroupMembershipsReader, ownGroupMembershipHistoryReader, memberGroupContext, ownerActiveGroupMembersReader, activeRosterCounter, activeRosterSearchProjection, identitySubjectAuthorization = null }) {
  if (!selfAccountReader || !selfPersonContext || !ownedGroupContext || !openSeasonContext || !membershipRepository || !activeMembershipGuard || !myMembershipReader) {
    throw new TypeError("Membership service dependencies are required");
  }

  async function requireAccount(userId) {
    try {
      const account = await selfAccountReader.getByUserId(userId);
      if (!account) throw new MembershipAccountRequiredError();
      if (account.userId !== userId) throw new MembershipDependencyUnavailableError();
    } catch (error) {
      if (error instanceof MembershipError) throw error;
      if (isTransientDependencyError(error)) throw new MembershipDependencyUnavailableError({ cause: error });
      throw new MembershipInternalError({ cause: error });
    }
  }

  async function requirePerson(userId) {
    const person = await selfPersonContext.getForUser(userId);
    if (!person) throw new MembershipPersonRequiredError();
    return person;
  }

  async function requireOwnedGroup(userId, groupId) {
    return ownedGroupContext.getForOwner({ userId, groupId });
  }

  async function requireOpenSeason(userId, groupId) {
    const season = await openSeasonContext.getForOwner({ userId, groupId });
    if (!season) throw new MembershipOpenSeasonRequiredError();
    if (season.groupId !== groupId || season.estado !== "abierta") throw new MembershipSeasonIncompatibleError();
    return season;
  }

  async function atStage(operation, stage, action) {
    try {
      return await action();
    } catch (error) {
      throw annotateMembershipError(error, { operation, stage });
    }
  }

  function internalAt(error, operation, stage) {
    return inheritMembershipDiagnostic(new MembershipInternalError({ cause: error }), error, {
      operation, stage, mapper: "MembershipInternalError",
    });
  }

  return {
    async getActiveGroupMemberTotalForOwnedGroup(identity, input) {
      const userId = requireActor(identity);
      await requireAccount(userId);
      if (!activeRosterCounter) throw new MembershipDependencyUnavailableError();
      return activeRosterCounter.readOrBuild({ userId, groupId: input.groupId, force: false });
    },

    async reconcileActiveGroupMemberTotalForOwnedGroup(identity, input) {
      const userId = requireActor(identity);
      await requireAccount(userId);
      if (!activeRosterCounter) throw new MembershipDependencyUnavailableError();
      return activeRosterCounter.readOrBuild({ userId, groupId: input.groupId, force: true });
    },

    async createMyMembershipForOwnedGroup(identity, input) {
      const userId = requireActor(identity);
      await atStage("create", "account", () => requireAccount(userId));
      const person = await atStage("create", "person", () => requirePerson(userId));
      await atStage("create", "group", () => requireOwnedGroup(userId, input.groupId));
      const season = await atStage("create", "season", () => requireOpenSeason(userId, input.groupId));
      let membership;
      try {
        membership = buildMembership({
          membershipId: membershipRepository.newId(),
          personId: person.personId,
          groupId: input.groupId,
          seasonId: season.id,
        });
      } catch (error) {
        if (error instanceof InvalidMembershipStateError) throw new MembershipValidationError(error.message, { cause: error });
        throw error;
      }

      try {
        const result = await atStage("create", "active-guard", () => activeMembershipGuard.confirmActiveMembership({
          userId,
          membership,
          guardId: activeMembershipGuardId(membership.groupId, membership.personId),
          lifecycleGuardId: membershipLifecycleGuardId(membership.groupId, membership.personId),
          idempotencyKeyHash: hashMembershipIdempotencyKey(userId, membership.groupId, membership.personId, input.idempotencyKey),
          requestHash: hashMembershipRequest(userId, membership.personId, membership.groupId, membership.seasonId),
          membershipRepository,
          lifecycleGuard,
        }));
        const persisted = result.membership || await membershipRepository.getById(result.membershipId);
        if (!persisted) throw new MembershipDependencyUnavailableError();
        return await atStage("create", "dto", async () => Object.freeze({ outcome: result.outcome, membership: toMembershipDto(persisted) }));
      } catch (error) {
        if (error instanceof MembershipError) throw error;
        throw internalAt(error, "create", "active-guard");
      }
    },

    async getMyMembershipForOwnedGroup(identity, groupId) {
      const userId = requireActor(identity);
      await atStage("get", "account", () => requireAccount(userId));
      const person = await atStage("get", "person", () => requirePerson(userId));
      await atStage("get", "group", () => requireOwnedGroup(userId, groupId));
      try {
        if (lifecycleGuard) {
          try {
            const state = await atStage("get", "lifecycle-guard", () => lifecycleGuard.getForOwner({ userId, personId: person.personId, groupId, membershipRepository }));
            return await atStage("get", "dto", async () => Object.freeze({
              membership: state.kind === "lifecycle-only"
                ? toFinalizedMembershipDto(state.membership)
                : toMembershipDto(state.membership),
            }));
          } catch (error) {
            const { MembershipNotFoundError } = require("./membershipErrors");
            if (error instanceof MembershipNotFoundError) return Object.freeze({ membership: null });
            throw error;
          }
        }
        const membership = await myMembershipReader.getActiveForOwner({ userId, personId: person.personId, groupId });
        return Object.freeze({ membership: membership ? toMembershipDto(membership) : null });
      } catch (error) {
        if (error instanceof MembershipError) throw error;
        throw new MembershipDependencyUnavailableError({ cause: error });
      }
    },

    async finalizeMyMembershipForOwnedGroup(identity, input) {
      const userId = requireActor(identity);
      await atStage("finalize", "account", () => requireAccount(userId));
      const person = await atStage("finalize", "person", () => requirePerson(userId));
      await atStage("finalize", "group", () => requireOwnedGroup(userId, input.groupId));
      if (!lifecycleGuard) throw new MembershipDependencyUnavailableError();
      try {
        const current = await atStage("finalize", "lifecycle-guard", () => lifecycleGuard.getForOwner({
          userId,
          personId: person.personId,
          groupId: input.groupId,
          membershipRepository,
        }));
        if (current.kind === "lifecycle-only") {
          return await atStage("finalize", "dto", async () => Object.freeze({
            outcome: "ALREADY_FINALIZED",
            membership: toFinalizedMembershipDto(current.membership),
          }));
        }
        const openSeason = await atStage("finalize", "season", () => memberGroupContext.getOpenSeason({ groupId: input.groupId }));
        if (openSeason && (openSeason.groupId !== input.groupId || openSeason.estado !== "abierta")) {
          throw new MembershipSeasonIncompatibleError();
        }
        const result = await atStage("finalize", "lifecycle-guard", () => lifecycleGuard.finalizeForOwner({
          userId,
          personId: person.personId,
          groupId: input.groupId,
          openSeasonId: openSeason?.id || null,
          membershipRepository,
        }));
        return await atStage("finalize", "dto", async () => Object.freeze({ outcome: result.outcome, membership: toFinalizedMembershipDto(result.membership) }));
      } catch (error) {
        if (error instanceof MembershipError) throw error;
        throw internalAt(error, "finalize", "lifecycle-guard");
      }
    },

    async leaveMyGroupMembership(identity, input) {
      const userId = requireActor(identity);
      await atStage("self-exit", "account", () => requireAccount(userId));
      const person = await atStage("self-exit", "person", () => requirePerson(userId));
      if (!selfExitStore) throw new MembershipDependencyUnavailableError();
      try {
        const result = await atStage("self-exit", "transaction", () => selfExitStore.confirm({
          userId,
          personId: person.personId,
          groupId: input.groupId,
          intentId: membershipSelfExitIntentId(userId, input.idempotencyKey),
          idempotencyKeyHash: hashMembershipSelfExitIdempotencyKey(userId, input.idempotencyKey),
          requestHash: hashMembershipSelfExitRequest(userId, person.personId, input.groupId),
        }));
        return await atStage("self-exit", "dto", async () => toMembershipSelfExitDto(result));
      } catch (error) {
        if (error instanceof MembershipError) throw error;
        throw internalAt(error, "self-exit", "transaction");
      }
    },

    async listMyCurrentGroupMemberships(identity, input) {
      const userId = requireActor(identity);
      await requireAccount(userId);
      const person = await requirePerson(userId);
      const { assignedPersonIds } = require("../../accountIdentities/application/effectiveIdentityAccess");
      const identityPersonIds = identitySubjectAuthorization
        ? await assignedPersonIds({ identityAuthorization: identitySubjectAuthorization, accountId: userId })
        : null;
      if (!myCurrentGroupMembershipsReader || !memberGroupContext) {
        throw new MembershipDependencyUnavailableError();
      }
      const position = input.cursor ? decodeMyGroupsCursor(input.cursor) : null;
      try {
        const page = await myCurrentGroupMembershipsReader.listPage({
          personId: person.personId,
          ...(identityPersonIds ? { personIds: identityPersonIds } : {}),
          pageSize: input.pageSize,
          position,
        });
        const items = [];
        for (const candidate of page.candidates) {
          await myCurrentGroupMembershipsReader.requireIntegrity({ personId: candidate.personId, candidate });
          const group = await memberGroupContext.getGroup({ groupId: candidate.groupId, userId });
          const openSeason = await memberGroupContext.getOpenSeason({ groupId: candidate.groupId });
          if (!openSeason || openSeason.id !== candidate.seasonId) continue;
          items.push(toMyCurrentGroupMembershipItem(candidate, group));
        }
        const nextCursor = page.hasLookahead
          ? encodeMyGroupsCursor(page.cursorAnchor)
          : null;
        return Object.freeze({ items: Object.freeze(items), nextCursor });
      } catch (error) {
        if (error instanceof MembershipError) throw error;
        if (isTransientDependencyError(error)) throw new MembershipDependencyUnavailableError({ cause: error });
        throw new MembershipInternalError({ cause: error });
      }
    },

    async getMyCurrentGroupMembershipContext(identity, input) {
      const operation = "current-membership-context-get";
      const userId = requireActor(identity);
      await atStage(operation, "account", () => requireAccount(userId));
      const person = await atStage(operation, "person", () => requirePerson(userId));
      if (!myCurrentGroupMembershipsReader || !memberGroupContext) throw new MembershipDependencyUnavailableError();
      try {
        const { assignedPersonIds } = require("../../accountIdentities/application/effectiveIdentityAccess");
        const identityPersonIds = identitySubjectAuthorization
          ? await assignedPersonIds({ identityAuthorization: identitySubjectAuthorization, accountId: userId })
          : null;
        const subjects = identityPersonIds || [person.personId];
        const candidates = (await Promise.all(subjects.map((personId) => myCurrentGroupMembershipsReader.getCurrentForGroup({ personId, groupId: input.groupId })))).filter(Boolean);
        if (candidates.length > 1) throw new MembershipIncompatibleStateError();
        const membership = candidates[0] || null;
        if (!membership) throw new MembershipCurrentNotAccessibleError();
        const group = await atStage(operation, "group", () => memberGroupContext.getGroup({ groupId: input.groupId, userId }));
        const season = await atStage(operation, "season", () => memberGroupContext.getOpenSeason({ groupId: input.groupId }));
        if (!season || season.id !== membership.seasonId) throw new MembershipCurrentNotAccessibleError();
        return await atStage(operation, "dto", async () => toMyCurrentGroupMembershipContext(membership, group, season));
      } catch (error) {
        if (error instanceof MembershipError) throw error;
        if (isTransientDependencyError(error)) throw new MembershipDependencyUnavailableError({ cause: error });
        throw internalAt(error, operation, "context");
      }
    },

    async listActiveGroupMembersForOwnedGroup(identity, input) {
      const operation = "owner-active-roster-list";
      const userId = requireActor(identity);
      await atStage(operation, "account", () => requireAccount(userId));
      if (!ownerActiveGroupMembersReader) throw new MembershipDependencyUnavailableError();
      const position = await atStage(operation, "cursor", async () => input.cursor
        ? input.search
          ? decodeOwnerGroupMembersSearchCursor(input.cursor, { groupId: input.groupId, userId, query: input.search })
          : decodeOwnerGroupMembersCursor(input.cursor, { groupId: input.groupId, userId })
        : null);
      try {
        const page = await atStage(operation, "roster-page", () => input.search
          ? activeRosterSearchProjection?.searchPage({ userId, groupId: input.groupId, query: input.search, pageSize: input.pageSize, position })
          : ownerActiveGroupMembersReader.listPage({ userId, groupId: input.groupId, pageSize: input.pageSize, position }));
        if (!page) throw new MembershipDependencyUnavailableError();
        const items = await atStage(operation, "dto", async () => Object.freeze(page.rows.map(({ membership, person, isOwner, administrativeCustody }) =>
          toOwnerActiveGroupMemberItem(membership, person, isOwner, administrativeCustody))));
        const nextCursor = page.hasLookahead
          ? input.search
            ? encodeOwnerGroupMembersSearchCursor({ groupId: input.groupId, seasonId: page.seasonId, userId, query: input.search, ...page.cursorAnchor })
            : encodeOwnerGroupMembersCursor({ groupId: input.groupId, seasonId: page.seasonId, userId, ...page.cursorAnchor })
          : null;
        return Object.freeze({
          scope: Object.freeze({ status: page.scopeStatus }),
          ...(input.search ? { projection: Object.freeze({ status: page.projectionStatus || "READY" }) } : {}),
          items,
          nextCursor,
        });
      } catch (error) {
        if (error instanceof MembershipError) throw error;
        if (isTransientDependencyError(error)) throw new MembershipDependencyUnavailableError({ cause: error });
        throw internalAt(error, operation, "roster-page");
      }
    },

    async getMembershipCargoForOwnedGroup(identity, input) {
      const operation = "membership-cargo-get"; const userId = requireActor(identity);
      await atStage(operation, "account", () => requireAccount(userId));
      if (!membershipCargoStore) throw new MembershipDependencyUnavailableError();
      const result = await atStage(operation, "transaction", () => membershipCargoStore.prepare({ actorUserId: userId, groupId: input.groupId, membershipId: input.membershipId }));
      return toMembershipCargoDetail(result);
    },

    async updateMembershipCargoForOwnedGroup(identity, input) {
      const operation = "membership-cargo-update"; const userId = requireActor(identity);
      await atStage(operation, "account", () => requireAccount(userId));
      if (!membershipCargoStore) throw new MembershipDependencyUnavailableError();
      const result = await atStage(operation, "transaction", () => membershipCargoStore.confirm({
        actorUserId: userId, groupId: input.groupId, membershipId: input.membershipId,
        cargo: input.cargo, editToken: input.editToken,
        receiptId: membershipCargoUpdateReceiptId(userId, input.idempotencyKey),
        idempotencyKeyHash: hashMembershipCargoUpdateKey(userId, input.idempotencyKey),
        requestHash: hashMembershipCargoUpdateRequest(userId, input.groupId, input.membershipId, input.cargo),
      }));
      return toMembershipCargoUpdateResult(result);
    },

    async listMyGroupMembershipHistory(identity, input) {
      const userId = requireActor(identity);
      if (!ownGroupMembershipHistoryReader) throw new MembershipDependencyUnavailableError();
      try {
        const { assignedPersonIds } = require("../../accountIdentities/application/effectiveIdentityAccess");
        const identityPersonIds = identitySubjectAuthorization
          ? await assignedPersonIds({ identityAuthorization: identitySubjectAuthorization, accountId: userId })
          : null;
        const page = await ownGroupMembershipHistoryReader.listPage({
          userId,
          ...(identityPersonIds ? { identityPersonIds } : {}),
          pageSize: input.pageSize,
          cursor: input.cursor,
        });
        const items = Object.freeze(page.rows.map(toOwnGroupMembershipHistoryItem));
        const nextCursor = page.hasMore && page.cursorAnchor
          ? encodeOwnGroupMembershipHistoryCursor({
            uid: userId,
            personId: page.personId,
            lastFechaEgreso: page.cursorAnchor.lastFechaEgreso,
            membershipId: page.cursorAnchor.membershipId,
          }) : null;
        return Object.freeze({ items, nextCursor, hasMore: page.hasMore });
      } catch (error) {
        if (error instanceof MembershipError) throw error;
        throw new MembershipInternalError({ cause: error });
      }
    },

    async prepareActiveGroupMemberFinalizationForOwnedGroup(identity, input) {
      const operation = "administrative-finalization-prepare";
      const userId = requireActor(identity);
      await atStage(operation, "account", () => requireAccount(userId));
      if (!administrativeFinalizationStore) throw new MembershipDependencyUnavailableError();
      const result = await atStage(operation, "transaction", () => administrativeFinalizationStore.prepare({
        actorUserId: userId, groupId: input.groupId, membershipId: input.membershipId,
      }));
      return toAdministrativeFinalizationPreparation(result);
    },

    async finalizeActiveGroupMemberForOwnedGroup(identity, input) {
      const operation = "administrative-finalization";
      const userId = requireActor(identity);
      await atStage(operation, "account", () => requireAccount(userId));
      if (!administrativeFinalizationStore) throw new MembershipDependencyUnavailableError();
      const args = {
        actorUserId: userId, groupId: input.groupId, membershipId: input.membershipId,
        activationRef: input.activationRef,
        intentId: membershipAdministrativeFinalizationIntentId(userId, input.idempotencyKey),
        idempotencyKeyHash: hashMembershipAdministrativeFinalizationKey(userId, input.idempotencyKey),
        activationRefHash: hashMembershipAdministrativeActivationRef(input.activationRef),
        requestHash: hashMembershipAdministrativeFinalizationRequest(userId, input.groupId, input.membershipId, input.activationRef),
      };
      const result = await atStage(operation, "transaction", () => administrativeFinalizationStore.confirm(args));
      return toAdministrativeFinalizationResult(result);
    },
  };
}

module.exports = { createMembershipService, requireActor };
