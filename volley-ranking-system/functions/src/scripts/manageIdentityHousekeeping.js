"use strict";

const fs = require("node:fs");
const path = require("node:path");
const crypto = require("node:crypto");
const admin = require("firebase-admin");
const { summarize } = require("../accountIdentities/application/identityMergeOperationalObservability");
const { createFirestoreIdentityMergeHousekeeping } = require("../accountIdentities/infrastructure/firestoreIdentityMergeHousekeeping");
const { sealManifest, validManifestSeal } = require("./operationalManifest");

function read(file) { return fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null; }
function write(file, value) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(file, `${JSON.stringify(sealManifest(value), null, 2)}\n`); }
function runId() { return `c4d-${crypto.randomBytes(12).toString("hex")}`; }

async function runIdentityHousekeeping({ command, projectId, operatorId, sourceSha, manifestPath, pageSize = 20,
  maxPages = 1, binding, authorize, database = null }) {
  if (!["observability-inspect", "housekeeping-inspect", "housekeeping-dry-run", "housekeeping-apply"].includes(command)) {
    throw new Error("unsupported C4D command");
  }
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 20) throw new Error("pageSize must be between 1 and 20");
  if (!Number.isSafeInteger(maxPages) || maxPages < 1 || maxPages > 100) throw new Error("maxPages must be between 1 and 100");
  await authorize({ operatorId, projectId, action: command === "housekeeping-apply" ? "HOUSEKEEP" : "INSPECT" });
  const db = database || (admin.apps.length ? admin.firestore() : (admin.initializeApp({ projectId }), admin.firestore()));
  const store = createFirestoreIdentityMergeHousekeeping({ db });
  let manifest = read(manifestPath);
  if (manifest && (!validManifestSeal(manifest) || manifest.binding !== binding || manifest.command !== command
    || manifest.projectId !== projectId || manifest.sourceSha !== sourceSha || manifest.pageSize !== pageSize)) {
    throw new Error("MANIFEST_INCOMPATIBLE");
  }
  if (!manifest) manifest = { schemaVersion: 1, binding, command, environment: "emulator", projectId, sourceSha,
    pageSize, runId: runId(), cursor: null, pagesCompleted: 0, inspected: 0, eligible: 0, deleted: 0,
    reads: 0, writes: 0, done: false, createdAt: new Date().toISOString(), updatedAt: new Date().toISOString() };
  for (let page = 0; page < maxPages && !manifest.done; page += 1) {
    if (command === "observability-inspect") {
      const empty = Object.freeze({ items: Object.freeze([]), nextCursor: null, reads: 0 });
      const [operations, coverages, previews] = await Promise.all([
        manifest.operationDone ? empty : store.listOperations({ pageSize, cursor: manifest.operationCursor || null }),
        manifest.coverageDone ? empty : store.listCoverages({ pageSize, cursor: manifest.coverageCursor || null }),
        manifest.previewDone ? empty : store.listPreviews({ pageSize, cursor: manifest.previewCursor || null }),
      ]);
      manifest.operationCursor = operations.nextCursor; manifest.coverageCursor = coverages.nextCursor;
      manifest.previewCursor = previews.nextCursor;
      manifest.operationDone = manifest.operationDone || !operations.nextCursor;
      manifest.coverageDone = manifest.coverageDone || !coverages.nextCursor;
      manifest.previewDone = manifest.previewDone || !previews.nextCursor;
      manifest.reads += operations.reads + coverages.reads + previews.reads;
      manifest.inspected += operations.items.length + coverages.items.length + previews.items.length;
      const summary = summarize({ operations: operations.items, coverages: coverages.items, previews: previews.items });
      const combined = new Map([...(manifest.signals || []), ...summary.signals]
        .map((item) => [`${item.code}:${JSON.stringify(item.dimensions)}`, item]));
      manifest.signals = [...combined.values()]; manifest.bySeverity = { EXPECTED: 0, WARNING: 0, INCIDENT: 0 };
      manifest.signals.forEach((item) => { manifest.bySeverity[item.severity] += 1; });
      manifest.done = manifest.operationDone && manifest.coverageDone && manifest.previewDone;
    } else if (manifest.activeTarget && command === "housekeeping-apply") {
      const result = await store.purgePreviewPage({ targetRef: manifest.activeTarget.targetRef,
        expectedRevision: manifest.activeTarget.revision, runId: manifest.runId, operatorId, pageSize });
      manifest.deleted += result.deleted; manifest.reads += result.reads || 0; manifest.writes += result.writes || 0;
      manifest.activeTarget.revision = result.revision;
      if (result.done) { manifest.cursor = manifest.activeTarget.targetRef; delete manifest.activeTarget; }
    } else {
      const previews = await store.listPreviews({ pageSize, cursor: manifest.cursor });
      manifest.reads += previews.reads; manifest.inspected += previews.items.length;
      const eligible = previews.items.filter((item) => ["EXPIRED_PREVIEW", "CONFIRMED_PREVIEW"].includes(item.classification));
      manifest.eligible += eligible.length;
      if (command === "housekeeping-apply" && eligible.length) {
        const target = eligible[0]; manifest.activeTarget = { targetRef: target.targetRef, revision: target.revision };
      } else manifest.cursor = previews.nextCursor;
      if (command !== "housekeeping-apply") manifest.done = !previews.nextCursor;
      else if (!previews.nextCursor && !eligible.length) manifest.done = true;
    }
    manifest.pagesCompleted += 1; manifest.updatedAt = new Date().toISOString(); write(manifestPath, manifest);
  }
  return manifest;
}

module.exports = { runId, runIdentityHousekeeping };
