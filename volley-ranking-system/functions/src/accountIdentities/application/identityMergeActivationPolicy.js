"use strict";

const { resolveIdentityMergeRuntime } = require("./identityMergeRuntimeEnvironment");

const COHORT_COLLECTION = "iux11MergeRolloutAccounts";
const REMOTE_ROLLOUT_COLLECTION = "iux11MergeRollouts";

function projectId(environment = process.env) {
  return environment.GCLOUD_PROJECT || environment.GOOGLE_CLOUD_PROJECT || "";
}

function isolatedDemo(environment = process.env) {
  return Boolean(environment.FIRESTORE_EMULATOR_HOST)
    && projectId(environment).startsWith("demo-");
}

function validAccountId(value) {
  return typeof value === "string" && Boolean(value) && value === value.trim() && !value.includes("/");
}

function createIdentityMergeActivationPolicy({ db, environment = process.env } = {}) {
  if (!db) throw new TypeError("db is required");
  const cohorts = db.collection(COHORT_COLLECTION);
  const read = (unitOfWork, target) => unitOfWork ? unitOfWork.get(target) : target.get();

  async function newMergeAdmission({ accountId, unitOfWork = null }) {
    if (!validAccountId(accountId)) throw new TypeError("accountId is required");
    if (!isolatedDemo(environment)) return Object.freeze({ decision: "DENY", reason: "NON_DEMO", reads: 0 });
    const snapshot = await read(unitOfWork, cohorts.doc(accountId));
    if (!snapshot.exists) return Object.freeze({ decision: "DENY", reason: "NOT_ENROLLED", reads: 1 });
    const value = snapshot.data();
    const expectedProjectId = projectId(environment);
    const valid = value?.accountId === accountId
      && value.enabled === true
      && value.environment === expectedProjectId
      && Number.isSafeInteger(value.revision) && value.revision >= 1
      && value.schemaVersion === 1
      && (!value.expiresAt || (typeof value.expiresAt.toMillis === "function" && value.expiresAt.toMillis() > Date.now()));
    return Object.freeze({ decision: valid ? "ALLOW" : "DENY", reason: valid ? "ENROLLED" : "INVALID_ENROLLMENT", reads: 1,
      ...(valid ? { revision: value.revision } : {}) });
  }

  return Object.freeze({ newMergeAdmission });
}

function createRemoteIdentityMergeActivationPolicy({ db, descriptor, now = () => Date.now() } = {}) {
  if (!db) throw new TypeError("db is required");
  if (!descriptor?.enabled || descriptor.mode !== "PREPRODUCTION") throw new Error("REMOTE_COHORT_PROVIDER_DISABLED");
  const rollout = db.collection(REMOTE_ROLLOUT_COLLECTION).doc("current");
  const accounts = rollout.collection("accounts");
  const read = (unitOfWork, target) => unitOfWork ? unitOfWork.get(target) : target.get();
  return Object.freeze({
    async newMergeAdmission({ accountId, unitOfWork = null }) {
      if (!validAccountId(accountId)) throw new TypeError("accountId is required");
      const controlSnapshot = await read(unitOfWork, rollout);
      if (!controlSnapshot.exists) return Object.freeze({ decision: "DENY", reason: "ROLLOUT_NOT_CONFIGURED", reads: 1 });
      const control = controlSnapshot.data();
      const accountIds = Array.isArray(control?.accountIds) ? control.accountIds : [];
      const validControl = control?.schemaVersion === 1 && control?.environment === "PREPRODUCTION"
        && control?.projectId === descriptor.projectId && ["STOPPED", "CANARY"].includes(control?.state)
        && Number.isSafeInteger(control?.revision) && control.revision >= 1
        && accountIds.length <= 2 && new Set(accountIds).size === accountIds.length && accountIds.every(validAccountId);
      if (!validControl) return Object.freeze({ decision: "DENY", reason: "ROLLOUT_INVALID", reads: 1 });
      if (control.state !== "CANARY") return Object.freeze({ decision: "DENY", reason: "ROLLOUT_STOPPED", reads: 1 });
      if (!accountIds.includes(accountId)) return Object.freeze({ decision: "DENY", reason: "NOT_ENROLLED", reads: 1 });
      const accountSnapshot = await read(unitOfWork, accounts.doc(accountId));
      if (!accountSnapshot.exists) return Object.freeze({ decision: "DENY", reason: "ACCOUNT_ENROLLMENT_MISSING", reads: 2 });
      const value = accountSnapshot.data();
      const expiresAt = value?.expiresAt;
      const validExpiry = !expiresAt || (typeof expiresAt.toMillis === "function" && expiresAt.toMillis() > now());
      const valid = value?.schemaVersion === 1 && value?.accountId === accountId && value?.enabled === true
        && value?.projectId === descriptor.projectId && value?.rolloutRevision === control.revision
        && Number.isSafeInteger(value?.revision) && value.revision >= 1 && validExpiry;
      return Object.freeze({ decision: valid ? "ALLOW" : "DENY", reason: valid ? "CANARY_ENROLLED" : "ACCOUNT_ENROLLMENT_INVALID",
        reads: 2, ...(valid ? { revision: value.revision, rolloutRevision: control.revision } : {}) });
    },
  });
}

function createIdentityMergeAdmissionPolicy({ db, environment = process.env, descriptor = resolveIdentityMergeRuntime({ environment }) } = {}) {
  if (descriptor.mode === "PREPRODUCTION" && descriptor.enabled) return createRemoteIdentityMergeActivationPolicy({ db, descriptor });
  if (descriptor.mode === "EMULATOR_DEMO" && descriptor.enabled) return createIdentityMergeActivationPolicy({ db, environment });
  if (isolatedDemo(environment)) return createIdentityMergeActivationPolicy({ db, environment });
  return Object.freeze({ async newMergeAdmission({ accountId }) {
    if (!validAccountId(accountId)) throw new TypeError("accountId is required");
    return Object.freeze({ decision: "DENY", reason: descriptor.reason || "CONFIG_DISABLED", reads: 0 });
  } });
}

module.exports = { COHORT_COLLECTION, REMOTE_ROLLOUT_COLLECTION, createIdentityMergeActivationPolicy,
  createIdentityMergeAdmissionPolicy, createRemoteIdentityMergeActivationPolicy, isolatedDemo, projectId };
