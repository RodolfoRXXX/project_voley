"use strict";

function loopback(host) {
  try {
    const parsed = new URL(`http://${host}`);
    return ["127.0.0.1", "localhost", "[::1]", "::1"].includes(parsed.hostname) && Boolean(parsed.port);
  } catch { return false; }
}

function createIdentityMergeOperatorAuthorization({ environment = process.env } = {}) {
  return async function authorize({ operatorId, projectId }) {
    const effectiveProject = environment.GCLOUD_PROJECT || environment.GOOGLE_CLOUD_PROJECT;
    if (!projectId || projectId !== effectiveProject || !projectId.startsWith("demo-")) throw new Error("PROJECT_NOT_AUTHORIZED");
    if (!loopback(environment.FIRESTORE_EMULATOR_HOST)) throw new Error("REMOTE_OPERATOR_PROVIDER_NOT_CONFIGURED");
    const allowed = new Set(String(environment.IUX11_C4B_EMULATOR_OPERATOR_IDS || "").split(",").map((value) => value.trim()).filter(Boolean));
    if (!operatorId || !allowed.has(operatorId)) throw new Error("OPERATOR_NOT_AUTHORIZED");
    return Object.freeze({ operatorId, projectId, authority: "EMULATOR_ALLOWLIST" });
  };
}

module.exports = { createIdentityMergeOperatorAuthorization, loopback };
