"use strict";

const { requireLocal } = require("./seedIux11bUat");
const { emailLookup } = require("../administrativePersonLinks/infrastructure/administrativePersonLinkCandidateProjection");
const { decisionId } = require("../administrativePersonLinks/infrastructure/administrativePersonLinkModule");

const PROJECT_ID = "demo-sportexa-iux11c3-adjustments";
const actors = Object.freeze({
  candidate: { uid: "iux11c3-adjust-candidate", email: "iux11c3-adjust-candidate@example.invalid", name: "Cuenta con sugerencia" },
  empty: { uid: "iux11c3-adjust-empty", email: "iux11c3-adjust-empty@example.invalid", name: "Cuenta sin sugerencia" },
  recognized: { uid: "iux11c3-adjust-recognized", email: "iux11c3-adjust-recognized@example.invalid", name: "Cuenta con reconocimiento" },
  join: { uid: "iux11c3-adjust-join", email: "iux11c3-adjust-join@example.invalid", name: "Cuenta para ingreso" },
  inconsistent: { uid: "iux11c3-adjust-inconsistent", email: "iux11c3-adjust-inconsistent@example.invalid", name: "Cuenta con error de vínculo" },
  owner: { uid: "iux11c3-adjust-owner", email: "iux11c3-adjust-owner@example.invalid", name: "Owner de fixtures" },
});

async function upsertGoogleAuth(admin, actor) {
  const providerToLink = { providerId: "google.com", uid: actor.email, email: actor.email, displayName: actor.name };
  try { await admin.auth().getUser(actor.uid); await admin.auth().updateUser(actor.uid, { email: actor.email, emailVerified: true, displayName: actor.name, providerToLink }); }
  catch (error) { if (error.code !== "auth/user-not-found") throw error; await admin.auth().createUser({ uid: actor.uid, email: actor.email, emailVerified: true, displayName: actor.name }); await admin.auth().updateUser(actor.uid, { providerToLink }); }
}

async function main(argv = process.argv.slice(2), env = process.env) {
  const projectId = requireLocal(argv, env);
  if (projectId !== PROJECT_ID) throw new Error(`IUX-11C3 adjustments demo requires ${PROJECT_ID}`);
  env.GCLOUD_PROJECT = projectId; env.GOOGLE_CLOUD_PROJECT = projectId;
  const { admin, db } = require("../firebase");
  const at = admin.firestore.Timestamp.fromDate(new Date("2026-12-04T15:00:00.000Z"));
  await Promise.all(Object.values(actors).map((actor) => upsertGoogleAuth(admin, actor)));

  const ids = Object.freeze({
    originGroup: "iux11c3-adjust-origin-group", joinGroup: "iux11c3-adjust-join-group", joinSeason: "iux11c3-adjust-join-season",
    suggested: "iux11c3-adjust-person-suggested", recognizedPrimary: "iux11c3-adjust-person-primary", recognizedCandidate: "iux11c3-adjust-person-recognized",
    joinPerson: "iux11c3-adjust-person-join", ownerPerson: "iux11c3-adjust-person-owner", missingPerson: "iux11c3-adjust-person-missing",
  });
  const user = (actor, personaId) => ({ nombre: actor.name, email: actor.email, photoURL: "", ...(personaId ? { personaId } : {}), createdAt: at });
  const person = (firstName, lastName, email) => ({ nombre: firstName, apellido: lastName, emailContacto: email, createdAt: at });
  await Promise.all([
    db.doc(`users/${actors.candidate.uid}`).create(user(actors.candidate)), db.doc(`users/${actors.empty.uid}`).create(user(actors.empty)),
    db.doc(`iux11MergeRolloutAccounts/${actors.recognized.uid}`).create({ accountId: actors.recognized.uid, enabled: true, environment: projectId, revision: 1, schemaVersion: 1 }),
    db.doc(`users/${actors.recognized.uid}`).create(user(actors.recognized, ids.recognizedPrimary)), db.doc(`users/${actors.join.uid}`).create(user(actors.join, ids.joinPerson)),
    db.doc(`users/${actors.inconsistent.uid}`).create(user(actors.inconsistent, ids.missingPerson)), db.doc(`users/${actors.owner.uid}`).create(user(actors.owner, ids.ownerPerson)),
    db.doc(`personas/${ids.suggested}`).create(person("Sofía", "Sugerida", actors.candidate.email)),
    db.doc(`personas/${ids.recognizedPrimary}`).create(person("Raúl", "Principal", actors.recognized.email)),
    db.doc(`personas/${ids.recognizedCandidate}`).create(person("Renata", "Reconocida", actors.recognized.email)),
    db.doc(`personas/${ids.joinPerson}`).create(person("Julián", "Ingreso", actors.join.email)), db.doc(`personas/${ids.ownerPerson}`).create(person("Olivia", "Owner", actors.owner.email)),
    db.doc(`accountIdentities/${actors.recognized.uid}`).create({ accountId: actors.recognized.uid, primaryPersonId: ids.recognizedPrimary, state: "MIRRORED_SINGLE", identityRevision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 }),
    db.doc(`personIdentityAssignments/${ids.recognizedPrimary}`).create({ personId: ids.recognizedPrimary, accountId: actors.recognized.uid, state: "ACTIVE", source: "SELF_BOOTSTRAP", assignedAt: at, schemaVersion: 1 }),
    db.doc(`accountIdentities/${actors.join.uid}`).create({ accountId: actors.join.uid, primaryPersonId: ids.joinPerson, state: "MIRRORED_SINGLE", identityRevision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 }),
    db.doc(`personIdentityAssignments/${ids.joinPerson}`).create({ personId: ids.joinPerson, accountId: actors.join.uid, state: "ACTIVE", source: "SELF_BOOTSTRAP", assignedAt: at, schemaVersion: 1 }),
    db.doc(`groups/${ids.originGroup}`).create({ nombre: "Club de fichas sugeridas", deporte: "voleibol", ownerId: actors.owner.uid, estado: "activo", ownershipRevision: 1, createdAt: at, schemaVersion: 3 }),
    db.doc(`groups/${ids.joinGroup}`).create({ nombre: "Club para solicitar ingreso", deporte: "voleibol", ownerId: actors.owner.uid, estado: "activo", ownershipRevision: 1, createdAt: at, schemaVersion: 3 }),
    db.doc(`seasons/${ids.joinSeason}`).create({ nombre: "Temporada abierta", groupId: ids.joinGroup, fechaInicio: "2026-12-01", estado: "abierta", createdAt: at, schemaVersion: 1 }),
    db.doc(`openSeasonGuards/${ids.joinGroup}`).create({ seasonId: ids.joinSeason, openedAt: at, guardVersion: 2 }),
  ]);

  async function candidate(account, personId, decision) {
    await Promise.all([
      db.doc(`administrativePersonCustodies/${personId}`).create({ personId, state: "UNLINKED", originGroupId: ids.originGroup, emailRevision: 1, revision: 1, updatedAt: at, schemaVersion: 2 }),
      db.doc(`administrativePersonLinkCandidates/${personId}`).create({ personId, emailLookup: emailLookup(account.email), emailRevision: 1, firstName: (await db.doc(`personas/${personId}`).get()).data().nombre, lastName: (await db.doc(`personas/${personId}`).get()).data().apellido, originGroupId: ids.originGroup, custodyRevision: 1, updatedAt: at, schemaVersion: 1 }),
      ...(decision ? [db.doc(`administrativePersonLinkDecisions/${decisionId(account.uid, personId)}`).create({ accountId: account.uid, personId, decision, observedEmailRevision: 1, observedAccountEmailRevision: 1, decisionRevision: 1, decidedAt: at, schemaVersion: 1 })] : []),
    ]);
  }
  await candidate(actors.candidate, ids.suggested);
  await candidate(actors.recognized, ids.recognizedCandidate, "RECOGNIZED_PENDING_MERGE");
  await db.doc("demoScenarios/iux11c3-adjustments").create({ projectId, actors, ids, preparation: { canonical: ["Firebase Auth Google accounts"], directFixtures: ["users/personas/identity mirrors", "candidate projections/custodies/recognized decision", "groups/open season guard"] }, createdAt: at, schemaVersion: 1 });
  console.log(JSON.stringify({ projectId, actors, ids, joinUrl: `/join/groups/${ids.joinGroup}`, passwordLogin: false }, null, 2));
}

if (require.main === module) main().then(() => process.exit(0)).catch((error) => { console.error(error); process.exit(1); });
module.exports = { main, PROJECT_ID, actors };
