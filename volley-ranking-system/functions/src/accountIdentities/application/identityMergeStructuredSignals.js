"use strict";

const crypto = require("node:crypto");

const EVENT_KINDS = new Set(["ADMISSION", "OPERATION", "RECOVERY", "COVERAGE", "BUDGET", "INCOMPATIBILITY"]);
const SAFE_DIMENSIONS = new Set(["decision", "reason", "state", "severity", "ageBucket", "countBucket", "resourceType", "action", "outcome"]);

function hash(value) { return crypto.createHash("sha256").update(String(value)).digest("hex"); }

function sanitizeDimensions(dimensions = {}) {
  const result = {};
  for (const [key, value] of Object.entries(dimensions)) {
    if (!SAFE_DIMENSIONS.has(key)) continue;
    if (!["string", "number", "boolean"].includes(typeof value)) continue;
    result[key] = typeof value === "string" ? value.slice(0, 64) : value;
  }
  return Object.freeze(result);
}

function createIdentityMergeSignalEmitter({ sink = async () => {}, clock = () => new Date() } = {}) {
  if (typeof sink !== "function") throw new TypeError("sink is required");
  const emitted = new Set();
  return async function emit({ eventKind, operationRef = null, stateRevision = null, dimensions = {} }) {
    if (!EVENT_KINDS.has(eventKind)) throw new Error("SIGNAL_KIND_INVALID");
    const operationHash = operationRef ? hash(operationRef) : null;
    const deduplicationKey = `${eventKind}:${operationHash || "NONE"}:${stateRevision || "NONE"}`;
    if (emitted.has(deduplicationKey)) return Object.freeze({ emitted: false, reason: "DUPLICATE" });
    const event = Object.freeze({ schemaVersion: 1, eventKind, operationHash, stateRevision: stateRevision || null,
      dimensions: sanitizeDimensions(dimensions), observedAt: clock().toISOString(), deduplicationKey: hash(deduplicationKey) });
    await sink(event); emitted.add(deduplicationKey);
    return Object.freeze({ emitted: true, event });
  };
}

module.exports = { EVENT_KINDS, SAFE_DIMENSIONS, createIdentityMergeSignalEmitter, sanitizeDimensions };
