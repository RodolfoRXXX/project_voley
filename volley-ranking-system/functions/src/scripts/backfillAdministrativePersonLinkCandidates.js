"use strict";

const crypto = require("node:crypto");
const fs = require("node:fs");
const path = require("node:path");
const { FieldPath, Timestamp } = require("firebase-admin/firestore");
const { db } = require("../firebase");
const { candidateValue, initialEmailRevision } = require("../administrativePersonLinks/infrastructure/administrativePersonLinkCandidateProjection");
const { sealManifest, validManifestSeal } = require("./operationalManifest");

function requireLocalEmulator() {
  if (!process.env.FIRESTORE_EMULATOR_HOST) throw new Error("IUX-11B backfill is restricted to the local Firestore emulator");
  const projectId = process.env.GCLOUD_PROJECT || process.env.GOOGLE_CLOUD_PROJECT;
  if (!projectId?.startsWith("demo-")) throw new Error("IUX-11B backfill requires an isolated demo-* project");
}
function option(name) { const prefix = `--${name}=`; const value = process.argv.find((item) => item.startsWith(prefix)); return value ? value.slice(prefix.length) : null; }
function readManifest(file) { return file && fs.existsSync(file) ? JSON.parse(fs.readFileSync(file, "utf8")) : null; }
function writeManifest(file, value) {
  if (!file) return; const absolute = path.resolve(file); fs.mkdirSync(path.dirname(absolute), { recursive: true });
  const temporary = `${absolute}.tmp`; sealManifest(value);
  fs.writeFileSync(temporary, `${JSON.stringify(value, null, 2)}\n`, "utf8"); fs.renameSync(temporary, absolute);
}
function personHash(personId) { return crypto.createHash("sha256").update(personId).digest("hex"); }
function desiredMatches(current, desired) {
  return current && ["personId", "emailLookup", "emailRevision", "firstName", "lastName", "originGroupId", "custodyRevision", "schemaVersion"]
    .every((key) => current[key] === desired[key]);
}
function initialManifest({ mode, pageSize, metadata, now }) {
  const at = now().toISOString();
  return { schemaVersion: 1, mode, pageSize, cursor: null, done: false, pagesCompleted: 0,
    counts: { inspected: 0, eligible: 0, written: 0, existing: 0, skipped: 0, incompatible: 0 },
    ...(metadata || {}), createdAt: at, updatedAt: at };
}
function assertManifest(value, { mode, pageSize, binding = null, requireSeal = false }) {
  if (value?.schemaVersion !== 1 || value.mode !== mode || value.pageSize !== pageSize || typeof value.done !== "boolean"
    || !Number.isSafeInteger(value.pagesCompleted) || !value.counts || (binding && value.binding !== binding)
    || (requireSeal && !validManifestSeal(value))) throw new Error("MANIFEST_INCOMPATIBLE");
}

async function inspectCandidate({ custodySnapshot, apply, database, occurredAt }) {
  const custody = custodySnapshot.data(); const personRef = database.collection("personas").doc(custodySnapshot.id);
  const candidateRef = database.collection("administrativePersonLinkCandidates").doc(custodySnapshot.id);
  if (custody.state !== "UNLINKED") return { outcome: "SKIPPED", diagnostic: { personHash: personHash(custodySnapshot.id), action: "SKIP_STATE" } };
  if (!apply) {
    const [personSnapshot, candidateSnapshot] = await Promise.all([personRef.get(), candidateRef.get()]);
    if (!personSnapshot.exists) return { outcome: "INCOMPATIBLE", diagnostic: { personHash: personHash(custodySnapshot.id), action: "MISSING_PERSON" } };
    const person = personSnapshot.data();
    if (typeof person.emailContacto !== "string" || !person.emailContacto.trim()) return { outcome: "SKIPPED", diagnostic: { personHash: personHash(custodySnapshot.id), action: "SKIP_WITHOUT_EMAIL" } };
    const emailRevision = Number.isSafeInteger(custody.emailRevision) ? custody.emailRevision : initialEmailRevision(person.emailContacto);
    const desired = candidateValue({ person: { personId: custodySnapshot.id, ...person }, custody: { ...custody, emailRevision }, timestamp: occurredAt() });
    const existing = candidateSnapshot.exists && desiredMatches(candidateSnapshot.data(), desired);
    if (candidateSnapshot.exists && !existing) return { outcome: "INCOMPATIBLE", diagnostic: { personHash: personHash(custodySnapshot.id), action: "CANDIDATE_DIVERGENCE" } };
    return { outcome: existing ? "EXISTING" : "ELIGIBLE",
      diagnostic: { personHash: personHash(custodySnapshot.id), action: existing ? "EXISTING" : "WOULD_UPSERT" } };
  }
  return database.runTransaction(async (transaction) => {
    const [freshCustody, personSnapshot, candidateSnapshot] = await transaction.getAll(custodySnapshot.ref, personRef, candidateRef);
    const currentCustody = freshCustody.data();
    if (!freshCustody.exists || currentCustody.state !== "UNLINKED") return { outcome: "SKIPPED", diagnostic: { personHash: personHash(custodySnapshot.id), action: "SKIP_STATE" } };
    if (!personSnapshot.exists) return { outcome: "INCOMPATIBLE", diagnostic: { personHash: personHash(custodySnapshot.id), action: "MISSING_PERSON" } };
    const person = personSnapshot.data();
    if (typeof person.emailContacto !== "string" || !person.emailContacto.trim()) return { outcome: "SKIPPED", diagnostic: { personHash: personHash(custodySnapshot.id), action: "SKIP_WITHOUT_EMAIL" } };
    const emailRevision = Number.isSafeInteger(currentCustody.emailRevision) ? currentCustody.emailRevision : initialEmailRevision(person.emailContacto);
    const timestamp = occurredAt();
    const desired = candidateValue({ person: { personId: custodySnapshot.id, ...person }, custody: { ...currentCustody, emailRevision }, timestamp });
    const custodyReady = currentCustody.emailRevision === emailRevision && currentCustody.schemaVersion === 2;
    const candidateReady = candidateSnapshot.exists && desiredMatches(candidateSnapshot.data(), desired);
    if (candidateSnapshot.exists && !candidateReady) return { outcome: "INCOMPATIBLE", diagnostic: { personHash: personHash(custodySnapshot.id), action: "CANDIDATE_DIVERGENCE" } };
    if (custodyReady && candidateReady) return { outcome: "EXISTING", diagnostic: { personHash: personHash(custodySnapshot.id), action: "EXISTING" } };
    if (!custodyReady) transaction.set(freshCustody.ref, { emailRevision, schemaVersion: 2, updatedAt: timestamp }, { merge: true });
    if (!candidateReady) transaction.set(candidateRef, desired);
    return { outcome: "WRITTEN", diagnostic: { personHash: personHash(custodySnapshot.id), action: "UPSERTED" } };
  });
}

async function runBackfill({ mode = "inspect", pageSize = 100, maxPages = Number.POSITIVE_INFINITY, manifestPath = null,
  manifestMetadata = null, database = db, now = () => new Date(), occurredAt = () => Timestamp.now() } = {}) {
  requireLocalEmulator();
  if (!["inspect", "apply"].includes(mode)) throw new TypeError("mode must be inspect or apply");
  if (!Number.isSafeInteger(pageSize) || pageSize < 1 || pageSize > 100) throw new TypeError("pageSize must be between 1 and 100");
  if (mode === "apply" && !manifestPath) throw new Error("apply requires --manifest");
  const persistedManifest = readManifest(manifestPath);
  const manifest = persistedManifest || initialManifest({ mode, pageSize, metadata: manifestMetadata, now });
  assertManifest(manifest, { mode, pageSize, binding: manifestMetadata?.binding || null, requireSeal: Boolean(persistedManifest) });
  let pages = 0; const diagnostics = [];
  while (!manifest.done && pages < maxPages) {
    const before = { ...manifest.counts };
    try {
      let query = database.collection("administrativePersonCustodies").orderBy(FieldPath.documentId()).limit(pageSize + 1);
      if (manifest.cursor) query = query.startAfter(manifest.cursor);
      const snapshot = await query.get(); const visible = snapshot.docs.slice(0, pageSize);
      for (const custody of visible) {
        const result = await inspectCandidate({ custodySnapshot: custody, apply: mode === "apply", database, occurredAt });
        manifest.counts.inspected += 1; diagnostics.push(result.diagnostic);
        if (result.outcome === "WRITTEN") { manifest.counts.eligible += 1; manifest.counts.written += 1; }
        else if (result.outcome === "ELIGIBLE") manifest.counts.eligible += 1;
        else if (result.outcome === "EXISTING") manifest.counts.existing += 1;
        else if (result.outcome === "INCOMPATIBLE") manifest.counts.incompatible += 1;
        else manifest.counts.skipped += 1;
      }
      manifest.cursor = snapshot.docs.length > pageSize ? visible.at(-1).id : null; manifest.done = !manifest.cursor;
      manifest.pagesCompleted += 1; pages += 1; manifest.updatedAt = now().toISOString(); delete manifest.lastError; writeManifest(manifestPath, manifest);
    } catch (error) {
      manifest.counts = before; manifest.failures = (manifest.failures || 0) + 1;
      manifest.lastError = { code: error?.message === "MANIFEST_INCOMPATIBLE" ? "MANIFEST_INCOMPATIBLE" : "INTERNAL" };
      manifest.updatedAt = now().toISOString(); writeManifest(manifestPath, manifest); throw error;
    }
  }
  const output = { ...manifest, diagnostics }; console.log(JSON.stringify(output, null, 2)); return output;
}

async function inspect({ apply = false, ...options } = {}) { return runBackfill({ mode: apply ? "apply" : "inspect", ...options }); }

if (require.main === module) runBackfill({ mode: process.argv.includes("--apply") ? "apply" : "inspect",
  pageSize: option("page-size") ? Number(option("page-size")) : 100,
  maxPages: option("max-pages") ? Number(option("max-pages")) : Number.POSITIVE_INFINITY,
  manifestPath: option("manifest") }).then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });

module.exports = { inspect, requireLocalEmulator, runBackfill };
