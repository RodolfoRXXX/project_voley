"use strict";

const crypto = require("node:crypto");
const { resolveIdentityMergeRuntime } = require("./identityMergeRuntimeEnvironment");

const OPERATOR_ACTIONS = Object.freeze(["INSPECT", "DRY_RUN", "MATERIALIZE", "REPROJECT", "RECOVER", "HOUSEKEEP"]);

function loopback(host) {
  try {
    const parsed = new URL(`http://${host}`);
    return ["127.0.0.1", "localhost", "[::1]", "::1"].includes(parsed.hostname) && Boolean(parsed.port);
  } catch { return false; }
}

function createIdentityMergeOperatorAuthorization({ environment = process.env } = {}) {
  return async function authorize({ operatorId, projectId, action }) {
    const effectiveProject = environment.GCLOUD_PROJECT || environment.GOOGLE_CLOUD_PROJECT;
    if (!projectId || projectId !== effectiveProject || !projectId.startsWith("demo-")) throw new Error("PROJECT_NOT_AUTHORIZED");
    if (!loopback(environment.FIRESTORE_EMULATOR_HOST)) throw new Error("REMOTE_OPERATOR_PROVIDER_NOT_CONFIGURED");
    const allowed = new Set(String(environment.IUX11_C4B_EMULATOR_OPERATOR_IDS || "").split(",").map((value) => value.trim()).filter(Boolean));
    if (!operatorId || !allowed.has(operatorId)) throw new Error("OPERATOR_NOT_AUTHORIZED");
    if (action && ![...OPERATOR_ACTIONS, "BOOTSTRAP"].includes(action)) throw new Error("OPERATOR_ACTION_NOT_AUTHORIZED");
    return Object.freeze({ operatorId, projectId, action: action || "UNSPECIFIED", authority: "EMULATOR_ALLOWLIST" });
  };
}

function principalHash(principal) {
  return crypto.createHash("sha256").update(String(principal)).digest("hex");
}

function createRemoteIdentityMergeOperatorAuthorization({ descriptor, iamVerifier, actionPermissions = {} } = {}) {
  if (!descriptor?.enabled || descriptor.mode !== "PREPRODUCTION") throw new Error("REMOTE_OPERATOR_PROVIDER_DISABLED");
  if (typeof iamVerifier !== "function") throw new Error("REMOTE_IAM_PROVIDER_NOT_CONFIGURED");
  return async function authorize({ projectId, action, operatorId = null }) {
    if (!projectId || projectId !== descriptor.projectId) throw new Error("PROJECT_NOT_AUTHORIZED");
    if (!OPERATOR_ACTIONS.includes(action)) throw new Error("OPERATOR_ACTION_NOT_AUTHORIZED");
    const expectedPermission = actionPermissions[action];
    if (typeof expectedPermission !== "string" || !expectedPermission.trim()) throw new Error("REMOTE_IAM_PERMISSION_NOT_CONFIGURED");
    const attestation = await iamVerifier({ projectId, action, permission: expectedPermission });
    const principal = String(attestation?.principal || "").trim();
    const permissions = new Set(Array.isArray(attestation?.permissions) ? attestation.permissions : []);
    if (!principal || attestation?.projectId !== projectId || attestation?.verified !== true
      || !permissions.has(expectedPermission)) throw new Error("OPERATOR_NOT_AUTHORIZED");
    return Object.freeze({ operatorLabelHash: operatorId ? principalHash(`operator:${operatorId}`) : null,
      principalHash: principalHash(principal), projectId, action, authority: "IAM_VERIFIED" });
  };
}

function createIdentityMergeOperatorAuthorizationForRuntime({ environment = process.env, descriptor = resolveIdentityMergeRuntime({ environment }),
  iamVerifier, actionPermissions } = {}) {
  if (descriptor.mode === "PREPRODUCTION" && descriptor.enabled) {
    return createRemoteIdentityMergeOperatorAuthorization({ descriptor, iamVerifier, actionPermissions });
  }
  if (descriptor.mode === "EMULATOR_DEMO" && descriptor.enabled) return createIdentityMergeOperatorAuthorization({ environment });
  return async function deny() { throw new Error("REMOTE_OPERATOR_PROVIDER_NOT_CONFIGURED"); };
}

module.exports = { OPERATOR_ACTIONS, createIdentityMergeOperatorAuthorization, createIdentityMergeOperatorAuthorizationForRuntime,
  createRemoteIdentityMergeOperatorAuthorization, loopback, principalHash };
