"use strict";

const assert = require("node:assert/strict");
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { assertSafeFirebaseTestEnvironment } = require("../guards/firebaseTestGuard");
const { createIdentityMergeOperations } = require("../../src/accountIdentities/application/identityMergeOperations");
const { createIdentityMergeOperatorAuthorization } = require("../../src/accountIdentities/application/identityMergeOperatorAuthorization");
const { createFirestoreIdentityMergeOperationStore } = require("../../src/accountIdentities/infrastructure/firestoreIdentityMergeOperationStore");
const { createFirestorePersonMergeCoordinator } = require("../../src/accountIdentities/infrastructure/firestorePersonMergeCoordinator");
const { runBackfill } = require("../../src/scripts/backfillAdministrativePersonLinkCandidates");

async function json(response) { const body = await response.text(); return body ? JSON.parse(body) : null; }
async function signUp(host) {
  const response = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=iux11c4b`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "iux11c4b-rules@example.invalid", password: "Iux11c4b-password!", returnSecureToken: true }),
  });
  const body = await json(response); assert.equal(response.status, 200); return body.idToken;
}

test("IUX-11C4B inventaría y recupera operaciones mediante el coordinador canónico", async (t) => {
  const { projectId } = assertSafeFirebaseTestEnvironment(process.env);
  assert.equal(projectId, "demo-sportexa-iux11c4b");
  const admin = require("firebase-admin");
  const app = admin.initializeApp({ projectId }, "iux-11c4b-operations"); const db = app.firestore();
  const T = admin.firestore.Timestamp; let clock = T.fromDate(new Date("2026-12-10T12:00:00.000Z"));
  const now = () => clock; const operatorA = "operator-a"; const operatorB = "operator-b";
  const authorization = createIdentityMergeOperatorAuthorization({ environment: {
    FIRESTORE_EMULATOR_HOST: process.env.FIRESTORE_EMULATOR_HOST, GCLOUD_PROJECT: projectId,
    IUX11_C4B_EMULATOR_OPERATOR_IDS: `${operatorA},${operatorB}`,
  } });
  const store = createFirestoreIdentityMergeOperationStore({ db, now });
  const coordinator = createFirestorePersonMergeCoordinator({ db, now, effectWriters: { async execute() { throw new Error("unexpected effect"); } } });
  const operations = createIdentityMergeOperations({ store, coordinator, authorize: authorization, now: () => clock.toMillis() });

  await t.test("inventario vacío, multipágina y mutación entre páginas", async () => {
    assert.deepEqual((await operations.inventory({ operatorId: operatorA, projectId, pageSize: 2 })).items, []);
    const base = { accountId: "account-redacted", planHash: "a".repeat(64), expectedIdentityRevision: 1,
      acquiredCount: 0, effectIndex: 0, releasedCount: 0, preparedAt: clock, updatedAt: clock, schemaVersion: 1 };
    const plan = (operationRef) => ({ operationRef, accountId: "account-redacted", expectedIdentityRevision: 1,
      primaryPersonId: "person-redacted", personIds: [], effects: [], resourceTypes: [] });
    await db.doc("identityMergeCoordinations/inventory-a").set({ ...base, operationRef: "inventory-a", state: "COMMITTED", plan: plan("inventory-a"), committedAt: clock });
    const single = await operations.inventory({ operatorId: operatorA, projectId, pageSize: 2 });
    assert.equal(single.items.length, 1); assert.equal(single.reads, 2);
    await Promise.all([
      db.doc("identityMergeCoordinations/inventory-b").set({ ...base, operationRef: "inventory-b", state: "FAILED_RECOVERABLE", resumeState: "FINALIZING", plan: plan("inventory-b") }),
      db.doc("identityMergeCoordinations/inventory-c").set({ ...base, operationRef: "inventory-c", state: "UNSUPPORTED", plan: plan("inventory-c") }),
    ]);
    const first = await operations.inventory({ operatorId: operatorA, projectId, pageSize: 2 });
    assert.equal(first.coverage, "PARTIAL"); assert.deepEqual(first.items.map((item) => item.classification), ["TERMINAL", "RECOVERABLE"]);
    clock = T.fromMillis(clock.toMillis() + 1000);
    await db.doc("identityMergeCoordinations/inventory-c").update({ state: "FAILED_RECOVERABLE", resumeState: "FINALIZING", updatedAt: clock });
    const second = await operations.inventory({ operatorId: operatorA, projectId, pageSize: 2, cursor: first.nextCursor });
    assert.equal(second.coverage, "COMPLETE"); assert.equal(second.items[0].classification, "RECOVERABLE");

    const batch = db.batch();
    for (let index = 0; index < 101; index += 1) {
      const operationRef = `volume-${String(index).padStart(3, "0")}`;
      batch.set(db.doc(`identityMergeCoordinations/${operationRef}`), { ...base, operationRef, state: "COMMITTED", plan: plan(operationRef), committedAt: clock, updatedAt: clock });
    }
    await batch.commit();
    let cursor = null; let volumeCount = 0; let fullPageBudgetObserved = false;
    do {
      const page = await operations.inventory({ operatorId: operatorA, projectId, pageSize: 20, cursor });
      if (page.items.length === 20) { assert.equal(page.reads, page.nextCursor ? 41 : 40); fullPageBudgetObserved = true; }
      volumeCount += page.items.filter((entry) => entry.operationRef.startsWith("volume-")).length; cursor = page.nextCursor;
    } while (cursor);
    assert.equal(volumeCount, 101); assert.equal(fullPageBudgetObserved, true);
  });

  await t.test("dry-run no escribe y dos operadores recuperan una sola operación sin cambiar elecciones", async () => {
    const accountId = "recovery-account"; const p1 = "recovery-person-a"; const p2 = "recovery-person-b"; const operationRef = "recovery-operation";
    await Promise.all([
      db.doc(`users/${accountId}`).set({ personaId: p1 }),
      db.doc(`personas/${p1}`).set({ marker: "a" }), db.doc(`personas/${p2}`).set({ marker: "b" }),
      db.doc(`accountIdentities/${accountId}`).set({ accountId, primaryPersonId: p1, state: "MIRRORED_SINGLE", identityRevision: 1, createdAt: clock, updatedAt: clock, schemaVersion: 1 }),
      db.doc(`personIdentityAssignments/${p1}`).set({ personId: p1, accountId, state: "ACTIVE", source: "SELF_BOOTSTRAP", assignedAt: clock, schemaVersion: 1 }),
      db.doc("memberships/preserved-membership").set({ personId: p1, estado: "activa", marker: "unchanged" }),
      db.doc("payments/preserved-payment").set({ personId: p2, balanceMinor: 1250, marker: "unchanged" }),
    ]);
    const plan = { operationRef, accountId, expectedIdentityRevision: 1, primaryPersonId: p2, personIds: [p1, p2], effects: [], resourceTypes: [] };
    assert.equal((await db.collection("iux11MergeRolloutAccounts").get()).empty, true);
    await coordinator.prepare(plan); const revision = (await store.detail(operationRef)).revision;
    assert.equal((await operations.inspect({ operatorId: operatorA, projectId, operationRef })).locks.expected, 2);
    const beforeCoordination = (await db.doc(`identityMergeCoordinations/${operationRef}`).get()).data();
    const dry = await operations.recover({ operatorId: operatorA, projectId, operationRef, expectedRevision: revision });
    assert.equal(dry.writes, 0); assert.equal((await db.doc("identityMergeOperatorLeases/recovery-operation").get()).exists, false);
    assert.equal((await db.collection("identityMergeOperatorAudit").get()).empty, true);
    assert.deepEqual((await db.doc(`identityMergeCoordinations/${operationRef}`).get()).data(), beforeCoordination);
    const results = await Promise.all([
      operations.recover({ operatorId: operatorA, projectId, operationRef, expectedRevision: revision,
        mode: "execute", recoveryRunId: "run-a" }).catch((error) => ({ error: error.message })),
      operations.recover({ operatorId: operatorB, projectId, operationRef, expectedRevision: revision,
        mode: "execute", recoveryRunId: "run-b" }).catch((error) => ({ error: error.message })),
    ]);
    assert.ok(results.some((result) => result.status === "COMMITTED"));
    assert.ok(results.every((result) => result.status === "COMMITTED" || result.error === "OPERATOR_LEASE_ACTIVE"));
    assert.equal((await coordinator.getResult({ operationRef })).status, "COMMITTED");
    assert.equal((await db.doc("memberships/preserved-membership").get()).data().marker, "unchanged");
    assert.equal((await db.doc("payments/preserved-payment").get()).data().balanceMinor, 1250);
    assert.deepEqual((await db.doc(`identityMergeCoordinations/${operationRef}`).get()).data().plan, plan);
    const audits = await db.collection("identityMergeOperatorAudit").get(); assert.equal(audits.size, 1);
    assert.deepEqual(Object.keys(audits.docs[0].data()).sort(), ["action", "afterState", "auditId", "beforeState", "occurredAt", "operationHash", "operatorHash", "outcome", "runId", "schemaVersion"].sort());
    assert.equal((await operations.recover({ operatorId: operatorA, projectId, operationRef,
      expectedRevision: (await store.detail(operationRef)).revision, mode: "execute", recoveryRunId: "run-repeat" })).status, "COMMITTED");
  });

  await t.test("lease activo bloquea, vence y permite reanudar sin forzar locks de dominio", async () => {
    const operationRef = "expired-lease-operation"; const accountId = "expired-lease-account";
    const personId = "expired-lease-person-a"; const secondaryPersonId = "expired-lease-person-b";
    await Promise.all([
      db.doc(`users/${accountId}`).set({ personaId: personId }), db.doc(`personas/${personId}`).set({ marker: "preserved-a" }),
      db.doc(`personas/${secondaryPersonId}`).set({ marker: "preserved-b" }),
      db.doc(`accountIdentities/${accountId}`).set({ accountId, primaryPersonId: personId, state: "MIRRORED_SINGLE", identityRevision: 1, createdAt: clock, updatedAt: clock, schemaVersion: 1 }),
      db.doc(`personIdentityAssignments/${personId}`).set({ personId, accountId, state: "ACTIVE", source: "SELF_BOOTSTRAP", assignedAt: clock, schemaVersion: 1 }),
    ]);
    await coordinator.prepare({ operationRef, accountId, expectedIdentityRevision: 1, primaryPersonId: personId,
      personIds: [personId, secondaryPersonId], effects: [], resourceTypes: [] });
    await Promise.all([personId, secondaryPersonId].map((lockedPersonId) => db.doc(`personIdentityMergeLocks/${lockedPersonId}`).set({
      personId: lockedPersonId, accountId, mergeId: operationRef, acquiredAt: clock, schemaVersion: 1,
    })));
    const revision = (await store.detail(operationRef)).revision;
    await store.acquireLease({ operationRef, operatorId: operatorA, runId: "interrupted-run", expectedRevision: revision });
    await assert.rejects(() => operations.recover({ operatorId: operatorB, projectId, operationRef, expectedRevision: revision,
      mode: "execute", recoveryRunId: "replacement-run" }), /OPERATOR_LEASE_ACTIVE/);
    assert.equal((await db.doc(`personIdentityMergeLocks/${personId}`).get()).data().mergeId, operationRef);
    assert.equal((await db.doc(`personIdentityMergeLocks/${secondaryPersonId}`).get()).data().mergeId, operationRef);
    clock = T.fromMillis(clock.toMillis() + 60_001);
    const recovered = await operations.recover({ operatorId: operatorB, projectId, operationRef, expectedRevision: revision,
      mode: "execute", recoveryRunId: "replacement-run" });
    assert.equal(recovered.status, "COMMITTED");
    assert.equal((await db.doc(`personIdentityMergeLocks/${personId}`).get()).exists, false);
    assert.equal((await db.doc(`personIdentityMergeLocks/${secondaryPersonId}`).get()).exists, false);
    assert.equal((await db.doc(`personas/${personId}`).get()).data().marker, "preserved-a");
    assert.equal((await db.doc(`personas/${secondaryPersonId}`).get()).data().marker, "preserved-b");
  });

  await t.test("locks ajenos, operación incorrecta y autorización insuficiente fallan cerrados", async () => {
    await db.doc("identityMergeCoordinations/locked-operation").set({ operationRef: "locked-operation", accountId: "locked-account", state: "MERGING",
      planHash: "b".repeat(64), plan: { operationRef: "locked-operation", accountId: "locked-account", expectedIdentityRevision: 1,
        primaryPersonId: "locked-person", personIds: ["locked-person"], effects: [], resourceTypes: [] }, acquiredCount: 1, effectIndex: 0,
      releasedCount: 0, preparedAt: clock, updatedAt: clock, schemaVersion: 1 });
    await db.doc("personIdentityMergeLocks/locked-person").set({ mergeId: "another-operation", accountId: "other", acquiredAt: clock });
    const inspected = await operations.inspect({ operatorId: operatorA, projectId, operationRef: "locked-operation" });
    assert.equal(inspected.locks.foreign, 1);
    await assert.rejects(() => operations.recover({ operatorId: operatorA, projectId, operationRef: "missing-operation", expectedRevision: "1:0" }), /OPERATION_NOT_FOUND/);
    await assert.rejects(() => operations.inspect({ operatorId: "not-allowed", projectId, operationRef: "locked-operation" }), /OPERATOR_NOT_AUTHORIZED/);
    await assert.rejects(() => operations.inspect({ operatorId: operatorA, projectId: "demo-wrong", operationRef: "locked-operation" }), /PROJECT_NOT_AUTHORIZED/);
  });

  await t.test("Rules niegan leases y auditoría operativa al cliente", async () => {
    const token = await signUp(process.env.FIREBASE_AUTH_EMULATOR_HOST);
    for (const collection of ["identityMergeOperatorLeases", "identityMergeOperatorAudit"]) {
      const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/${collection}/blocked`;
      const read = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      const write = await fetch(url, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" }, body: JSON.stringify({ fields: { state: { stringValue: "changed" } } }) });
      assert.equal(read.status, 403); assert.equal(write.status, 403);
    }
  });
  await t.test("inspección y backfill B son paginados, reanudables e idempotentes", async () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4b-candidates-"));
    const personId = "maintenance-person"; const missingId = "maintenance-missing-person"; const divergentId = "maintenance-divergent-person";
    try {
      await Promise.all([
        db.doc(`personas/${personId}`).set({ nombre: "Fixture", apellido: "C4B", emailContacto: "fixture-c4b@example.invalid" }),
        db.doc(`personas/${divergentId}`).set({ nombre: "Divergent", apellido: "C4B", emailContacto: "divergent-c4b@example.invalid" }),
        db.doc(`administrativePersonCustodies/${personId}`).set({ personId, state: "UNLINKED", originGroupId: "maintenance-group", revision: 1, schemaVersion: 1 }),
        db.doc(`administrativePersonCustodies/${missingId}`).set({ personId: missingId, state: "UNLINKED", originGroupId: "maintenance-group", revision: 1, schemaVersion: 1 }),
        db.doc(`administrativePersonCustodies/${divergentId}`).set({ personId: divergentId, state: "UNLINKED", originGroupId: "maintenance-group", revision: 1, schemaVersion: 1 }),
        db.doc(`administrativePersonLinkCandidates/${divergentId}`).set({ personId: divergentId, marker: "must-not-change", schemaVersion: 2 }),
        db.doc("iux11c4bUnrelated/preserved").set({ marker: "unchanged" }),
      ]);
      const inspectManifest = path.join(directory, "inspect.json");
      const inspected = await runBackfill({ mode: "inspect", pageSize: 1, maxPages: 1, manifestPath: inspectManifest, database: db });
      assert.equal(inspected.done, false); assert.equal(inspected.pagesCompleted, 1);
      assert.equal((await db.doc(`administrativePersonLinkCandidates/${personId}`).get()).exists, false);
      const resumed = await runBackfill({ mode: "inspect", pageSize: 1, manifestPath: inspectManifest, database: db });
      assert.equal(resumed.done, true); assert.equal(resumed.counts.incompatible, 2);
      const tampered = JSON.parse(fs.readFileSync(inspectManifest, "utf8")); tampered.cursor = "manually-changed";
      fs.writeFileSync(inspectManifest, JSON.stringify(tampered), "utf8");
      await assert.rejects(() => runBackfill({ mode: "inspect", pageSize: 1, manifestPath: inspectManifest, database: db }), /MANIFEST_INCOMPATIBLE/);
      const divergentBefore = (await db.doc(`administrativePersonLinkCandidates/${divergentId}`).get()).data();
      const applyManifest = path.join(directory, "apply.json");
      const applied = await runBackfill({ mode: "apply", pageSize: 3, manifestPath: applyManifest, database: db });
      assert.equal(applied.counts.written, 1); assert.equal(applied.counts.incompatible, 2);
      const candidate = await db.doc(`administrativePersonLinkCandidates/${personId}`).get(); assert.equal(candidate.exists, true);
      assert.deepEqual((await db.doc(`administrativePersonLinkCandidates/${divergentId}`).get()).data(), divergentBefore);
      const repeated = await runBackfill({ mode: "apply", pageSize: 3, manifestPath: path.join(directory, "repeat.json"), database: db });
      assert.equal(repeated.counts.written, 0); assert.equal(repeated.counts.existing, 1); assert.equal(repeated.counts.incompatible, 2);
      assert.equal((await db.doc(`administrativePersonLinkCandidates/${personId}`).get()).updateTime.toMillis(), candidate.updateTime.toMillis());
      assert.deepEqual((await db.doc("iux11c4bUnrelated/preserved").get()).data(), { marker: "unchanged" });
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  });
  await t.test("runner CLI exige objetivo explícito y produce checkpoint reanudable", () => {
    const directory = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4b-cli-"));
    const manifest = path.join(directory, "inventory.json");
    try {
      const result = spawnSync(process.execPath, [
        path.resolve(__dirname, "../../src/scripts/manageIdentityMergeRecovery.js"), "inventory",
        "--environment=emulator", `--project=${projectId}`, `--operator=${operatorA}`, "--source-sha=93659f7",
        `--manifest=${manifest}`, "--page-size=20", "--max-pages=1",
      ], { env: process.env, encoding: "utf8" });
      assert.equal(result.status, 0, result.stderr); assert.equal(fs.existsSync(manifest), true);
      const checkpoint = JSON.parse(fs.readFileSync(manifest, "utf8"));
      assert.equal(checkpoint.projectId, projectId); assert.equal(checkpoint.pagesCompleted, 1);
      const maintenanceManifest = path.join(directory, "identities.json");
      const maintenance = spawnSync(process.execPath, [
        path.resolve(__dirname, "../../src/scripts/manageIdentityMaintenance.js"), "identities-inspect",
        "--environment=emulator", `--project=${projectId}`, `--operator=${operatorA}`, "--source-sha=93659f7",
        `--manifest=${maintenanceManifest}`, "--page-size=20", "--max-pages=1",
      ], { env: process.env, encoding: "utf8" });
      assert.equal(maintenance.status, 0, maintenance.stderr);
      assert.equal(JSON.parse(fs.readFileSync(maintenanceManifest, "utf8")).command, "identities-inspect");
    } finally { fs.rmSync(directory, { recursive: true, force: true }); }
  });
  await app.delete();
});
