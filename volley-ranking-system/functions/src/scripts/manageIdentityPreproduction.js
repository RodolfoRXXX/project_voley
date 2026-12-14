"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { resolveIdentityMergeRuntime } = require("../accountIdentities/application/identityMergeRuntimeEnvironment");
const { createRemoteIdentityMergeOperatorAuthorization } = require("../accountIdentities/application/identityMergeOperatorAuthorization");
const { authenticateRemoteManifest, verifyRemoteManifest } = require("./remoteOperationalManifest");

const COMMAND_ACTIONS = Object.freeze({
  inspect: "INSPECT", "materialize-dry-run": "DRY_RUN", materialize: "MATERIALIZE",
  "reproject-dry-run": "DRY_RUN", reproject: "REPROJECT", "recover-dry-run": "DRY_RUN",
  recover: "RECOVER", "housekeep-dry-run": "DRY_RUN", housekeep: "HOUSEKEEP",
});

function option(argv, name) {
  const prefix = `--${name}=`;
  const value = argv.find((item) => item.startsWith(prefix));
  return value ? value.slice(prefix.length) : null;
}

function required(value, label) { if (!value) throw new Error(`${label} is required`); return value; }
function readManifest(file) { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null; }
function writeManifest(file, value, key) {
  const absolute = path.resolve(file); fs.mkdirSync(path.dirname(absolute), { recursive: true });
  const temporary = `${absolute}.tmp`; authenticateRemoteManifest(value, key);
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8"); fs.renameSync(temporary, absolute);
}

const TARGET_FIELDS = Object.freeze({
  inspect: ["scope", "cursor", "operationRef"],
  "materialize-dry-run": ["accountId", "cursor", "pageSize"], materialize: ["accountId", "cursor", "pageSize"],
  "reproject-dry-run": ["accountId", "resourceType", "cursor", "pageSize"], reproject: ["accountId", "resourceType", "cursor", "pageSize"],
  "recover-dry-run": ["operationRef", "expectedRevision"], recover: ["operationRef", "expectedRevision"],
  "housekeep-dry-run": ["scope", "cursor", "pageSize"], housekeep: ["scope", "cursor", "pageSize"],
});

function parseTarget(raw, command) {
  try {
    const value = JSON.parse(raw);
    if (!value || Array.isArray(value) || typeof value !== "object" || !Object.keys(value).length) throw new Error();
    const allowed = TARGET_FIELDS[command];
    if (!allowed || Object.keys(value).some((key) => !allowed.includes(key))) throw new Error();
    for (const fieldValue of Object.values(value)) {
      if (typeof fieldValue === "string" && (!fieldValue || fieldValue.length > 256)) throw new Error();
      if (typeof fieldValue === "number" && (!Number.isSafeInteger(fieldValue) || fieldValue < 1 || fieldValue > 100)) throw new Error();
      if (!["string", "number"].includes(typeof fieldValue)) throw new Error();
    }
    return value;
  } catch { throw new Error("--target does not match the closed command contract"); }
}

async function runIdentityPreproduction({ argv = process.argv.slice(2), environment = process.env, iamVerifier,
  actionPermissions, manifestKey, adapters = {}, signal = async () => {} } = {}) {
  const command = required(argv[0], "command");
  const action = COMMAND_ACTIONS[command];
  if (!action) throw new Error("unsupported preproduction command");
  const environmentName = required(option(argv, "environment"), "--environment");
  if (environmentName !== "preproduction") throw new Error("PREPRODUCTION_ENVIRONMENT_REQUIRED");
  const projectId = required(option(argv, "project"), "--project");
  const sourceSha = required(option(argv, "source-sha"), "--source-sha");
  if (!/^[a-f0-9]{7,40}$/i.test(sourceSha)) throw new Error("--source-sha must be a Git SHA");
  const manifestPath = required(option(argv, "manifest"), "--manifest");
  const target = parseTarget(required(option(argv, "target"), "--target"), command);
  const descriptor = resolveIdentityMergeRuntime({ environment });
  if (!descriptor.enabled || descriptor.mode !== "PREPRODUCTION") throw new Error(descriptor.reason || "PREPRODUCTION_DISABLED");
  if (descriptor.projectId !== projectId) throw new Error("PROJECT_NOT_AUTHORIZED");
  const authorize = createRemoteIdentityMergeOperatorAuthorization({ descriptor, iamVerifier, actionPermissions });
  const authority = await authorize({ projectId, action, operatorId: option(argv, "operator") });
  const expected = { projectId, principalHash: authority.principalHash, sourceSha, command, action, target };
  let manifest = readManifest(manifestPath);
  if (manifest) verifyRemoteManifest(manifest, manifestKey, expected);
  else manifest = { schemaVersion: 2, environment: "PREPRODUCTION", projectId, principalHash: authority.principalHash,
    sourceSha, command, action, target, runId: crypto.randomUUID(), attempts: 0, state: "PREPARED", createdAt: new Date().toISOString() };
  if (manifest.state === "COMPLETED") {
    return Object.freeze({ command, projectId, action, state: manifest.state, outcome: manifest.result?.outcome || "COMPLETED",
      attempts: manifest.attempts, recovered: true });
  }
  const adapter = adapters[command];
  if (typeof adapter !== "function") throw new Error("REMOTE_OPERATION_ADAPTER_NOT_CONFIGURED");
  manifest.attempts += 1; manifest.updatedAt = new Date().toISOString(); writeManifest(manifestPath, manifest, manifestKey);
  let result;
  try {
    result = await adapter({ projectId, target, action, runId: manifest.runId, sourceSha, authority });
  } catch (error) {
    manifest.state = "FAILED_RECOVERABLE"; manifest.lastError = { code: String(error?.code || error?.message || "OPERATION_FAILED").slice(0, 64) };
    manifest.updatedAt = new Date().toISOString(); writeManifest(manifestPath, manifest, manifestKey); throw error;
  }
  manifest.state = result?.state === "PROCESSING" ? "PROCESSING" : "COMPLETED";
  manifest.result = { outcome: String(result?.outcome || result?.state || "COMPLETED").slice(0, 64) };
  delete manifest.lastError; manifest.updatedAt = new Date().toISOString(); writeManifest(manifestPath, manifest, manifestKey);
  await signal({ eventKind: action === "RECOVER" ? "RECOVERY" : "OPERATION", operationRef: target.operationRef,
    stateRevision: result?.revision || manifest.state, dimensions: { action, outcome: manifest.result.outcome } });
  return Object.freeze({ command, projectId, action, state: manifest.state, outcome: manifest.result.outcome, attempts: manifest.attempts });
}

if (require.main === module) runIdentityPreproduction().then((result) => console.log(JSON.stringify(result, null, 2))).catch((error) => {
  console.error(JSON.stringify({ error: error?.message || "INTERNAL" })); process.exitCode = 1;
});

module.exports = { COMMAND_ACTIONS, TARGET_FIELDS, option, parseTarget, runIdentityPreproduction };
