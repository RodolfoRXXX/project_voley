"use strict";

const SINGULAR = new Set(["LEGACY_SINGLE", "MIRRORED_SINGLE"]);
const CONSOLIDATED = new Set(["READY", "MERGING"]);

class EffectiveIdentityIncompatibleError extends Error {
  constructor(message = "Consolidated identity is incompatible") {
    super(message); this.name = "EffectiveIdentityIncompatibleError";
  }
}

function classify(status) {
  if (SINGULAR.has(status)) return "LEGACY_SINGLE";
  if (CONSOLIDATED.has(status)) return "CONSOLIDATED_REQUIRED";
  throw new EffectiveIdentityIncompatibleError();
}

async function assignedPersonIds({ identityAuthorization, unitOfWork = null, accountId }) {
  if (!identityAuthorization) return null;
  const items = []; let cursor = null; let revision = null; let access = null;
  do {
    const page = await identityAuthorization.listAssignedPersons({ unitOfWork, accountId, pageSize: 20, cursor });
    const currentAccess = classify(page.status);
    if (access !== null && access !== currentAccess) throw new EffectiveIdentityIncompatibleError();
    access = currentAccess;
    if (page.coverage === "UNKNOWN" || (revision !== null && page.identityRevision !== revision)) {
      throw new EffectiveIdentityIncompatibleError("Consolidated identity coverage is not authoritative");
    }
    if ((page.coverage === "COMPLETE") !== !page.nextCursor) {
      throw new EffectiveIdentityIncompatibleError("Consolidated identity pagination is inconsistent");
    }
    revision = page.identityRevision;
    items.push(...page.items.filter((item) => item.state === "ACTIVE"
      || (page.status === "MERGING" && item.state === "PENDING_MERGE")).map((item) => item.personId));
    cursor = page.nextCursor || null;
  } while (cursor);
  if (access === "LEGACY_SINGLE") return null;
  const unique = [...new Set(items)];
  if (!unique.length || unique.length > 30) throw new EffectiveIdentityIncompatibleError("Consolidated identity cardinality is unsupported");
  return Object.freeze(unique);
}

async function assertEffectivePerson({ identityAuthorization, unitOfWork = null, accountId, personId }) {
  const result = await identityAuthorization.assertPersonInIdentity({ unitOfWork, accountId, personId });
  const access = classify(result.status);
  return Object.freeze({ access, allowed: access === "CONSOLIDATED_REQUIRED" ? result.allowed : null,
    status: result.status, reads: result.reads || 0 });
}

async function resolveEffectiveAccount({ identityAuthorization, unitOfWork = null, personId }) {
  const result = await identityAuthorization.resolveAccountForPerson({ unitOfWork, personId });
  classify(result.status);
  return result;
}

module.exports = {
  EffectiveIdentityIncompatibleError,
  assignedPersonIds,
  assertEffectivePerson,
  classify,
  resolveEffectiveAccount,
};
