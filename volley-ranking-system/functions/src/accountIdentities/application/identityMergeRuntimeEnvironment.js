"use strict";

const RUNTIME_MODES = Object.freeze(["DISABLED", "EMULATOR_DEMO", "PREPRODUCTION"]);

function effectiveProjectId(environment = process.env) {
  return String(environment.GCLOUD_PROJECT || environment.GOOGLE_CLOUD_PROJECT || "").trim();
}

function loopbackEmulator(environment = process.env) {
  const host = String(environment.FIRESTORE_EMULATOR_HOST || "").trim();
  if (!host) return false;
  try {
    const parsed = new URL(`http://${host}`);
    return ["127.0.0.1", "localhost", "[::1]", "::1"].includes(parsed.hostname) && Boolean(parsed.port);
  } catch { return false; }
}

function disabled(reason, projectId = "") {
  return Object.freeze({ mode: "DISABLED", enabled: false, reason, projectId });
}

function resolveIdentityMergeRuntime({ environment = process.env } = {}) {
  const requestedMode = String(environment.IUX11_C4R_RUNTIME_MODE || "DISABLED").trim().toUpperCase();
  const projectId = effectiveProjectId(environment);
  if (!RUNTIME_MODES.includes(requestedMode)) return disabled("MODE_INVALID", projectId);
  if (requestedMode === "DISABLED") return disabled("CONFIG_DISABLED", projectId);
  if (requestedMode === "EMULATOR_DEMO") {
    if (!loopbackEmulator(environment) || !projectId.startsWith("demo-")) return disabled("EMULATOR_DEMO_MISMATCH", projectId);
    return Object.freeze({ mode: requestedMode, enabled: true, reason: "EMULATOR_DEMO", projectId });
  }
  const expectedProjectId = String(environment.IUX11_C4R_PREPRODUCTION_PROJECT_ID || "").trim();
  const productionProjectId = String(environment.IUX11_C4R_PRODUCTION_PROJECT_ID || "").trim();
  const explicitlyEnabled = environment.IUX11_C4R_PREPRODUCTION_ENABLED === "true";
  if (!explicitlyEnabled || !expectedProjectId || !productionProjectId) {
    return disabled("PREPRODUCTION_CONFIGURATION_INCOMPLETE", projectId);
  }
  if (loopbackEmulator(environment) || projectId.startsWith("demo-")) return disabled("PREPRODUCTION_EMULATOR_FORBIDDEN", projectId);
  if (projectId === productionProjectId || expectedProjectId === productionProjectId) {
    return disabled("PRODUCTION_PROJECT_FORBIDDEN", projectId);
  }
  if (!projectId || projectId !== expectedProjectId) return disabled("PREPRODUCTION_PROJECT_MISMATCH", projectId);
  return Object.freeze({ mode: requestedMode, enabled: true, reason: "PREPRODUCTION_EXPLICIT", projectId, expectedProjectId });
}

module.exports = { RUNTIME_MODES, effectiveProjectId, loopbackEmulator, resolveIdentityMergeRuntime };
