"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createMembershipService } = require("../../src/memberships/application/membershipService");
const { createMemberGroupContextAdapter } = require("../../src/memberships/infrastructure/membershipExternalContexts");
const {
  MembershipAccountRequiredError,
  MembershipCurrentNotAccessibleError,
  MembershipDependencyUnavailableError,
  MembershipIncompatibleStateError,
  MembershipInternalError,
  MembershipNotAuthorizedError,
  MembershipOpenSeasonRequiredError,
  MembershipPersonIncompatibleError,
  MembershipPersonRequiredError,
  MembershipUnauthenticatedError,
} = require("../../src/memberships/application/membershipErrors");

const timestamp = { toDate: () => new Date("2026-08-27T12:00:00.000Z") };

test("IUX-06B acepta deportes de Grupo válidos en el contexto de Membresía", async () => {
  const group = { id: "group-1", nombre: "Grupo fútbol", deporte: "futbol", estado: "activo", viewerIsOwner: true };
  const context = createMemberGroupContextAdapter({
    memberContext: { async getMemberReadableGroupContext() { return group; } },
  });
  assert.equal(await context.getGroup({ groupId: "group-1", userId: "uid" }), group);

  const malformed = createMemberGroupContextAdapter({
    memberContext: { async getMemberReadableGroupContext() { return { ...group, deporte: null }; } },
  });
  await assert.rejects(() => malformed.getGroup({ groupId: "group-1", userId: "uid" }), MembershipIncompatibleStateError);
});

function persisted(overrides = {}) {
  return { membershipId: "membership-generated", personId: "person-1", groupId: "group-1", seasonId: "season-1", estado: "activa", fechaIngreso: timestamp, createdAt: timestamp, schemaVersion: 1, ...overrides };
}
function finalized(overrides = {}) {
  return persisted({ estado: "finalizada", fechaEgreso: { toDate: () => new Date("2026-09-01T12:00:00.000Z") }, schemaVersion: 2, ...overrides });
}
function setup(overrides = {}) {
  const calls = [];
  const dependencies = {
    selfAccountReader: { async getByUserId(userId) { calls.push("account"); return { userId }; } },
    selfPersonContext: { async getForUser() { calls.push("person"); return { personId: "person-1" }; } },
    ownedGroupContext: { async getForOwner() { calls.push("group"); return { id: "group-1", estado: "activo", ownerUserId: "uid" }; } },
    openSeasonContext: { async getForOwner() { calls.push("season"); return { id: "season-1", groupId: "group-1", estado: "abierta" }; } },
    membershipRepository: { newId() { calls.push("newId"); return "membership-generated"; }, async getById() { calls.push("recover"); return persisted(); } },
    activeMembershipGuard: { async confirmActiveMembership(input) { calls.push("guard"); return { outcome: "CREATED_ACTIVE", membershipId: input.membership.membershipId }; } },
    selfExitStore: { async confirm(args) { calls.push(["self-exit", args]); return { membershipId: "membership-generated", groupId: "group-1", seasonId: "season-1", activationOrdinal: 1, endedAt: timestamp, actorWasOwner: false }; } },
    administrativeFinalizationStore: {
      async prepare(args) { calls.push(["administrative-prepare", args]); return { firstName: "Target", lastName: "Person", activationRef: "a".repeat(64) }; },
      async confirm(args) { calls.push(["administrative-finalize", args]); return { membershipId: args.membershipId, finalizedAt: timestamp }; },
    },
    myMembershipReader: { async getActiveForOwner() { calls.push("reader"); return null; } },
    myCurrentGroupMembershipsReader: {
      async listPage() { calls.push("list-page"); return { candidates: [], hasLookahead: false, cursorAnchor: null }; },
      async requireIntegrity() { calls.push("integrity"); },
      async getCurrentForGroup() { calls.push("current-for-group"); return persisted(); },
    },
    memberGroupContext: {
      async getGroup({ groupId }) { calls.push("member-group"); return { id: groupId, nombre: "Grupo", deporte: "voleibol", estado: "activo", viewerIsOwner: false }; },
      async getOpenSeason({ groupId }) { calls.push("member-season"); return { id: "season-1", groupId, nombre: "Temporada 2026", estado: "abierta" }; },
    },
    ...overrides,
  };
  return { service: createMembershipService(dependencies), calls };
}

const input = { groupId: "group-1", idempotencyKey: "e2-03-valid-key-0001" };

test("creación valida dependencias en orden y devuelve exclusivamente el DTO confirmado", async () => {
  const { service, calls } = setup();
  const result = await service.createMyMembershipForOwnedGroup({ userId: "uid" }, input);
  assert.deepEqual(calls, ["account", "person", "group", "season", "newId", "guard", "recover"]);
  assert.equal(result.outcome, "CREATED_ACTIVE");
  assert.deepEqual(Object.keys(result.membership).sort(), ["estado", "fechaIngreso", "groupId", "id", "personId", "seasonId"]);
  assert.equal(result.membership.fechaIngreso, "2026-08-27T12:00:00.000Z");
});

test("retry idempotente devuelve la misma Membresía provista por el guard", async () => {
  const existing = persisted({ membershipId: "same-id" });
  const { service } = setup({ activeMembershipGuard: { async confirmActiveMembership() { return { outcome: "EXISTING_IDEMPOTENT", membershipId: "same-id", membership: existing }; } } });
  const result = await service.createMyMembershipForOwnedGroup({ userId: "uid" }, input);
  assert.equal(result.outcome, "EXISTING_IDEMPOTENT");
  assert.equal(result.membership.id, "same-id");
});

test("errores desconocidos, incluido code 3 sin estado confirmado, permanecen INTERNAL_ERROR sanitizado", async () => {
  for (const code of [13, 3]) {
    const unknown = Object.assign(new Error("detalle interno local"), { code });
    const { service } = setup({
      activeMembershipGuard: { async confirmActiveMembership() { throw unknown; } },
    });
    await assert.rejects(
      () => service.createMyMembershipForOwnedGroup({ userId: "uid" }, input),
      (error) => error instanceof MembershipInternalError
        && error.reason === "INTERNAL_ERROR"
        && error.message === "Membership operation failed"
        && error.cause === unknown
    );
  }
});

test("autenticación, cuenta y Persona requerida fallan antes de reservar ID", async () => {
  await assert.rejects(() => setup().service.createMyMembershipForOwnedGroup(null, input), MembershipUnauthenticatedError);
  const missingAccount = setup({ selfAccountReader: { async getByUserId() { return null; } } });
  await assert.rejects(() => missingAccount.service.createMyMembershipForOwnedGroup({ userId: "uid" }, input), MembershipAccountRequiredError);
  const missingPerson = setup({ selfPersonContext: { async getForUser() { return null; } } });
  await assert.rejects(() => missingPerson.service.createMyMembershipForOwnedGroup({ userId: "uid" }, input), MembershipPersonRequiredError);
  assert.equal(missingPerson.calls.includes("newId"), false);
});

test("Persona incompatible y no Owner se conservan sin usar roles globales", async () => {
  await assert.rejects(() => setup({ selfPersonContext: { async getForUser() { throw new MembershipPersonIncompatibleError(); } } }).service.createMyMembershipForOwnedGroup({ userId: "uid" }, input), MembershipPersonIncompatibleError);
  await assert.rejects(() => setup({ ownedGroupContext: { async getForOwner() { throw new MembershipNotAuthorizedError(); } } }).service.createMyMembershipForOwnedGroup({ userId: "global-admin", roles: "admin" }, input), MembershipNotAuthorizedError);
});

test("Temporada abierta es obligatoria y se correlaciona", async () => {
  await assert.rejects(() => setup({ openSeasonContext: { async getForOwner() { return null; } } }).service.createMyMembershipForOwnedGroup({ userId: "uid" }, input), MembershipOpenSeasonRequiredError);
});

test("E2-10 autoriza por Cuenta y Persona propias y devuelve EXIT_CONFIRMED mínimo", async () => {
  const { service, calls } = setup();
  const result = await service.leaveMyGroupMembership({ userId: "uid", roles: ["ignored"] }, input);
  assert.deepEqual(result, {
    outcome: "EXIT_CONFIRMED",
    exit: {
      membershipId: "membership-generated",
      groupId: "group-1",
      seasonId: "season-1",
      activationOrdinal: 1,
      endedAt: "2026-08-27T12:00:00.000Z",
      actorWasOwner: false,
    },
  });
  assert.deepEqual(calls.slice(0, 2), ["account", "person"]);
  const command = calls.find((call) => Array.isArray(call) && call[0] === "self-exit")[1];
  assert.deepEqual(Object.keys(command).sort(), ["groupId", "idempotencyKeyHash", "intentId", "personId", "requestHash", "userId"]);
  assert.match(command.intentId, /^[a-f0-9]{64}$/);
  assert.equal(JSON.stringify(command).includes(input.idempotencyKey), false);
});

test("E2-10 corta antes del intent sin Cuenta o Persona", async () => {
  const noAccount = setup({ selfAccountReader: { async getByUserId() { return null; } } });
  await assert.rejects(() => noAccount.service.leaveMyGroupMembership({ userId: "uid" }, input), MembershipAccountRequiredError);
  assert.equal(noAccount.calls.some((call) => Array.isArray(call) && call[0] === "self-exit"), false);
  const noPerson = setup({ selfPersonContext: { async getForUser() { return null; } } });
  await assert.rejects(() => noPerson.service.leaveMyGroupMembership({ userId: "uid" }, input), MembershipPersonRequiredError);
  assert.equal(noPerson.calls.some((call) => Array.isArray(call) && call[0] === "self-exit"), false);
});

test("consulta owner/self-scoped devuelve ausencia o Membresía exacta", async () => {
  assert.deepEqual(await setup().service.getMyMembershipForOwnedGroup({ userId: "uid" }, "group-1"), { membership: null });
  const { service } = setup({ myMembershipReader: { async getActiveForOwner() { return persisted(); } } });
  const result = await service.getMyMembershipForOwnedGroup({ userId: "uid" }, "group-1");
  assert.equal(result.membership.id, "membership-generated");
});

test("listado clasifica sólo fallos transitorios reconocidos como dependencia", async () => {
  for (const code of [4, 8, 14, "deadline-exceeded", "resource-exhausted", "unavailable", "grpc14"]) {
    const transient = Object.assign(new Error("transient"), { code });
    const { service } = setup({
      myCurrentGroupMembershipsReader: { async listPage() { throw transient; }, async requireIntegrity() {} },
    });
    await assert.rejects(
      () => service.listMyCurrentGroupMemberships({ userId: "uid" }, { pageSize: 20 }),
      (error) => error instanceof MembershipDependencyUnavailableError && error.cause === transient
    );
  }
});

test("listado convierte errores de programación y códigos desconocidos en INTERNAL_ERROR sin parcial", async () => {
  for (const unexpected of [new TypeError("bug"), new ReferenceError("bug"), new Error("generic"), Object.assign(new Error("unknown"), { code: 13 })]) {
    const { service } = setup({
      myCurrentGroupMembershipsReader: { async listPage() { throw unexpected; }, async requireIntegrity() {} },
    });
    await assert.rejects(
      () => service.listMyCurrentGroupMemberships({ userId: "uid" }, { pageSize: 20 }),
      (error) => error instanceof MembershipInternalError
        && error.reason === "INTERNAL_ERROR"
        && error.message === "Membership operation failed"
        && error.cause === unexpected
    );
  }
});

test("listado reconoce dependencia en cause y corta ciclos de causa", async () => {
  const transient = Object.assign(new Error("outer"), { cause: Object.assign(new Error("inner"), { code: "grpc/8" }) });
  const first = new Error("cycle-a");
  const second = new Error("cycle-b");
  first.cause = second;
  second.cause = first;
  for (const [unexpected, Expected] of [[transient, MembershipDependencyUnavailableError], [first, MembershipInternalError]]) {
    const { service } = setup({
      memberGroupContext: {
        async getGroup() { throw unexpected; },
        async getOpenSeason() { throw new Error("must not run"); },
      },
      myCurrentGroupMembershipsReader: {
        async listPage() { return { candidates: [persisted()], hasLookahead: false, cursorAnchor: null }; },
        async requireIntegrity() {},
      },
    });
    await assert.rejects(
      () => service.listMyCurrentGroupMemberships({ userId: "uid" }, { pageSize: 20 }),
      (error) => error instanceof Expected
    );
  }
});

test("listado propio compone DTO exacto y excluye temporada no coincidente", async () => {
  const candidates = [persisted(), persisted({ membershipId: "membership-2", groupId: "group-2", seasonId: "season-old" })];
  const { service, calls } = setup({
    myCurrentGroupMembershipsReader: {
      async listPage(input) { calls.push(["list-page", input]); return { candidates, hasLookahead: false, cursorAnchor: null }; },
      async requireIntegrity({ candidate }) { calls.push(["integrity", candidate.membershipId]); },
    },
    memberGroupContext: {
      async getGroup({ groupId }) { return { id: groupId, nombre: `Grupo ${groupId}`, deporte: "voleibol", estado: "activo", viewerIsOwner: groupId === "group-1" }; },
      async getOpenSeason({ groupId }) { return { id: groupId === "group-1" ? "season-1" : "season-new", groupId, estado: "abierta" }; },
    },
  });
  const result = await service.listMyCurrentGroupMemberships({ userId: "uid", roles: "admin" }, { pageSize: 20 });
  assert.equal(result.items.length, 1);
  assert.deepEqual(Object.keys(result).sort(), ["items", "nextCursor"]);
  assert.deepEqual(Object.keys(result.items[0]).sort(), ["group", "membership"]);
  assert.deepEqual(Object.keys(result.items[0].membership).sort(), ["estado", "fechaIngreso", "id", "seasonId"]);
  assert.deepEqual(Object.keys(result.items[0].group).sort(), ["deporte", "estado", "id", "nombre", "viewerIsOwner"]);
  assert.equal(result.items[0].group.viewerIsOwner, true);
  assert.equal(JSON.stringify(result).includes("personId"), false);
  assert.equal(result.nextCursor, null);
  assert.equal(calls.filter((call) => Array.isArray(call) && call[0] === "integrity").length, 2);
});

test("C4A conserva lectura 1..N fuera del adaptador demo sin consultar servicios remotos", async () => {
  let readerInput;
  const { service } = setup({
    identitySubjectAuthorization: {
      async listAssignedPersons() {
        return { status: "READY", coverage: "COMPLETE", identityRevision: 4,
          items: [{ personId: "person-1", state: "ACTIVE" }, { personId: "person-2", state: "ACTIVE" }] };
      },
    },
    myCurrentGroupMembershipsReader: {
      async listPage(input) { readerInput = input; return { candidates: [], hasLookahead: false, cursorAnchor: null }; },
      async requireIntegrity() { throw new Error("no candidates expected"); },
    },
  });
  const result = await service.listMyCurrentGroupMemberships({ userId: "uid" }, { pageSize: 20 });
  assert.deepEqual(readerInput.personIds, ["person-1", "person-2"]);
  assert.deepEqual(result, { items: [], nextCursor: null });
});

test("PERSON_REQUIRED ocurre antes del reader de Membresías", async () => {
  const { service, calls } = setup({ selfPersonContext: { async getForUser() { calls.push("person"); return null; } } });
  await assert.rejects(() => service.listMyCurrentGroupMemberships({ userId: "uid" }, { pageSize: 20 }), MembershipPersonRequiredError);
  assert.equal(calls.includes("list-page"), false);
});

test("IUX-03 lector contextual deriva identidad y devuelve sólo Grupo, Temporada y vínculo propios", async () => {
  const { service, calls } = setup();
  const result = await service.getMyCurrentGroupMembershipContext({ userId: "uid", roles: ["ignored"] }, { groupId: "group-1" });
  assert.deepEqual(calls, ["account", "person", "current-for-group", "member-group", "member-season"]);
  assert.deepEqual(result, {
    group: { id: "group-1", nombre: "Grupo", deporte: "voleibol", estado: "activo", viewerIsOwner: false },
    season: { id: "season-1", nombre: "Temporada 2026", estado: "abierta" },
    membership: { id: "membership-generated", estado: "activa", fechaIngreso: "2026-08-27T12:00:00.000Z" },
  });
  assert.equal(JSON.stringify(result).includes("personId"), false);
  assert.equal(JSON.stringify(result).includes("ownerUserId"), false);
});

test("IUX-03 lector contextual distingue ausencia de vínculo y Temporada incompatible", async () => {
  const absent = setup({ myCurrentGroupMembershipsReader: { async getCurrentForGroup() { return null; } } });
  await assert.rejects(
    () => absent.service.getMyCurrentGroupMembershipContext({ userId: "uid" }, { groupId: "group-1" }),
    MembershipCurrentNotAccessibleError
  );
  const closed = setup({ memberGroupContext: {
    async getGroup() { return { id: "group-1", nombre: "Grupo", deporte: "voleibol", estado: "activo", viewerIsOwner: false }; },
    async getOpenSeason() { return null; },
  } });
  await assert.rejects(
    () => closed.service.getMyCurrentGroupMembershipContext({ userId: "uid" }, { groupId: "group-1" }),
    MembershipCurrentNotAccessibleError
  );
});

test("página filtrada conserva cursor desde el último crudo procesado", async () => {
  const anchor = { seconds: 1788177600, nanoseconds: 0, lastMembershipId: "membership-raw" };
  const { service } = setup({
    myCurrentGroupMembershipsReader: {
      async listPage() { return { candidates: [persisted()], hasLookahead: true, cursorAnchor: anchor }; },
      async requireIntegrity() {},
    },
    memberGroupContext: {
      async getGroup() { return { id: "group-1", nombre: "Grupo", deporte: "voleibol", estado: "activo", viewerIsOwner: false }; },
      async getOpenSeason() { return null; },
    },
  });
  const result = await service.listMyCurrentGroupMemberships({ userId: "uid" }, { pageSize: 1 });
  assert.deepEqual(result.items, []);
  assert.equal(typeof result.nextCursor, "string");
});

test("corrupción o dependencia corta la página sin lista parcial", async () => {
  const incompatible = new (require("../../src/memberships/application/membershipErrors").MembershipIncompatibleStateError)();
  const { service } = setup({
    myCurrentGroupMembershipsReader: {
      async listPage() { return { candidates: [persisted(), persisted({ membershipId: "membership-2" })], hasLookahead: false, cursorAnchor: null }; },
      async requireIntegrity({ candidate }) { if (candidate.membershipId === "membership-2") throw incompatible; },
    },
  });
  await assert.rejects(() => service.listMyCurrentGroupMemberships({ userId: "uid" }, { pageSize: 20 }), (error) => error === incompatible);
});

test("E2-05 finaliza con DTO mínimo y recupera lifecycle-only sin exigir apertura", async () => {
  const ended = finalized();
  let lifecycleReads = 0;
  const finalizedSetup = setup({
    lifecycleGuard: {
      async finalizeForOwner() { return { outcome: "FINALIZED", membership: ended }; },
      async getForOwner() {
        lifecycleReads += 1;
        return lifecycleReads === 1
          ? { kind: "active-only", membership: persisted(), activeGuard: {} }
          : { kind: "lifecycle-only", membership: ended };
      },
    },
  });
  const result = await finalizedSetup.service.finalizeMyMembershipForOwnedGroup({ userId: "uid" }, { groupId: "group-1" });
  assert.equal(result.outcome, "FINALIZED");
  assert.deepEqual(Object.keys(result.membership).sort(), ["estado", "fechaEgreso", "fechaIngreso", "groupId", "id", "seasonId"]);
  const queried = await finalizedSetup.service.getMyMembershipForOwnedGroup({ userId: "uid" }, "group-1");
  assert.equal(queried.membership.estado, "finalizada");

  const closed = setup({
    memberGroupContext: { async getOpenSeason() { assert.fail("lifecycle-only must not query the open Season"); } },
    lifecycleGuard: { async getForOwner() { return { kind: "lifecycle-only", membership: ended }; } },
  });
  assert.equal((await closed.service.finalizeMyMembershipForOwnedGroup({ userId: "uid" }, { groupId: "group-1" })).outcome, "ALREADY_FINALIZED");
});

test("E2-05 ausencia legítima de apertura se entrega a la máquina y bloquea sólo una activa", async () => {
  const { service } = setup({
    memberGroupContext: { async getOpenSeason() { return null; } },
    lifecycleGuard: {
      async getForOwner() { return { kind: "active-only", membership: persisted(), activeGuard: {} }; },
      async finalizeForOwner(input) {
        assert.equal(input.openSeasonId, null);
        throw new MembershipOpenSeasonRequiredError();
      },
    },
  });
  await assert.rejects(
    () => service.finalizeMyMembershipForOwnedGroup({ userId: "uid" }, { groupId: "group-1" }),
    MembershipOpenSeasonRequiredError
  );
});

test("E2-05 corrupción del contexto temporal conserva reason incompatible", async () => {
  const incompatible = new (require("../../src/memberships/application/membershipErrors").MembershipIncompatibleStateError)();
  const { service } = setup({
    memberGroupContext: { async getOpenSeason() { throw incompatible; } },
    lifecycleGuard: { async getForOwner() { return { kind: "active-only", membership: persisted(), activeGuard: {} }; } },
  });
  await assert.rejects(
    () => service.finalizeMyMembershipForOwnedGroup({ userId: "uid" }, { groupId: "group-1" }),
    (error) => error === incompatible
  );
});

test("E2-12 finalizacion administrativa no exige Persona propia en Aplicacion", async () => {
  const { service, calls } = setup({ selfPersonContext: { async getForUser() { calls.push("person"); return null; } } });
  const prepared = await service.prepareActiveGroupMemberFinalizationForOwnedGroup(
    { userId: "uid" },
    { groupId: "group-1", membershipId: "membership-target" }
  );
  assert.equal(prepared.activationRef, "a".repeat(64));
  assert.equal(calls.includes("person"), false);
  assert.deepEqual(calls.find((call) => Array.isArray(call) && call[0] === "administrative-prepare")[1], {
    actorUserId: "uid", groupId: "group-1", membershipId: "membership-target",
  });
});
