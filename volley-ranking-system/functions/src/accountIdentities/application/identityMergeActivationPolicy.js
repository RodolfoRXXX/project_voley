"use strict";

const COHORT_COLLECTION = "iux11MergeRolloutAccounts";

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

module.exports = { COHORT_COLLECTION, createIdentityMergeActivationPolicy, isolatedDemo, projectId };
