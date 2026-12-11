"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const test = require("node:test");
const { assertSafeFirebaseTestEnvironment } = require("../guards/firebaseTestGuard");
const { createIdentityMergeOperatorAuthorization } = require("../../src/accountIdentities/application/identityMergeOperatorAuthorization");
const { createFirestoreIdentityMergeHousekeeping } = require("../../src/accountIdentities/infrastructure/firestoreIdentityMergeHousekeeping");
const { runIdentityHousekeeping } = require("../../src/scripts/manageIdentityHousekeeping");
const { binding } = require("../../src/scripts/manageIdentityMaintenance");

async function signUp(host) {
  const response = await fetch(`http://${host}/identitytoolkit.googleapis.com/v1/accounts:signUp?key=iux11c4d`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: "iux11c4d-rules@example.invalid", password: "Iux11c4d-password!", returnSecureToken: true }),
  });
  const body = await response.json(); assert.equal(response.status, 200); return body.idToken;
}

test("IUX-11C4D observa y limpia previews sin afectar dominio ni recovery", async (t) => {
  const { projectId } = assertSafeFirebaseTestEnvironment(process.env);
  assert.ok(["demo-sportexa-iux11c4d", "demo-sportexa-e0-02"].includes(projectId));
  const admin = require("firebase-admin"); const app = admin.initializeApp({ projectId }, "iux11c4d"); const db = app.firestore();
  const T = admin.firestore.Timestamp; const old = T.fromDate(new Date("2026-10-01T00:00:00Z"));
  const current = T.fromDate(new Date("2026-12-11T12:00:00Z")); const future = T.fromDate(new Date("2026-12-12T12:00:00Z"));
  const store = createFirestoreIdentityMergeHousekeeping({ db, now: () => current });
  const authorize = createIdentityMergeOperatorAuthorization();
  async function manifest(id, value, childCount = 0) {
    await db.doc(`personMergeManifests/${id}`).set({ manifestId: id, accountId: `account-${id}`, consequenceDigest: `digest-${id}`,
      preparedAt: old, expiresAt: old, updatedAt: old, schemaVersion: 1, ...value });
    if (childCount) {
      await db.doc(`personMergeManifests/${id}/generations/gen-${id}`).set({ coverage: "READY", completedAt: old });
      await Promise.all(Array.from({ length: childCount }, (_, index) => db.doc(`personMergeManifests/${id}/generations/gen-${id}/entries/e-${index}`)
        .set({ section: "PERSONS", item: { firstName: "Sensitive", lastName: "Fixture" } })));
    }
  }

  await manifest("expired", { state: "PREPARED" }, 3);
  await manifest("active", { state: "PREPARED", expiresAt: future }, 1);
  await manifest("confirmed-without-retention", { state: "CONFIRMED", operationId: "missing-retention" }, 1);
  await Promise.all([
    db.doc("identityMergeCoordinations/recoverable-operation").set({ state: "FAILED_RECOVERABLE", updatedAt: old }),
    db.doc("identityMergeEffectReceipts/preserved-receipt").set({ marker: "preserved" }),
    db.doc("accountIdentities/preserved-account").set({ marker: "preserved" }),
    db.doc("personIdentityAssignments/preserved-person").set({ marker: "preserved" }),
    db.doc("personas/preserved-person").set({ marker: "preserved" }),
    db.doc("membresias/preserved-membership").set({ marker: "preserved" }),
    db.doc("obligaciones/preserved-obligation").set({ marker: "preserved" }),
    db.doc("pagos/preserved-payment").set({ marker: "preserved" }),
  ]);

  await t.test("inspect y dry-run no escriben y manifiesto alterado se rechaza", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4d-dry-"));
    const sourceSha = "bb054e330bc982e31ad48e5174df5badcdd75d49";
    const before = await db.collection("personMergeManifests").get();
    for (const command of ["housekeeping-inspect", "housekeeping-dry-run"]) {
      const manifestPath = path.join(root, `${command}.json`);
      const commandBinding = binding({ command, environmentName: "emulator", projectId, operatorId: "operator-a", sourceSha,
        accountId: null, resourceType: null, pageSize: 2 });
      const result = await runIdentityHousekeeping({ command, projectId, operatorId: "operator-a", sourceSha,
        manifestPath, pageSize: 2, maxPages: 10, binding: commandBinding, authorize, database: db });
      assert.equal(result.writes, 0); assert.ok(result.eligible >= 1);
    }
    const withoutRetention = (await store.listPreviews({ pageSize: 20 })).items
      .find((value) => value.targetRef === "confirmed-without-retention");
    assert.equal(withoutRetention.classification, "INELIGIBLE");
    assert.equal((await db.collection("personMergeManifests").get()).size, before.size);
    assert.equal((await db.collection("identityMergeHousekeepingAudit").get()).empty, true);
    const command = "housekeeping-dry-run"; const manifestPath = path.join(root, `${command}.json`);
    const commandBinding = binding({ command, environmentName: "emulator", projectId, operatorId: "operator-a", sourceSha,
      accountId: null, resourceType: null, pageSize: 2 });
    const changed = JSON.parse(fs.readFileSync(manifestPath)); changed.deleted = 99; fs.writeFileSync(manifestPath, JSON.stringify(changed));
    await assert.rejects(runIdentityHousekeeping({ command, projectId, operatorId: "operator-a", sourceSha,
      manifestPath, pageSize: 2, maxPages: 1, binding: commandBinding, authorize, database: db }), /MANIFEST_INCOMPATIBLE/);
    fs.rmSync(root, { recursive: true, force: true });
  });

  await t.test("apply pagina, reanuda, repite y preserva previews activos", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4d-apply-")); const manifestPath = path.join(root, "apply.json");
    const command = "housekeeping-apply"; const sourceSha = "bb054e330bc982e31ad48e5174df5badcdd75d49";
    const commandBinding = binding({ command, environmentName: "emulator", projectId, operatorId: "operator-a", sourceSha,
      accountId: null, resourceType: null, pageSize: 2 });
    const args = { command, projectId, operatorId: "operator-a", sourceSha, manifestPath, pageSize: 2,
      maxPages: 1, binding: commandBinding, authorize, database: db };
    let result;
    for (let attempt = 0; attempt < 12; attempt += 1) { result = await runIdentityHousekeeping(args); if (result.done) break; }
    assert.equal(result.done, true); assert.equal((await db.doc("personMergeManifests/expired").get()).exists, false);
    assert.equal((await db.doc("personMergeManifests/active").get()).exists, true);
    for (const ref of ["identityMergeCoordinations/recoverable-operation", "identityMergeEffectReceipts/preserved-receipt",
      "accountIdentities/preserved-account", "personIdentityAssignments/preserved-person", "personas/preserved-person",
      "membresias/preserved-membership", "obligaciones/preserved-obligation", "pagos/preserved-payment"]) {
      assert.equal((await db.doc(ref).get()).data()?.marker || (await db.doc(ref).get()).data()?.state,
        ref.includes("recoverable-operation") ? "FAILED_RECOVERABLE" : "preserved");
    }
    t.diagnostic(`C4D apply fixture: reads=${result.reads}, writes=${result.writes}, deleted=${result.deleted}, pages=${result.pagesCompleted}`);
    const repeated = await runIdentityHousekeeping(args); assert.equal(repeated.deleted, result.deleted);
    fs.rmSync(root, { recursive: true, force: true });
  });

  await t.test("referencias nuevas y recovery concurrente bloquean la limpieza", async () => {
    await manifest("referenced", { state: "PREPARED" }, 1);
    const item = (await store.listPreviews({ pageSize: 20 })).items.find((value) => value.targetRef === "referenced");
    await db.doc("personMergeConfirmations/ref-operation").set({ manifestId: "referenced", state: "PROCESSING", accountId: "account-referenced" });
    await assert.rejects(store.purgePreviewPage({ targetRef: "referenced", expectedRevision: item.revision,
      runId: "run-referenced", operatorId: "operator-a", pageSize: 2 }), /PREVIEW_REFERENCED/);
    assert.equal((await db.doc("personMergeManifests/referenced/generations/gen-referenced/entries/e-0").get()).exists, true);
  });

  await t.test("una referencia creada entre adquisición y commit impide el borrado atómico", async () => {
    await manifest("late-reference", { state: "PREPARED" }, 1);
    const racingStore = createFirestoreIdentityMergeHousekeeping({ db, now: () => current,
      beforeCommitHook: async ({ targetRef }) => {
        if (targetRef === "late-reference") await db.doc("personMergeConfirmations/late-operation")
          .set({ manifestId: targetRef, state: "PROCESSING", accountId: "account-late-reference" });
      } });
    await assert.rejects(racingStore.purgePreviewPage({ targetRef: "late-reference", expectedRevision: 0,
      runId: "run-late-reference", operatorId: "operator-a", pageSize: 2 }), /PREVIEW_REFERENCED/);
    assert.equal((await db.doc("personMergeManifests/late-reference/generations/gen-late-reference/entries/e-0").get()).exists, true);
  });

  await t.test("respuesta perdida reanuda el mismo run sin duplicar eliminaciones", async () => {
    await manifest("response-lost", { state: "PREPARED" }, 3);
    const first = await store.purgePreviewPage({ targetRef: "response-lost", expectedRevision: 0,
      runId: "run-response-lost", operatorId: "operator-a", pageSize: 1 });
    assert.equal(first.deleted, 1);
    const recovered = await store.purgePreviewPage({ targetRef: "response-lost", expectedRevision: 0,
      runId: "run-response-lost", operatorId: "operator-a", pageSize: 1 });
    assert.equal(recovered.outcome, "RECOVERED"); assert.equal(recovered.deleted, 1);
    assert.equal((await db.collection("personMergeManifests/response-lost/generations/gen-response-lost/entries").get()).size, 1);
  });

  await t.test("confirmado purga sólo snapshot y conserva coordinación y evidencia", async () => {
    await manifest("confirmed", { state: "CONFIRMED", operationId: "op-confirmed", previewPurgeAfter: old }, 1);
    await Promise.all([
      db.doc("personMergeConfirmations/op-confirmed").set({ manifestId: "confirmed", state: "COMMITTED", accountId: "account-confirmed", purgeAfter: old }),
      db.doc("identityMergeCoordinations/op-confirmed").set({ state: "COMMITTED", accountId: "account-confirmed", updatedAt: old }),
      db.doc("personMergeEvidence/op-confirmed").set({ mergeId: "op-confirmed", accountId: "account-confirmed", completedAt: old }),
    ]);
    let revision = 0; let result;
    for (let attempt = 0; attempt < 8; attempt += 1) {
      result = await store.purgePreviewPage({ targetRef: "confirmed", expectedRevision: revision,
        runId: "run-confirmed", operatorId: "operator-a", pageSize: 2 }); revision = result.revision; if (result.done) break;
    }
    assert.equal(result.done, true); const root = await db.doc("personMergeManifests/confirmed").get();
    assert.equal(root.exists, true); assert.ok(root.data().previewPurgedAt);
    assert.equal((await db.doc("identityMergeCoordinations/op-confirmed").get()).exists, true);
    assert.equal((await db.doc("personMergeEvidence/op-confirmed").get()).exists, true);
    assert.equal((await store.inspectCoordination("op-confirmed")).reason, "REPROJECTION_COMPLETION_POLICY_UNDEFINED");
    await db.doc("personMergeConfirmations/op-confirmed").update({ purgeAfter: admin.firestore.FieldValue.delete() });
    assert.equal((await store.inspectCoordination("op-confirmed")).reason, "ACTIVE_OR_RETAINED");
  });

  await t.test("observabilidad agrega señales y auditoría no conserva PII", async () => {
    await db.doc("identityMergeCoordinations/stalled").set({ state: "FAILED_RECOVERABLE", updatedAt: old,
      plan: { personIds: ["locked-person"] } });
    await db.doc("personIdentityMergeLocks/locked-person").set({ mergeId: "foreign-operation", acquiredAt: old });
    await db.doc("accountIdentityResourceCoverage/account-type").set({ state: "REPROJECTING", resourceType: "MEMBERSHIP",
      sourceCount: 5000, updatedAt: old });
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4d-observe-")); const manifestPath = path.join(root, "observe.json");
    const command = "observability-inspect"; const sourceSha = "bb054e330bc982e31ad48e5174df5badcdd75d49";
    const commandBinding = binding({ command, environmentName: "emulator", projectId, operatorId: "operator-a", sourceSha,
      accountId: null, resourceType: null, pageSize: 20 });
    const result = await runIdentityHousekeeping({ command, projectId, operatorId: "operator-a", sourceSha,
      manifestPath, pageSize: 20, maxPages: 10, binding: commandBinding, authorize, database: db });
    assert.ok(result.bySeverity.INCIDENT >= 1); assert.equal(JSON.stringify(result).includes("account-confirmed"), false);
    t.diagnostic(`C4D observability fixture: reads=${result.reads}, inspected=${result.inspected}, pages=${result.pagesCompleted}`);
    const audits = await db.collection("identityMergeHousekeepingAudit").get(); assert.ok(audits.size >= 1);
    const serialized = JSON.stringify(audits.docs.map((doc) => doc.data()));
    assert.equal(serialized.includes("Sensitive"), false); assert.equal(serialized.includes("account-confirmed"), false);
    await assert.rejects(runIdentityHousekeeping({ command, projectId: "demo-wrong", operatorId: "operator-a", sourceSha,
      manifestPath: path.join(root, "wrong.json"), pageSize: 20, maxPages: 1, binding: commandBinding, authorize, database: db }), /PROJECT_NOT_AUTHORIZED/);
    await assert.rejects(runIdentityHousekeeping({ command, projectId, operatorId: "not-allowed", sourceSha,
      manifestPath: path.join(root, "unauthorized.json"), pageSize: 20, maxPages: 1, binding: commandBinding, authorize, database: db }), /OPERATOR_NOT_AUTHORIZED/);
    fs.rmSync(root, { recursive: true, force: true });
  });

  await t.test("Rules niegan auditoría de housekeeping al cliente", async () => {
    const token = await signUp(process.env.FIREBASE_AUTH_EMULATOR_HOST);
    const url = `http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/identityMergeHousekeepingAudit/blocked`;
    const read = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    const write = await fetch(url, { method: "PATCH", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ fields: { outcome: { stringValue: "changed" } } }) });
    assert.equal(read.status, 403); assert.equal(write.status, 403);
  });

  await app.delete();
});
