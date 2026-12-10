"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { createIdentityMergeOperations } = require("../accountIdentities/application/identityMergeOperations");
const { createIdentityMergeOperatorAuthorization } = require("../accountIdentities/application/identityMergeOperatorAuthorization");
const { createFirestoreIdentityMergeOperationStore } = require("../accountIdentities/infrastructure/firestoreIdentityMergeOperationStore");
const { sealManifest, validManifestSeal } = require("./operationalManifest");

function option(name) {
  const prefix = `--${name}=`;
  const value = process.argv.find((argument) => argument.startsWith(prefix));
  return value ? value.slice(prefix.length) : null;
}
function required(name) { const value = option(name); if (!value) throw new Error(`--${name} is required`); return value; }
function readManifest(file) { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null; }
function writeManifest(file, value) {
  const absolute = path.resolve(file); fs.mkdirSync(path.dirname(absolute), { recursive: true });
  const temporary = `${absolute}.tmp`; sealManifest(value);
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8"); fs.renameSync(temporary, absolute);
}
function binding({ command, environmentName, projectId, operatorId, sourceSha, operationRef = null }) {
  return crypto.createHash("sha256").update(JSON.stringify({ command, environmentName, projectId, operatorId, sourceSha, operationRef })).digest("hex");
}
function assertManifest(value, expected) {
  if (!value || value.schemaVersion !== 1 || value.binding !== expected || !validManifestSeal(value)) throw new Error("MANIFEST_INCOMPATIBLE");
}
function errorCode(error) {
  const allowed = new Set([
    "MANIFEST_INCOMPATIBLE", "OPERATION_CHANGED", "OPERATION_INCOMPATIBLE", "OPERATION_NOT_FOUND",
    "OPERATOR_LEASE_ACTIVE", "OPERATOR_LEASE_LOST", "OPERATOR_NOT_AUTHORIZED", "PROJECT_NOT_AUTHORIZED",
    "REMOTE_OPERATOR_PROVIDER_NOT_CONFIGURED",
  ]);
  return allowed.has(error?.message) ? error.message : "INTERNAL";
}
function failedManifest(manifest, manifestPath, error) {
  manifest.failures = (Number.isSafeInteger(manifest.failures) ? manifest.failures : 0) + 1;
  manifest.lastError = { code: errorCode(error), at: new Date().toISOString() };
  manifest.updatedAt = manifest.lastError.at; writeManifest(manifestPath, manifest);
}

async function run({ argvCommand = process.argv[2], service = null } = {}) {
  const command = argvCommand;
  if (!["inventory", "inspect", "dry-run", "recover"].includes(command)) throw new Error("command must be inventory, inspect, dry-run or recover");
  const environmentName = required("environment");
  if (environmentName !== "emulator") throw new Error("REMOTE_OPERATOR_PROVIDER_NOT_CONFIGURED");
  const projectId = required("project"); const operatorId = required("operator"); const sourceSha = required("source-sha");
  if (!/^[a-f0-9]{7,40}$/i.test(sourceSha)) throw new Error("--source-sha must be a Git SHA");
  const manifestPath = required("manifest");
  const operationRef = command === "inventory" ? null : required("operation");
  const expectedBinding = binding({ command, environmentName, projectId, operatorId, sourceSha, operationRef });
  let manifest = readManifest(manifestPath);
  if (manifest) assertManifest(manifest, expectedBinding);
  else manifest = { schemaVersion: 1, binding: expectedBinding, command, environment: environmentName,
    projectId, sourceSha, operationRef, cursor: null, done: false, pagesCompleted: 0, createdAt: new Date().toISOString() };
  const authorization = createIdentityMergeOperatorAuthorization();
  if (!service) await authorization({ operatorId, projectId, action: "BOOTSTRAP" });
  const operations = service || (() => {
    const { db } = require("../firebase");
    const { operationalCoordinator } = require("../accountIdentities/infrastructure/personMergeModule");
    return createIdentityMergeOperations({
      store: createFirestoreIdentityMergeOperationStore({ db }), coordinator: operationalCoordinator,
      authorize: authorization,
    });
  })();

  if (command === "inventory") {
    const pageSize = option("page-size") ? Number(option("page-size")) : 20;
    const maxPages = option("max-pages") ? Number(option("max-pages")) : 1;
    if (!Number.isSafeInteger(maxPages) || maxPages < 1) throw new Error("--max-pages must be positive");
    const pages = [];
    while (!manifest.done && pages.length < maxPages) {
      let page;
      try { page = await operations.inventory({ operatorId, projectId, pageSize, cursor: manifest.cursor }); }
      catch (error) { failedManifest(manifest, manifestPath, error); throw error; }
      pages.push(page); manifest.cursor = page.nextCursor; manifest.done = page.coverage === "COMPLETE";
      manifest.pagesCompleted += 1; manifest.updatedAt = new Date().toISOString(); delete manifest.lastError; writeManifest(manifestPath, manifest);
    }
    const output = { command, projectId, pages, checkpoint: { cursor: manifest.cursor, done: manifest.done, pagesCompleted: manifest.pagesCompleted } };
    console.log(JSON.stringify(output, null, 2)); return output;
  }
  if (command === "inspect") {
    let output;
    try { output = await operations.inspect({ operatorId, projectId, operationRef }); }
    catch (error) { failedManifest(manifest, manifestPath, error); throw error; }
    manifest.done = true; manifest.result = output; manifest.updatedAt = new Date().toISOString(); writeManifest(manifestPath, manifest);
    console.log(JSON.stringify(output, null, 2)); return output;
  }
  const expectedRevision = required("expected-revision");
  const recoveryRunId = manifest.recoveryRunId || crypto.randomUUID(); manifest.recoveryRunId = recoveryRunId; writeManifest(manifestPath, manifest);
  let output;
  try {
    output = await operations.recover({ operatorId, projectId, operationRef, expectedRevision,
      mode: command === "recover" ? "execute" : "dry-run", recoveryRunId });
  } catch (error) { failedManifest(manifest, manifestPath, error); throw error; }
  manifest.done = true; manifest.result = output; manifest.updatedAt = new Date().toISOString(); writeManifest(manifestPath, manifest);
  console.log(JSON.stringify(output, null, 2)); return output;
}

if (require.main === module) run().then(() => process.exit(0)).catch((error) => {
  console.error(JSON.stringify({ error: error?.message || "INTERNAL" })); process.exit(1);
});

module.exports = { assertManifest, binding, errorCode, run };
