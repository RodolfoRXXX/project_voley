"use strict";

const assert = require("node:assert/strict");
const http = require("node:http");
const { requireLocal } = require("./seedIux11bUat");
const { PROJECT_ID, REVIEW_PROJECT_ID, ACCOUNT, OWNER, FOREIGN } = require("./seedIux11c3CleanDemo");
const { activeMembershipGuardId, membershipLifecycleGuardId } = require("../memberships/application/membershipHashing");
const { activeRosterSummaryId } = require("../memberships/infrastructure/firestoreActiveRosterCounter");

async function json(response) { const text = await response.text(); return text ? JSON.parse(text) : null; }
let callableProjectId = PROJECT_ID;

async function session(admin, authHost, uid) {
  const customToken = await admin.auth().createCustomToken(uid);
  const response = await fetch(`http://${authHost}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=iux11c3-clean`, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token: customToken, returnSecureToken: true }),
  });
  const value = await json(response); assert.equal(response.status, 200, JSON.stringify(value));
  return Object.freeze({ uid, idToken: value.idToken });
}

async function invoke(functionsHost, name, data, actor) {
  const response = await fetch(`http://${functionsHost}/${callableProjectId}/us-central1/${name}`, {
    method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${actor.idToken}` },
    body: JSON.stringify({ data }),
  });
  const value = await json(response);
  if (response.status !== 200) throw new Error(`${name} failed ${response.status}: ${JSON.stringify(value)}`);
  return value.result;
}

async function invokeAndDiscardResponse(functionsHost, name, data, actor) {
  const body = JSON.stringify({ data });
  return new Promise((resolve, reject) => {
    const request = http.request({ hostname: functionsHost.split(":")[0], port: Number(functionsHost.split(":")[1]),
      path: `/${callableProjectId}/us-central1/${name}`, method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${actor.idToken}`, "Content-Length": Buffer.byteLength(body) } },
    (response) => { response.destroy(); resolve(); });
    request.on("error", reject); request.end(body);
  });
}

async function pages(call) { const items = []; let cursor; do { const page = await call(cursor); items.push(...page.items); cursor = page.nextCursor || null; } while (cursor); return items; }

async function main(argv = process.argv.slice(2), env = process.env) {
  const projectId = requireLocal(argv, env); assert.ok([PROJECT_ID, REVIEW_PROJECT_ID].includes(projectId)); callableProjectId = projectId;
  const functionsHost = env.FUNCTIONS_EMULATOR_HOST;
  if (!/^127\.0\.0\.1:\d+$/.test(functionsHost || "")) throw new Error("FUNCTIONS_EMULATOR_HOST must be explicit loopback host:port");
  env.GCLOUD_PROJECT = projectId; env.GOOGLE_CLOUD_PROJECT = projectId;
  const { admin, db } = require("../firebase");
  const scenario = (await db.doc("demoScenarios/iux11c3-clean").get()).data(); assert.ok(scenario);
  const { ids } = scenario;
  const actors = { merge: await session(admin, env.FIREBASE_AUTH_EMULATOR_HOST, ACCOUNT.uid), owner: await session(admin, env.FIREBASE_AUTH_EMULATOR_HOST, OWNER.uid), foreign: await session(admin, env.FIREBASE_AUTH_EMULATOR_HOST, FOREIGN.uid) };

  for (const [membershipId, personId, groupId] of [[ids.mA, ids.pA, ids.group], [ids.mB, ids.pB, ids.group], [ids.mSelf, ids.pB, ids.selfGroup]]) {
    const root = (await db.doc(`memberships/${membershipId}`).get()).data(); assert.equal(root.estado, "activa"); assert.equal(root.schemaVersion, 5); assert.equal(root.periodCount, 1);
    assert.ok((await db.doc(`memberships/${membershipId}/validityPeriods/${root.latestPeriodId}`).get()).exists);
    assert.equal((await db.doc(`activeMembershipGuards/${activeMembershipGuardId(groupId, personId)}`).get()).data().membershipId, membershipId);
    assert.equal((await db.doc(`membershipLifecycleGuards/${membershipLifecycleGuardId(groupId, personId)}`).get()).data().rootState, "active");
  }
  assert.equal((await db.doc(`activeRosterSummaries/${activeRosterSummaryId(ids.group, ids.season)}`).get()).data().activeMembershipCount, 2);

  const candidates = await invoke(functionsHost, "listMyAdministrativePersonLinkCandidates", { bucket: "PENDING_MERGE", pageSize: 10 }, actors.merge);
  const candidateB = candidates.items.find((item) => item.firstName === "Bea"); assert.ok(candidateB);
  const prepared = await invoke(functionsHost, "prepareMyPersonMerge", { candidateRef: candidateB.candidateRef, expectedEmailRevision: 1, idempotencyKey: "clean-prepare-first-0001" }, actors.merge);
  const people = await invoke(functionsHost, "getMyPersonMergePreview", { mergeRef: prepared.mergeRef, section: "PERSONS", pageSize: 20 }, actors.merge);
  const memberships = await pages((cursor) => invoke(functionsHost, "getMyPersonMergePreview", { mergeRef: prepared.mergeRef, section: "MEMBERSHIPS", pageSize: 20, ...(cursor ? { cursor } : {}) }, actors.merge));
  const admissions = await invoke(functionsHost, "getMyPersonMergePreview", { mergeRef: prepared.mergeRef, section: "ADMISSIONS", pageSize: 20 }, actors.merge);
  const capabilities = await invoke(functionsHost, "getMyPersonMergePreview", { mergeRef: prepared.mergeRef, section: "CAPABILITIES", pageSize: 20 }, actors.merge);
  const conflicts = memberships.filter((item) => item.classification === "CONFLICT"); assert.equal(conflicts.length, 2);
  const personB = people.items.find((item) => item.isCandidate); assert.ok(personB);
  const retainedA = conflicts.find((item) => item.membershipRef.includes(ids.mA) || item.personRef === people.items.find((item) => item.isCurrentPrimary).personRef); assert.ok(retainedA);
  assert.ok(capabilities.items.some((item) => item.capabilityId === "GROUP_TREASURY"));
  assert.ok(capabilities.items.some((item) => item.capabilityId === "GROUP_DIRECT_PAYMENT_RECORD" && item.outcome === "REVOKE_SELF_CONFLICT"));
  const confirmInput = { mergeRef: prepared.mergeRef, manifestRevision: prepared.manifestRevision, expectedConsequenceDigest: prepared.consequenceDigest,
    primaryPersonRef: personB.personRef, membershipChoices: [{ conflictRef: conflicts[0].conflictRef, retainedMembershipRef: retainedA.membershipRef }],
    admissionChoices: admissions.items.filter((item) => item.outcome === "WILL_END").map((item) => ({ conflictRef: item.conflictRef })), idempotencyKey: "clean-confirm-first-0001" };
  await invokeAndDiscardResponse(functionsHost, "confirmMyPersonMerge", confirmInput, actors.merge);
  const recovered = await invoke(functionsHost, "confirmMyPersonMerge", confirmInput, actors.merge); assert.equal(recovered.status, "COMMITTED"); assert.equal(recovered.recovered, true);
  assert.equal((await invoke(functionsHost, "getMyPersonMergeResult", { operationRef: recovered.operationRef }, actors.merge)).status, "COMMITTED");
  assert.equal((await invoke(functionsHost, "getMyPerson", {}, actors.merge)).person.personId, ids.pB);

  const current = await pages((cursor) => invoke(functionsHost, "listMyCurrentGroupMemberships", { pageSize: 20, ...(cursor ? { cursor } : {}) }, actors.merge));
  const history = await pages((cursor) => invoke(functionsHost, "listMyGroupMembershipHistory", { pageSize: 20, ...(cursor ? { cursor } : {}) }, actors.merge));
  const obligations = await pages((cursor) => invoke(functionsHost, "listMyObligations", { status: "OPEN", pageSize: 20, ...(cursor ? { cursor } : {}) }, actors.merge));
  assert.ok(current.some((item) => item.membership?.id === ids.mA), JSON.stringify(current)); assert.ok(current.some((item) => item.membership?.id === ids.mSelf), JSON.stringify(current));
  const mergedHistory = history.find((item) => item.group?.id === ids.group);
  assert.ok(mergedHistory); assert.equal(mergedHistory.finalizationReason, "PROFILE_MERGE");
  assert.deepEqual(new Set(obligations.map((item) => item.paymentId)), new Set(["iux11c3-clean-payment-a", "iux11c3-clean-payment-b"]));
  const registered = await invoke(functionsHost, "listMyMembershipRegisteredPayments", { groupId: ids.group, membershipId: ids.mA, pageSize: 20 }, actors.merge); assert.equal(registered.items.length, 1);
  const roster = await invoke(functionsHost, "listActiveGroupMembersForOwnedGroup", { groupId: ids.group, pageSize: 20 }, actors.owner); assert.equal(roster.items.length, 1); assert.equal(roster.items[0].person.firstName, "Bea");
  const searchedRoster = await invoke(functionsHost, "listActiveGroupMembersForOwnedGroup", { groupId: ids.group, search: "bea", pageSize: 20 }, actors.owner); assert.equal(searchedRoster.items.length, 1); assert.equal(searchedRoster.items[0].person.firstName, "Bea");
  const count = await invoke(functionsHost, "getActiveGroupMemberTotalForOwnedGroup", { groupId: ids.group }, actors.owner); assert.equal(count.total, 1);
  const grants = await invoke(functionsHost, "listGroupTreasuryGrantsForOwner", { groupId: ids.group, pageSize: 20 }, actors.owner); assert.ok(grants.items.some((item) => item.state === "ACTIVE"), JSON.stringify(grants));
  const foreign = await invoke(functionsHost, "listMyObligations", { status: "OPEN", pageSize: 20 }, actors.foreign); assert.deepEqual(foreign.items, []);

  assert.equal((await db.doc(`memberships/${ids.mA}`).get()).data().estado, "activa"); assert.equal((await db.doc(`memberships/${ids.mB}`).get()).data().estado, "finalizada");
  assert.equal((await db.doc("payments/iux11c3-clean-payment-a").get()).data().balanceMinor, 6000); assert.equal((await db.doc("payments/iux11c3-clean-payment-b").get()).data().balanceMinor, 12000);
  assert.equal((await db.doc("groupCapabilityGrants/iux11c3-clean-treasury-grant").get()).data().state, "ACTIVE");
  assert.equal((await db.doc("groupCapabilityGrants/iux11c3-clean-self-grant").get()).data().state, "REVOKED");

  const afterFirst = await invoke(functionsHost, "listMyAdministrativePersonLinkCandidates", { bucket: "PENDING_MERGE", pageSize: 10 }, actors.merge);
  const candidateC = afterFirst.items.find((item) => item.firstName === "Carla"); assert.ok(candidateC);
  const second = await invoke(functionsHost, "prepareMyPersonMerge", { candidateRef: candidateC.candidateRef, expectedEmailRevision: 1, idempotencyKey: "clean-prepare-second-001" }, actors.merge);
  const secondPeople = await invoke(functionsHost, "getMyPersonMergePreview", { mergeRef: second.mergeRef, section: "PERSONS", pageSize: 20 }, actors.merge);
  const currentPrimary = secondPeople.items.find((item) => item.isCurrentPrimary); assert.ok(currentPrimary);
  const secondConfirmed = await invoke(functionsHost, "confirmMyPersonMerge", { mergeRef: second.mergeRef, manifestRevision: second.manifestRevision,
    expectedConsequenceDigest: second.consequenceDigest, primaryPersonRef: currentPrimary.personRef, membershipChoices: [], admissionChoices: [], idempotencyKey: "clean-confirm-second-001" }, actors.merge);
  assert.equal(secondConfirmed.status, "COMMITTED"); assert.equal((await db.doc(`personIdentityAssignments/${ids.pC}`).get()).data().state, "ACTIVE");
  const successiveHistory = await pages((cursor) => invoke(functionsHost, "listMyGroupMembershipHistory", { pageSize: 20, ...(cursor ? { cursor } : {}) }, actors.merge));
  const archivedHistory = successiveHistory.find((item) => item.group?.id === ids.historyGroup);
  assert.ok(archivedHistory, JSON.stringify(successiveHistory)); assert.equal(archivedHistory.group.estado, "archivado");

  console.log(JSON.stringify({ projectId, callables: { firstMerge: recovered, secondMerge: secondConfirmed },
    verified: { currentMemberships: current.length, history: history.length, obligations: obligations.length, registeredPayments: registered.items.length, roster: roster.items.length, searchByPrimaryName: searchedRoster.items.length, count: count.total,
      foreignObligations: foreign.items.length, balances: { A: 6000, B: 12000 }, primary: ids.pB, successiveAssignment: ids.pC }, responseLost: "HTTP response deliberately discarded; identical retry recovered same operation" }, null, 2));
}

if (require.main === module) main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });

module.exports = { main };
