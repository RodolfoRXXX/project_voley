"use strict";

const crypto = require("node:crypto");

const TERMINAL = new Set(["COMMITTED"]);
const RECOVERABLE = new Set(["PREPARED", "MERGING", "FINALIZING", "COMMITTING", "FAILED_RECOVERABLE"]);

function runId() { return crypto.randomUUID(); }
function ageMs(item, now) { return item.updatedAt === null ? null : Math.max(0, now - item.updatedAt); }
function publicItem(item, now) {
  return Object.freeze({
    operationRef: item.operationRef,
    state: item.state,
    ageMs: ageMs(item, now),
    revision: item.revision,
    personCount: item.personCount,
    effectCount: item.effectCount,
    progress: { acquired: item.acquiredCount, effects: item.effectIndex, released: item.releasedCount },
    locks: item.lockSummary,
    classification: TERMINAL.has(item.state) ? "TERMINAL" : RECOVERABLE.has(item.state) ? "RECOVERABLE" : "INCOMPATIBLE",
  });
}

function createIdentityMergeOperations({ store, coordinator, authorize, now = () => Date.now(), createRunId = runId }) {
  if (!store?.list || !store?.detail || !store?.acquireLease || !store?.finish || !coordinator?.execute
    || typeof authorize !== "function" || typeof now !== "function") throw new TypeError("operation dependencies are required");

  async function inventory({ operatorId, projectId, pageSize = 20, cursor = null }) {
    await authorize({ operatorId, projectId, action: "INSPECT" });
    const page = await store.list({ pageSize, cursor });
    const observedAt = now();
    return Object.freeze({
      projectId, observedAt, items: page.items.map((item) => publicItem(item, observedAt)),
      nextCursor: page.nextCursor, coverage: page.nextCursor ? "PARTIAL" : "COMPLETE", reads: page.reads,
    });
  }

  async function inspect({ operatorId, projectId, operationRef }) {
    await authorize({ operatorId, projectId, action: "INSPECT" });
    const item = await store.detail(operationRef);
    if (!item) return Object.freeze({ projectId, operationRef, status: "MISSING", writes: 0 });
    return Object.freeze({ projectId, ...publicItem(item, now()), planHash: item.planHash, writes: 0 });
  }

  async function recover({ operatorId, projectId, operationRef, expectedRevision, mode = "dry-run", recoveryRunId = createRunId() }) {
    if (typeof expectedRevision !== "string" || !/^\d+:\d+$/.test(expectedRevision)) throw new TypeError("expectedRevision is required");
    if (!["dry-run", "execute"].includes(mode)) throw new TypeError("mode must be dry-run or execute");
    await authorize({ operatorId, projectId, action: mode === "execute" ? "RECOVER" : "DRY_RUN" });
    const before = await store.detail(operationRef);
    if (!before) throw new Error("OPERATION_NOT_FOUND");
    if (before.revision !== expectedRevision && !(mode === "execute" && TERMINAL.has(before.state))) throw new Error("OPERATION_CHANGED");
    if (!RECOVERABLE.has(before.state) && !TERMINAL.has(before.state)) throw new Error("OPERATION_INCOMPATIBLE");
    if (mode === "dry-run") return Object.freeze({
      projectId, operationRef, mode, state: before.state, revision: before.revision,
      classification: TERMINAL.has(before.state) ? "NOOP_COMMITTED" : "RECOVERABLE",
      planHash: before.planHash, choicesPreserved: true, writes: 0,
    });
    const lease = await store.acquireLease({ operationRef, operatorId, runId: recoveryRunId, expectedRevision });
    if (lease.outcome === "ALREADY_COMMITTED") return Object.freeze({
      projectId, operationRef, mode, status: "COMMITTED", recovered: true, choicesPreserved: true,
    });
    try {
      const outcome = await coordinator.execute({ operationRef });
      await store.finish({ operationRef, operatorId, runId: recoveryRunId, outcome: "COMPLETED", beforeState: before.state, afterState: outcome.status });
      return Object.freeze({ projectId, operationRef, mode, status: outcome.status, recovered: true, choicesPreserved: true });
    } catch (error) {
      const after = await store.detail(operationRef);
      await store.finish({ operationRef, operatorId, runId: recoveryRunId, outcome: "FAILED", beforeState: before.state, afterState: after?.state || "MISSING" });
      throw error;
    }
  }

  return Object.freeze({ inspect, inventory, recover });
}

module.exports = { RECOVERABLE, TERMINAL, createIdentityMergeOperations };
