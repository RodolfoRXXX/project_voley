"use strict";

const crypto = require("node:crypto");
const { createIdentityMergeOperatorAuthorization } = require("../accountIdentities/application/identityMergeOperatorAuthorization");

function option(name) { const prefix = `--${name}=`; const value = process.argv.find((item) => item.startsWith(prefix)); return value ? value.slice(prefix.length) : null; }
function required(name) { const value = option(name); if (!value) throw new Error(`--${name} is required`); return value; }
function binding(value) { return crypto.createHash("sha256").update(JSON.stringify(value)).digest("hex"); }

async function run({ command = process.argv[2], identityRunner = null, candidateRunner = null,
  resourceRunner = null, housekeepingRunner = null } = {}) {
  const commands = new Set(["identities-inspect", "identities-apply", "candidates-inspect", "candidates-apply",
    "resources-inspect", "resources-dry-run", "resources-apply", "observability-inspect",
    "housekeeping-inspect", "housekeeping-dry-run", "housekeeping-apply"]);
  if (!commands.has(command)) throw new Error("unsupported maintenance command");
  const environmentName = required("environment");
  if (environmentName !== "emulator") throw new Error("REMOTE_OPERATOR_PROVIDER_NOT_CONFIGURED");
  const projectId = required("project"); const operatorId = required("operator"); const sourceSha = required("source-sha");
  const manifestPath = required("manifest");
  if (!/^[a-f0-9]{7,40}$/i.test(sourceSha)) throw new Error("--source-sha must be a Git SHA");
  const pageSize = option("page-size") ? Number(option("page-size")) : 100;
  const maxPages = option("max-pages") ? Number(option("max-pages")) : 1;
  if (!Number.isSafeInteger(maxPages) || maxPages < 1) throw new Error("--max-pages must be positive");
  const authorize = createIdentityMergeOperatorAuthorization();
  await authorize({ operatorId, projectId, action: command.endsWith("-apply") ? "MATERIALIZE" : "INSPECT" });
  const mode = command.endsWith("-apply") ? "apply" : "inspect";
  const accountId = command.startsWith("resources-") ? required("account") : null;
  const resourceType = command.startsWith("resources-") ? required("resource-type") : null;
  const commandBinding = binding({ command, environmentName, projectId, operatorId, sourceSha, accountId, resourceType, pageSize });
  const manifestMetadata = { binding: commandBinding,
    command, environment: environmentName, projectId, sourceSha };
  if (command.startsWith("housekeeping-") || command === "observability-inspect") {
    const execute = housekeepingRunner || require("./manageIdentityHousekeeping").runIdentityHousekeeping;
    return execute({ command, projectId, operatorId, sourceSha, manifestPath,
      pageSize: Math.min(pageSize, 20), maxPages, binding: commandBinding, authorize });
  }
  if (command.startsWith("resources-")) {
    const execute = resourceRunner || require("./reprojectIdentityResources").runResourceReprojection;
    return execute({ command, projectId, operatorId, sourceSha, manifestPath, accountId, resourceType,
      pageSize: Math.min(pageSize, 20), maxPages, binding: commandBinding, authorize });
  }
  if (command.startsWith("identities-")) {
    const execute = identityRunner || require("./inspectAccountIdentityMaterialization").reconcile;
    return execute({ mode, pageSize, maxPages, manifestPath, manifestMetadata });
  }
  const execute = candidateRunner || require("./backfillAdministrativePersonLinkCandidates").runBackfill;
  return execute({ mode, pageSize, maxPages, manifestPath, manifestMetadata });
}

if (require.main === module) run().then(() => process.exit(0)).catch((error) => {
  console.error(JSON.stringify({ error: error?.message || "INTERNAL" })); process.exit(1);
});

module.exports = { binding, run };
