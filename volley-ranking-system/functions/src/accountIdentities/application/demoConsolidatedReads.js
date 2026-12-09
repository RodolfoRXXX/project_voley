"use strict";

function enabled(env = process.env) {
  const emulator = Boolean(env.FIRESTORE_EMULATOR_HOST || env.FUNCTIONS_EMULATOR);
  const dedicatedDemo = [env.GCLOUD_PROJECT, env.GOOGLE_CLOUD_PROJECT]
    .some((projectId) => ["demo-sportexa-iux11c3-clean", "demo-sportexa-iux11c3-review"].includes(projectId));
  return emulator && (dedicatedDemo || env.ENABLE_IUX11C_DEMO_CONSOLIDATED_READS === "true");
}

async function assignedPersonIds({ identityAuthorization, unitOfWork = null, accountId }) {
  if (!enabled()) return null;
  const items = []; let cursor = null; let revision = null;
  do {
    const page = await identityAuthorization.listAssignedPersons({ unitOfWork, accountId, pageSize: 20, cursor });
    if (!["MIRRORED_SINGLE", "READY", "MERGING", "LEGACY_SINGLE"].includes(page.status)
      || page.coverage === "UNKNOWN" || (revision !== null && page.identityRevision !== revision)) {
      throw new Error("Consolidated identity coverage is not authoritative");
    }
    revision = page.identityRevision; items.push(...page.items.filter((item) => item.state === "ACTIVE").map((item) => item.personId));
    cursor = page.nextCursor || null;
  } while (cursor);
  const unique = [...new Set(items)];
  if (!unique.length || unique.length > 30) throw new Error("Consolidated identity cardinality is unsupported");
  return Object.freeze(unique);
}

module.exports = { assignedPersonIds, enabled };
