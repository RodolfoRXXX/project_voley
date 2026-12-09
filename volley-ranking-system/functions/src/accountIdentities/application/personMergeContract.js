"use strict";

function object(value) { return value && typeof value === "object" && !Array.isArray(value); }
function exact(value, allowed) { return object(value) && Object.keys(value).every((key) => allowed.includes(key)); }
function token(value) { return typeof value === "string" && value.length >= 16 && value.length <= 4096; }
function key(value) { return typeof value === "string" && value.length >= 16 && value.length <= 128; }
function revision(value) { return Number.isSafeInteger(value) && value >= 1; }
function choices(value, retainedKey, optional = false) {
  if (!Array.isArray(value)) throw new TypeError("INVALID_ARGUMENT");
  return value.map((item) => {
    const allowed = ["conflictRef", retainedKey];
    if (!exact(item, allowed) || !token(item.conflictRef)
      || (!optional && !token(item[retainedKey]))
      || (item[retainedKey] !== undefined && !token(item[retainedKey]))) throw new TypeError("INVALID_ARGUMENT");
    return item;
  });
}

function validatePrepare(value) {
  if (!exact(value, ["candidateRef", "expectedEmailRevision", "idempotencyKey"])
    || !token(value.candidateRef) || !revision(value.expectedEmailRevision) || !key(value.idempotencyKey)) throw new TypeError("INVALID_ARGUMENT");
  return value;
}

function validatePreview(value) {
  if (!exact(value, ["mergeRef", "section", "pageSize", "cursor"]) || !token(value.mergeRef)
    || !["PERSONS", "MEMBERSHIPS", "ADMISSIONS", "CAPABILITIES"].includes(value.section)
    || (value.pageSize !== undefined && (!Number.isSafeInteger(value.pageSize) || value.pageSize < 1 || value.pageSize > 20))
    || (value.cursor !== undefined && !token(value.cursor))) throw new TypeError("INVALID_ARGUMENT");
  return { ...value, pageSize: value.pageSize || 20 };
}

function validateConfirm(value) {
  const allowed = ["mergeRef", "manifestRevision", "expectedConsequenceDigest", "primaryPersonRef", "membershipChoices", "admissionChoices", "idempotencyKey"];
  if (!exact(value, allowed) || !token(value.mergeRef) || !revision(value.manifestRevision)
    || !token(value.expectedConsequenceDigest) || !token(value.primaryPersonRef) || !key(value.idempotencyKey)) throw new TypeError("INVALID_ARGUMENT");
  return {
    ...value,
    membershipChoices: choices(value.membershipChoices, "retainedMembershipRef"),
    admissionChoices: choices(value.admissionChoices, "retainedAdmissionRef", true),
  };
}

function validateResult(value) {
  if (!exact(value, ["operationRef"]) || !token(value.operationRef)) throw new TypeError("INVALID_ARGUMENT");
  return value;
}

function validateRecovery(value) {
  if (!exact(value, ["candidateRef"]) || !token(value.candidateRef)) throw new TypeError("INVALID_ARGUMENT");
  return value;
}

module.exports = { validateConfirm, validatePrepare, validatePreview, validateRecovery, validateResult };
