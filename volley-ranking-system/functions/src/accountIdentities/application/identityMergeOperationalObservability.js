"use strict";

const RECOVERABLE = new Set(["PREPARED", "MERGING", "FINALIZING", "COMMITTING", "FAILED_RECOVERABLE"]);

function signal(code, severity, dimensions = {}) {
  return Object.freeze({ code, severity, dimensions: Object.freeze(dimensions) });
}

function operationSignals(item) {
  const values = [];
  if (item.state === "COMMITTED") return values;
  if (!RECOVERABLE.has(item.state)) return [signal("OPERATION_INCOMPATIBLE", "INCIDENT", { state: item.state || "UNKNOWN" })];
  if (item.locks?.cardinalityExceeded) values.push(signal("LOCK_CARDINALITY_LIMIT", "INCIDENT", { state: item.state }));
  if (item.locks?.foreign > 0) values.push(signal("FOREIGN_DOMAIN_LOCK", "INCIDENT", { state: item.state }));
  if (item.operatorLease?.expired) values.push(signal("OPERATOR_LEASE_EXPIRED", "WARNING", { state: item.state }));
  if (item.ageMs >= 15 * 60_000) values.push(signal("RECOVERY_STALLED", "INCIDENT", { state: item.state, ageBucket: "GT_15M" }));
  else if (item.ageMs >= 5 * 60_000) values.push(signal("RECOVERY_DELAYED", "WARNING", { state: item.state, ageBucket: "GT_5M" }));
  else values.push(signal("RECOVERY_IN_PROGRESS", "EXPECTED", { state: item.state, ageBucket: "LT_5M" }));
  return values;
}

function coverageSignals(item) {
  if (item.state === "READY") return item.sourceCount >= 5000
    ? [signal("COVERAGE_CARDINALITY_LIMIT", "WARNING", { resourceType: item.resourceType })] : [];
  if (item.state === "REPROJECTING") return [signal(item.ageMs >= 15 * 60_000 ? "REPROJECTION_STALLED" : "REPROJECTION_IN_PROGRESS",
    item.ageMs >= 15 * 60_000 ? "INCIDENT" : "EXPECTED", { resourceType: item.resourceType, ageBucket: item.ageMs >= 15 * 60_000 ? "GT_15M" : "LT_15M" })];
  return [signal("COVERAGE_INCOMPATIBLE", "INCIDENT", { resourceType: item.resourceType || "UNKNOWN" })];
}

function classifyOperationalError(error) {
  const message = String(error?.message || "");
  if (message.includes("scan limit exceeded")) return signal("SOURCE_SCAN_BUDGET_EXCEEDED", "INCIDENT");
  if (message.includes("cardinality is not supported")) return signal("IDENTITY_CARDINALITY_LIMIT", "INCIDENT");
  if (message.includes("source limit exceeded")) return signal("RESOURCE_CARDINALITY_LIMIT", "INCIDENT");
  if (message.includes("changed") || message.includes("stale") || message.includes("diverged")) return signal("CONCURRENT_DIVERGENCE", "WARNING");
  return signal("OPERATIONAL_ERROR", "INCIDENT");
}

function summarize({ operations = [], coverages = [], previews = [] }) {
  const signals = [...operations.flatMap(operationSignals), ...coverages.flatMap(coverageSignals)];
  const expired = previews.filter((item) => item.classification === "EXPIRED_PREVIEW").length;
  if (expired) signals.push(signal("EXPIRED_PREVIEW_PENDING_PURGE", "WARNING", { countBucket: expired > 20 ? "GT_20" : "LE_20" }));
  const deduplicated = new Map();
  for (const item of signals) {
    const key = `${item.code}:${JSON.stringify(item.dimensions)}`;
    if (!deduplicated.has(key)) deduplicated.set(key, item);
  }
  const bySeverity = { EXPECTED: 0, WARNING: 0, INCIDENT: 0 };
  for (const item of deduplicated.values()) bySeverity[item.severity] += 1;
  return Object.freeze({ signals: Object.freeze([...deduplicated.values()]), bySeverity: Object.freeze(bySeverity) });
}

module.exports = { classifyOperationalError, coverageSignals, operationSignals, summarize };
