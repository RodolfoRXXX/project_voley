"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { getFirestore, Timestamp } = require("firebase-admin/firestore");
const { initializeApp, getApps } = require("firebase-admin/app");
const { createIdentitySubjectAuthorization } = require("../../src/accountIdentities/application/identitySubjectAuthorization");
const { createIdentityResourceShadowReader } = require("../../src/accountIdentities/application/identityResourceShadowReader");
const { createTreasuryAccountIdentityCapability } = require("../../src/users/public/treasuryAccountIdentityCapability");

function db() {
  if (!getApps().length) initializeApp({ projectId: process.env.GCLOUD_PROJECT || "demo-sportexa-e0-02" });
  return getFirestore();
}

async function clear(database) {
  const projectId = process.env.GCLOUD_PROJECT || "demo-sportexa-e0-02";
  const host = process.env.FIRESTORE_EMULATOR_HOST;
  await fetch(`http://${host}/emulator/v1/projects/${projectId}/databases/(default)/documents`, { method: "DELETE" });
}

function readyIdentity(accountId, primaryPersonId, revision, at, state = "READY") {
  return {
    accountId,
    primaryPersonId,
    state,
    identityRevision: revision,
    createdAt: at,
    updatedAt: at,
    schemaVersion: 1,
    ...(state === "MERGING" ? { activeMergeId: `merge-${accountId}` } : {}),
  };
}

function assignment(accountId, personId, at, state = "ACTIVE") {
  return { accountId, personId, state, source: "PROFILE_MERGE", assignedAt: at, schemaVersion: 1 };
}

test("IUX-11C1 pagina identidad, compara sombra y conserva autoridad legacy sin escrituras", async () => {
  const database = db(); await clear(database);
  const at = Timestamp.fromDate(new Date("2026-11-27T12:00:00.000Z"));
  const events = [];
  const authorization = createIdentitySubjectAuthorization({ db: database, observer: (event) => events.push(event) });
  const treasury = createTreasuryAccountIdentityCapability({ db: database, shadowObserver: (event) => events.push(event) });

  await database.doc("users/legacy-account").set({ nombre: "Legacy", email: "legacy@example.test", personaId: "legacy-person" });
  await database.doc("persons/legacy-person").set({ nombre: "Legacy", apellido: "One", createdAt: at });

  await database.doc("users/plural-account").set({ nombre: "Principal", email: "principal@example.test", personaId: "person-00" });
  await database.doc("accountIdentities/plural-account").set(readyIdentity("plural-account", "person-00", 7, at));
  const batch = database.batch();
  for (let index = 0; index < 21; index += 1) {
    const personId = `person-${String(index).padStart(2, "0")}`;
    batch.set(database.doc(`persons/${personId}`), { nombre: `Name${index}`, apellido: `Surname${index}`, createdAt: at });
    batch.set(database.doc(`personIdentityAssignments/${personId}`), assignment("plural-account", personId, at));
  }
  batch.set(database.doc("users/other-account"), { nombre: "Other", email: "other@example.test", personaId: "other-person" });
  batch.set(database.doc("accountIdentities/other-account"), readyIdentity("other-account", "other-person", 2, at, "MERGING"));
  batch.set(database.doc("personIdentityAssignments/other-person"), assignment("other-account", "other-person", at));
  batch.set(database.doc("personIdentityAssignments/pending-person"), assignment("other-account", "pending-person", at, "PENDING_MERGE"));
  batch.set(database.doc("users/divergent-account"), { nombre: "Divergent", email: "divergent@example.test", personaId: "divergent-legacy-person" });
  batch.set(database.doc("accountIdentities/divergent-account"), readyIdentity("divergent-account", "divergent-shadow-person", 2, at));
  batch.set(database.doc("personIdentityAssignments/divergent-shadow-person"), assignment("divergent-account", "divergent-shadow-person", at));
  batch.set(database.doc("accountIdentities/invalid-list-account"), {
    accountId: "invalid-list-account", primaryPersonId: "invalid-list-person", state: "CORRUPT",
    identityRevision: 2, createdAt: at, updatedAt: at, schemaVersion: 1,
  });
  batch.set(database.doc("unrelated/keep"), { value: "unchanged" });
  await batch.commit();

  const before = new Map();
  for (const path of ["users/plural-account", "personIdentityAssignments/person-01", "unrelated/keep"]) {
    const snapshot = await database.doc(path).get(); before.set(path, snapshot.updateTime.toMillis());
  }

  const legacy = await authorization.getPrincipalPerson({ accountId: "legacy-account" });
  assert.equal(legacy.status, "LEGACY_SINGLE"); assert.equal(legacy.personId, "legacy-person");
  const principal = await authorization.getPrincipalPerson({ accountId: "plural-account" });
  assert.equal(principal.status, "READY"); assert.equal(principal.personId, "person-00"); assert.equal(principal.reads, 3);

  const first = await authorization.listAssignedPersons({ accountId: "plural-account", pageSize: 20 });
  assert.equal(first.items.length, 20); assert.equal(first.coverage, "PARTIAL"); assert.equal(first.measurement.reads, 22); assert.ok(first.nextCursor);
  const second = await authorization.listAssignedPersons({ accountId: "plural-account", pageSize: 20, cursor: first.nextCursor });
  assert.equal(second.items.length, 1); assert.equal(second.coverage, "COMPLETE"); assert.equal(second.items[0].personId, "person-20");
  await database.doc("accountIdentities/plural-account").update({ identityRevision: 8, updatedAt: Timestamp.fromDate(new Date("2026-11-27T12:01:00.000Z")) });
  await assert.rejects(authorization.listAssignedPersons({ accountId: "plural-account", cursor: first.nextCursor }), /stale/);
  await database.doc("accountIdentities/plural-account").update({ identityRevision: 7, updatedAt: at });

  const own = await authorization.compareSubject({ accountId: "plural-account", personId: "person-00", operation: "OWN_RESOURCE" });
  const consolidated = await authorization.compareSubject({ accountId: "plural-account", personId: "person-01", operation: "OWN_RESOURCE" });
  const foreign = await authorization.compareSubject({ accountId: "plural-account", personId: "other-person", operation: "OWN_RESOURCE" });
  const unassigned = await authorization.compareSubject({ accountId: "plural-account", personId: "unassigned-person", operation: "OWN_RESOURCE" });
  assert.deepEqual([own.allowed, own.identityAllowed], [true, true]);
  assert.deepEqual([consolidated.allowed, consolidated.identityAllowed], [false, true]);
  assert.deepEqual([foreign.allowed, foreign.identityAllowed], [false, false]);
  assert.deepEqual([unassigned.status, unassigned.allowed, unassigned.identityAllowed], ["READY", false, false]);
  const observerFailure = createIdentitySubjectAuthorization({ db: database, observer: () => { throw new Error("diagnostic unavailable"); } });
  assert.equal((await observerFailure.compareSubject({ accountId: "plural-account", personId: "person-00" })).allowed, true);

  const merging = await authorization.assertPersonInIdentity({ accountId: "other-account", personId: "pending-person" });
  assert.equal(merging.allowed, true); assert.equal(merging.status, "MERGING");

  const txResult = await database.runTransaction(async (transaction) => ({
    effective: await treasury.getOwnCanonicalPerson({ unitOfWork: transaction, accountId: "plural-account" }),
    legacyReverse: await treasury.resolveUniqueAccountForPerson({ unitOfWork: transaction, personId: "person-01" }),
    identityReverse: await treasury.resolveIdentityAccountForPerson({ unitOfWork: transaction, personId: "person-01" }),
  }));
  assert.deepEqual(txResult.effective, { status: "READY", accountId: "plural-account", personId: "person-00" });
  assert.equal(txResult.legacyReverse.status, "MISSING");
  assert.equal(txResult.identityReverse.accountId, "plural-account");

  const divergentEffective = await database.runTransaction((transaction) => treasury.getOwnCanonicalPerson({
    unitOfWork: transaction, accountId: "divergent-account",
  }));
  assert.deepEqual(divergentEffective, {
    status: "READY", accountId: "divergent-account", personId: "divergent-legacy-person",
  });
  assert.ok(events.some((event) => event.operation === "CAPABILITY_OWN_SUBJECT" && event.equivalent === false
    && event.legacyDecision === "ALLOW" && event.identityDecision === "DENY"));

  const invalidList = await authorization.listAssignedPersons({ accountId: "invalid-list-account" });
  assert.equal(invalidList.status, "INCOMPATIBLE"); assert.equal(invalidList.coverage, "UNKNOWN");

  assert.ok(events.some((event) => event.operation === "OWN_RESOURCE" && event.equivalent === false
    && event.legacyDecision === "DENY" && event.identityDecision === "ALLOW"));
  const diagnostics = JSON.stringify(events);
  for (const sensitive of ["Name1", "Surname1", "principal@example.test", "person-01", "plural-account", "divergent-account"]) {
    assert.equal(diagnostics.includes(sensitive), false);
  }

  for (const [path, updateTime] of before) {
    const snapshot = await database.doc(path).get(); assert.equal(snapshot.updateTime.toMillis(), updateTime);
  }
});
test("IUX-11C1 pagina recursos consolidados, deduplica y no afirma ausencia sin cobertura", async () => {
  const database = db(); await clear(database);
  const at = Timestamp.fromDate(new Date("2026-11-27T12:00:00.000Z"));
  const events = [];
  await database.doc("users/resource-account").set({ nombre: "Resource", email: "resource@example.test", personaId: "resource-person-a" });
  await database.doc("accountIdentities/resource-account").set(readyIdentity("resource-account", "resource-person-a", 4, at));
  await database.doc("personIdentityAssignments/resource-person-a").set(assignment("resource-account", "resource-person-a", at));
  await database.doc("personIdentityAssignments/resource-person-b").set(assignment("resource-account", "resource-person-b", at));
  await database.doc("accountIdentityResourceCoverage/resource-account:PAYMENT").set({
    accountId: "resource-account", resourceType: "PAYMENT", identityRevision: 4,
    state: "READY", projectedCount: 25, updatedAt: at, schemaVersion: 1,
  });
  const batch = database.batch();
  for (let index = 0; index < 25; index += 1) {
    const personId = index % 2 ? "resource-person-b" : "resource-person-a";
    const resourceId = `resource-${String(index).padStart(2, "0")}`;
    batch.set(database.doc(`accountIdentityResourceEntries/entry-${String(index).padStart(2, "0")}`), {
      accountId: "resource-account", resourceType: "PAYMENT", identityRevision: 4,
      resourceId, personId, sortKey: resourceId, updatedAt: at, schemaVersion: 1,
    });
  }
  await batch.commit();

  const projectId = process.env.GCLOUD_PROJECT || "demo-sportexa-e0-02";
  for (const path of ["accountIdentityResourceEntries/entry-00", "accountIdentityResourceCoverage/resource-account:PAYMENT"]) {
    const response = await fetch(`http://${process.env.FIRESTORE_EMULATOR_HOST}/v1/projects/${projectId}/databases/(default)/documents/${path}`);
    assert.equal(response.status, 403);
  }

  const reader = createIdentityResourceShadowReader({ db: database, observer: (event) => events.push(event) });
  const first = await reader.readPage({ accountId: "resource-account", resourceType: "PAYMENT", pageSize: 20 });
  assert.equal(first.sourceCoverage, "COMPLETE"); assert.equal(first.coverage, "PARTIAL"); assert.equal(first.items.length, 20);
  assert.equal(first.measurement.resources, 25); assert.equal(first.measurement.reads, 25); assert.ok(first.nextCursor);
  const second = await reader.readPage({ accountId: "resource-account", resourceType: "PAYMENT", pageSize: 20, cursor: first.nextCursor });
  assert.equal(second.coverage, "COMPLETE"); assert.equal(second.items.length, 5);
  const comparison = reader.compare({ operation: "PAYMENT_LIST", legacyItems: first.items.filter((item) => item.personId === "resource-person-a"), shadowPage: first });
  assert.equal(comparison.equivalent, false); assert.equal(comparison.comparable, true);

  await database.doc("accountIdentities/resource-account").update({ identityRevision: 5, updatedAt: Timestamp.fromDate(new Date("2026-11-27T12:01:00.000Z")) });
  await assert.rejects(reader.readPage({ accountId: "resource-account", resourceType: "PAYMENT", cursor: first.nextCursor }), /stale/);

  await database.doc("accountIdentityResourceCoverage/resource-account:PAYMENT").update({ identityRevision: 5, state: "REPROJECTING", updatedAt: Timestamp.fromDate(new Date("2026-11-27T12:01:00.000Z")) });
  const reprojecting = await reader.readPage({ accountId: "resource-account", resourceType: "PAYMENT" });
  assert.equal(reprojecting.status, "REPROJECTING"); assert.equal(reprojecting.coverage, "UNKNOWN"); assert.equal(reprojecting.items.length, 0);

  const diagnostics = JSON.stringify(events);
  for (const sensitive of ["resource-account", "resource-person-a", "resource-person-b", "resource-00", "secretAmountMinor", "resource@example.test"]) {
    assert.equal(diagnostics.includes(sensitive), false);
  }
});
