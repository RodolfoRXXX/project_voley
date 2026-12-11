"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createIdentityResourceReprojection } = require("../../src/accountIdentities/application/identityResourceReprojection");

function canonical(items, revision = "a".repeat(64)) {
  return { identityRevision: 4, identityState: "READY", items, sourceCount: items.length,
    sourceRevision: revision, sourceBytes: Buffer.byteLength(JSON.stringify(items)), reads: 7 };
}

function item(index) {
  return { resourceId: `resource-${index}`, personId: `person-${index % 2}`, sortKey: `MEMBERSHIP:resource-${index}` };
}

test("C4C inspect y dry-run acreditan fuente sin escribir", async () => {
  let writes = 0; const actions = [];
  const service = createIdentityResourceReprojection({
    source: { async snapshot() { return canonical([]); } },
    projector: {
      async inspect() { return { value: null, reads: 1 }; },
      async begin() { writes += 1; }, async writePage() { writes += 1; }, async complete() { writes += 1; },
    },
    authorize: async ({ action }) => actions.push(action),
  });
  const inspect = await service.inspect({ operatorId: "operator", projectId: "demo-c4c", accountId: "account", resourceType: "MEMBERSHIP" });
  const dry = await service.inspect({ operatorId: "operator", projectId: "demo-c4c", accountId: "account", resourceType: "MEMBERSHIP", mode: "dry-run" });
  assert.equal(inspect.outcome, "REPROJECTION_REQUIRED"); assert.equal(inspect.writes, 0);
  assert.equal(dry.sourceCount, 0); assert.equal(writes, 0); assert.deepEqual(actions, ["INSPECT", "DRY_RUN"]);
});

test("C4C reintento de la misma página recupera checkpoint sin avanzar ni duplicar", async () => {
  const items = Array.from({ length: 21 }, (_, index) => item(index)); let markerOffset = 0; let entryWrites = 0;
  const projector = {
    async inspect() { return { value: null, reads: 1 }; },
    async begin() { return { state: "REPROJECTING", nextOffset: markerOffset, coverageRevision: 1,
      recovered: markerOffset > 0, reads: 1, writes: markerOffset > 0 ? 0 : 1 }; },
    async writePage({ offset, items: page }) { assert.equal(offset, markerOffset); markerOffset += page.length; entryWrites += page.length;
      return { nextOffset: markerOffset, recovered: false, reads: 1 + page.length, writes: 1 + page.length }; },
    async complete() { return { recovered: false, reads: 23, writes: 1 }; },
  };
  const service = createIdentityResourceReprojection({ source: { async snapshot() { return canonical(items); } }, projector, authorize: async () => {} });
  const input = { operatorId: "operator", projectId: "demo-c4c", accountId: "account", resourceType: "MEMBERSHIP",
    generationId: "generation", identityRevision: 4, sourceRevision: "a".repeat(64), sourceCount: 21, pageSize: 20 };
  const first = await service.execute({ ...input, offset: 0 });
  const lostResponseRetry = await service.execute({ ...input, offset: 0 });
  assert.equal(first.nextOffset, 20); assert.equal(lostResponseRetry.nextOffset, 20);
  assert.equal(lostResponseRetry.recovered, true); assert.equal(lostResponseRetry.writes, 0); assert.equal(entryWrites, 20);
  const completed = await service.execute({ ...input, offset: 20 });
  assert.equal(completed.done, true); assert.equal(completed.nextOffset, 21); assert.equal(entryWrites, 21);
});

test("C4C no publica READY si la fuente cambia durante la validación final", async () => {
  const original = [item(0)]; let current = canonical(original); let completed = false;
  const service = createIdentityResourceReprojection({
    source: { async snapshot() { return current; } },
    projector: {
      async inspect() { return { value: null, reads: 1 }; },
      async begin() { return { state: "REPROJECTING", nextOffset: 0, coverageRevision: 1, recovered: false, reads: 1, writes: 1 }; },
      async writePage() { return { nextOffset: 1, recovered: false, reads: 2, writes: 2 }; },
      async complete() { completed = true; return { recovered: false, reads: 3, writes: 1 }; },
    },
    authorize: async () => {},
    beforeFinalValidation: async () => { current = canonical([item(0), item(1)], "b".repeat(64)); },
  });
  await assert.rejects(service.execute({ operatorId: "operator", projectId: "demo-c4c", accountId: "account",
    resourceType: "MEMBERSHIP", generationId: "generation", identityRevision: 4,
    sourceRevision: "a".repeat(64), sourceCount: 1, offset: 0 }), /Canonical source changed/);
  assert.equal(completed, false);
});
