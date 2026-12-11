"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const admin = require("firebase-admin");
const { createIdentityResourceReprojection } = require("../accountIdentities/application/identityResourceReprojection");
const { createFirestoreIdentityResourceCanonicalSource } = require("../accountIdentities/infrastructure/firestoreIdentityResourceCanonicalSource");
const { createFirestoreIdentityResourceProjector } = require("../accountIdentities/infrastructure/firestoreIdentityResourceProjector");
const { sealManifest, validManifestSeal } = require("./operationalManifest");

function readManifest(file) { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null; }
function writeManifest(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(sealManifest(value), null, 2)}\n`, { flag: "w" }); }
function generationId() { return `c4c-${crypto.randomBytes(12).toString("hex")}`; }

function assertLocalIndex(indexFile) {
  const definition = JSON.parse(fs.readFileSync(indexFile, "utf8"));
  const expected = ["accountId", "resourceType", "generationId", "identityRevision", "sortKey", "__name__"];
  const found = definition.indexes.some((index) => index.collectionGroup === "accountIdentityResourceEntries"
    && index.queryScope === "COLLECTION" && index.fields.map((field) => field.fieldPath).join("|") === expected.join("|"));
  if (!found) throw new Error("REQUIRED_INDEX_NOT_DECLARED");
  return "DECLARED_LOCAL_ONLY";
}

async function runResourceReprojection({ command, projectId, operatorId, sourceSha, manifestPath, accountId,
  resourceType, pageSize = 20, maxPages = 1, binding, authorize, database = null,
  indexFile = path.resolve(__dirname, "../../../firestore.indexes.json") }) {
  if (!["resources-inspect", "resources-dry-run", "resources-apply"].includes(command)) throw new Error("unsupported resource command");
  const indexState = assertLocalIndex(indexFile);
  const db = database || (admin.apps.length ? admin.firestore() : (admin.initializeApp({ projectId }), admin.firestore()));
  const operation = createIdentityResourceReprojection({
    source: createFirestoreIdentityResourceCanonicalSource({ db }),
    projector: createFirestoreIdentityResourceProjector({ db }), authorize,
  });
  const mode = command === "resources-apply" ? "apply" : command === "resources-dry-run" ? "dry-run" : "inspect";
  const existing = readManifest(manifestPath);
  if (existing && (!validManifestSeal(existing) || existing.binding !== binding || existing.command !== command
    || existing.projectId !== projectId || existing.sourceSha !== sourceSha || existing.accountId !== accountId
    || existing.resourceType !== resourceType || existing.pageSize !== pageSize)) throw new Error("MANIFEST_INCOMPATIBLE");
  const inspected = await operation.inspect({ operatorId, projectId, accountId, resourceType,
    mode: mode === "dry-run" ? "dry-run" : "inspect" });
  if (mode !== "apply") {
    const manifest = { schemaVersion: 1, binding, command, environment: "emulator", projectId, sourceSha,
      accountId, resourceType, pageSize, mode, indexState, inspected, done: true, updatedAt: new Date().toISOString() };
    writeManifest(manifestPath, manifest); return manifest;
  }
  let manifest = existing;
  if (manifest && (manifest.identityRevision !== inspected.identityRevision
    || manifest.sourceRevision !== inspected.sourceRevision || manifest.sourceCount !== inspected.sourceCount)) {
    throw new Error("SOURCE_OR_COVERAGE_CHANGED");
  }
  if (!manifest) {
    manifest = { schemaVersion: 1, binding, command, environment: "emulator", projectId, sourceSha,
      accountId, resourceType, pageSize, mode, indexState, generationId: generationId(),
      identityRevision: inspected.identityRevision, sourceRevision: inspected.sourceRevision,
      sourceCount: inspected.sourceCount, offset: 0, coverageRevision: inspected.coverageRevision,
      expectedGenerationId: inspected.currentGenerationId, pagesCompleted: 0, reads: inspected.reads,
      writes: 0, done: inspected.outcome === "READY_CURRENT", createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
    writeManifest(manifestPath, manifest);
  }
  for (let page = 0; page < maxPages && !manifest.done; page += 1) {
    try {
      const result = await operation.execute({ operatorId, projectId, accountId, resourceType,
        generationId: manifest.generationId, identityRevision: manifest.identityRevision,
        sourceRevision: manifest.sourceRevision, sourceCount: manifest.sourceCount, offset: manifest.offset,
        expectedCoverageRevision: manifest.coverageRevision, expectedGenerationId: manifest.expectedGenerationId,
        pageSize });
      manifest.offset = result.nextOffset; manifest.done = result.done; manifest.pagesCompleted += 1;
      manifest.reads += result.reads; manifest.writes += result.writes;
      manifest.coverageRevision = result.coverageRevision ?? manifest.coverageRevision;
      manifest.expectedGenerationId = manifest.generationId; delete manifest.lastError;
    } catch (error) {
      manifest.lastError = { code: error?.name === "IdentityMergeIncompatibleStateError" ? "SOURCE_OR_COVERAGE_CHANGED" : "REPROJECTION_FAILED" };
      manifest.updatedAt = new Date().toISOString(); writeManifest(manifestPath, manifest); throw error;
    }
    manifest.updatedAt = new Date().toISOString(); writeManifest(manifestPath, manifest);
  }
  return manifest;
}

module.exports = { assertLocalIndex, generationId, runResourceReprojection };
