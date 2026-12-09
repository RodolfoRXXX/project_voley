"use strict";

const assert = require("node:assert/strict");
const test = require("node:test");
const { createSelfPersonBootstrapService } = require("../../src/application/selfPersonBootstrapService");
const {
  AuthenticationRequiredError,
  InvalidPersonDataError,
  PersonPersistenceError,
  AccountNotInitializedError,
  AccountEmailRequiredError,
} = require("../../src/application/selfPersonBootstrapErrors");

function dependencies(overrides = {}) {
  return {
    unitOfWork: {
      newPersonId: () => "opaque-id",
      ensureInitialLink: async ({ person }) => ({ outcome: "created", person }),
      ...overrides.unitOfWork,
    },
    selfPersonReader: {
      getByUserId: async () => null,
      ...overrides.selfPersonReader,
    },
    accountEmailReader: {
      getPrimaryEmail: async () => "ana@example.invalid",
      getRequiredPrimaryEmail: async () => "ana@example.invalid",
      ...overrides.accountEmailReader,
    },
  };
}

const validInput = { firstName: " Ana ", lastName: " Díaz " };

test("coordinador crea y devuelve sólo el contrato público", async () => {
  const service = createSelfPersonBootstrapService(dependencies());
  assert.deepEqual(await service.ensureMyPerson({ userId: "uid" }, validInput), {
    outcome: "created",
    person: { personId: "opaque-id", firstName: "Ana", lastName: "Díaz", contactEmail: "ana@example.invalid" },
  });
});

test("get admite una cuenta todavía sin vínculo", async () => {
  const service = createSelfPersonBootstrapService(dependencies());
  assert.deepEqual(await service.getMyPerson({ userId: "uid" }), { person: null, accountEmail: "ana@example.invalid" });
});

test("devuelve Persona existente sin consultar ni reemplazar su correo", async () => {
  const persisted = { personId: "persisted-id", nombre: "Original", apellido: "Persistido", emailContacto: "original@example.invalid" };
  let authReads = 0;
  const service = createSelfPersonBootstrapService(dependencies({
    selfPersonReader: { getByUserId: async () => persisted },
    accountEmailReader: { getPrimaryEmail: async () => { authReads += 1; return null; }, getRequiredPrimaryEmail: async () => { authReads += 1; throw new Error("must not read Auth"); } },
  }));
  assert.deepEqual(await service.ensureMyPerson({ userId: "uid" }, validInput), {
    outcome: "existing",
    person: { personId: "persisted-id", firstName: "Original", lastName: "Persistido", contactEmail: "original@example.invalid" },
  });
  assert.equal(authReads, 0);
  assert.deepEqual(await service.getMyPerson({ userId: "uid" }), { person: { personId: "persisted-id", firstName: "Original", lastName: "Persistido", contactEmail: "original@example.invalid" }, accountEmail: null });
  assert.equal(authReads, 0);
});

test("conserva errores funcionales de cuenta sin convertirlos a internal", async () => {
  const service = createSelfPersonBootstrapService(dependencies({
    selfPersonReader: { getByUserId: async () => { throw new AccountNotInitializedError(); } },
  }));
  await assert.rejects(() => service.getMyPerson({ userId: "uid" }), AccountNotInitializedError);
});

test("rechaza identidad y datos inválidos con errores estables", async () => {
  const service = createSelfPersonBootstrapService(dependencies());
  await assert.rejects(() => service.ensureMyPerson(null, validInput), AuthenticationRequiredError);
  await assert.rejects(() => service.ensureMyPerson({ userId: "uid" }, { ...validInput, firstName: "" }), InvalidPersonDataError);
});

test("falla sin efectos si Firebase Auth no tiene correo primario", async () => {
  let writes = 0;
  const service = createSelfPersonBootstrapService(dependencies({
    accountEmailReader: { getRequiredPrimaryEmail: async () => { throw new AccountEmailRequiredError(); } },
    unitOfWork: { ensureInitialLink: async () => { writes += 1; } },
  }));
  await assert.rejects(() => service.ensureMyPerson({ userId: "uid" }, validInput), AccountEmailRequiredError);
  assert.equal(writes, 0);
});

test("encapsula fallos inesperados de persistencia", async () => {
  const failure = new Error("synthetic failure");
  const service = createSelfPersonBootstrapService(dependencies({
    unitOfWork: { ensureInitialLink: async () => { throw failure; } },
  }));
  await assert.rejects(
    () => service.ensureMyPerson({ userId: "uid" }, validInput),
    (error) => error instanceof PersonPersistenceError && error.cause === failure
  );
});
