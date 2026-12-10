"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createIdentityMergeOperations } = require("../../src/accountIdentities/application/identityMergeOperations");
const { createIdentityMergeOperatorAuthorization } = require("../../src/accountIdentities/application/identityMergeOperatorAuthorization");
const { binding, run } = require("../../src/scripts/manageIdentityMergeRecovery");

function item(overrides = {}) {
  return {
    operationRef: "operation-a", state: "FAILED_RECOVERABLE", revision: "1000:7", updatedAt: 1000,
    personCount: 2, effectCount: 1, acquiredCount: 2, effectIndex: 0, releasedCount: 0,
    lockSummary: { expected: 2, owned: 2, foreign: 0, missing: 0 }, planHash: "plan-hash", ...overrides,
  };
}

test("C4B separa inventario, inspección y dry-run sin escrituras", async () => {
  let writes = 0; let executions = 0;
  const store = {
    async list() { return { items: [item()], nextCursor: "operation-a", reads: 3 }; },
    async detail() { return item(); },
    async acquireLease() { writes += 1; return { outcome: "ACQUIRED" }; },
    async finish() { writes += 1; },
  };
  const operations = createIdentityMergeOperations({
    store, coordinator: { async execute() { executions += 1; return { status: "COMMITTED" }; } },
    authorize: async () => {}, now: () => 5000, createRunId: () => "run-a",
  });
  const inventory = await operations.inventory({ operatorId: "operator-a", projectId: "demo-c4b", pageSize: 1 });
  assert.equal(inventory.coverage, "PARTIAL"); assert.equal(inventory.items[0].ageMs, 4000);
  assert.equal((await operations.inspect({ operatorId: "operator-a", projectId: "demo-c4b", operationRef: "operation-a" })).writes, 0);
  const dry = await operations.recover({ operatorId: "operator-a", projectId: "demo-c4b", operationRef: "operation-a", expectedRevision: "1000:7" });
  assert.equal(dry.classification, "RECOVERABLE"); assert.equal(dry.choicesPreserved, true);
  assert.equal(writes, 0); assert.equal(executions, 0);
});

test("C4B execute conserva operationRef, revisión, elecciones e idempotencia", async () => {
  const calls = [];
  const store = {
    async list() { return { items: [], nextCursor: null, reads: 0 }; }, async detail() { return item(); },
    async acquireLease(input) { calls.push(["lease", input]); return { outcome: "ACQUIRED" }; },
    async finish(input) { calls.push(["finish", input]); },
  };
  const operations = createIdentityMergeOperations({ store, coordinator: { async execute(input) { calls.push(["execute", input]); return { status: "COMMITTED" }; } }, authorize: async () => {}, createRunId: () => "run-fixed" });
  const output = await operations.recover({ operatorId: "operator-a", projectId: "demo-c4b", operationRef: "operation-a", expectedRevision: "1000:7", mode: "execute" });
  assert.equal(output.status, "COMMITTED"); assert.equal(output.choicesPreserved, true);
  assert.equal(calls[0][1].expectedRevision, "1000:7"); assert.deepEqual(calls[1], ["execute", { operationRef: "operation-a" }]);
});

test("C4B recupera respuesta perdida terminal aun con la revisión previa", async () => {
  let executed = false;
  const store = {
    async list() { return { items: [], nextCursor: null, reads: 0 }; },
    async detail() { return item({ state: "COMMITTED", revision: "1001:9" }); },
    async acquireLease() { return { outcome: "ALREADY_COMMITTED", revision: "1001:9" }; },
    async finish() { throw new Error("must not audit a no-op result lookup"); },
  };
  const operations = createIdentityMergeOperations({ store, coordinator: { async execute() { executed = true; } }, authorize: async () => {} });
  const result = await operations.recover({ operatorId: "operator-a", projectId: "demo-c4b", operationRef: "operation-a",
    expectedRevision: "1000:7", mode: "execute", recoveryRunId: "lost-response" });
  assert.equal(result.status, "COMMITTED"); assert.equal(executed, false);
});

test("C4B falla cerrado fuera de demo, con proyecto distinto u operador no acreditado", async () => {
  const authorize = createIdentityMergeOperatorAuthorization({ environment: {
    FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", GCLOUD_PROJECT: "demo-c4b", IUX11_C4B_EMULATOR_OPERATOR_IDS: "operator-a",
  } });
  assert.equal((await authorize({ operatorId: "operator-a", projectId: "demo-c4b" })).authority, "EMULATOR_ALLOWLIST");
  await assert.rejects(() => authorize({ operatorId: "operator-b", projectId: "demo-c4b" }), /OPERATOR_NOT_AUTHORIZED/);
  await assert.rejects(() => authorize({ operatorId: "operator-a", projectId: "demo-other" }), /PROJECT_NOT_AUTHORIZED/);
  const remote = createIdentityMergeOperatorAuthorization({ environment: { GCLOUD_PROJECT: "demo-c4b", IUX11_C4B_EMULATOR_OPERATOR_IDS: "operator-a" } });
  await assert.rejects(() => remote({ operatorId: "operator-a", projectId: "demo-c4b" }), /REMOTE_OPERATOR_PROVIDER_NOT_CONFIGURED/);
  assert.equal(binding({ command: "recover", environmentName: "emulator", projectId: "demo-c4b", operatorId: "operator-a", sourceSha: "abcdef1", operationRef: "op" }), binding({ command: "recover", environmentName: "emulator", projectId: "demo-c4b", operatorId: "operator-a", sourceSha: "abcdef1", operationRef: "op" }));
});

test("C4B reanuda inventario desde manifest y rechaza cambiar su binding", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4b-manifest-"));
  const manifest = path.join(directory, "inventory.json"); const original = process.argv;
  let calls = 0;
  const service = { async inventory({ cursor }) { calls += 1; return { projectId: "demo-c4b", observedAt: 1, items: [], nextCursor: cursor ? null : "next", coverage: cursor ? "COMPLETE" : "PARTIAL", reads: 1 }; } };
  try {
    process.argv = ["node", "script", "inventory", "--environment=emulator", "--project=demo-c4b", "--operator=operator-a", "--source-sha=abcdef1", `--manifest=${manifest}`, "--page-size=20", "--max-pages=1"];
    assert.equal((await run({ service })).checkpoint.done, false);
    assert.equal((await run({ service })).checkpoint.done, true); assert.equal(calls, 2);
    const tampered = path.join(directory, "tampered.json");
    const tamperedValue = JSON.parse(fs.readFileSync(manifest, "utf8")); tamperedValue.pagesCompleted += 1;
    fs.writeFileSync(tampered, JSON.stringify(tamperedValue), "utf8");
    process.argv = ["node", "script", "inventory", "--environment=emulator", "--project=demo-c4b", "--operator=operator-a", "--source-sha=abcdef1", `--manifest=${tampered}`];
    await assert.rejects(() => run({ service }), /MANIFEST_INCOMPATIBLE/);
    const obsolete = path.join(directory, "obsolete.json"); fs.copyFileSync(manifest, obsolete);
    process.argv = ["node", "script", "inventory", "--environment=emulator", "--project=demo-c4b", "--operator=operator-a", "--source-sha=abcdef2", `--manifest=${obsolete}`];
    await assert.rejects(() => run({ service }), /MANIFEST_INCOMPATIBLE/);
    const operationManifest = path.join(directory, "operation.json");
    process.argv = ["node", "script", "inspect", "--environment=emulator", "--project=demo-c4b", "--operator=operator-a", "--source-sha=abcdef1", `--manifest=${operationManifest}`, "--operation=operation-a"];
    await run({ service: { async inspect() { return { operationRef: "operation-a", writes: 0 }; } } });
    process.argv = ["node", "script", "inspect", "--environment=emulator", "--project=demo-c4b", "--operator=operator-a", "--source-sha=abcdef1", `--manifest=${operationManifest}`, "--operation=operation-b"];
    await assert.rejects(() => run({ service }), /MANIFEST_INCOMPATIBLE/);
    const failedPath = path.join(directory, "failed.json");
    process.argv = ["node", "script", "inventory", "--environment=emulator", "--project=demo-c4b", "--operator=operator-a", "--source-sha=abcdef1", `--manifest=${failedPath}`];
    await assert.rejects(() => run({ service: { async inventory() { throw new Error("OPERATION_CHANGED"); } } }), /OPERATION_CHANGED/);
    assert.deepEqual(JSON.parse(fs.readFileSync(failedPath, "utf8")).lastError.code, "OPERATION_CHANGED");
    process.argv = ["node", "script", "inventory", "--environment=emulator", "--project=demo-other", "--operator=operator-a", "--source-sha=abcdef1", `--manifest=${manifest}`];
    await assert.rejects(() => run({ service }), /MANIFEST_INCOMPATIBLE/);
  } finally {
    process.argv = original; fs.rmSync(directory, { recursive: true, force: true });
  }
});

test("C4B conserva recoveryRunId al reanudar un manifest fallido", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4b-recovery-manifest-"));
  const manifest = path.join(directory, "recover.json"); const original = process.argv; const runIds = [];
  const service = { async recover(input) { runIds.push(input.recoveryRunId); if (runIds.length === 1) throw new Error("OPERATOR_LEASE_LOST"); return { status: "COMMITTED" }; } };
  try {
    process.argv = ["node", "script", "recover", "--environment=emulator", "--project=demo-c4b", "--operator=operator-a",
      "--source-sha=abcdef1", `--manifest=${manifest}`, "--operation=operation-a", "--expected-revision=1000:7"];
    await assert.rejects(() => run({ service }), /OPERATOR_LEASE_LOST/);
    assert.equal(JSON.parse(fs.readFileSync(manifest, "utf8")).lastError.code, "OPERATOR_LEASE_LOST");
    assert.equal((await run({ service })).status, "COMMITTED");
    assert.equal(runIds.length, 2); assert.equal(runIds[0], runIds[1]);
  } finally { process.argv = original; fs.rmSync(directory, { recursive: true, force: true }); }
});
