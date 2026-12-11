"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { assertSafeFirebaseTestEnvironment } = require("../guards/firebaseTestGuard");
const { createIdentityMergeOperatorAuthorization } = require("../../src/accountIdentities/application/identityMergeOperatorAuthorization");
const { createIdentityResourceReprojection } = require("../../src/accountIdentities/application/identityResourceReprojection");
const { createIdentityResourceShadowReader } = require("../../src/accountIdentities/application/identityResourceShadowReader");
const { createFirestoreIdentityResourceCanonicalSource } = require("../../src/accountIdentities/infrastructure/firestoreIdentityResourceCanonicalSource");
const { createFirestoreIdentityResourceProjector } = require("../../src/accountIdentities/infrastructure/firestoreIdentityResourceProjector");
const { runResourceReprojection } = require("../../src/scripts/reprojectIdentityResources");
const { binding } = require("../../src/scripts/manageIdentityMaintenance");
const { buildMirroredSingleDocuments } = require("../../src/accountIdentities/domain/accountIdentity");

test("IUX-11C4C acredita cobertura canónica y reproyecta sin falsos vacíos", async (t) => {
  const { projectId } = assertSafeFirebaseTestEnvironment(process.env); assert.equal(projectId, "demo-sportexa-iux11c4c");
  const admin = require("firebase-admin"); const app = admin.initializeApp({ projectId }, "iux11c4c"); const db = app.firestore();
  const T = admin.firestore.Timestamp; const at = T.fromDate(new Date("2026-12-10T15:00:00.000Z"));
  const authorize = createIdentityMergeOperatorAuthorization();
  const source = createFirestoreIdentityResourceCanonicalSource({ db });
  const projector = createFirestoreIdentityResourceProjector({ db, now: () => at });
  const operation = createIdentityResourceReprojection({ source, projector, authorize });
  const common = { operatorId: "operator-a", projectId };
  async function reproject(accountId, resourceType, generationId) {
    const inspected = await operation.inspect({ ...common, accountId, resourceType });
    const command = { ...common, accountId, resourceType, generationId, identityRevision: inspected.identityRevision,
      sourceRevision: inspected.sourceRevision, sourceCount: inspected.sourceCount, expectedCoverageRevision: inspected.coverageRevision,
      expectedGenerationId: inspected.currentGenerationId, pageSize: 20 };
    let offset = 0; let coverageRevision = command.expectedCoverageRevision; let expectedGenerationId = command.expectedGenerationId; let result;
    do {
      result = await operation.execute({ ...command, offset, expectedCoverageRevision: coverageRevision, expectedGenerationId });
      offset = result.nextOffset; coverageRevision = result.coverageRevision; expectedGenerationId = generationId;
    } while (!result.done);
    return { inspected, result };
  }
  async function identity(accountId, primaryPersonId, personIds, revision, state = "READY") {
    await db.doc(`users/${accountId}`).set({ email: `${accountId}@example.invalid`, personaId: primaryPersonId, createdAt: at });
    const mirrored = state === "MIRRORED_SINGLE"
      ? buildMirroredSingleDocuments({ accountId, personId: primaryPersonId, source: "SELF_BOOTSTRAP", occurredAt: at })
      : null;
    await db.doc(`accountIdentities/${accountId}`).set(mirrored?.accountIdentity || { accountId, primaryPersonId, state,
      identityRevision: revision, createdAt: at, updatedAt: at, schemaVersion: 1 });
    for (const personId of personIds) {
      await db.doc(`personas/${personId}`).set({ nombre: "Synthetic", apellido: personId, createdAt: at });
      await db.doc(`personIdentityAssignments/${personId}`).set(personId === primaryPersonId && mirrored
        ? mirrored.assignment
        : { personId, accountId, state: "ACTIVE", source: personId === primaryPersonId ? "SELF_BOOTSTRAP" : "PROFILE_MERGE",
          assignedAt: at, schemaVersion: 1 });
    }
  }

  await t.test("vacío y dry-run no escriben dominio", async () => {
    const accountId = "iux11c4c-empty"; const personId = "iux11c4c-empty-person";
    await identity(accountId, personId, [personId], 1, "MIRRORED_SINGLE");
    const before = await db.collection("accountIdentityResourceCoverage").get();
    const inspected = await operation.inspect({ ...common, accountId, resourceType: "MEMBERSHIP", mode: "inspect" });
    const dry = await operation.inspect({ ...common, accountId, resourceType: "MEMBERSHIP", mode: "dry-run" });
    assert.equal(inspected.sourceCount, 0); assert.equal(dry.writes, 0); assert.equal(dry.outcome, "REPROJECTION_REQUIRED");
    assert.equal((await db.collection("accountIdentityResourceCoverage").get()).size, before.size);
  });

  const accountId = "iux11c4c-plural"; const people = ["iux11c4c-p1", "iux11c4c-p2", "iux11c4c-p3"];
  await identity(accountId, people[1], people, 5);
  await Promise.all(Array.from({ length: 21 }, (_, index) => db.doc(`memberships/iux11c4c-membership-${String(index).padStart(2, "0")}`).set({
    personId: people[index % people.length], groupId: `iux11c4c-group-${index % 3}`, seasonId: "iux11c4c-season",
    estado: index % 2 ? "activa" : "finalizada", createdAt: at, schemaVersion: index % 2 ? 1 : 2,
  })));
  await db.doc("memberships/iux11c4c-foreign").set({ personId: "iux11c4c-foreign-person", groupId: "foreign",
    seasonId: "foreign-season", estado: "activa", createdAt: at, schemaVersion: 1 });

  await t.test("plural multipágina reanuda, concurre y publica READY una vez", async () => {
    const boundedSource = createFirestoreIdentityResourceCanonicalSource({ db, maxScannedDocuments: 20 });
    await assert.rejects(boundedSource.snapshot({ accountId, resourceType: "MEMBERSHIP" }), /scan limit exceeded/);
    const inspected = await operation.inspect({ ...common, accountId, resourceType: "MEMBERSHIP" });
    assert.equal(inspected.sourceCount, 21); assert.equal(inspected.identityRevision, 5); assert.equal(inspected.writes, 0);
    const input = { ...common, accountId, resourceType: "MEMBERSHIP", generationId: "iux11c4c-generation-1",
      identityRevision: inspected.identityRevision, sourceRevision: inspected.sourceRevision, sourceCount: inspected.sourceCount,
      expectedCoverageRevision: inspected.coverageRevision, expectedGenerationId: inspected.currentGenerationId, pageSize: 20 };
    const concurrent = await Promise.all([operation.execute({ ...input, offset: 0 }), operation.execute({ ...input, offset: 0 })]);
    assert.ok(concurrent.some((result) => result.recovered));
    const reader = createIdentityResourceShadowReader({ db });
    const pending = await reader.readPage({ accountId, resourceType: "MEMBERSHIP" });
    assert.equal(pending.status, "REPROJECTING"); assert.equal(pending.coverage, "UNKNOWN"); assert.deepEqual(pending.items, []);
    await db.collection("accountIdentityResourceEntries").doc("iux11c4c-unexpected-destination").set({
      accountId, resourceType: "MEMBERSHIP", identityRevision: inspected.identityRevision,
      generationId: input.generationId, resourceId: "unexpected-resource", personId: people[0],
      sortKey: "MEMBERSHIP:unexpected-resource", updatedAt: at, schemaVersion: 2,
    });
    await assert.rejects(operation.execute({ ...input, offset: 20, expectedCoverageRevision: concurrent[0].coverageRevision,
      expectedGenerationId: input.generationId }), /entry count diverged/);
    await db.collection("accountIdentityResourceEntries").doc("iux11c4c-unexpected-destination").delete();
    const final = await operation.execute({ ...input, offset: 21, expectedCoverageRevision: concurrent[0].coverageRevision,
      expectedGenerationId: input.generationId });
    assert.equal(final.status, "READY"); assert.equal(final.done, true);
    const first = await reader.readPage({ accountId, resourceType: "MEMBERSHIP", pageSize: 20 });
    const second = await reader.readPage({ accountId, resourceType: "MEMBERSHIP", pageSize: 20, cursor: first.nextCursor });
    assert.equal(first.coverage, "PARTIAL"); assert.equal(second.coverage, "COMPLETE");
    assert.equal(first.items.length + second.items.length, 21); assert.equal([...first.items, ...second.items].some((item) => item.resourceId === "iux11c4c-foreign"), false);
    const repeated = await operation.execute({ ...input, offset: 21, expectedCoverageRevision: final.coverageRevision,
      expectedGenerationId: input.generationId });
    assert.equal(repeated.status, "READY"); assert.equal(repeated.writes, 0);
    assert.equal((await db.collection("accountIdentityResourceEntries").where("generationId", "==", input.generationId).get()).size, 21);
    console.log(`IUX11C4C_MEASUREMENT ${JSON.stringify({ sourceCount: 21, firstAttempt: concurrent[0], finalAttempt: final })}`);
  });

  await t.test("cambio y eliminación entre páginas impiden READY y una generación nueva reconcilia", async () => {
    const extra = "iux11c4c-membership-extra"; await db.doc(`memberships/${extra}`).set({ personId: people[0], groupId: "extra",
      seasonId: "extra-season", estado: "activa", createdAt: at, schemaVersion: 1 });
    const inspected = await operation.inspect({ ...common, accountId, resourceType: "MEMBERSHIP" });
    let mutate = false;
    const changing = createIdentityResourceReprojection({ source, projector, authorize, beforeFinalValidation: async () => {
      if (mutate) return; mutate = true;
      await db.doc("memberships/iux11c4c-membership-00").delete();
      await db.doc("memberships/iux11c4c-membership-concurrent").set({ personId: people[2], groupId: "concurrent",
        seasonId: "concurrent-season", estado: "activa", createdAt: at, schemaVersion: 1 });
    } });
    const base = { ...common, accountId, resourceType: "MEMBERSHIP", generationId: "iux11c4c-generation-stale",
      identityRevision: inspected.identityRevision, sourceRevision: inspected.sourceRevision, sourceCount: inspected.sourceCount,
      expectedCoverageRevision: inspected.coverageRevision, expectedGenerationId: inspected.currentGenerationId, pageSize: 20 };
    const first = await changing.execute({ ...base, offset: 0 });
    await assert.rejects(changing.execute({ ...base, offset: first.nextOffset, expectedCoverageRevision: first.coverageRevision,
      expectedGenerationId: base.generationId }), /Canonical source changed/);
    const unavailable = await createIdentityResourceShadowReader({ db }).readPage({ accountId, resourceType: "MEMBERSHIP" });
    assert.equal(unavailable.status, "REPROJECTING"); assert.equal(unavailable.coverage, "UNKNOWN");
    const refreshed = await operation.inspect({ ...common, accountId, resourceType: "MEMBERSHIP" });
    const next = { ...common, accountId, resourceType: "MEMBERSHIP", generationId: "iux11c4c-generation-2",
      identityRevision: refreshed.identityRevision, sourceRevision: refreshed.sourceRevision, sourceCount: refreshed.sourceCount,
      expectedCoverageRevision: refreshed.coverageRevision, expectedGenerationId: refreshed.currentGenerationId, pageSize: 20 };
    let offset = 0; let result; let coverageRevision = next.expectedCoverageRevision; let expectedGenerationId = next.expectedGenerationId;
    do {
      result = await operation.execute({ ...next, offset, expectedCoverageRevision: coverageRevision, expectedGenerationId });
      offset = result.nextOffset; coverageRevision = result.coverageRevision; expectedGenerationId = next.generationId;
    } while (!result.done);
    assert.equal(result.status, "READY");
    const entries = await db.collection("accountIdentityResourceEntries").where("generationId", "==", next.generationId).get();
    assert.equal(entries.size, refreshed.sourceCount); assert.equal(entries.docs.some((doc) => doc.data().resourceId === "iux11c4c-membership-00"), false);
  });

  await t.test("cardinalidades 1/20, capabilities, economía y admisiones usan fuentes completas sin mezclar Cuentas", async () => {
    await Promise.all([
      ...Array.from({ length: 20 }, (_, index) => db.doc(`groupCapabilityGrants/iux11c4c-active-grant-${String(index).padStart(2, "0")}`)
        .set({ personId: people[index % people.length], state: "ACTIVE", groupId: `g-${index % 2}`, schemaVersion: 1 })),
      db.doc("groupCapabilityGrants/iux11c4c-revoked-grant").set({ personId: people[1], state: "REVOKED", groupId: "g", schemaVersion: 1 }),
      db.doc("payments/iux11c4c-payment").set({ personId: people[2], membershipId: "m", balanceMinor: 1200, schemaVersion: 1 }),
      db.doc("groupJoinRequests/shared-id").set({ personId: people[0], estado: "pendiente", groupId: "g", schemaVersion: 1 }),
      db.doc("groupInvitations/shared-id").set({ personId: people[1], status: "pending", groupId: "g", schemaVersion: 1 }),
    ]);
    const capability = await source.snapshot({ accountId, resourceType: "CAPABILITY" });
    const economy = await source.snapshot({ accountId, resourceType: "ECONOMY" });
    const admission = await source.snapshot({ accountId, resourceType: "ADMISSION" });
    assert.equal(capability.items.length, 20);
    assert.deepEqual(economy.items.map((item) => item.resourceId), ["iux11c4c-payment"]);
    assert.deepEqual(admission.items.map((item) => item.resourceId), ["INVITATION:shared-id", "REQUEST:shared-id"]);
    await reproject(accountId, "CAPABILITY", "iux11c4c-capability-20");
    await reproject(accountId, "ECONOMY", "iux11c4c-economy-1");
    const reader = createIdentityResourceShadowReader({ db });
    const capabilityPage = await reader.readPage({ accountId, resourceType: "CAPABILITY" });
    const economyPage = await reader.readPage({ accountId, resourceType: "ECONOMY" });
    assert.equal(capabilityPage.coverage, "COMPLETE"); assert.equal(capabilityPage.items.length, 20);
    assert.equal(economyPage.coverage, "COMPLETE"); assert.equal(economyPage.items.length, 1);
    await assert.rejects(projector.writePage({ accountId, resourceType: "CAPABILITY", identityRevision: 5,
      generationId: "duplicate-generation", sourceRevision: "a".repeat(64), offset: 0,
      items: [capability.items[0], capability.items[0]] }), /duplicated/);
  });

  await t.test("cambio de capability durante reproyección no publica READY", async () => {
    await db.doc("groupCapabilityGrants/iux11c4c-active-grant-new").set({ personId: people[0], state: "ACTIVE", groupId: "g-new", schemaVersion: 1 });
    const inspected = await operation.inspect({ ...common, accountId, resourceType: "CAPABILITY" }); let changed = false;
    const changing = createIdentityResourceReprojection({ source, projector, authorize, beforeFinalValidation: async () => {
      if (changed) return; changed = true;
      await db.doc("groupCapabilityGrants/iux11c4c-active-grant-new").update({ state: "REVOKED" });
    } });
    const input = { ...common, accountId, resourceType: "CAPABILITY", generationId: "iux11c4c-capability-stale",
      identityRevision: inspected.identityRevision, sourceRevision: inspected.sourceRevision, sourceCount: inspected.sourceCount,
      expectedCoverageRevision: inspected.coverageRevision, expectedGenerationId: inspected.currentGenerationId, pageSize: 20 };
    const first = await changing.execute({ ...input, offset: 0 });
    await assert.rejects(changing.execute({ ...input, offset: first.nextOffset, expectedCoverageRevision: first.coverageRevision,
      expectedGenerationId: input.generationId }), /Canonical source changed/);
    assert.equal((await createIdentityResourceShadowReader({ db }).readPage({ accountId, resourceType: "CAPABILITY" })).coverage, "UNKNOWN");
    await reproject(accountId, "CAPABILITY", "iux11c4c-capability-recovered");
  });

  await t.test("revisión de identidad concurrente invalida la generación y permite reconstruir", async () => {
    await db.doc("memberships/iux11c4c-membership-revision").set({ personId: people[0], groupId: "revision",
      seasonId: "revision-season", estado: "activa", createdAt: at, schemaVersion: 1 });
    const inspected = await operation.inspect({ ...common, accountId, resourceType: "MEMBERSHIP" });
    const input = { ...common, accountId, resourceType: "MEMBERSHIP", generationId: "iux11c4c-identity-stale",
      identityRevision: inspected.identityRevision, sourceRevision: inspected.sourceRevision, sourceCount: inspected.sourceCount,
      expectedCoverageRevision: inspected.coverageRevision, expectedGenerationId: inspected.currentGenerationId, pageSize: 20 };
    const first = await operation.execute({ ...input, offset: 0 });
    await db.doc(`accountIdentities/${accountId}`).update({ identityRevision: 6,
      updatedAt: T.fromDate(new Date("2026-12-10T15:01:00.000Z")) });
    await assert.rejects(operation.execute({ ...input, offset: first.nextOffset, expectedCoverageRevision: first.coverageRevision,
      expectedGenerationId: input.generationId }), /Canonical source changed/);
    const rebuilt = await reproject(accountId, "MEMBERSHIP", "iux11c4c-identity-rebuilt");
    assert.equal(rebuilt.inspected.identityRevision, 6); assert.equal(rebuilt.result.status, "READY");
  });

  await t.test("runner reanuda por manifiesto y repetir no duplica", async () => {
    await db.doc("memberships/iux11c4c-manifest-added").set({ personId: people[2], groupId: "manifest",
      seasonId: "manifest-season", estado: "activa", createdAt: at, schemaVersion: 1 });
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4c-apply-")); const manifestPath = path.join(root, "apply.json");
    const sourceSha = "c673a4fb72bd3c63a131d90722bb5180857415b2"; const command = "resources-apply";
    const commandBinding = binding({ command, environmentName: "emulator", projectId, operatorId: "operator-a", sourceSha,
      accountId, resourceType: "MEMBERSHIP", pageSize: 20 });
    const args = { command, projectId, operatorId: "operator-a", sourceSha, manifestPath, accountId,
      resourceType: "MEMBERSHIP", pageSize: 20, binding: commandBinding, authorize, database: db };
    const interrupted = await runResourceReprojection({ ...args, maxPages: 1 });
    assert.equal(interrupted.done, false); assert.equal(interrupted.pagesCompleted, 1);
    const resumed = await runResourceReprojection({ ...args, maxPages: 10 });
    assert.equal(resumed.done, true); const writes = resumed.writes;
    const repeated = await runResourceReprojection({ ...args, maxPages: 10 });
    assert.equal(repeated.done, true); assert.equal(repeated.writes, writes);
    await db.doc("memberships/iux11c4c-manifest-after-ready").set({ personId: people[0], groupId: "manifest-changed",
      seasonId: "manifest-season", estado: "activa", createdAt: at, schemaVersion: 1 });
    await assert.rejects(runResourceReprojection({ ...args, maxPages: 10 }), /SOURCE_OR_COVERAGE_CHANGED/);
    fs.rmSync(root, { recursive: true, force: true });
  });

  await t.test("manifiesto alterado y proyecto ajeno se rechazan", async () => {
    const root = fs.mkdtempSync(path.join(os.tmpdir(), "iux11c4c-manifest-")); const manifestPath = path.join(root, "inspect.json");
    const sourceSha = "c673a4fb72bd3c63a131d90722bb5180857415b2"; const command = "resources-inspect";
    const commandBinding = binding({ command, environmentName: "emulator", projectId, operatorId: "operator-a", sourceSha,
      accountId, resourceType: "MEMBERSHIP", pageSize: 20 });
    await runResourceReprojection({ command, projectId, operatorId: "operator-a", sourceSha, manifestPath, accountId,
      resourceType: "MEMBERSHIP", pageSize: 20, maxPages: 1, binding: commandBinding, authorize, database: db });
    const changed = JSON.parse(fs.readFileSync(manifestPath, "utf8")); changed.inspected.sourceCount += 1;
    fs.writeFileSync(manifestPath, JSON.stringify(changed));
    await assert.rejects(runResourceReprojection({ command, projectId, operatorId: "operator-a", sourceSha, manifestPath,
      accountId, resourceType: "MEMBERSHIP", pageSize: 20, maxPages: 1, binding: commandBinding, authorize, database: db }), /MANIFEST_INCOMPATIBLE/);
    await assert.rejects(operation.inspect({ operatorId: "operator-a", projectId: "demo-other", accountId,
      resourceType: "MEMBERSHIP" }), /PROJECT_NOT_AUTHORIZED/);
    fs.rmSync(root, { recursive: true, force: true });
  });

  await app.delete();
});
