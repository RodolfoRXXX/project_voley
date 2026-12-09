"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createIdentityMergeActivationPolicy, isolatedDemo } = require("../../src/accountIdentities/application/identityMergeActivationPolicy");
const { assignedPersonIds, assertEffectivePerson, EffectiveIdentityIncompatibleError } = require("../../src/accountIdentities/application/effectiveIdentityAccess");

function fakeDb(snapshot) {
  let reads = 0;
  return {
    get reads() { return reads; },
    collection() { return { doc() { return { async get() { reads += 1; return snapshot; } }; } }; },
  };
}

test("C4A deniega inicios fuera de Emulator sin consultar configuración", async () => {
  const db = fakeDb({ exists: true, data: () => ({ enabled: true }) });
  const policy = createIdentityMergeActivationPolicy({ db, environment: { GCLOUD_PROJECT: "project-production" } });
  assert.deepEqual(await policy.newMergeAdmission({ accountId: "account-a" }), { decision: "DENY", reason: "NON_DEMO", reads: 0 });
  assert.equal(db.reads, 0);
  assert.equal(isolatedDemo({ FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", GCLOUD_PROJECT: "not-demo" }), false);
});

test("C4A acredita sólo una cohorte backend exacta de demo", async () => {
  const value = { accountId: "account-a", enabled: true, environment: "demo-c4a", revision: 2, schemaVersion: 1 };
  const db = fakeDb({ exists: true, data: () => value });
  const policy = createIdentityMergeActivationPolicy({ db, environment: { FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080", GCLOUD_PROJECT: "demo-c4a" } });
  assert.deepEqual(await policy.newMergeAdmission({ accountId: "account-a" }), { decision: "ALLOW", reason: "ENROLLED", reads: 1, revision: 2 });
  value.environment = "demo-other";
  assert.deepEqual(await policy.newMergeAdmission({ accountId: "account-a" }), { decision: "DENY", reason: "INVALID_ENROLLMENT", reads: 1 });
});

test("C4A mantiene singular y exige conjunto completo para READY/MERGING", async () => {
  const singular = { async listAssignedPersons() { return { status: "MIRRORED_SINGLE", coverage: "COMPLETE", identityRevision: 1, items: [{ personId: "p1", state: "ACTIVE" }] }; } };
  assert.equal(await assignedPersonIds({ identityAuthorization: singular, accountId: "a" }), null);
  let page = 0;
  const plural = { async listAssignedPersons() { page += 1; return page === 1
    ? { status: "READY", coverage: "PARTIAL", identityRevision: 3, items: [{ personId: "p1", state: "ACTIVE" }], nextCursor: "next" }
    : { status: "READY", coverage: "COMPLETE", identityRevision: 3, items: [{ personId: "p2", state: "ACTIVE" }] }; } };
  assert.deepEqual(await assignedPersonIds({ identityAuthorization: plural, accountId: "a" }), ["p1", "p2"]);
  const effective = { async assertPersonInIdentity() { return { status: "MERGING", allowed: true, reads: 3 }; } };
  assert.deepEqual(await assertEffectivePerson({ identityAuthorization: effective, accountId: "a", personId: "p2" }), { access: "CONSOLIDATED_REQUIRED", allowed: true, status: "MERGING", reads: 3 });
  await assert.rejects(() => assignedPersonIds({ identityAuthorization: { async listAssignedPersons() { return { status: "INCOMPATIBLE", coverage: "UNKNOWN", items: [] }; } }, accountId: "a" }), EffectiveIdentityIncompatibleError);
  await assert.rejects(() => assignedPersonIds({ identityAuthorization: { async listAssignedPersons() {
    return { status: "READY", coverage: "PARTIAL", identityRevision: 3, items: [{ personId: "p1", state: "ACTIVE" }] };
  } }, accountId: "a" }), /pagination is inconsistent/);
  await assert.rejects(() => assignedPersonIds({ identityAuthorization: { async listAssignedPersons() {
    return { status: "READY", coverage: "COMPLETE", identityRevision: 3, items: [{ personId: "p1", state: "ACTIVE" }], nextCursor: "unexpected" };
  } }, accountId: "a" }), /pagination is inconsistent/);
});
