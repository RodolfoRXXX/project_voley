"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { classifyOperationalError, summarize } = require("../../src/accountIdentities/application/identityMergeOperationalObservability");
const { createIdentityMergeOperatorAuthorization } = require("../../src/accountIdentities/application/identityMergeOperatorAuthorization");

test("C4D diferencia estados esperables, warnings e incidentes sin datos sensibles", () => {
  const result = summarize({
    operations: [
      { state: "MERGING", ageMs: 60_000, locks: { foreign: 0 } },
      { state: "FAILED_RECOVERABLE", ageMs: 16 * 60_000, locks: { foreign: 0 } },
      { state: "UNKNOWN", ageMs: 0, locks: { foreign: 0 } },
      { state: "MERGING", ageMs: 60_000, locks: { foreign: 1, cardinalityExceeded: true },
        operatorLease: { state: "ACTIVE", expired: true } },
    ],
    coverages: [
      { state: "READY", sourceCount: 5000, resourceType: "MEMBERSHIP", ageMs: 0 },
      { state: "REPROJECTING", sourceCount: 20, resourceType: "CAPABILITY", ageMs: 16 * 60_000 },
    ],
    previews: [{ classification: "EXPIRED_PREVIEW" }, { classification: "EXPIRED_PREVIEW" }],
  });
  assert.deepEqual(result.bySeverity, { EXPECTED: 1, WARNING: 3, INCIDENT: 5 });
  const serialized = JSON.stringify(result);
  assert.equal(serialized.includes("nombre"), false); assert.equal(serialized.includes("correo"), false);
  assert.equal(serialized.includes("amount"), false); assert.equal(serialized.includes("token"), false);
});

test("C4D clasifica presupuestos, cardinalidad y divergencia sin propagar mensajes", () => {
  assert.equal(classifyOperationalError(new Error("Canonical source scan limit exceeded")).code, "SOURCE_SCAN_BUDGET_EXCEEDED");
  assert.equal(classifyOperationalError(new Error("Identity cardinality is not supported")).code, "IDENTITY_CARDINALITY_LIMIT");
  assert.equal(classifyOperationalError(new Error("Canonical source changed")).code, "CONCURRENT_DIVERGENCE");
  assert.deepEqual(Object.keys(classifyOperationalError(new Error("email user@example.test"))).sort(), ["code", "dimensions", "severity"]);
});

test("C4D reutiliza la autoridad C4B y queda bloqueado fuera de Emulator demo", async () => {
  const remote = createIdentityMergeOperatorAuthorization({ environment: {
    GCLOUD_PROJECT: "demo-sportexa-iux11c4d", IUX11_C4B_EMULATOR_OPERATOR_IDS: "operator-a",
  } });
  await assert.rejects(remote({ operatorId: "operator-a", projectId: "demo-sportexa-iux11c4d" }), /REMOTE_OPERATOR_PROVIDER_NOT_CONFIGURED/);
  const nonDemo = createIdentityMergeOperatorAuthorization({ environment: {
    GCLOUD_PROJECT: "production-project", FIRESTORE_EMULATOR_HOST: "127.0.0.1:8080",
    IUX11_C4B_EMULATOR_OPERATOR_IDS: "operator-a",
  } });
  await assert.rejects(nonDemo({ operatorId: "operator-a", projectId: "production-project" }), /PROJECT_NOT_AUTHORIZED/);
});
