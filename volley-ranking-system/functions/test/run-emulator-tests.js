"use strict";

const fs = require("fs");
const os = require("os");
const path = require("path");
const {
  SYNTHETIC_SECRETS,
  assertSafeFirebaseTestEnvironment,
} = require("./guards/firebaseTestGuard");
const { SYNTHETIC_DATA } = require("./fixtures/syntheticData");
const {
  assertBatchPlan,
  copyFunctionsSource,
  exitCodeForSpawnResult,
  linkNodeModules,
  partitionTestPaths,
  removeTemporaryDirectory,
  runSequentialBatches,
  spawnFirebaseCli,
} = require("./helpers/runnerTools");

const systemRoot = path.resolve(__dirname, "../..");
const blockedProxy = "http://127.0.0.1:9";
const functionsSource = path.join(systemRoot, "functions");
const webPush = require(path.join(functionsSource, "node_modules", "web-push"));
const ephemeralVapidKeys = webPush.generateVAPIDKeys();
const testProjectId = process.env.IUX_11C4D_FOCAL === "1"
  ? "demo-sportexa-iux11c4d"
  : process.env.IUX_11C4C_FOCAL === "1"
  ? "demo-sportexa-iux11c4c"
  : process.env.IUX_11C4B_FOCAL === "1"
  ? "demo-sportexa-iux11c4b"
  : process.env.IUX_11C4A_FOCAL === "1"
  ? "demo-sportexa-iux11c4a"
  : process.env.IUX_11C3_FOCAL === "1"
    ? "demo-sportexa-iux11c3"
    : SYNTHETIC_DATA.projectId;

const inheritedNames = [
  "HOME",
  "JAVA_HOME",
  "LANG",
  "LC_ALL",
  "PATH",
  "SystemRoot",
  "TEMP",
  "TMP",
  "TMPDIR",
];
const environment = {};
const diagnosticOutput = process.env.E2_15_DIAGNOSTIC === "1";
for (const name of inheritedNames) {
  if (process.env[name]) environment[name] = process.env[name];
}

Object.assign(environment, {
  CI: "1",
  FIREBASE_CLI_DISABLE_UPDATE_CHECK: "true",
  FUNCTIONS_DISCOVERY_TIMEOUT: "30",
  TEST_FIREBASE_PROJECT_ID: testProjectId,
  TEST_SECRET_SOURCE: "synthetic-inline",
  ...(["1"].includes(process.env.IUX_04_COVERAGE_FOCAL) || process.env.IUX_10_FOCAL === "1" ? { ENABLE_DASHBOARD_TASK_PROJECTION: "true" } : {}),
  ...(process.env.IUX_04_COVERAGE_FOCAL === "1" ? { IUX_04_COVERAGE_FOCAL: "1" } : {}),
  FUNCTIONS_EMULATOR_HOST: "127.0.0.1:15001",
  HTTP_PROXY: blockedProxy,
  HTTPS_PROXY: blockedProxy,
  ALL_PROXY: blockedProxy,
  NO_PROXY: "127.0.0.1,localhost,0.0.0.0,::1",
  http_proxy: blockedProxy,
  https_proxy: blockedProxy,
  all_proxy: blockedProxy,
  no_proxy: "127.0.0.1,localhost,0.0.0.0,::1",
  npm_config_update_notifier: "false",
  ...SYNTHETIC_SECRETS,
  DASHBOARD_TASK_CURSOR_SECRET: "dashboard-task-synthetic-cursor-secret-0001",
  IUX10_CURSOR_SECRET: "iux10-synthetic-cursor-secret-00000000001",
  ENABLE_IUX11B_LINKING: "true",
  IUX11B_EMAIL_HMAC_SECRET: "iux11b-synthetic-email-hmac-secret-000001",
  IUX11B_CURSOR_SECRET: "iux11b-synthetic-cursor-secret-00000001",
  IUX11C_CURSOR_SECRET: "iux11c-synthetic-cursor-secret-00000001",
  IUX11_C4B_EMULATOR_OPERATOR_IDS: "operator-a,operator-b",
  PUSH_VAPID_PUBLIC_KEY: ephemeralVapidKeys.publicKey,
  PUSH_VAPID_PRIVATE_KEY: ephemeralVapidKeys.privateKey,
});

assertSafeFirebaseTestEnvironment(environment, { requireEmulators: false });

const emulatorTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "emulatorSmoke.test.js"
);
const dashboardTaskProjectionIux02aTestPath = path.join(
  systemRoot, "functions", "test", "emulator", "dashboardTaskProjectionIux02a.test.js"
);
const dashboardTaskQueryIux02bTestPath = path.join(
  systemRoot, "functions", "test", "emulator", "dashboardTaskQueryIux02b.test.js"
);
const autopromotionTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "autopromotionSecurity.test.js"
);
const minimumReadPolicyTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "minimumReadPolicy.test.js"
);
const priorityAssetCharacterizationTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "priorityAssetCharacterization.test.js"
);
const accountTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "accountE1.test.js"
);
const personTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "personE1.test.js"
);
const groupTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupE2.test.js"
);
const seasonTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "seasonE2.test.js"
);
const seasonClosureTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "seasonClosureE2.test.js"
);
const seasonHistoryTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "seasonHistoryE2.test.js"
);
const seasonUpdateTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "seasonUpdateE2.test.js"
);
const groupNameUpdateTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupNameUpdateE2.test.js"
);
const groupArchiveTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupArchiveE2.test.js"
);
const groupDeletionTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupDeletionE2.test.js"
);
const membershipTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "membershipE2.test.js"
);
const membershipListTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "membershipListE2.test.js"
);
const groupJoinRequestTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupJoinRequestE2.test.js"
);
const groupDiscoveryIux06aTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupDiscoveryIux06a.test.js"
);
const misGruposIux06bTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "iux06bMisGrupos.test.js"
);
const activeRosterCounterIux06c2TestPath = path.join(
  systemRoot, "functions", "test", "emulator", "activeRosterCounterIux06c2.test.js"
);
const activeRosterSearchIux06c2TestPath = path.join(
  systemRoot, "functions", "test", "emulator", "activeRosterSearchIux06c2.test.js"
);
const groupJoinRequestDecisionTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupJoinRequestDecisionE2.test.js"
);
const groupJoinRequestDecisionGapsTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupJoinRequestDecisionGapsE2.test.js"
);
const membershipReactivationTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "membershipReactivationE2.test.js"
);
const membershipSelfExitTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "membershipSelfExitE2.test.js"
);
const membershipOwnerRosterTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "membershipOwnerRosterE2.test.js"
);
const membershipAdministrativeFinalizationTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "membershipAdministrativeFinalizationE2.test.js"
);
const membershipRenewalTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "membershipRenewalE2.test.js"
);
const membershipCargoTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "membershipCargoE2.test.js"
);
const ownGroupMembershipHistoryTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "ownGroupMembershipHistoryE2.test.js"
);
const groupInvitationIux10TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupInvitationIux10.test.js"
);
const administrativePersonIux11aTestPath = path.join(systemRoot, "functions", "test", "emulator", "administrativePersonIux11a.test.js");
const administrativePersonLinkIux11bTestPath = path.join(systemRoot, "functions", "test", "emulator", "administrativePersonLinkIux11b.test.js");
const accountIdentityIux11c0TestPath = path.join(systemRoot, "functions", "test", "emulator", "accountIdentityIux11c0.test.js");
const identitySubjectAuthorizationIux11c1TestPath = path.join(systemRoot, "functions", "test", "emulator", "identitySubjectAuthorizationIux11c1.test.js");
const identityMergeIux11c2TestPath = path.join(systemRoot, "functions", "test", "emulator", "identityMergeIux11c2.test.js");
const personMergeIux11c3TestPath = path.join(systemRoot, "functions", "test", "emulator", "personMergeIux11c3.test.js");
const identityMergeOperationsIux11c4bTestPath = path.join(systemRoot, "functions", "test", "emulator", "identityMergeOperationsIux11c4b.test.js");
const identityResourceReprojectionIux11c4cTestPath = path.join(systemRoot, "functions", "test", "emulator", "identityResourceReprojectionIux11c4c.test.js");
const identityMergeHousekeepingIux11c4dTestPath = path.join(systemRoot, "functions", "test", "emulator", "identityMergeHousekeepingIux11c4d.test.js");
const paymentE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "paymentE3.test.js"
);
const paymentE3CallableTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "paymentE3Callable.test.js"
);
const paymentE3SerializationTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "paymentE3Serialization.test.js"
);
const treasuryE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "treasuryE3.test.js"
);
const treasuryE3CallableTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "treasuryE3Callable.test.js"
);
const paymentDeliveryE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "paymentDeliveryE3.test.js"
);
const administrativeReceiptE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "administrativeReceiptE3.test.js"
);
const administrativeReceiptRelationsE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "administrativeReceiptRelationsE3.test.js"
);
const administrativeReceiptPaginationE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "administrativeReceiptPaginationE3.test.js"
);
const administrativeReceiptConcurrencyE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "administrativeReceiptConcurrencyE3.test.js"
);
const groupEconomySummaryE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "groupEconomySummaryE3.test.js"
);
const myObligationsEmptyE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "myObligationsEmptyE3.test.js"
);
const paymentVoidNoticeGateE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "paymentVoidNoticeGateE3.test.js"
);
const paymentVoidE3TestPath = path.join(systemRoot, "functions", "test", "emulator", "paymentVoidE3.test.js");
const paymentPrincipalCorrectionE3TestPath = path.join(systemRoot, "functions", "test", "emulator", "paymentPrincipalCorrectionE3.test.js");
const paymentWaiverE3TestPath = path.join(systemRoot, "functions", "test", "emulator", "paymentWaiverE3.test.js");
const personalEconomyIux05TestPath = path.join(systemRoot, "functions", "test", "emulator", "personalEconomyIux05.test.js");
const legacyJoinRetirementTestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "legacyJoinRetirementE2.test.js"
);
const socialMatchEconomyRetirementE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "socialMatchEconomyRetirementE3.test.js"
);
const tournamentEconomyRetirementE3TestPath = path.join(
  systemRoot,
  "functions",
  "test",
  "emulator",
  "tournamentEconomyRetirementE3.test.js"
);
const command = process.env.IUX_11C4D_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${identityMergeHousekeepingIux11c4dTestPath}"`
  : process.env.IUX_11C4C_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${identityResourceReprojectionIux11c4cTestPath}"`
  : process.env.IUX_11C4B_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${identityMergeOperationsIux11c4bTestPath}"`
  : process.env.IUX_11C4A_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${personMergeIux11c3TestPath}"`
  : process.env.IUX_11C3_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${personMergeIux11c3TestPath}"`
  : process.env.IUX_11C2_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${identityMergeIux11c2TestPath}"`
  : process.env.IUX_11C1_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${identitySubjectAuthorizationIux11c1TestPath}"`
  : process.env.IUX_11C0_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${accountIdentityIux11c0TestPath}"`
  : process.env.IUX_11B_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${administrativePersonLinkIux11bTestPath}"`
  : process.env.IUX_11A_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${administrativePersonIux11aTestPath}"`
  : process.env.IUX_10_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupInvitationIux10TestPath}"`
  : process.env.IUX_09_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${accountTestPath}" "${personTestPath}" "${myObligationsEmptyE3TestPath}"`
  : process.env.IUX_06C2_P02_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${activeRosterSearchIux06c2TestPath}"`
  : process.env.IUX_06C2_P01_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${activeRosterCounterIux06c2TestPath}"`
  : process.env.IUX_06B_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${misGruposIux06bTestPath}"`
  : process.env.IUX_06A_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupDiscoveryIux06aTestPath}"`
  : process.env.IUX_05_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${personalEconomyIux05TestPath}"`
  : process.env.IUX_04_COVERAGE_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupTestPath}"`
  : process.env.IUX_02B_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${dashboardTaskQueryIux02bTestPath}"`
  : process.env.IUX_02A_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${dashboardTaskProjectionIux02aTestPath}"`
  : process.env.E3_09_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${socialMatchEconomyRetirementE3TestPath}"`
  : process.env.E3_10_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${tournamentEconomyRetirementE3TestPath}" "${priorityAssetCharacterizationTestPath}"`
  : process.env.E3_07_WRITER_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${paymentWaiverE3TestPath}"`
  : process.env.E3_02_TREASURY_STORE_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${treasuryE3TestPath}"`
  : process.env.E3_07_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${paymentWaiverE3TestPath}" "${paymentPrincipalCorrectionE3TestPath}" "${paymentVoidE3TestPath}" "${paymentDeliveryE3TestPath}" "${administrativeReceiptE3TestPath}" "${treasuryE3TestPath}" "${paymentE3TestPath}"`
  : process.env.E3_06_WRITER_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${paymentPrincipalCorrectionE3TestPath}"`
  : process.env.E3_06_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${paymentPrincipalCorrectionE3TestPath}" "${paymentVoidE3TestPath}" "${paymentDeliveryE3TestPath}" "${administrativeReceiptE3TestPath}" "${treasuryE3TestPath}" "${paymentE3TestPath}"`
  : process.env.E3_05_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${paymentVoidNoticeGateE3TestPath}" "${paymentVoidE3TestPath}"`
  : process.env.E3_05_NOTICE_GATE_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${paymentVoidNoticeGateE3TestPath}"`
  : process.env.E3_04_MY_OBLIGATIONS_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${myObligationsEmptyE3TestPath}"`
  : process.env.E3_04_SUMMARY_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupEconomySummaryE3TestPath}"`
  : process.env.E3_04_DISTINCT_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${administrativeReceiptRelationsE3TestPath}"`
  : process.env.E3_04_EVIDENCE_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${administrativeReceiptConcurrencyE3TestPath}"`
  : process.env.E3_04_DETAIL_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${treasuryE3CallableTestPath}" "${administrativeReceiptRelationsE3TestPath}"`
  : process.env.E3_04_UI_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${administrativeReceiptRelationsE3TestPath}" "${administrativeReceiptPaginationE3TestPath}"`
  : process.env.E3_04_PAGINATION_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${administrativeReceiptPaginationE3TestPath}"`
  : process.env.E3_04_HISTORY_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${administrativeReceiptE3TestPath}"`
  : process.env.E3_04_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${administrativeReceiptE3TestPath}" "${administrativeReceiptRelationsE3TestPath}" "${administrativeReceiptPaginationE3TestPath}" "${paymentDeliveryE3TestPath}"`
  : process.env.E3_03_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${paymentDeliveryE3TestPath}"`
  : process.env.E3_02_PRESENTATION_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${paymentE3TestPath}"`
  : process.env.E3_02_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${treasuryE3TestPath}" "${treasuryE3CallableTestPath}" "${paymentE3TestPath}"`
  : process.env.E3_01_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${paymentE3TestPath}" "${paymentE3CallableTestPath}" "${paymentE3SerializationTestPath}"`
  : process.env.E2_24_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupDeletionTestPath}"`
  : process.env.E2_24_RECOVERY_REGRESSIONS === "1"
  ? `node --test --test-concurrency=1 "${groupTestPath}" "${groupNameUpdateTestPath}"`
  : process.env.E2_23_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupArchiveTestPath}"`
  : process.env.E2_22A_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${membershipCargoTestPath}"`
  : process.env.E2_20_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupNameUpdateTestPath}"`
  : process.env.E2_19_REGRESSIONS === "1"
  ? `node --test --test-concurrency=1 "${membershipListTestPath}" "${membershipReactivationTestPath}" "${seasonHistoryTestPath}" "${membershipRenewalTestPath}"`
  : process.env.E2_19_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${ownGroupMembershipHistoryTestPath}"`
  : process.env.E2_18_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${membershipRenewalTestPath}"`
  : process.env.E2_17_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${seasonUpdateTestPath}"`
  : process.env.E2_16_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${seasonHistoryTestPath}"`
  : process.env.E2_15_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${seasonClosureTestPath}"`
  : process.env.E2_15_SERIALIZATION_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${membershipTestPath}" "${groupJoinRequestDecisionTestPath}" "${membershipReactivationTestPath}" "${membershipSelfExitTestPath}" "${membershipAdministrativeFinalizationTestPath}"`
  : process.env.E2_13_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${legacyJoinRetirementTestPath}"`
  : process.env.E2_12_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${membershipAdministrativeFinalizationTestPath}"`
  : process.env.E2_07_CLEANUP_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupJoinRequestDecisionTestPath}" && node --test --test-concurrency=1 "${membershipTestPath}" && node --test --test-concurrency=1 "${seasonTestPath}"`
  : process.env.E2_11_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${membershipOwnerRosterTestPath}"`
  : process.env.E2_10_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${membershipSelfExitTestPath}"`
  : process.env.E2_08_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${legacyJoinRetirementTestPath}"`
  : process.env.E2_07_GAPS_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupJoinRequestDecisionGapsTestPath}"`
  : process.env.E2_09_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${membershipReactivationTestPath}"`
  : process.env.E2_07_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupJoinRequestDecisionTestPath}"`
  : process.env.E2_06_FOCAL === "1"
  ? `node --test --test-concurrency=1 "${groupJoinRequestTestPath}"`
  : process.env.E2_02_FOCAL === "1"
    ? `node --test --test-concurrency=1 "${seasonTestPath}"`
    : process.env.E2_05_FOCAL === "1"
      ? `node --test --test-concurrency=1 "${membershipTestPath}"`
      : process.env.E2_04_FOCAL === "1"
        ? `node --test --test-concurrency=1 "${membershipListTestPath}"`
        : null;

const defaultTestPaths = [accountTestPath, personTestPath, groupTestPath, groupNameUpdateTestPath, groupArchiveTestPath, groupDeletionTestPath,
  seasonTestPath, seasonClosureTestPath, seasonHistoryTestPath, seasonUpdateTestPath, membershipTestPath, membershipListTestPath,
  groupJoinRequestTestPath, groupDiscoveryIux06aTestPath, misGruposIux06bTestPath, activeRosterCounterIux06c2TestPath, activeRosterSearchIux06c2TestPath, groupJoinRequestDecisionTestPath, groupJoinRequestDecisionGapsTestPath, membershipReactivationTestPath,
  membershipSelfExitTestPath, membershipOwnerRosterTestPath, membershipAdministrativeFinalizationTestPath, membershipRenewalTestPath,
  membershipCargoTestPath, ownGroupMembershipHistoryTestPath, legacyJoinRetirementTestPath, paymentE3TestPath, paymentE3CallableTestPath,
  paymentE3SerializationTestPath, treasuryE3TestPath, treasuryE3CallableTestPath, paymentDeliveryE3TestPath, administrativeReceiptE3TestPath,
  administrativeReceiptPaginationE3TestPath, administrativeReceiptConcurrencyE3TestPath, paymentWaiverE3TestPath,
  dashboardTaskProjectionIux02aTestPath, dashboardTaskQueryIux02bTestPath, emulatorTestPath, autopromotionTestPath, minimumReadPolicyTestPath,
  priorityAssetCharacterizationTestPath, socialMatchEconomyRetirementE3TestPath, tournamentEconomyRetirementE3TestPath, personalEconomyIux05TestPath,
  administrativePersonLinkIux11bTestPath, accountIdentityIux11c0TestPath, identitySubjectAuthorizationIux11c1TestPath,
  identityMergeIux11c2TestPath, personMergeIux11c3TestPath, identityResourceReprojectionIux11c4cTestPath,
  identityMergeHousekeepingIux11c4dTestPath];
const defaultTestBatches = partitionTestPaths(defaultTestPaths, 6);
assertBatchPlan(defaultTestPaths, defaultTestBatches, 53, 9);
const commands = command
  ? [command]
  : defaultTestBatches.map((paths) => `node --test --test-concurrency=1 ${paths.map((entry) => `"${entry}"`).join(" ")}`);

function emulatorArgs(testCommand) {
  return [
    "emulators:exec",
    "--project",
    testProjectId,
    "--config",
    "firebase.test.json",
    "--only",
    process.env.IUX_05_FOCAL === "1" ? "firestore" : process.env.IUX_02A_FOCAL === "1" || process.env.IUX_02B_FOCAL === "1" ? "auth,firestore" : "auth,firestore,functions",
    testCommand,
  ];
}

let result;
let isolatedConfigHome;
let isolatedWorkspace;
try {
  isolatedConfigHome = fs.mkdtempSync(
    path.join(os.tmpdir(), "sportexa-e0-02-firebase-config-")
  );
  isolatedWorkspace = fs.mkdtempSync(
    path.join(os.tmpdir(), "sportexa-e0-02-emulators-")
  );

  for (const name of [
    "firebase.test.json",
    "firestore.rules",
    "firestore.indexes.json",
  ]) {
    fs.copyFileSync(path.join(systemRoot, name), path.join(isolatedWorkspace, name));
  }

  const isolatedFunctionsSource = path.join(isolatedWorkspace, "functions");
  copyFunctionsSource(functionsSource, isolatedFunctionsSource);
  linkNodeModules(
    path.join(functionsSource, "node_modules"),
    path.join(isolatedFunctionsSource, "node_modules")
  );
  if (fs.existsSync(path.join(isolatedFunctionsSource, ".secret.local"))) {
    throw new Error("The isolated Functions source contains .secret.local");
  }
  fs.writeFileSync(
    path.join(isolatedFunctionsSource, ".secret.local"),
    [
      "GMAIL_USER=e0-04@example.invalid",
      "GMAIL_PASS=e0-04-synthetic-password",
      "WEB_APP_URL=http://127.0.0.1:3000",
      `PUSH_VAPID_PUBLIC_KEY=${ephemeralVapidKeys.publicKey}`,
      `PUSH_VAPID_PRIVATE_KEY=${ephemeralVapidKeys.privateKey}`,
      "PUSH_VAPID_SUBJECT=mailto:e0-02@example.invalid",
      "",
    ].join("\n")
  );

  environment.XDG_CONFIG_HOME = isolatedConfigHome;
  assertSafeFirebaseTestEnvironment(environment, { requireEmulators: false });

  result = runSequentialBatches(commands, (batchCommand, batchIndex) => {
    if (commands.length > 1) {
      process.stdout.write(`[emulator-runner] batch ${batchIndex + 1}/${commands.length}\n`);
    }
    const batchResult = spawnFirebaseCli(emulatorArgs(batchCommand), {
      cwd: isolatedWorkspace,
      env: environment,
      stdio: diagnosticOutput ? "pipe" : "inherit",
      encoding: diagnosticOutput ? "utf8" : undefined,
      maxBuffer: diagnosticOutput ? 128 * 1024 * 1024 : undefined,
    });

    if (diagnosticOutput) {
      const lines = `${batchResult.stdout || ""}\n${batchResult.stderr || ""}`.split(/\r?\n/);
      const selected = new Set();
      for (let index = 0; index < lines.length; index += 1) {
        if (!/(?:not ok|AssertionError|failureType|ERR_|# fail [1-9]|^Error:)/i.test(lines[index])) continue;
        for (let contextIndex = Math.max(0, index - 12); contextIndex <= Math.min(lines.length - 1, index + 20); contextIndex += 1) selected.add(contextIndex);
      }
      for (const index of [...selected].sort((left, right) => left - right)) process.stdout.write(`${lines[index]}\n`);
      process.stdout.write("--- diagnostic tail ---\n");
      process.stdout.write(`${lines.slice(-80).join("\n")}\n`);
    }

    return batchResult;
  }, (batchResult) => exitCodeForSpawnResult(batchResult) !== 0);
} finally {
  if (isolatedConfigHome) {
    removeTemporaryDirectory(isolatedConfigHome);
  }
  if (isolatedWorkspace) {
    removeTemporaryDirectory(isolatedWorkspace);
  }
}

process.exit(exitCodeForSpawnResult(result));
