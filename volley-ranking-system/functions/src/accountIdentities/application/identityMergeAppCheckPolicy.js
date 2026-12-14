"use strict";

const APP_CHECK_MODES = Object.freeze(["OFF_LOCAL", "MONITOR_PREPROD", "ENFORCE_PREPROD"]);

function resolveIdentityMergeAppCheckPolicy({ environment = process.env, descriptor } = {}) {
  const mode = String(environment.IUX11_C4R_APP_CHECK_MODE || "").trim().toUpperCase();
  if (!APP_CHECK_MODES.includes(mode)) return Object.freeze({ enabled: false, mode: "DISABLED", reason: "APP_CHECK_CONFIGURATION_INCOMPLETE" });
  if (mode === "OFF_LOCAL") {
    if (descriptor?.mode !== "EMULATOR_DEMO" || !descriptor.enabled) return Object.freeze({ enabled: false, mode, reason: "OFF_LOCAL_REMOTE_FORBIDDEN" });
    return Object.freeze({ enabled: true, mode, enforceAppCheck: false, monitor: false });
  }
  if (descriptor?.mode !== "PREPRODUCTION" || !descriptor.enabled) return Object.freeze({ enabled: false, mode, reason: "PREPRODUCTION_DESCRIPTOR_REQUIRED" });
  return Object.freeze({ enabled: true, mode, enforceAppCheck: mode === "ENFORCE_PREPROD", monitor: mode === "MONITOR_PREPROD" });
}

function appCheckCallableOptions(policy) {
  if (!policy?.enabled) throw new Error(policy?.reason || "APP_CHECK_CONFIGURATION_INCOMPLETE");
  return Object.freeze({ enforceAppCheck: policy.enforceAppCheck === true });
}

function appCheckPresence(context, policy) {
  if (!policy?.enabled) throw new Error(policy?.reason || "APP_CHECK_CONFIGURATION_INCOMPLETE");
  if (policy.enforceAppCheck && !context?.app) throw new Error("APP_CHECK_REQUIRED");
  return Object.freeze({ status: context?.app ? "VALID" : policy.monitor ? "ABSENT_MONITORED" : "NOT_REQUIRED" });
}

module.exports = { APP_CHECK_MODES, appCheckCallableOptions, appCheckPresence, resolveIdentityMergeAppCheckPolicy };
