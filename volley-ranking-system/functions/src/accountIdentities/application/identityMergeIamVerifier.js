"use strict";

function createIdentityMergeIamVerifier({ credentialProvider, permissionTester } = {}) {
  if (typeof credentialProvider?.currentPrincipal !== "function") throw new Error("IAM_CREDENTIAL_PROVIDER_NOT_CONFIGURED");
  if (typeof permissionTester?.hasPermission !== "function") throw new Error("IAM_PERMISSION_TESTER_NOT_CONFIGURED");
  return async function verify({ projectId, action, permission }) {
    const credential = await credentialProvider.currentPrincipal({ projectId });
    const principal = String(credential?.principal || "").trim();
    if (!principal || credential?.projectId !== projectId || credential?.credentialType !== "IMPERSONATED_SERVICE_ACCOUNT") {
      return Object.freeze({ verified: false, projectId, principal: "", permissions: [] });
    }
    const allowed = await permissionTester.hasPermission({ projectId, action, permission, credential });
    return Object.freeze({ verified: allowed === true, projectId, principal, permissions: allowed === true ? [permission] : [] });
  };
}

module.exports = { createIdentityMergeIamVerifier };
