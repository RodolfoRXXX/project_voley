"use strict";

const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const test = require("node:test");
const { digest, normalizePlan } = require("../../src/accountIdentities/domain/personMerge");
const { hydrateGroupJoinRequest } = require("../../src/groupJoinRequests/domain/groupJoinRequest");

const root = path.resolve(__dirname, "../../..");

test("IUX-11C2 sella plan, separa principal de Membresía y admite 1..N", () => {
  const base = {
    operationRef: "merge-operation",
    accountId: "account",
    expectedIdentityRevision: 3,
    primaryPersonId: "person-b",
    personIds: ["person-c", "person-a", "person-b"],
    effects: [{
      effectId: "membership-effect",
      kind: "MEMBERSHIP",
      targetId: "membership-a",
      survivingMembershipId: "membership-c",
    }],
    resourceTypes: ["PAYMENT", "MEMBERSHIP"],
  };
  const plan = normalizePlan(base);
  assert.deepEqual(plan.personIds, ["person-a", "person-b", "person-c"]);
  assert.equal(plan.primaryPersonId, "person-b");
  assert.equal(plan.effects[0].survivingMembershipId, "membership-c");
  assert.equal(digest(plan), digest(normalizePlan({ ...base, personIds: [...base.personIds].reverse() })));
  assert.throws(() => normalizePlan({ ...base, personIds: ["person-a", "person-a"] }));
  assert.throws(() => normalizePlan({ ...base, expectedIdentityRevision: 0 }));
});

test("IUX-11C2 hidrata admisión terminal sin borrar Persona ni historia", () => {
  const timestamp = { toDate: () => new Date("2026-11-30T12:00:00.000Z") };
  const request = hydrateGroupJoinRequest("request", {
    personId: "person-a",
    groupId: "group-a",
    estado: "identity_consolidated",
    createdAt: timestamp,
    consolidatedAt: timestamp,
    consolidationMergeId: "merge-operation",
    consolidationReason: "IDENTITY_CONSOLIDATED",
    schemaVersion: 5,
  });
  assert.equal(request.personId, "person-a");
  assert.equal(request.estado, "identity_consolidated");
  assert.throws(() => hydrateGroupJoinRequest("request", { ...request, consolidationReason: "OTHER" }));
});

test("IUX-11C2 exige una resolución explícita antes de terminalizar una admisión", async () => {
  const { createFirestoreIdentityMergeEffectWriters } = require("../../src/accountIdentities/infrastructure/firestoreIdentityMergeEffectWriters");
  const writers = createFirestoreIdentityMergeEffectWriters({ db: { collection: () => ({}) } });
  await assert.rejects(() => writers.terminalizeAdmission({
    mergeId: "merge-operation",
    effect: {
      effectId: "admission-effect", kind: "ADMISSION", targetId: "request-a",
      admissionType: "REQUEST", personId: "person-a", groupId: "group-a",
    },
  }), /admission effect is invalid/);
});

test("IUX-11C2 no publica callable y protege todas las raíces privadas", () => {
  const index = fs.readFileSync(path.join(root, "functions/index.js"), "utf8");
  const rules = fs.readFileSync(path.join(root, "firestore.rules"), "utf8");
  assert.doesNotMatch(index, /PersonMergeCoordinator|confirmPersonMerge|previewPersonMerge/);
  for (const collection of ["identityMergeCoordinations", "personIdentityMergeLocks", "identityMergeEffectReceipts", "identityReprojectionOutbox"]) {
    assert.match(rules, new RegExp(`match /${collection}/\\{[^}]+\\} \\{ allow read, write: if false; \\}`));
  }
});
