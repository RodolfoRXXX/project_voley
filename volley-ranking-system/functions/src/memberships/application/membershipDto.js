"use strict";

const crypto = require("node:crypto");

const MEMBERSHIP_DTO_KEYS = Object.freeze(["id", "personId", "groupId", "seasonId", "estado", "fechaIngreso"]);
const FINALIZED_MEMBERSHIP_DTO_KEYS = Object.freeze(["id", "groupId", "seasonId", "estado", "fechaIngreso", "fechaEgreso"]);

function toMembershipDto(membership) {
  return Object.freeze({
    id: membership.membershipId,
    personId: membership.personId,
    groupId: membership.groupId,
    seasonId: membership.seasonId,
    estado: membership.estado,
    fechaIngreso: membership.fechaIngreso.toDate().toISOString(),
  });
}

function toFinalizedMembershipDto(membership) {
  return Object.freeze({
    id: membership.membershipId,
    groupId: membership.groupId,
    seasonId: membership.seasonId,
    estado: membership.estado,
    fechaIngreso: membership.fechaIngreso.toDate().toISOString(),
    fechaEgreso: membership.fechaEgreso.toDate().toISOString(),
  });
}

function toMyCurrentGroupMembershipItem(membership, group) {
  return Object.freeze({
    membership: Object.freeze({
      id: membership.membershipId,
      seasonId: membership.seasonId,
      estado: membership.estado,
      fechaIngreso: membership.fechaIngreso.toDate().toISOString(),
    }),
    group: Object.freeze({
      id: group.id,
      nombre: group.nombre,
      deporte: group.deporte,
      estado: group.estado,
      viewerIsOwner: group.viewerIsOwner,
    }),
  });
}

function toMyCurrentGroupMembershipContext(membership, group, season) {
  return Object.freeze({
    group: Object.freeze({
      id: group.id,
      nombre: group.nombre,
      deporte: group.deporte,
      estado: group.estado,
      viewerIsOwner: group.viewerIsOwner,
    }),
    season: Object.freeze({ id: season.id, nombre: season.nombre, estado: season.estado }),
    membership: Object.freeze({
      id: membership.membershipId,
      estado: membership.estado,
      fechaIngreso: membership.fechaIngreso.toDate().toISOString(),
    }),
  });
}

function toMembershipSelfExitDto(result) {
  return Object.freeze({
    outcome: "EXIT_CONFIRMED",
    exit: Object.freeze({
      membershipId: result.membershipId,
      groupId: result.groupId,
      seasonId: result.seasonId,
      activationOrdinal: result.activationOrdinal,
      endedAt: result.endedAt.toDate().toISOString(),
      actorWasOwner: result.actorWasOwner,
    }),
  });
}

function toOwnerActiveGroupMemberItem(membership, person, isOwner, administrativeCustody = null) {
  const personDto = person?.status === "available"
    ? Object.freeze({ status: "AVAILABLE", firstName: person.firstName, lastName: person.lastName })
    : Object.freeze({ status: "UNAVAILABLE" });
  return Object.freeze({
    membershipId: membership.membershipId,
    joinedAt: membership.fechaIngreso.toDate().toISOString(),
    isOwner: Boolean(isOwner),
    cargo: Object.prototype.hasOwnProperty.call(membership, "cargo") ? membership.cargo : null,
    person: personDto,
    ...(administrativeCustody ? { administrativeCustody } : {}),
  });
}

function toOwnGroupMembershipHistoryItem({ membership, group, season, validityPeriodCount, visibleStartedAt, visibleEndedAt, finalizationReason = null }) {
  const item = {
    rowKey: crypto.createHash("sha256").update(`E2-19:row:v1\0${membership.membershipId}`, "utf8").digest("base64url"),
    group: Object.freeze({ id: group.groupId, nombre: group.nombre, estado: group.estado }),
    season: Object.freeze({ id: season.seasonId, nombre: season.nombre }),
    status: "HISTORICAL",
    joinedAt: visibleStartedAt.toDate().toISOString(),
    validityPeriodCount,
    continuity: [4, 6].includes(membership.schemaVersion) ? "RENEWAL" : "INITIAL",
    ...(finalizationReason === "PROFILE_MERGE" ? { finalizationReason } : {}),
  };
  item.leftAt = visibleEndedAt.toDate().toISOString();
  return Object.freeze(item);
}

function toAdministrativeFinalizationPreparation(result) {
  return Object.freeze({ person: Object.freeze({ firstName: result.firstName, lastName: result.lastName }), activationRef: result.activationRef });
}

function toAdministrativeFinalizationResult(result) {
  return Object.freeze({ outcome: "MEMBERSHIP_FINALIZATION_CONFIRMED", effect: Object.freeze({ membershipId: result.membershipId, finalizedAt: result.finalizedAt.toDate().toISOString() }) });
}

function toMembershipCargoDetail(result) {
  const person = result.person.status === "available"
    ? Object.freeze({ status: "AVAILABLE", firstName: result.person.firstName, lastName: result.person.lastName })
    : Object.freeze({ status: "UNAVAILABLE" });
  return Object.freeze({ membership: Object.freeze({ id: result.membership.membershipId, person, cargo: Object.prototype.hasOwnProperty.call(result.membership, "cargo") ? result.membership.cargo : null }), editToken: result.editToken });
}

function toMembershipCargoUpdateResult(result) {
  const appliedEffect = result.receipt ? Object.freeze({ membershipId: result.receipt.membershipId, cargo: result.receipt.cargo, confirmedAt: result.receipt.confirmedAt.toDate().toISOString(), editToken: result.receipt.editToken }) : null;
  return Object.freeze({
    outcome: result.outcome,
    recovered: result.recovered,
    appliedEffect,
    currentMembership: Object.freeze({ id: result.current.membershipId, estado: result.current.estado, cargo: result.current.cargo }),
    currentEditToken: result.current.editToken,
  });
}

module.exports = { FINALIZED_MEMBERSHIP_DTO_KEYS, MEMBERSHIP_DTO_KEYS, toAdministrativeFinalizationPreparation, toAdministrativeFinalizationResult, toFinalizedMembershipDto, toMembershipCargoDetail, toMembershipCargoUpdateResult, toMembershipDto, toMembershipSelfExitDto, toMyCurrentGroupMembershipContext, toMyCurrentGroupMembershipItem, toOwnGroupMembershipHistoryItem, toOwnerActiveGroupMemberItem };
