"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { createIdentityMergeAdmissionPolicy, createRemoteIdentityMergeActivationPolicy } = require("../../src/accountIdentities/application/identityMergeActivationPolicy");
const { appCheckCallableOptions, appCheckPresence, resolveIdentityMergeAppCheckPolicy } = require("../../src/accountIdentities/application/identityMergeAppCheckPolicy");
const { createRemoteIdentityMergeOperatorAuthorization } = require("../../src/accountIdentities/application/identityMergeOperatorAuthorization");
const { createIdentityMergeIamVerifier } = require("../../src/accountIdentities/application/identityMergeIamVerifier");
const { resolveIdentityMergeRuntime } = require("../../src/accountIdentities/application/identityMergeRuntimeEnvironment");
const { createIdentityMergeSignalEmitter } = require("../../src/accountIdentities/application/identityMergeStructuredSignals");
const { runIdentityPreproduction } = require("../../src/scripts/manageIdentityPreproduction");
const { authenticateRemoteManifest, verifyRemoteManifest } = require("../../src/scripts/remoteOperationalManifest");

const preproductionEnvironment = Object.freeze({
  GCLOUD_PROJECT: "preprod-synthetic",
  IUX11_C4R_RUNTIME_MODE: "PREPRODUCTION",
  IUX11_C4R_PREPRODUCTION_ENABLED: "true",
  IUX11_C4R_PREPRODUCTION_PROJECT_ID: "preprod-synthetic",
  IUX11_C4R_PRODUCTION_PROJECT_ID: "production-synthetic",
});

function snapshot(value) { return { exists: value !== undefined, data: () => value }; }

function fakeRolloutDb(values) {
  let reads = 0;
  function reference(parts) {
    return {
      collection(name) { return reference([...parts, name]); },
      doc(name) { return reference([...parts, name]); },
      async get() { reads += 1; return snapshot(values[parts.join("/")]); },
    };
  }
  return { collection(name) { return reference([name]); }, get reads() { return reads; } };
}

test("C4R1 resuelve ambiente explícito y falla cerrado ante ausencia, Emulator o proyecto distinto", () => {
  assert.deepEqual(resolveIdentityMergeRuntime({ environment: {} }), { mode: "DISABLED", enabled: false, reason: "CONFIG_DISABLED", projectId: "" });
  assert.equal(resolveIdentityMergeRuntime({ environment: { ...preproductionEnvironment, GCLOUD_PROJECT: "other" } }).reason, "PREPRODUCTION_PROJECT_MISMATCH");
  assert.equal(resolveIdentityMergeRuntime({ environment: { ...preproductionEnvironment, FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" } }).reason, "PREPRODUCTION_EMULATOR_FORBIDDEN");
  assert.equal(resolveIdentityMergeRuntime({ environment: { ...preproductionEnvironment, GCLOUD_PROJECT: "production-synthetic",
    IUX11_C4R_PREPRODUCTION_PROJECT_ID: "production-synthetic" } }).reason, "PRODUCTION_PROJECT_FORBIDDEN");
  assert.equal(resolveIdentityMergeRuntime({ environment: { ...preproductionEnvironment, IUX11_C4R_PRODUCTION_PROJECT_ID: "" } }).reason,
    "PREPRODUCTION_CONFIGURATION_INCOMPLETE");
  assert.equal(resolveIdentityMergeRuntime({ environment: preproductionEnvironment }).mode, "PREPRODUCTION");
  const demo = resolveIdentityMergeRuntime({ environment: { IUX11_C4R_RUNTIME_MODE: "EMULATOR_DEMO", GCLOUD_PROJECT: "demo-c4r1", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080" } });
  assert.equal(demo.enabled, true);
});

test("C4R1 deniega por defecto y acredita cohorte backend de hasta dos Cuentas con dos lecturas", async () => {
  const disabledDb = fakeRolloutDb({});
  const disabled = createIdentityMergeAdmissionPolicy({ db: disabledDb, environment: { GCLOUD_PROJECT: "production-like" } });
  assert.deepEqual(await disabled.newMergeAdmission({ accountId: "account-a" }), { decision: "DENY", reason: "CONFIG_DISABLED", reads: 0 });
  assert.equal(disabledDb.reads, 0);

  const descriptor = resolveIdentityMergeRuntime({ environment: preproductionEnvironment });
  const values = {
    "iux11MergeRollouts/current": { schemaVersion: 1, environment: "PREPRODUCTION", projectId: "preprod-synthetic", state: "CANARY", revision: 4, accountIds: ["account-a", "account-b"] },
    "iux11MergeRollouts/current/accounts/account-a": { schemaVersion: 1, accountId: "account-a", projectId: "preprod-synthetic", enabled: true, rolloutRevision: 4, revision: 2 },
  };
  const db = fakeRolloutDb(values); const policy = createRemoteIdentityMergeActivationPolicy({ db, descriptor });
  assert.deepEqual(await policy.newMergeAdmission({ accountId: "account-a" }), { decision: "ALLOW", reason: "CANARY_ENROLLED", reads: 2, revision: 2, rolloutRevision: 4 });
  assert.equal(db.reads, 2);
  values["iux11MergeRollouts/current"].state = "STOPPED";
  assert.deepEqual(await policy.newMergeAdmission({ accountId: "account-a" }), { decision: "DENY", reason: "ROLLOUT_STOPPED", reads: 1 });
  values["iux11MergeRollouts/current"] = { ...values["iux11MergeRollouts/current"], state: "CANARY", accountIds: ["account-a", "account-b", "account-c"] };
  assert.deepEqual(await policy.newMergeAdmission({ accountId: "account-a" }), { decision: "DENY", reason: "ROLLOUT_INVALID", reads: 1 });
});

test("C4R1 acredita autoridad por acción y no por etiqueta de operador", async () => {
  const descriptor = resolveIdentityMergeRuntime({ environment: preproductionEnvironment });
  const permissions = { INSPECT: "identity.operations.inspect", RECOVER: "identity.operations.recover" };
  const iamVerifier = createIdentityMergeIamVerifier({
    credentialProvider: { async currentPrincipal({ projectId }) { return { projectId, principal: "service-account@example.invalid", credentialType: "IMPERSONATED_SERVICE_ACCOUNT" }; } },
    permissionTester: { async hasPermission({ permission }) { return permission === permissions.RECOVER; } },
  });
  const authorize = createRemoteIdentityMergeOperatorAuthorization({ descriptor, actionPermissions: permissions,
    iamVerifier });
  const result = await authorize({ projectId: "preprod-synthetic", action: "RECOVER", operatorId: "display-label" });
  assert.equal(result.authority, "IAM_VERIFIED"); assert.equal(result.operatorLabelHash.length, 64); assert.equal(result.principalHash.length, 64);
  assert.equal(JSON.stringify(result).includes("display-label"), false);
  await assert.rejects(() => authorize({ projectId: "other", action: "RECOVER" }), /PROJECT_NOT_AUTHORIZED/);
  await assert.rejects(() => authorize({ projectId: "preprod-synthetic", action: "HOUSEKEEP" }), /REMOTE_IAM_PERMISSION_NOT_CONFIGURED/);
  const denied = createRemoteIdentityMergeOperatorAuthorization({ descriptor, actionPermissions: permissions,
    iamVerifier: async ({ projectId }) => ({ verified: false, projectId, principal: "claimed", permissions: [permissions.RECOVER] }) });
  await assert.rejects(() => denied({ projectId: "preprod-synthetic", action: "RECOVER", operatorId: "trusted-label" }), /OPERATOR_NOT_AUTHORIZED/);
  const untrustedCredential = createIdentityMergeIamVerifier({
    credentialProvider: { async currentPrincipal({ projectId }) { return { projectId, principal: "user@example.invalid", credentialType: "USER_ADC" }; } },
    permissionTester: { async hasPermission() { return true; } },
  });
  assert.equal((await untrustedCredential({ projectId: "preprod-synthetic", action: "RECOVER", permission: permissions.RECOVER })).verified, false);
});

test("C4R1 autentica manifests v2 y rechaza manipulación, principal o proyecto distintos", () => {
  const key = "synthetic-manifest-key-at-least-32-bytes";
  const value = { schemaVersion: 2, environment: "PREPRODUCTION", projectId: "preprod-synthetic", principalHash: "a".repeat(64), sourceSha: "abcdef1", command: "recover", action: "RECOVER", target: { operationRef: "operation-a" } };
  authenticateRemoteManifest(value, key);
  assert.equal(verifyRemoteManifest(value, key, { projectId: "preprod-synthetic", principalHash: "a".repeat(64), sourceSha: "abcdef1", command: "recover", action: "RECOVER", target: { operationRef: "operation-a" } }), true);
  value.target.operationRef = "operation-b";
  assert.throws(() => verifyRemoteManifest(value, key, { projectId: "preprod-synthetic", principalHash: "a".repeat(64), sourceSha: "abcdef1", command: "recover", action: "RECOVER", target: { operationRef: "operation-b" } }), /AUTHENTICATION_INVALID/);
  value.target.operationRef = "operation-a"; value.action = "INSPECT"; authenticateRemoteManifest(value, key);
  assert.throws(() => verifyRemoteManifest(value, key, { projectId: "preprod-synthetic", principalHash: "a".repeat(64), sourceSha: "abcdef1", command: "recover", action: "RECOVER", target: { operationRef: "operation-a" } }), /INCOMPATIBLE/);
});

test("C4R1 reintenta la misma operación y runId después de respuesta perdida", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4r1-runner-"));
  const manifestPath = path.join(directory, "recover.json"); const runIds = []; let attempts = 0;
  const key = "synthetic-manifest-key-at-least-32-bytes";
  const argv = ["recover", "--environment=preproduction", "--project=preprod-synthetic", "--source-sha=abcdef1",
    `--manifest=${manifestPath}`, "--target={\"operationRef\":\"operation-a\"}", "--operator=display-label"];
  const options = { argv, environment: preproductionEnvironment, manifestKey: key,
    actionPermissions: { RECOVER: "identity.operations.recover" },
    iamVerifier: async ({ projectId, permission }) => ({ verified: true, projectId, principal: "service@example.invalid", permissions: [permission] }),
    adapters: { async recover({ runId }) { runIds.push(runId); attempts += 1; if (attempts === 1) { const error = new Error("RESPONSE_LOST"); error.code = "RESPONSE_LOST"; throw error; } return { outcome: "COMMITTED", revision: "2" }; } } };
  try {
    await assert.rejects(() => runIdentityPreproduction(options), /RESPONSE_LOST/);
    const result = await runIdentityPreproduction(options);
    assert.deepEqual([result.state, result.outcome, result.attempts], ["COMPLETED", "COMMITTED", 2]);
    assert.equal(runIds[0], runIds[1]);
    const repeated = await runIdentityPreproduction(options);
    assert.deepEqual([repeated.state, repeated.outcome, repeated.attempts, repeated.recovered], ["COMPLETED", "COMMITTED", 2, true]);
    assert.equal(runIds.length, 2);
    const stored = fs.readFileSync(manifestPath, "utf8");
    assert.equal(stored.includes("service@example.invalid"), false); assert.equal(stored.includes("display-label"), false);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test("C4R1 runner exige proyecto/configuración y no posee adaptador remoto implícito", async () => {
  const base = ["inspect", "--environment=preproduction", "--source-sha=abcdef1", "--manifest=unused.json", "--target={\"scope\":\"all\"}"];
  await assert.rejects(() => runIdentityPreproduction({ argv: base, environment: preproductionEnvironment }), /--project is required/);
  const argv = [...base, "--project=preprod-synthetic"];
  await assert.rejects(() => runIdentityPreproduction({ argv, environment: preproductionEnvironment }), /REMOTE_IAM_PROVIDER_NOT_CONFIGURED/);
  const sensitive = ["inspect", "--environment=preproduction", "--project=preprod-synthetic", "--source-sha=abcdef1",
    "--manifest=unused.json", "--target={\"email\":\"person@example.invalid\"}"];
  await assert.rejects(() => runIdentityPreproduction({ argv: sensitive, environment: preproductionEnvironment }), /closed command contract/);
});

test("C4R1 falla antes del dominio y las herramientas anteriores continúan Emulator-only", async () => {
  const directory = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4r1-disabled-"));
  const manifestPath = path.join(directory, "inspect.json"); let verifierCalls = 0; let domainCalls = 0;
  const argv = ["inspect", "--environment=preproduction", "--project=preprod-synthetic", "--source-sha=abcdef1",
    `--manifest=${manifestPath}`, "--target={\"scope\":\"all\"}"];
  const iamVerifier = async ({ projectId, permission }) => { verifierCalls += 1; return { verified: true, projectId, principal: "service@example.invalid", permissions: [permission] }; };
  const adapters = { async inspect() { domainCalls += 1; return { outcome: "INSPECTED" }; } };
  try {
    await assert.rejects(() => runIdentityPreproduction({ argv, environment: { ...preproductionEnvironment, IUX11_C4R_PREPRODUCTION_PROJECT_ID: "" },
      iamVerifier, actionPermissions: { INSPECT: "identity.operations.inspect" }, manifestKey: "synthetic-manifest-key-at-least-32-bytes", adapters }), /CONFIGURATION_INCOMPLETE/);
    assert.deepEqual([verifierCalls, domainCalls], [0, 0]);
    await assert.rejects(() => runIdentityPreproduction({ argv, environment: preproductionEnvironment,
      iamVerifier, actionPermissions: { INSPECT: "identity.operations.inspect" }, adapters }), /MANIFEST_KEY_NOT_CONFIGURED/);
    assert.deepEqual([verifierCalls, domainCalls], [1, 0]);
    const maintenance = fs.readFileSync(path.resolve(__dirname, "../../src/scripts/manageIdentityMaintenance.js"), "utf8");
    const recovery = fs.readFileSync(path.resolve(__dirname, "../../src/scripts/manageIdentityMergeRecovery.js"), "utf8");
    assert.match(maintenance, /environmentName !== "emulator"/); assert.match(recovery, /environmentName !== "emulator"/);
    assert.equal(maintenance.includes("manageIdentityPreproduction"), false); assert.equal(recovery.includes("manageIdentityPreproduction"), false);
  } finally { fs.rmSync(directory, { recursive: true, force: true }); }
});

test("C4R1 emite señales deduplicadas y elimina PII o economía no permitida", async () => {
  const events = []; const emit = createIdentityMergeSignalEmitter({ sink: async (value) => events.push(value), clock: () => new Date("2026-12-14T12:00:00.000Z") });
  const first = await emit({ eventKind: "RECOVERY", operationRef: "operation-secret", stateRevision: "7", dimensions: { action: "RECOVER", outcome: "COMMITTED", email: "person@example.invalid", amount: 1000 } });
  const duplicate = await emit({ eventKind: "RECOVERY", operationRef: "operation-secret", stateRevision: "7" });
  assert.equal(first.emitted, true); assert.equal(duplicate.emitted, false); assert.equal(events.length, 1);
  const serialized = JSON.stringify(events);
  assert.equal(serialized.includes("operation-secret"), false); assert.equal(serialized.includes("person@example.invalid"), false); assert.equal(serialized.includes("1000"), false);
});

test("C4R1 App Check separa monitor de enforcement y no reemplaza presencia Auth", () => {
  const descriptor = resolveIdentityMergeRuntime({ environment: preproductionEnvironment });
  const monitor = resolveIdentityMergeAppCheckPolicy({ descriptor, environment: { IUX11_C4R_APP_CHECK_MODE: "MONITOR_PREPROD" } });
  assert.deepEqual(appCheckCallableOptions(monitor), { enforceAppCheck: false });
  assert.deepEqual(appCheckPresence({}, monitor), { status: "ABSENT_MONITORED" });
  const enforce = resolveIdentityMergeAppCheckPolicy({ descriptor, environment: { IUX11_C4R_APP_CHECK_MODE: "ENFORCE_PREPROD" } });
  assert.deepEqual(appCheckCallableOptions(enforce), { enforceAppCheck: true });
  assert.throws(() => appCheckPresence({}, enforce), /APP_CHECK_REQUIRED/);
  assert.deepEqual(appCheckPresence({ app: { appId: "synthetic" }, auth: null }, enforce), { status: "VALID" });
  const frontend = fs.readFileSync(path.resolve(__dirname, "../../../../volley-ranking-frontend/src/lib/firebase.ts"), "utf8");
  assert.match(frontend, /ReCaptchaEnterpriseProvider/); assert.match(frontend, /MONITOR_PREPROD/); assert.match(frontend, /ENFORCE_PREPROD/);
  assert.match(frontend, /NEXT_PUBLIC_IUX11_C4R_PREPRODUCTION_PROJECT_ID/);
  assert.match(frontend, /NEXT_PUBLIC_IUX11_C4R_PRODUCTION_PROJECT_ID/);
});
