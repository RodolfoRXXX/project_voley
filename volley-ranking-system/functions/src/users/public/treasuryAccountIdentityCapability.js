"use strict";

const { createIdentitySubjectAuthorization } = require("../../accountIdentities/application/identitySubjectAuthorization");
const { enabled: demoConsolidatedReadsEnabled } = require("../../accountIdentities/application/demoConsolidatedReads");

function validId(value) { return typeof value === "string" && Boolean(value.trim()) && value === value.trim() && !value.includes("/"); }
function accountCompatible(snapshot) {
  const data = snapshot.data();
  return snapshot.exists && validId(snapshot.id) && typeof data?.email === "string" && Boolean(data.email.trim());
}
function compatible(snapshot) {
  return accountCompatible(snapshot) && validId(snapshot.data()?.personaId);
}

function createTreasuryAccountIdentityCapability({ db, shadowObserver = () => {} }) {
  if (!db) throw new TypeError("db is required");
  const authorization = createIdentitySubjectAuthorization({ db, observer: shadowObserver });
  return Object.freeze({
    async getCanonicalAccount({ unitOfWork, accountId }) {
      const snapshot = await unitOfWork.get(db.collection("users").doc(accountId));
      if (!snapshot.exists) return Object.freeze({ status: "MISSING" });
      if (!accountCompatible(snapshot)) return Object.freeze({ status: "INCOMPATIBLE" });
      return Object.freeze({ status: "READY", accountId });
    },
    async getOwnCanonicalPerson({ unitOfWork, accountId }) {
      const snapshot = await unitOfWork.get(db.collection("users").doc(accountId));
      if (!snapshot.exists || !Object.hasOwn(snapshot.data() || {}, "personaId")) return Object.freeze({ status: "MISSING" });
      if (!compatible(snapshot)) return Object.freeze({ status: "INCOMPATIBLE" });
      try {
        await authorization.compareSubject({ unitOfWork, accountId, personId: snapshot.data().personaId, operation: "CAPABILITY_OWN_SUBJECT" });
      } catch { /* shadow evaluation cannot alter the effective legacy authorization */ }
      return Object.freeze({ status: "READY", accountId, personId: snapshot.data().personaId });
    },
    async resolveUniqueAccountForPerson({ unitOfWork, personId }) {
      if (demoConsolidatedReadsEnabled()) {
        const result = await authorization.resolveAccountForPerson({ unitOfWork, personId });
        if (!["LEGACY_SINGLE", "MIRRORED_SINGLE", "READY", "MERGING"].includes(result.status)) {
          return Object.freeze({ status: result.status });
        }
        return Object.freeze({ status: "READY", accountId: result.accountId, personId });
      }
      const snapshot = await unitOfWork.get(db.collection("users").where("personaId", "==", personId).limit(2));
      const status = snapshot.empty ? "MISSING" : snapshot.size !== 1 ? "AMBIGUOUS"
        : (!compatible(snapshot.docs[0]) || snapshot.docs[0].data().personaId !== personId) ? "INCOMPATIBLE" : "READY";
      try { await authorization.compareResolvedAccountForPerson({ unitOfWork, personId, operation: "CAPABILITY_REVERSE_LOOKUP" }); }
      catch { /* shadow evaluation cannot alter the effective legacy authorization */ }
      if (status !== "READY") return Object.freeze({ status });
      return Object.freeze({ status: "READY", accountId: snapshot.docs[0].id, personId });
    },
    compareSubjectForAccount(args) {
      return authorization.compareSubject(args);
    },
    assertPersonInIdentity(args) {
      return authorization.assertPersonInIdentity(args);
    },
    getIdentityPrincipal(args) {
      return authorization.getPrincipalPerson(args);
    },
    listIdentityAssignments(args) {
      return authorization.listAssignedPersons(args);
    },
    resolveIdentityAccountForPerson(args) {
      return authorization.resolveAccountForPerson(args);
    },
  });
}

module.exports = { createTreasuryAccountIdentityCapability };
