"use strict";

const { createHash } = require("node:crypto");

const COORDINATION_STATES = new Set([
  "PREPARED", "MERGING", "FINALIZING", "COMMITTING", "COMMITTED", "FAILED_RECOVERABLE",
]);
const EFFECT_KINDS = new Set(["MEMBERSHIP", "ADMISSION", "CAPABILITY"]);

class IdentityMergeIncompatibleStateError extends Error {
  constructor(message = "Identity merge state is incompatible") {
    super(message);
    this.name = "IdentityMergeIncompatibleStateError";
  }
}

function validId(value) {
  return typeof value === "string" && value === value.trim() && Boolean(value) && !value.includes("/");
}

function stable(value) {
  if (Array.isArray(value)) return `[${value.map(stable).join(",")}]`;
  if (value && typeof value === "object") {
    return `{${Object.keys(value).sort().map((key) => `${JSON.stringify(key)}:${stable(value[key])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function digest(value) {
  return createHash("sha256").update(stable(value)).digest("hex");
}

function normalizePlan(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) throw new TypeError("merge plan is required");
  const requiredIds = ["operationRef", "accountId", "primaryPersonId"];
  if (requiredIds.some((key) => !validId(input[key]))) throw new TypeError("valid merge plan identifiers are required");
  if (!Number.isSafeInteger(input.expectedIdentityRevision) || input.expectedIdentityRevision < 1) {
    throw new TypeError("expectedIdentityRevision is required");
  }
  if (!Array.isArray(input.personIds) || input.personIds.length < 2 || input.personIds.some((id) => !validId(id))) {
    throw new TypeError("at least two valid personIds are required");
  }
  const personIds = [...new Set(input.personIds)].sort();
  if (personIds.length !== input.personIds.length || !personIds.includes(input.primaryPersonId)) {
    throw new TypeError("personIds must be unique and include the principal");
  }
  const effects = Array.isArray(input.effects) ? input.effects.map((effect) => {
    if (!effect || !validId(effect.effectId) || !EFFECT_KINDS.has(effect.kind)) throw new TypeError("merge effect is invalid");
    return Object.freeze({ ...effect });
  }) : [];
  const effectIds = new Set(effects.map((effect) => effect.effectId));
  if (effectIds.size !== effects.length) throw new TypeError("merge effectIds must be unique");
  effects.sort((left, right) => left.effectId.localeCompare(right.effectId));
  const resourceTypes = Array.isArray(input.resourceTypes) ? [...new Set(input.resourceTypes)] : [];
  if (resourceTypes.some((item) => !validId(item))) throw new TypeError("resourceTypes are invalid");
  resourceTypes.sort();
  return Object.freeze({
    operationRef: input.operationRef,
    accountId: input.accountId,
    expectedIdentityRevision: input.expectedIdentityRevision,
    primaryPersonId: input.primaryPersonId,
    personIds: Object.freeze(personIds),
    effects: Object.freeze(effects),
    resourceTypes: Object.freeze(resourceTypes),
  });
}

module.exports = {
  COORDINATION_STATES,
  IdentityMergeIncompatibleStateError,
  digest,
  normalizePlan,
  stable,
  validId,
};
