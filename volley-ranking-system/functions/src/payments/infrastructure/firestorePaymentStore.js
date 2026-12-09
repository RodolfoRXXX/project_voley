"use strict";

const { Timestamp } = require("firebase-admin/firestore");
const { hydrateGroup, InvalidGroupStateError } = require("../../groups/domain/group");
const { hydrateSeason, InvalidSeasonStateError } = require("../../groups/domain/season");
const { createGroupObligationPresentationCapability } = require("../../groups/public/groupObligationPresentationCapability");
const { createMembershipObligationEligibilityCapability } = require("../../memberships/public/membershipObligationEligibilityCapability");
const { createPaymentPersonPresentationCapability } = require("../../persons/public/paymentPersonPresentationCapability");
const { createGroupTreasuryAuthorizationCapability } = require("../../treasury/public/groupTreasuryAuthorizationCapability");
const { createSubjectPaymentApplicationsCapability } = require("../../paymentDeliveries/public/subjectPaymentApplicationsCapability");
const { createSubjectPendingNoticeEvidenceCapability } = require("../../paymentDeliveries/public/subjectPendingNoticeEvidenceCapability");
const { createIdentitySubjectAuthorization } = require("../../accountIdentities/application/identitySubjectAuthorization");
const { assignedPersonIds, assertEffectivePerson } = require("../../accountIdentities/application/effectiveIdentityAccess");
const {
  conceptDto, exact, hash, hydrateConcept, hydrateOccurrence, iso, monthBounds, opaqueId, paymentDto,
  normalizeConceptName, normalizeExceptionReason, normalizePrincipalCorrectionExplanation, requireAmount, requireDueDate, requireId, requireKind, requirePrincipalCorrectionReason, requireVersion, stable,
  normalizeWaiverExplanation, requireWaiverMode, requireWaiverReason, requireWaiverReversalReason,
} = require("../domain/payment");
const {
  PaymentAccountRequiredError, PaymentConceptDeactivatedError, PaymentConceptNotAvailableError,
  PaymentConceptVersionStaleError, PaymentConcurrentModificationError, PaymentDependencyUnavailableError,
  PaymentError, PaymentGroupNotAccessibleError, PaymentGroupNotOperationalError, PaymentIdempotencyConflictError,
  PaymentIncompatibleStateError, PaymentOccurrenceNotAvailableError, PaymentPersonRequiredError,
  PaymentTreasuryNotAuthorizedError, PaymentNotAccessibleError, PaymentNotVoidableError,
  PaymentPendingNoticeError, PaymentVoidStaleError, PaymentNotPrearchiveError,
  PaymentVoidedError, PaymentPrincipalUnchangedError, PaymentPrincipalBelowNetIncomeError, PaymentPrincipalStaleError,
  PaymentHasWaiverHistoryError, PaymentHasNoBalanceError, PaymentWaiverAmountInvalidError,
  PaymentWaiverExceedsBalanceError, PaymentWaiverTotalMismatchError, PaymentEconomyStaleError,
  PaymentWaiverHistoryStaleError, PaymentWaiverNotAccessibleError, PaymentWaiverAlreadyReversedError,
} = require("../application/paymentErrors");

function createFirestorePaymentStore({ db, now = () => Timestamp.now(), testHooks = Object.freeze({}) }) {
  if (!db || typeof now !== "function" || !testHooks || typeof testHooks !== "object") throw new TypeError("Payment store dependencies are required");
  const concepts = db.collection("groupChargeConcepts"); const occurrences = db.collection("groupChargeOccurrences");
  const payments = db.collection("payments"); const intents = db.collection("paymentGenerationIntents");
  const receipts = db.collection("paymentCommandReceipts");
  const membershipCapability = createMembershipObligationEligibilityCapability({ db });
  const personPresentation = createPaymentPersonPresentationCapability({ db });
  const groupPresentation = createGroupObligationPresentationCapability({ db });
  const treasuryAuthorization = createGroupTreasuryAuthorizationCapability({ db });
  const subjectApplications = createSubjectPaymentApplicationsCapability({ db });
  const subjectPendingNotices = createSubjectPendingNoticeEvidenceCapability({ db, testHooks });
  const identityAuthorization = createIdentitySubjectAuthorization({ db, observer: testHooks.shadowObserver || (() => {}) });

  function isTransient(error) { return ["cancelled", "deadline-exceeded", "resource-exhausted", "aborted", "unavailable", 1, 4, 8, 10, 14].includes(error?.code); }
  function map(error) {
    if (error instanceof PaymentError) return error;
    if (isTransient(error)) return new PaymentDependencyUnavailableError({ cause: error });
    return new PaymentIncompatibleStateError({ cause: error });
  }
  async function account(transaction, userId, requirePerson = false) {
    const snapshot = await transaction.get(db.collection("users").doc(userId));
    const data = snapshot.data();
    if (!snapshot.exists || !data || typeof data.email !== "string" || !data.email.trim()) throw new PaymentAccountRequiredError();
    if (requirePerson && (typeof data.personaId !== "string" || !data.personaId || data.personaId !== data.personaId.trim())) throw new PaymentPersonRequiredError();
    return data;
  }
  async function ownedGroup(transaction, userId, groupId, { active = true } = {}) {
    await account(transaction, userId);
    const snapshot = await transaction.get(db.collection("groups").doc(groupId));
    if (!snapshot.exists || snapshot.data()?.ownerId !== userId) throw new PaymentGroupNotAccessibleError();
    let group; try { group = hydrateGroup(snapshot.id, snapshot.data()); } catch (cause) { if (cause instanceof InvalidGroupStateError) throw new PaymentIncompatibleStateError({ cause }); throw cause; }
    if (active && group.estado !== "activo") throw new PaymentGroupNotOperationalError();
    return group;
  }
  async function economicGroup(transaction, userId, groupId) {
    await account(transaction, userId); const snapshot = await transaction.get(db.collection("groups").doc(groupId));
    let group; try { group = snapshot.exists ? hydrateGroup(snapshot.id, snapshot.data()) : null; } catch (cause) { if (cause instanceof InvalidGroupStateError) throw new PaymentIncompatibleStateError({ cause }); throw cause; }
    if (group?.ownerId === userId) return group;
    const delegated = await treasuryAuthorization.evaluate({ unitOfWork: transaction, accountId: userId, groupId });
    if (delegated.status !== "AUTHORIZED") throw new PaymentTreasuryNotAuthorizedError();
    return group;
  }
  function cursor(scope, anchor) { const body = Buffer.from(JSON.stringify({ v: 1, scope, anchor })).toString("base64url"); return `${body}.${hash(body)}`; }
  function readCursor(value, scope) {
    if (!value) return null;
    try { const [body, signature, extra] = value.split("."); if (extra || hash(body) !== signature) throw new Error(); const decoded = JSON.parse(Buffer.from(body, "base64url").toString("utf8")); if (decoded.v !== 1 || stable(decoded.scope) !== stable(scope)) throw new Error(); return decoded.anchor; }
    catch (cause) { throw new PaymentConcurrentModificationError({ cause }); }
  }
  function receiptId(userId, groupId, operation, key) { return opaqueId("payment-command", userId, groupId, operation, key); }
  function requestHash(input) { const { idempotencyKey, ...rest } = input; return hash(rest); }
  function receiptResult(receipt) { return Object.freeze({ outcome: receipt.outcome, recovered: true, resource: receipt.resource }); }
  function commandReceipt(data) {
    if (!exact(data, ["actorUserId", "groupId", "operation", "idempotencyKeyHash", "requestHash", "outcome", "resource", "createdAt", "schemaVersion"]) || data.schemaVersion !== 1 || !/^[a-f0-9]{64}$/.test(data.idempotencyKeyHash) || !/^[a-f0-9]{64}$/.test(data.requestHash) || typeof data.actorUserId !== "string" || !data.resource || !iso(data.createdAt)) throw new PaymentIncompatibleStateError();
    return data;
  }
  function voidReceipt(snapshot) {
    if (!snapshot.exists) return null; const data = snapshot.data();
    if (!exact(data, ["actorUserId", "groupId", "operation", "idempotencyKeyHash", "requestHash", "paymentId", "outcome", "fromEconomicRevision", "toEconomicRevision", "completedAt", "schemaVersion"])
      || data.operation !== "VOID_PAYMENT_OBLIGATION" || data.outcome !== "VOIDED" || data.schemaVersion !== 2
      || !/^[a-f0-9]{64}$/.test(data.idempotencyKeyHash || "") || !/^[a-f0-9]{64}$/.test(data.requestHash || "")
      || !Number.isSafeInteger(data.fromEconomicRevision) || data.toEconomicRevision !== data.fromEconomicRevision + 1 || !iso(data.completedAt)) throw new PaymentIncompatibleStateError();
    return data;
  }
  function correctionReceipt(snapshot) {
    if (!snapshot.exists) return null; const data = snapshot.data();
    if (!exact(data, ["actorUserId", "groupId", "operation", "idempotencyKeyHash", "requestHash", "paymentId", "correctionId", "outcome", "fromEconomicRevision", "toEconomicRevision", "completedAt", "schemaVersion"])
      || data.operation !== "CORRECT_PAYMENT_PRINCIPAL" || data.outcome !== "CORRECTED" || data.schemaVersion !== 3
      || !/^[a-f0-9]{64}$/.test(data.idempotencyKeyHash || "") || !/^[a-f0-9]{64}$/.test(data.requestHash || "")
      || !Number.isSafeInteger(data.fromEconomicRevision) || data.toEconomicRevision !== data.fromEconomicRevision + 1 || !iso(data.completedAt)) throw new PaymentIncompatibleStateError();
    return data;
  }
  function waiverReceipt(snapshot, operation) {
    if (!snapshot.exists) return null; const data = snapshot.data();
    const create = operation === "WAIVE_PAYMENT_DEBT";
    const fields = ["actorUserId", "groupId", "operation", "idempotencyKeyHash", "requestHash", "paymentId", create ? "waiverId" : "reversalId", ...(create ? [] : ["waiverId"]), "amountMinor", "outcome", "fromEconomicRevision", "toEconomicRevision", "fromWaiverHistoryRevision", "toWaiverHistoryRevision", "result", "completedAt", "schemaVersion"];
    if (!exact(data, fields) || data.operation !== operation || data.outcome !== (create ? "WAIVED" : "REVERSED") || data.schemaVersion !== (create ? 4 : 5)
      || !/^[a-f0-9]{64}$/.test(data.idempotencyKeyHash || "") || !/^[a-f0-9]{64}$/.test(data.requestHash || "")
      || !Number.isSafeInteger(data.fromEconomicRevision) || data.toEconomicRevision !== data.fromEconomicRevision + 1
      || !Number.isSafeInteger(data.fromWaiverHistoryRevision) || data.toWaiverHistoryRevision !== data.fromWaiverHistoryRevision + 1
      || !Number.isSafeInteger(data.amountMinor) || data.amountMinor < 1 || !data.result || !iso(data.completedAt)) throw new PaymentIncompatibleStateError();
    return data;
  }
  function hydrateWaiverEvent(snapshot) {
    if (!snapshot.exists) return null; const data = snapshot.data();
    try {
      const created = data?.kind === "WAIVER_CREATED";
      const fields = created
        ? ["eventId", "kind", "waiverId", "paymentId", "groupId", "amountMinor", "mode", "publicReasonCode", "internalExplanation", "actorAccountId", "occurredAt", "economicRevisionBefore", "economicRevisionAfter", "waiverHistoryRevision", "schemaVersion"]
        : ["eventId", "kind", "reversalId", "waiverId", "paymentId", "groupId", "amountMinor", "internalReasonCode", "internalExplanation", "actorAccountId", "occurredAt", "economicRevisionBefore", "economicRevisionAfter", "waiverHistoryRevision", "schemaVersion"];
      if (!exact(data, fields) || data.eventId !== snapshot.id || data.schemaVersion !== 1 || !["WAIVER_CREATED", "WAIVER_REVERSED"].includes(data.kind)) throw new Error();
      [data.eventId, data.waiverId, data.paymentId, data.groupId, data.actorAccountId].forEach(requireId); requireAmount(data.amountMinor);
      if (created) { requireWaiverMode(data.mode); requireWaiverReason(data.publicReasonCode); } else { requireId(data.reversalId); requireWaiverReversalReason(data.internalReasonCode); }
      if (normalizeWaiverExplanation(data.internalExplanation) !== data.internalExplanation || !iso(data.occurredAt)
        || !Number.isSafeInteger(data.economicRevisionBefore) || data.economicRevisionAfter !== data.economicRevisionBefore + 1
        || !Number.isSafeInteger(data.waiverHistoryRevision) || data.waiverHistoryRevision < 1) throw new Error();
      return Object.freeze(data);
    } catch (cause) { throw new PaymentIncompatibleStateError({ cause }); }
  }
  function hydrateCorrection(snapshot) {
    if (!snapshot.exists) return null; const data = snapshot.data();
    try {
      const fields = ["correctionId", "paymentId", "groupId", "fromPrincipalMinor", "toPrincipalMinor", "deltaMinor", "reasonCode", "explanation", "correctedByAccountId", "fromEconomicRevision", "toEconomicRevision", "correctedAt", "schemaVersion"];
      if (!exact(data, fields) || data.correctionId !== snapshot.id || data.schemaVersion !== 1) throw new Error();
      for (const value of [data.correctionId, data.paymentId, data.groupId, data.correctedByAccountId]) requireId(value);
      requireAmount(data.fromPrincipalMinor); requireAmount(data.toPrincipalMinor); requirePrincipalCorrectionReason(data.reasonCode);
      if (data.deltaMinor !== data.toPrincipalMinor - data.fromPrincipalMinor || data.deltaMinor === 0 || !Number.isSafeInteger(data.deltaMinor)
        || normalizePrincipalCorrectionExplanation(data.explanation) !== data.explanation || !Number.isSafeInteger(data.fromEconomicRevision)
        || data.fromEconomicRevision < 1 || data.toEconomicRevision !== data.fromEconomicRevision + 1 || !iso(data.correctedAt)) throw new Error();
      return Object.freeze(data);
    } catch (cause) { throw new PaymentIncompatibleStateError({ cause }); }
  }
  async function mutateConcept(userId, input, operation) {
    const id = receiptId(userId, input.groupId, operation, input.idempotencyKey); const expectedHash = requestHash(input);
    try {
      return await db.runTransaction(async (transaction) => {
        await ownedGroup(transaction, userId, input.groupId);
        const receiptRef = receipts.doc(id); const receiptSnapshot = await transaction.get(receiptRef);
        if (receiptSnapshot.exists) { const stored = commandReceipt(receiptSnapshot.data()); if (stored.actorUserId !== userId || stored.groupId !== input.groupId || stored.operation !== operation || stored.requestHash !== expectedHash) throw new PaymentIdempotencyConflictError(); return receiptResult(stored); }
        if (operation === "CREATE_CONCEPT") {
          const conceptId = concepts.doc().id; const timestamp = now();
          const concept = { groupId: input.groupId, name: input.name, kind: input.kind, currency: "ARS", defaultAmountMinor: input.defaultAmountMinor, estado: "ACTIVE", version: 1, createdAt: timestamp, updatedAt: timestamp, schemaVersion: 1 };
          transaction.create(concepts.doc(conceptId), concept); const resource = conceptDto({ conceptId, ...concept });
          transaction.create(receiptRef, { actorUserId: userId, groupId: input.groupId, operation, idempotencyKeyHash: hash(input.idempotencyKey), requestHash: expectedHash, outcome: "CREATED", resource, createdAt: timestamp, schemaVersion: 1 });
          return Object.freeze({ outcome: "CREATED", recovered: false, resource });
        }
        const conceptRef = concepts.doc(input.conceptId); const snapshot = await transaction.get(conceptRef);
        if (!snapshot.exists || snapshot.data()?.groupId !== input.groupId) throw new PaymentConceptNotAvailableError();
        const concept = hydrateConcept(snapshot.id, snapshot.data());
        if (concept.version !== input.expectedVersion) throw new PaymentConceptVersionStaleError();
        const noChange = operation === "RENAME_CONCEPT" ? concept.name === input.name : operation === "CHANGE_CONCEPT_AMOUNT" ? concept.defaultAmountMinor === input.defaultAmountMinor : concept.estado === "INACTIVE";
        if (noChange) return Object.freeze({ outcome: "NO_CHANGES", recovered: false, resource: conceptDto(concept) });
        if (concept.estado !== "ACTIVE") throw new PaymentConceptDeactivatedError();
        const timestamp = now(); const changes = { updatedAt: timestamp, version: concept.version + 1, ...(operation === "RENAME_CONCEPT" ? { name: input.name } : operation === "CHANGE_CONCEPT_AMOUNT" ? { defaultAmountMinor: input.defaultAmountMinor } : { estado: "INACTIVE" }) };
        const updated = { ...concept, ...changes }; const resource = conceptDto(updated); transaction.update(conceptRef, changes);
        transaction.create(receiptRef, { actorUserId: userId, groupId: input.groupId, operation, idempotencyKeyHash: hash(input.idempotencyKey), requestHash: expectedHash, outcome: "UPDATED", resource, createdAt: timestamp, schemaVersion: 1 });
        return Object.freeze({ outcome: "UPDATED", recovered: false, resource });
      });
    } catch (error) { throw map(error); }
  }

  async function occurrenceToken(transaction, groupId, conceptId, conceptVersion) {
    const snapshot = await transaction.get(occurrences.where("groupId", "==", groupId).where("conceptId", "==", conceptId));
    const identities = snapshot.docs.map((doc) => `${doc.id}:${doc.data()?.estado}`).sort();
    return hash({ groupId, conceptId, conceptVersion, identities });
  }
  function assertConcept(concept, groupId, { active = false, version, kind } = {}) {
    if (!concept || concept.groupId !== groupId || (kind && concept.kind !== kind)) throw new PaymentConceptNotAvailableError();
    if (active && concept.estado !== "ACTIVE") throw new PaymentConceptDeactivatedError();
    if (version !== undefined && concept.version !== version) throw new PaymentConceptVersionStaleError();
  }

  async function listConcepts(userId, input) {
    try { return await db.runTransaction(async (transaction) => {
      await economicGroup(transaction, userId, input.groupId);
      const scope = { contract: "concepts", userId, groupId: input.groupId, pageSize: input.pageSize }; const anchor = readCursor(input.cursor, scope);
      let query = concepts.where("groupId", "==", input.groupId).orderBy("name", "asc").orderBy("__name__", "asc");
      if (anchor) { const anchorDoc = await transaction.get(concepts.doc(anchor.id)); if (!anchorDoc.exists || anchorDoc.data()?.groupId !== input.groupId || anchorDoc.data()?.name !== anchor.name) throw new PaymentConcurrentModificationError(); query = query.startAfter(anchor.name, anchor.id); }
      const snapshot = await transaction.get(query.limit(input.pageSize + 1)); const docs = snapshot.docs.slice(0, input.pageSize); const items = docs.map((doc) => conceptDto(hydrateConcept(doc.id, doc.data()))); const last = docs.at(-1);
      return Object.freeze({ items: Object.freeze(items), ...(snapshot.size > input.pageSize ? { nextCursor: cursor(scope, { name: last.data().name, id: last.id }) } : {}) });
    }); } catch (error) { throw map(error); }
  }

  async function listOccurrences(userId, input) {
    try { return await db.runTransaction(async (transaction) => {
      await economicGroup(transaction, userId, input.groupId); const conceptSnapshot = await transaction.get(concepts.doc(input.conceptId)); const concept = conceptSnapshot.exists ? hydrateConcept(conceptSnapshot.id, conceptSnapshot.data()) : null; assertConcept(concept, input.groupId);
      const scope = { contract: "occurrences", userId, groupId: input.groupId, conceptId: input.conceptId, pageSize: input.pageSize }; const anchor = readCursor(input.cursor, scope);
      let query = occurrences.where("groupId", "==", input.groupId).where("conceptId", "==", input.conceptId).orderBy("createdAt", "desc").orderBy("__name__", "desc");
      if (anchor) { const ref = occurrences.doc(anchor.id); const doc = await transaction.get(ref); if (!doc.exists || doc.data()?.groupId !== input.groupId || doc.data()?.conceptId !== input.conceptId || iso(doc.data()?.createdAt) !== anchor.createdAt) throw new PaymentConcurrentModificationError(); query = query.startAfter(doc.data().createdAt, anchor.id); }
      const [snapshot, listToken] = await Promise.all([transaction.get(query.limit(input.pageSize + 1)), occurrenceToken(transaction, input.groupId, input.conceptId, concept.version)]); const docs = snapshot.docs.slice(0, input.pageSize); const last = docs.at(-1);
      return Object.freeze({ items: Object.freeze(docs.map((doc) => require("../domain/payment").occurrenceDto(hydrateOccurrence(doc.id, doc.data())))), occurrenceListToken: listToken, ...(snapshot.size > input.pageSize ? { nextCursor: cursor(scope, { createdAt: iso(last.data().createdAt), id: last.id }) } : {}) });
    }); } catch (error) { throw map(error); }
  }

  async function createOccurrence(userId, input) {
    const operation = "CREATE_OCCURRENCE"; const id = receiptId(userId, input.groupId, operation, input.idempotencyKey); const expectedHash = requestHash(input);
    try { return await db.runTransaction(async (transaction) => {
      await ownedGroup(transaction, userId, input.groupId); const receiptRef = receipts.doc(id); const receiptSnapshot = await transaction.get(receiptRef);
      if (receiptSnapshot.exists) { const stored = commandReceipt(receiptSnapshot.data()); if (stored.requestHash !== expectedHash || stored.actorUserId !== userId || stored.groupId !== input.groupId) throw new PaymentIdempotencyConflictError(); return receiptResult(stored); }
      const conceptSnapshot = await transaction.get(concepts.doc(input.conceptId)); const concept = conceptSnapshot.exists ? hydrateConcept(conceptSnapshot.id, conceptSnapshot.data()) : null; assertConcept(concept, input.groupId, { active: true, version: input.expectedConceptVersion, kind: "ONE_TIME" });
      if (await occurrenceToken(transaction, input.groupId, input.conceptId, concept.version) !== input.occurrenceListToken) throw new PaymentConcurrentModificationError();
      const occurrenceKey = occurrences.doc().id; const timestamp = now(); const data = { groupId: input.groupId, conceptId: input.conceptId, createdUnderConceptVersion: concept.version, name: input.name, estado: "UNUSED", createdAt: timestamp, schemaVersion: 1 }; const resource = require("../domain/payment").occurrenceDto({ occurrenceKey, ...data });
      transaction.create(occurrences.doc(occurrenceKey), data); transaction.create(receiptRef, { actorUserId: userId, groupId: input.groupId, operation, idempotencyKeyHash: hash(input.idempotencyKey), requestHash: expectedHash, outcome: "CREATED", resource, createdAt: timestamp, schemaVersion: 1 }); return Object.freeze({ outcome: "CREATED", recovered: false, resource });
    }); } catch (error) { throw map(error); }
  }

  function paymentIdFor(row, snapshot) { return opaqueId("payment", snapshot.kind, snapshot.groupId, row.membershipId, snapshot.conceptId, snapshot.kind === "MONTHLY" ? snapshot.periodKey : snapshot.occurrenceKey); }
  function rowPayload(intent, membershipId) { const exception = intent.exceptions.find((item) => item.membershipId === membershipId); return Object.freeze({ membershipId, appliedAmountMinor: exception?.amountMinor ?? intent.baseAmountMinor, ...(exception ? { exceptionReason: exception.reason } : {}) }); }
  function hydrateIntent(data) {
    try {
      const monthly = data?.kind === "MONTHLY"; const fields = ["actorUserId", "groupId", "idempotencyKeyHash", "requestHash", "conceptSnapshot", "kind", "dueDate", "baseAmountMinor", "exceptions", monthly ? "periodKey" : "occurrenceKey", "membershipIds", "status", "createdAt", "updatedAt", "schemaVersion"];
      if (!exact(data, fields) || data.schemaVersion !== 1 || !["PENDING", "COMPLETE"].includes(data.status) || !/^[a-f0-9]{64}$/.test(data.idempotencyKeyHash) || !/^[a-f0-9]{64}$/.test(data.requestHash) || !iso(data.createdAt) || !iso(data.updatedAt)) throw new Error();
      requireId(data.actorUserId); requireId(data.groupId); requireKind(data.kind); requireDueDate(data.dueDate); requireAmount(data.baseAmountMinor);
      if (!exact(data.conceptSnapshot, ["conceptId", "version", "name", "kind", "currency", "defaultAmountMinor"]) || data.conceptSnapshot.kind !== data.kind || data.conceptSnapshot.currency !== "ARS" || normalizeConceptName(data.conceptSnapshot.name) !== data.conceptSnapshot.name) throw new Error(); requireId(data.conceptSnapshot.conceptId); requireVersion(data.conceptSnapshot.version); requireAmount(data.conceptSnapshot.defaultAmountMinor);
      if (!Array.isArray(data.membershipIds) || data.membershipIds.length < 1 || data.membershipIds.length > 50 || new Set(data.membershipIds).size !== data.membershipIds.length) throw new Error(); data.membershipIds.forEach(requireId);
      if (!Array.isArray(data.exceptions) || data.exceptions.length > 50) throw new Error(); for (const item of data.exceptions) { if (!exact(item, ["membershipId", "amountMinor", "reason"]) || !data.membershipIds.includes(item.membershipId) || normalizeExceptionReason(item.reason) !== item.reason) throw new Error(); requireId(item.membershipId); requireAmount(item.amountMinor); }
      if (monthly ? !/^\d{4}-(0[1-9]|1[0-2])$/.test(data.periodKey) : requireId(data.occurrenceKey) !== data.occurrenceKey) throw new Error();
      return Object.freeze(data);
    } catch (cause) { throw new PaymentIncompatibleStateError({ cause }); }
  }
  function hydrateRow(data, membershipId) {
    try {
      const hasException = Object.hasOwn(data || {}, "exceptionReason"); const hasPayment = Object.hasOwn(data || {}, "paymentId"); const hasError = Object.hasOwn(data || {}, "errorCode"); const fields = ["membershipId", "appliedAmountMinor", ...(hasException ? ["exceptionReason"] : []), "payloadHash", "status", ...(hasPayment ? ["paymentId"] : []), ...(hasError ? ["errorCode"] : []), "createdAt", "updatedAt", "schemaVersion"];
      if (!exact(data, fields) || data.membershipId !== membershipId || data.schemaVersion !== 1 || !["PENDING", "UNCERTAIN", "CREATED", "EXISTING", "FAILED"].includes(data.status) || !/^[a-f0-9]{64}$/.test(data.payloadHash) || !iso(data.createdAt) || !iso(data.updatedAt)) throw new Error(); requireAmount(data.appliedAmountMinor);
      if (hasException && normalizeExceptionReason(data.exceptionReason) !== data.exceptionReason) throw new Error(); if (hasPayment) requireId(data.paymentId); if (hasError && (typeof data.errorCode !== "string" || !data.errorCode)) throw new Error();
      if (["CREATED", "EXISTING"].includes(data.status) && !hasPayment) throw new Error(); if (data.status === "FAILED" && !hasError) throw new Error(); if (["PENDING", "UNCERTAIN"].includes(data.status) && (hasPayment || hasError)) throw new Error();
      return Object.freeze(data);
    } catch (cause) { throw new PaymentIncompatibleStateError({ cause }); }
  }
  function persistedPayment(doc) {
    if (!doc.exists) return null; const data = doc.data();
    try {
      const hasPeriod = Object.hasOwn(data || {}, "periodKey"); const hasOccurrence = Object.hasOwn(data || {}, "occurrenceKey"); const hasException = Object.hasOwn(data || {}, "exceptionReason");
      const economic = [2, 3, 4, 5].includes(data?.schemaVersion) ? ["confirmedIncomeMinor", "reversedIncomeMinor", "netConfirmedIncomeMinor", "balanceMinor", "economicState", "economicRevision"] : [];
      const voided = data?.lifecycle === "VOIDED" ? ["lifecycle", "voidedAmountMinor", "voidReasonCode", "voidExplanation", "voidedAt", "voidedByAccountId"] : [];
      const corrected = data?.schemaVersion === 4 || (data?.schemaVersion === 5 && data?.principalCorrectionCount > 0);
      const correction = corrected ? ["currentPrincipalMinor", "principalCorrectionCount", "lastPrincipalCorrectionId", "lastCorrectedAt"] : data?.schemaVersion === 5 ? ["currentPrincipalMinor", "principalCorrectionCount"] : [];
      const waiver = data?.schemaVersion === 5 ? ["grossWaivedAmountMinor", "reversedWaivedAmountMinor", "currentWaivedAmountMinor", "waiverEventCount", "waiverHistoryRevision", "latestWaiverEventId", "latestWaiverEventAt"] : [];
      const fields = ["groupId", "membershipId", "personId", "seasonId", "conceptId", "conceptSnapshot", "amountMinor", "dueDate", "estado", "generationIntentId", "payloadHash", "createdAt", "schemaVersion", hasPeriod ? "periodKey" : "occurrenceKey", ...(hasException ? ["exceptionReason"] : []), ...economic, ...correction, ...waiver, ...voided];
      if (hasPeriod === hasOccurrence || !exact(data, fields) || ![1, 2, 3, 4, 5].includes(data.schemaVersion) || !/^[a-f0-9]{64}$/.test(data.payloadHash) || !iso(data.createdAt)) throw new Error();
      for (const id of [data.groupId, data.membershipId, data.personId, data.seasonId, data.conceptId, data.generationIntentId]) requireId(id); requireAmount(data.amountMinor); requireDueDate(data.dueDate);
      if (!exact(data.conceptSnapshot, ["version", "name", "kind", "currency", "defaultAmountMinor"]) || data.conceptSnapshot.currency !== "ARS") throw new Error(); requireVersion(data.conceptSnapshot.version); requireKind(data.conceptSnapshot.kind); requireAmount(data.conceptSnapshot.defaultAmountMinor);
      if (normalizeConceptName(data.conceptSnapshot.name) !== data.conceptSnapshot.name) throw new Error();
      if (hasPeriod && (data.conceptSnapshot.kind !== "MONTHLY" || !/^\d{4}-(0[1-9]|1[0-2])$/.test(data.periodKey))) throw new Error(); if (hasOccurrence && (data.conceptSnapshot.kind !== "ONE_TIME" || requireId(data.occurrenceKey) !== data.occurrenceKey)) throw new Error();
      if (hasException && normalizeExceptionReason(data.exceptionReason) !== data.exceptionReason) throw new Error();
      if (data.schemaVersion === 1) {
        if (data.estado !== "PENDING") throw new Error();
        return Object.freeze({ paymentId: doc.id, ...data, confirmedIncomeMinor: 0, reversedIncomeMinor: 0,
          netConfirmedIncomeMinor: 0, balanceMinor: data.amountMinor, economicState: "PENDING", economicRevision: 1 });
      }
      for (const field of ["confirmedIncomeMinor", "reversedIncomeMinor", "netConfirmedIncomeMinor", "balanceMinor", "economicRevision"]) if (!Number.isSafeInteger(data[field]) || data[field] < 0) throw new Error();
      const currentPrincipalMinor = [4, 5].includes(data.schemaVersion) ? requireAmount(data.currentPrincipalMinor) : data.amountMinor;
      if (data.schemaVersion === 4 && (!Number.isSafeInteger(data.principalCorrectionCount) || data.principalCorrectionCount < 1 || requireId(data.lastPrincipalCorrectionId) !== data.lastPrincipalCorrectionId || !iso(data.lastCorrectedAt))) throw new Error();
      let grossWaivedAmountMinor = 0; let reversedWaivedAmountMinor = 0; let currentWaivedAmountMinor = 0;
      if (data.schemaVersion === 5) {
        if (!Number.isSafeInteger(data.principalCorrectionCount) || data.principalCorrectionCount < 0 || (data.principalCorrectionCount === 0 ? corrected : !corrected)) throw new Error();
        for (const field of ["grossWaivedAmountMinor", "reversedWaivedAmountMinor", "currentWaivedAmountMinor", "waiverEventCount", "waiverHistoryRevision"]) if (!Number.isSafeInteger(data[field]) || data[field] < 0) throw new Error();
        grossWaivedAmountMinor = data.grossWaivedAmountMinor; reversedWaivedAmountMinor = data.reversedWaivedAmountMinor; currentWaivedAmountMinor = data.currentWaivedAmountMinor;
        if (data.waiverEventCount < 1 || data.waiverHistoryRevision !== data.waiverEventCount || requireId(data.latestWaiverEventId) !== data.latestWaiverEventId || !iso(data.latestWaiverEventAt)
          || reversedWaivedAmountMinor > grossWaivedAmountMinor || currentWaivedAmountMinor !== grossWaivedAmountMinor - reversedWaivedAmountMinor) throw new Error();
      }
      if (data.lifecycle === "VOIDED") {
        const { normalizeVoidExplanation, requireVoidReason } = require("../domain/payment");
        if (![3, 4].includes(data.schemaVersion) || data.estado !== "VOIDED" || data.economicState !== "VOIDED" || data.voidedAmountMinor !== currentPrincipalMinor
          || data.confirmedIncomeMinor !== 0 || data.reversedIncomeMinor !== 0 || data.netConfirmedIncomeMinor !== 0 || data.balanceMinor !== 0
          || requireVoidReason(data.voidReasonCode) !== data.voidReasonCode || normalizeVoidExplanation(data.voidExplanation) !== data.voidExplanation
          || !iso(data.voidedAt) || requireId(data.voidedByAccountId) !== data.voidedByAccountId) throw new Error();
        return Object.freeze({ paymentId: doc.id, ...data, currentPrincipalMinor });
      }
      if (data.economicRevision < 2 || data.netConfirmedIncomeMinor !== data.confirmedIncomeMinor - data.reversedIncomeMinor
        || data.balanceMinor !== currentPrincipalMinor - data.netConfirmedIncomeMinor - currentWaivedAmountMinor || data.balanceMinor < 0
        || !["PENDING", "PARTIAL", "SETTLED"].includes(data.economicState) || data.estado !== data.economicState) throw new Error();
      return Object.freeze({ paymentId: doc.id, ...data, currentPrincipalMinor, grossWaivedAmountMinor, reversedWaivedAmountMinor, currentWaivedAmountMinor, waiverEventCount: data.waiverEventCount || 0, waiverHistoryRevision: data.waiverHistoryRevision || 0 });
    } catch (cause) { if (cause instanceof PaymentIncompatibleStateError) throw cause; throw new PaymentIncompatibleStateError({ cause }); }
  }
  function economicShape(payment) { const { paymentId, createdAt, generationIntentId, payloadHash, schemaVersion, estado,
    confirmedIncomeMinor, reversedIncomeMinor, netConfirmedIncomeMinor, balanceMinor, economicState, economicRevision,
    currentPrincipalMinor, principalCorrectionCount, lastPrincipalCorrectionId, lastCorrectedAt,
    grossWaivedAmountMinor, reversedWaivedAmountMinor, currentWaivedAmountMinor, waiverEventCount, waiverHistoryRevision, latestWaiverEventId, latestWaiverEventAt, ...shape } = payment; return shape; }
  function expectedPayment(intent, row, eligibility) { return { groupId: intent.groupId, membershipId: row.membershipId, personId: eligibility.personId, seasonId: eligibility.seasonId, conceptId: intent.conceptSnapshot.conceptId, conceptSnapshot: { version: intent.conceptSnapshot.version, name: intent.conceptSnapshot.name, kind: intent.conceptSnapshot.kind, currency: "ARS", defaultAmountMinor: intent.conceptSnapshot.defaultAmountMinor }, amountMinor: row.appliedAmountMinor, ...(row.exceptionReason ? { exceptionReason: row.exceptionReason } : {}), dueDate: intent.dueDate, ...(intent.kind === "MONTHLY" ? { periodKey: intent.periodKey } : { occurrenceKey: intent.occurrenceKey }) };
  }

  async function evaluateMembership(transaction, input) { return membershipCapability.evaluate(transaction, input); }

  function terminal(row) { return ["CREATED", "EXISTING", "FAILED"].includes(row?.status); }
  function publicRow(row, payment) { return Object.freeze({ membershipId: row.membershipId, outcome: terminal(row) ? row.status : "PENDING_RECOVERY", ...(row.errorCode ? { errorCode: row.errorCode } : {}), ...(payment ? { payment: paymentDto(payment, { owner: true }) } : {}) }); }
  async function claimIntent(userId, input) {
    const intentId = opaqueId("payment-generation", userId, input.groupId, input.generationIdempotencyKey); const expectedHash = hash(input); const intentRef = intents.doc(intentId);
    try { return await db.runTransaction(async (transaction) => {
      const existing = await transaction.get(intentRef); const group = await ownedGroup(transaction, userId, input.groupId, { active: !existing.exists });
      if (existing.exists) { const data = hydrateIntent(existing.data()); if (data.actorUserId !== userId || data.groupId !== input.groupId || data.requestHash !== expectedHash) throw new PaymentIdempotencyConflictError(); return Object.freeze({ intentId, intent: data, group }); }
      const conceptSnapshot = await transaction.get(concepts.doc(input.conceptId)); const concept = conceptSnapshot.exists ? hydrateConcept(conceptSnapshot.id, conceptSnapshot.data()) : null; assertConcept(concept, input.groupId, { active: true, version: input.expectedConceptVersion, kind: input.kind });
      if (input.baseAmountMinor !== concept.defaultAmountMinor) throw new PaymentConceptVersionStaleError();
      if (input.kind === "ONE_TIME") { const occurrenceSnapshot = await transaction.get(occurrences.doc(input.occurrenceKey)); const occurrence = occurrenceSnapshot.exists ? hydrateOccurrence(occurrenceSnapshot.id, occurrenceSnapshot.data()) : null; if (!occurrence || occurrence.groupId !== input.groupId || occurrence.conceptId !== input.conceptId) throw new PaymentOccurrenceNotAvailableError(); }
      const timestamp = now(); const data = { actorUserId: userId, groupId: input.groupId, idempotencyKeyHash: hash(input.generationIdempotencyKey), requestHash: expectedHash, conceptSnapshot: { conceptId: concept.conceptId, version: concept.version, name: concept.name, kind: concept.kind, currency: "ARS", defaultAmountMinor: concept.defaultAmountMinor }, kind: input.kind, dueDate: input.dueDate, baseAmountMinor: input.baseAmountMinor, exceptions: input.exceptions, ...(input.kind === "MONTHLY" ? { periodKey: input.periodKey } : { occurrenceKey: input.occurrenceKey }), membershipIds: input.membershipIds, status: "PENDING", createdAt: timestamp, updatedAt: timestamp, schemaVersion: 1 };
      transaction.create(intentRef, data); for (const membershipId of input.membershipIds) { const row = rowPayload(data, membershipId); transaction.create(intentRef.collection("rows").doc(membershipId), { ...row, payloadHash: hash({ ...row, conceptSnapshot: data.conceptSnapshot, dueDate: data.dueDate, kind: data.kind, periodKey: data.periodKey, occurrenceKey: data.occurrenceKey }), status: "PENDING", createdAt: timestamp, updatedAt: timestamp, schemaVersion: 1 }); }
      return Object.freeze({ intentId, intent: data, group });
    }); } catch (error) { throw map(error); }
  }

  async function processRow(userId, intentId, intent, membershipId) {
    const intentRef = intents.doc(intentId); const rowRef = intentRef.collection("rows").doc(membershipId);
    try {
      if (typeof testHooks.beforeRowTransaction === "function") await testHooks.beforeRowTransaction({ userId, intentId, membershipId });
      const result = await db.runTransaction(async (transaction) => {
        await ownedGroup(transaction, userId, intent.groupId, { active: false }); const rowSnapshot = await transaction.get(rowRef); if (!rowSnapshot.exists) throw new PaymentIncompatibleStateError(); const row = hydrateRow(rowSnapshot.data(), membershipId);
        const paymentId = paymentIdFor(row, { ...intent, conceptId: intent.conceptSnapshot.conceptId }); const paymentRef = payments.doc(paymentId); const paymentSnapshot = await transaction.get(paymentRef); const existingPayment = persistedPayment(paymentSnapshot);
        if (terminal(row)) return publicRow(row, row.paymentId ? existingPayment : null);
        if (existingPayment && existingPayment.generationIntentId === intentId && existingPayment.payloadHash === row.payloadHash) { const timestamp = now(); transaction.update(rowRef, { status: "CREATED", paymentId, updatedAt: timestamp }); return publicRow({ ...row, status: "CREATED" }, existingPayment); }
        const groupSnapshot = await transaction.get(db.collection("groups").doc(intent.groupId)); let group; try { group = groupSnapshot.exists ? hydrateGroup(groupSnapshot.id, groupSnapshot.data()) : null; } catch (cause) { throw new PaymentIncompatibleStateError({ cause }); }
        if (!group || group.ownerId !== userId) throw new PaymentGroupNotAccessibleError();
        const fail = (errorCode, payment = null) => { const timestamp = now(); transaction.update(rowRef, { status: "FAILED", errorCode, ...(payment ? { paymentId: payment.paymentId } : {}), updatedAt: timestamp }); return publicRow({ ...row, status: "FAILED", errorCode }, payment); };
        if (group.estado !== "activo") return fail("GROUP_NOT_OPERATIONAL");
        const conceptSnapshot = await transaction.get(concepts.doc(intent.conceptSnapshot.conceptId)); const concept = conceptSnapshot.exists ? hydrateConcept(conceptSnapshot.id, conceptSnapshot.data()) : null;
        if (!concept || concept.groupId !== intent.groupId || concept.kind !== intent.kind) return fail("CHARGE_CONCEPT_NOT_AVAILABLE"); if (concept.estado !== "ACTIVE") return fail("CHARGE_CONCEPT_DEACTIVATED");
        let occurrence = null; if (intent.kind === "ONE_TIME") { const snapshot = await transaction.get(occurrences.doc(intent.occurrenceKey)); occurrence = snapshot.exists ? hydrateOccurrence(snapshot.id, snapshot.data()) : null; if (!occurrence || occurrence.groupId !== intent.groupId || occurrence.conceptId !== concept.conceptId) return fail("OCCURRENCE_NOT_AVAILABLE"); }
        const eligibility = await evaluateMembership(transaction, { membershipId, groupId: intent.groupId, kind: intent.kind, periodKey: intent.periodKey });
        if (eligibility.outcome !== "ELIGIBLE") return fail(eligibility.outcome === "SEASON_CLOSED" ? "OPEN_SEASON_REQUIRED" : eligibility.outcome === "NOT_OVERLAPPING" ? "MEMBERSHIP_VALIDITY_NOT_OVERLAPPING" : eligibility.outcome === "NOT_ACTIVE" ? "MEMBERSHIP_NOT_ELIGIBLE" : "MEMBERSHIP_VALIDITY_UNPROVABLE");
        const expected = expectedPayment(intent, row, eligibility);
        if (existingPayment?.lifecycle === "VOIDED") return fail("OBLIGATION_VOIDED", existingPayment);
        if (existingPayment) return stable(economicShape(existingPayment)) === stable(expected) ? (() => { const timestamp = now(); transaction.update(rowRef, { status: "EXISTING", paymentId, updatedAt: timestamp }); return publicRow({ ...row, status: "EXISTING" }, existingPayment); })() : fail("OBLIGATION_PAYLOAD_CONFLICT", existingPayment);
        const timestamp = now(); const created = { ...expected, estado: "PENDING", generationIntentId: intentId, payloadHash: row.payloadHash, createdAt: timestamp, schemaVersion: 1 }; transaction.create(paymentRef, created); transaction.update(rowRef, { status: "CREATED", paymentId, updatedAt: timestamp }); if (occurrence?.estado === "UNUSED") transaction.update(occurrences.doc(occurrence.occurrenceKey), { estado: "USED", firstUsedAt: timestamp }); return publicRow({ ...row, status: "CREATED" }, { paymentId, ...created });
      });
      if (typeof testHooks.afterRowCommit === "function") await testHooks.afterRowCommit({ userId, intentId, membershipId, result });
      return result;
    } catch (error) {
      const mapped = map(error); if (!(mapped instanceof PaymentDependencyUnavailableError)) throw mapped;
      try { await db.runTransaction(async (transaction) => { const snapshot = await transaction.get(rowRef); if (snapshot.exists && !terminal(snapshot.data())) transaction.update(rowRef, { status: "UNCERTAIN", updatedAt: now() }); }); } catch (_) { /* PENDING remains recoverable. */ }
      return Object.freeze({ membershipId, outcome: "PENDING_RECOVERY" });
    }
  }

  async function generate(userId, input) {
    const claimed = await claimIntent(userId, input); const rows = [];
    if (typeof testHooks.afterClaim === "function") await testHooks.afterClaim({ userId, intentId: claimed.intentId, intent: claimed.intent });
    for (const membershipId of claimed.intent.membershipIds) rows.push(await processRow(userId, claimed.intentId, claimed.intent, membershipId));
    const complete = rows.every((row) => row.outcome !== "PENDING_RECOVERY");
    if (complete) { try { await intents.doc(claimed.intentId).update({ status: "COMPLETE", updatedAt: now() }); } catch (_) { /* rows are authoritative */ } }
    return Object.freeze({ generationIntentId: claimed.intentId, complete, rows: Object.freeze(rows) });
  }

  async function listCandidates(userId, input) {
    try { return await db.runTransaction(async (transaction) => {
      await ownedGroup(transaction, userId, input.groupId); const seasonQuery = db.collection("seasons").where("groupId", "==", input.groupId).where("estado", "==", "abierta").limit(2); const seasonSnapshot = await transaction.get(seasonQuery); if (seasonSnapshot.size !== 1) throw new PaymentError("OPEN_SEASON_REQUIRED"); const season = hydrateSeason(seasonSnapshot.docs[0].id, seasonSnapshot.docs[0].data());
      const scope = { contract: "monthly-candidates", userId, groupId: input.groupId, seasonId: season.seasonId, periodKey: input.periodKey, pageSize: input.pageSize }; const anchor = readCursor(input.cursor, scope); const bounds = monthBounds(input.periodKey);
      let query = db.collection("memberships").where("groupId", "==", input.groupId).where("seasonId", "==", season.seasonId).where("estado", "in", ["activa", "finalizada"]).where("fechaIngreso", "<", Timestamp.fromDate(bounds.next)).orderBy("fechaIngreso", "asc").orderBy("__name__", "asc");
      if (anchor) { const doc = await transaction.get(db.collection("memberships").doc(anchor.id)); if (!doc.exists || doc.data()?.groupId !== input.groupId || doc.data()?.seasonId !== season.seasonId || iso(doc.data()?.fechaIngreso) !== anchor.joinedAt) throw new PaymentConcurrentModificationError(); query = query.startAfter(doc.data().fechaIngreso, anchor.id); }
      const snapshot = await transaction.get(query.limit(input.pageSize + 1)); const docs = snapshot.docs.slice(0, input.pageSize); const items = [];
      for (const doc of docs) { const candidate = membershipCapability.candidateFromSnapshot(doc); if (candidate.outcome === "UNPROVABLE") { items.push({ membershipId: doc.id, membershipState: "FINALIZED", joinedAt: iso(doc.data()?.fechaIngreso), person: { status: "UNAVAILABLE" }, eligibility: "UNPROVABLE" }); continue; } const eligibility = await evaluateMembership(transaction, { membershipId: doc.id, groupId: input.groupId, kind: "MONTHLY", periodKey: input.periodKey }); const person = await personPresentation.get(transaction, candidate.personId); items.push({ membershipId: doc.id, membershipState: candidate.membershipState, joinedAt: candidate.joinedAt, ...(candidate.leftAt ? { leftAt: candidate.leftAt } : {}), person, eligibility: eligibility.outcome === "ELIGIBLE" ? "ELIGIBLE" : eligibility.outcome === "NOT_OVERLAPPING" ? "NOT_OVERLAPPING" : "UNPROVABLE" }); }
      const last = docs.at(-1); return Object.freeze({ items: Object.freeze(items), ...(snapshot.size > input.pageSize ? { nextCursor: cursor(scope, { joinedAt: iso(last.data().fechaIngreso), id: last.id }) } : {}) });
    }); } catch (error) { throw map(error); }
  }

  async function listPayments(userId, input, own) {
    try { return await db.runTransaction(async (transaction) => {
      let field; let value; let group = null;
      if (own) { const user = await account(transaction, userId, true); try { await identityAuthorization.compareSubject({ unitOfWork: transaction, accountId: userId, personId: user.personaId, operation: "PAYMENT_LIST_OWN_SUBJECT" }); } catch { /* shadow evaluation cannot alter the effective legacy response */ } field = "personId"; value = await assignedPersonIds({ identityAuthorization, unitOfWork: transaction, accountId: userId }) || user.personaId; }
      else { group = await economicGroup(transaction, userId, input.groupId); field = "groupId"; value = input.groupId; }
      const status = input.status || (input.economicStates ? "OPEN" : null);
      const scope = { contract: own ? "my-obligations" : "group-obligations", userId, ...(group ? { groupId: group.groupId } : { personId: value }), status, economicStates: input.economicStates || null, pageSize: input.pageSize }; const anchor = readCursor(input.cursor, scope);
      let query = payments.where(field, Array.isArray(value) && value.length > 1 ? "in" : "==", Array.isArray(value) ? (value.length > 1 ? value : value[0]) : value);
      if (status === "VOIDED") query = query.where("estado", "==", "VOIDED").orderBy("voidedAt", "desc").orderBy("__name__", "desc");
      else { if (status === "OPEN" || input.economicStates) query = query.where("estado", "in", ["PENDING", "PARTIAL"]); else if (status === "SETTLED") query = query.where("estado", "==", "SETTLED"); query = query.orderBy("dueDate", "desc").orderBy("__name__", "desc"); }
      if (anchor) { const doc = await transaction.get(payments.doc(anchor.id)); const anchorValue = status === "VOIDED" ? iso(doc.data()?.voidedAt) : doc.data()?.dueDate; if (!doc.exists || (Array.isArray(value) ? !value.includes(doc.data()?.[field]) : doc.data()?.[field] !== value) || anchorValue !== anchor.value || (status === "VOIDED" ? doc.data()?.estado !== "VOIDED" : status === "OPEN" ? !["PENDING", "PARTIAL"].includes(doc.data()?.estado) : status === "SETTLED" && doc.data()?.estado !== "SETTLED")) throw new PaymentConcurrentModificationError(); query = query.startAfter(status === "VOIDED" ? doc.data().voidedAt : anchor.value, anchor.id); }
      const snapshot = await transaction.get(query.limit(input.pageSize + 1)); const docs = snapshot.docs.slice(0, input.pageSize); const items = [];
      for (const doc of docs) {
        const payment = persistedPayment(doc); const person = own ? undefined : await personPresentation.get(transaction, payment.personId);
        let groupName;
        if (own) {
          const presentedGroup = await groupPresentation.get({ unitOfWork: transaction, groupId: payment.groupId });
          if (presentedGroup.status !== "AVAILABLE") throw new PaymentIncompatibleStateError();
          groupName = presentedGroup.name;
        }
        const treasury = !own && group.ownerId !== userId;
        items.push(paymentDto(payment, { owner: !own, treasury, person, groupName }));
      }
      const last = docs.at(-1); const anchorValue = last ? (status === "VOIDED" ? iso(last.data().voidedAt) : last.data().dueDate) : null; return Object.freeze({ items: Object.freeze(items), ...(snapshot.size > input.pageSize ? { nextCursor: cursor(scope, { value: anchorValue, id: last.id }) } : {}) });
    }); } catch (error) { throw map(error); }
  }

  async function listMyMembershipObligations(userId, input) {
    try { return await db.runTransaction(async (transaction) => {
      const user = await account(transaction, userId, true);
      const membershipSnapshot = await transaction.get(db.collection("memberships").doc(input.membershipId)); const membership = membershipSnapshot.data();
      if (membershipSnapshot.exists && typeof membership?.personId === "string") { try { await identityAuthorization.compareSubject({ unitOfWork: transaction, accountId: userId, personId: membership.personId, operation: "PAYMENT_MEMBERSHIP_SUBJECT" }); } catch { /* shadow evaluation cannot alter the effective legacy response */ } }
      const effectiveSubject = membershipSnapshot.exists
        ? await assertEffectivePerson({ identityAuthorization, unitOfWork: transaction, accountId: userId, personId: membership.personId }) : null;
      const identityAllowed = effectiveSubject?.access === "CONSOLIDATED_REQUIRED" ? effectiveSubject.allowed : membership?.personId === user.personaId;
      if (!membershipSnapshot.exists || membership?.estado !== "activa" || (!identityAllowed && membership.personId !== user.personaId) || membership.groupId !== input.groupId || typeof membership.seasonId !== "string") throw new PaymentNotAccessibleError();
      const [groupSnapshot, seasonSnapshot] = await Promise.all([
        transaction.get(db.collection("groups").doc(input.groupId)),
        transaction.get(db.collection("seasons").doc(membership.seasonId)),
      ]);
      const groupData = groupSnapshot.data(); const seasonData = seasonSnapshot.data();
      if (!groupSnapshot.exists || groupData?.estado !== "activo" || typeof groupData.nombre !== "string" || !seasonSnapshot.exists || seasonData?.groupId !== input.groupId || seasonData.estado !== "abierta") throw new PaymentNotAccessibleError();
      const scope = { contract: "my-membership-obligations-v1", accountId: userId, personId: user.personaId, groupId: input.groupId, seasonId: membership.seasonId, membershipId: input.membershipId, states: ["PENDING", "PARTIAL"], order: "dueDate:desc,__name__:desc", pageSize: input.pageSize };
      const anchor = readCursor(input.cursor, scope);
      let query = payments.where("membershipId", "==", input.membershipId).where("estado", "in", ["PENDING", "PARTIAL"]).orderBy("dueDate", "desc").orderBy("__name__", "desc");
      if (anchor) {
        if (!exact(anchor, ["dueDate", "id"]) || typeof anchor.dueDate !== "string" || typeof anchor.id !== "string" || !anchor.id) throw new PaymentConcurrentModificationError();
        const anchorPayment = persistedPayment(await transaction.get(payments.doc(anchor.id)));
        if (!anchorPayment || anchorPayment.membershipId !== input.membershipId || anchorPayment.personId !== user.personaId || anchorPayment.groupId !== input.groupId || anchorPayment.seasonId !== membership.seasonId || anchorPayment.dueDate !== anchor.dueDate || !["PENDING", "PARTIAL"].includes(anchorPayment.economicState) || anchorPayment.balanceMinor <= 0) throw new PaymentConcurrentModificationError();
        query = query.startAfter(anchor.dueDate, anchor.id);
      }
      const snapshot = await transaction.get(query.limit(input.pageSize + 1)); const docs = snapshot.docs.slice(0, input.pageSize); const items = [];
      for (const doc of docs) {
        const payment = persistedPayment(doc);
        if (!payment || payment.membershipId !== input.membershipId || payment.personId !== membership.personId || payment.groupId !== input.groupId || payment.seasonId !== membership.seasonId || !["PENDING", "PARTIAL"].includes(payment.economicState) || payment.balanceMinor <= 0) throw new PaymentIncompatibleStateError();
        items.push(paymentDto(payment, { owner: false, groupName: groupData.nombre }));
      }
      const pendingNoticeEvidence = await subjectPendingNotices.find({ unitOfWork: transaction, personId: user.personaId, groupId: input.groupId,
        seasonId: membership.seasonId, membershipId: input.membershipId, paymentIds: items.map((item) => item.paymentId) });
      const enrichedItems = items.map((item) => Object.freeze({ ...item, pendingNoticeEvidence: pendingNoticeEvidence.evidence.get(item.paymentId) }));
      const last = docs.at(-1);
      return Object.freeze({ items: Object.freeze(enrichedItems), pendingNoticeCoverage: pendingNoticeEvidence.coverage,
        ...(snapshot.size > input.pageSize && last ? { nextCursor: cursor(scope, { dueDate: last.data().dueDate, id: last.id }) } : {}) });
    }); } catch (error) { throw map(error); }
  }

  function prearchive(payment, group) { return group.estado === "activo" || (group.estado === "archivado" && iso(group.archivedAt) && payment.createdAt.toMillis() <= group.archivedAt.toMillis() && typeof payment.generationIntentId === "string" && /^[a-f0-9]{64}$/.test(payment.payloadHash)); }
  function voidResource(payment) { return Object.freeze({ paymentId: payment.paymentId, groupId: payment.groupId, membershipId: payment.membershipId, amountMinor: payment.amountMinor, currentPrincipalMinor: payment.currentPrincipalMinor ?? payment.amountMinor, balanceMinor: 0, estado: "VOIDED", lifecycle: "VOIDED", economicRevision: payment.economicRevision, voidedAmountMinor: payment.voidedAmountMinor, voidReasonCode: payment.voidReasonCode, voidExplanation: payment.voidExplanation, voidedAt: iso(payment.voidedAt) }); }
  async function voidPayment(userId, input) {
    const operation = "VOID_PAYMENT_OBLIGATION"; const rid = receiptId(userId, input.groupId, operation, input.idempotencyKey); const receiptRef = receipts.doc(rid); const expectedHash = requestHash(input);
    try {
      const result = await db.runTransaction(async (transaction) => {
        const [receiptSnapshot, paymentSnapshot] = await Promise.all([transaction.get(receiptRef), transaction.get(payments.doc(input.paymentId))]);
        const stored = voidReceipt(receiptSnapshot); const payment = persistedPayment(paymentSnapshot);
        const group = await ownedGroup(transaction, userId, input.groupId, { active: false });
        if (!payment || payment.groupId !== input.groupId) throw new PaymentNotAccessibleError();
        if (stored) {
          if (stored.actorUserId !== userId || stored.groupId !== input.groupId || stored.paymentId !== input.paymentId || stored.requestHash !== expectedHash) throw new PaymentIdempotencyConflictError();
          if (payment.lifecycle !== "VOIDED" || payment.economicRevision < stored.toEconomicRevision || payment.voidedByAccountId !== userId) throw new PaymentIncompatibleStateError();
          return Object.freeze({ outcome: "EXISTING", recovered: true, resource: voidResource(payment) });
        }
        if (payment.lifecycle === "VOIDED") throw new PaymentIncompatibleStateError();
        if (!prearchive(payment, group)) throw new PaymentNotPrearchiveError();
        if (payment.economicRevision !== input.expectedEconomicRevision) throw new PaymentVoidStaleError();
        if ((payment.waiverEventCount || 0) > 0) throw new PaymentHasWaiverHistoryError();
        const principalBase = payment.currentPrincipalMinor ?? payment.amountMinor;
        if (payment.economicState !== "PENDING" || payment.confirmedIncomeMinor !== 0 || payment.reversedIncomeMinor !== 0 || payment.netConfirmedIncomeMinor !== 0 || payment.balanceMinor !== principalBase) throw new PaymentNotVoidableError();
        const applications = await transaction.get(payments.doc(input.paymentId).collection("deliveryApplications"));
        if (!applications.empty) throw new PaymentNotVoidableError();
        const guardRef = db.collection("paymentReceiptCandidateGuards").doc(opaqueId("payment-receipt-candidate-guard", input.groupId, payment.membershipId)); const guardSnapshot = await transaction.get(guardRef); const guard = guardSnapshot.data();
        if (guardSnapshot.exists && (guard?.guardId !== guardRef.id || guard.groupId !== input.groupId || guard.membershipId !== payment.membershipId || guard.schemaVersion !== 1 || !Number.isSafeInteger(guard.revision) || guard.revision < 1)) throw new PaymentIncompatibleStateError();
        const notices = await transaction.get(db.collection("paymentDeliveries").where("membershipId", "==", payment.membershipId).where("decisionState", "==", "REPORTED").orderBy("__name__", "asc"));
        for (const doc of notices.docs) { const notice = doc.data(); if (notice?.groupId !== input.groupId || notice.membershipId !== payment.membershipId || notice.decisionState !== "REPORTED" || !Array.isArray(notice.lines)) throw new PaymentIncompatibleStateError(); if (notice.lines.some((line) => line?.paymentId === input.paymentId)) throw new PaymentPendingNoticeError(); }
        if (typeof testHooks.afterVoidReads === "function") await testHooks.afterVoidReads({ transaction, payment, guardRef });
        const at = now(); const changes = { lifecycle: "VOIDED", voidedAmountMinor: principalBase, voidReasonCode: input.reasonCode, voidExplanation: input.explanation, voidedAt: at, voidedByAccountId: userId, balanceMinor: 0, economicState: "VOIDED", estado: "VOIDED", economicRevision: payment.economicRevision + 1, confirmedIncomeMinor: 0, reversedIncomeMinor: 0, netConfirmedIncomeMinor: 0, schemaVersion: payment.schemaVersion === 4 ? 4 : 3 };
        transaction.update(payments.doc(input.paymentId), changes);
        transaction.set(guardRef, guardSnapshot.exists ? { ...guard, revision: guard.revision + 1, updatedAt: at } : { guardId: guardRef.id, groupId: input.groupId, membershipId: payment.membershipId, revision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 });
        transaction.create(receiptRef, { actorUserId: userId, groupId: input.groupId, operation, idempotencyKeyHash: hash(input.idempotencyKey), requestHash: expectedHash, paymentId: input.paymentId, outcome: "VOIDED", fromEconomicRevision: payment.economicRevision, toEconomicRevision: payment.economicRevision + 1, completedAt: at, schemaVersion: 2 });
        return Object.freeze({ outcome: "VOIDED", recovered: false, resource: voidResource({ ...payment, ...changes }) });
      });
      if (typeof testHooks.afterVoidCommit === "function") await testHooks.afterVoidCommit(result);
      return result;
    } catch (error) { const mapped = map(error); if (mapped instanceof PaymentDependencyUnavailableError) return Object.freeze({ outcome: "PENDING_RECOVERY" }); throw mapped; }
  }

  function correctionResource(payment, correction) {
    return Object.freeze({ paymentId: payment.paymentId, groupId: payment.groupId, originalPrincipalMinor: payment.amountMinor,
      currentPrincipalMinor: payment.currentPrincipalMinor, netConfirmedIncomeMinor: payment.netConfirmedIncomeMinor,
      balanceMinor: payment.balanceMinor, estado: payment.economicState, economicRevision: payment.economicRevision,
      correction: { correctionId: correction.correctionId, fromPrincipalMinor: correction.fromPrincipalMinor,
        toPrincipalMinor: correction.toPrincipalMinor, reasonCode: correction.reasonCode, correctedAt: iso(correction.correctedAt) } });
  }
  async function correctPaymentPrincipal(userId, input) {
    const operation = "CORRECT_PAYMENT_PRINCIPAL"; const rid = receiptId(userId, input.groupId, operation, input.idempotencyKey);
    const receiptRef = receipts.doc(rid); const expectedHash = requestHash(input); const paymentRef = payments.doc(input.paymentId);
    try {
      const result = await db.runTransaction(async (transaction) => {
        const [receiptSnapshot, paymentSnapshot] = await Promise.all([transaction.get(receiptRef), transaction.get(paymentRef)]);
        const stored = correctionReceipt(receiptSnapshot); const payment = persistedPayment(paymentSnapshot);
        const group = await ownedGroup(transaction, userId, input.groupId, { active: false });
        if (!payment || payment.groupId !== input.groupId) throw new PaymentNotAccessibleError();
        if (stored) {
          if (stored.actorUserId !== userId || stored.groupId !== input.groupId || stored.paymentId !== input.paymentId || stored.requestHash !== expectedHash) throw new PaymentIdempotencyConflictError();
          const correction = hydrateCorrection(await transaction.get(paymentRef.collection("principalCorrections").doc(stored.correctionId)));
          if (!correction || correction.paymentId !== payment.paymentId || correction.groupId !== input.groupId || correction.correctedByAccountId !== userId
            || correction.fromEconomicRevision !== stored.fromEconomicRevision || correction.toEconomicRevision !== stored.toEconomicRevision
            || correction.toPrincipalMinor !== input.newPrincipalMinor || correction.reasonCode !== input.reasonCode || correction.explanation !== input.explanation
            || payment.economicRevision < stored.toEconomicRevision || ([4, 5].includes(payment.schemaVersion) && payment.principalCorrectionCount < 1)) throw new PaymentIncompatibleStateError();
          return Object.freeze({ outcome: "EXISTING", recovered: true, resource: correctionResource(payment, correction) });
        }
        if (payment.lifecycle === "VOIDED") throw new PaymentVoidedError();
        if (!prearchive(payment, group)) throw new PaymentNotPrearchiveError();
        if (payment.economicRevision !== input.expectedEconomicRevision) throw new PaymentPrincipalStaleError();
        const currentPrincipalMinor = payment.currentPrincipalMinor ?? payment.amountMinor;
        if (input.newPrincipalMinor === currentPrincipalMinor) throw new PaymentPrincipalUnchangedError();
        if (input.newPrincipalMinor < payment.netConfirmedIncomeMinor + (payment.currentWaivedAmountMinor || 0)) throw new PaymentPrincipalBelowNetIncomeError();
        const guardRef = db.collection("paymentReceiptCandidateGuards").doc(opaqueId("payment-receipt-candidate-guard", input.groupId, payment.membershipId));
        const guardSnapshot = await transaction.get(guardRef); const guard = guardSnapshot.data();
        if (guardSnapshot.exists && (guard?.guardId !== guardRef.id || guard.groupId !== input.groupId || guard.membershipId !== payment.membershipId || guard.schemaVersion !== 1 || !Number.isSafeInteger(guard.revision) || guard.revision < 1)) throw new PaymentIncompatibleStateError();
        const notices = await transaction.get(db.collection("paymentDeliveries").where("membershipId", "==", payment.membershipId).where("decisionState", "==", "REPORTED").orderBy("__name__", "asc"));
        for (const doc of notices.docs) { const notice = doc.data(); if (notice?.deliveryId !== doc.id || notice.groupId !== input.groupId || notice.membershipId !== payment.membershipId || notice.decisionState !== "REPORTED" || !Array.isArray(notice.lines)) throw new PaymentIncompatibleStateError(); if (notice.lines.some((line) => line?.paymentId === input.paymentId)) throw new PaymentPendingNoticeError(); }
        const correctionId = opaqueId("payment-principal-correction", userId, input.groupId, input.paymentId, input.idempotencyKey);
        const correctionRef = paymentRef.collection("principalCorrections").doc(correctionId);
        if ((await transaction.get(correctionRef)).exists) throw new PaymentIncompatibleStateError();
        if (typeof testHooks.afterCorrectionReads === "function") await testHooks.afterCorrectionReads({ transaction, payment, guardRef, correctionRef });
        const at = now(); const currentWaivedAmountMinor = payment.currentWaivedAmountMinor || 0;
        const balanceMinor = input.newPrincipalMinor - payment.netConfirmedIncomeMinor - currentWaivedAmountMinor;
        const economicState = payment.netConfirmedIncomeMinor + currentWaivedAmountMinor === 0 ? "PENDING" : balanceMinor === 0 ? "SETTLED" : "PARTIAL";
        const correction = { correctionId, paymentId: payment.paymentId, groupId: payment.groupId, fromPrincipalMinor: currentPrincipalMinor,
          toPrincipalMinor: input.newPrincipalMinor, deltaMinor: input.newPrincipalMinor - currentPrincipalMinor, reasonCode: input.reasonCode,
          explanation: input.explanation, correctedByAccountId: userId, fromEconomicRevision: payment.economicRevision,
          toEconomicRevision: payment.economicRevision + 1, correctedAt: at, schemaVersion: 1 };
        const changes = { currentPrincipalMinor: input.newPrincipalMinor, principalCorrectionCount: (payment.principalCorrectionCount || 0) + 1,
          lastPrincipalCorrectionId: correctionId, lastCorrectedAt: at, balanceMinor, economicState, estado: economicState,
          confirmedIncomeMinor: payment.confirmedIncomeMinor, reversedIncomeMinor: payment.reversedIncomeMinor, netConfirmedIncomeMinor: payment.netConfirmedIncomeMinor,
          economicRevision: payment.economicRevision + 1, schemaVersion: payment.schemaVersion === 5 ? 5 : 4 };
        transaction.create(correctionRef, correction); transaction.update(paymentRef, changes);
        transaction.set(guardRef, guardSnapshot.exists ? { ...guard, revision: guard.revision + 1, updatedAt: at } : { guardId: guardRef.id, groupId: input.groupId, membershipId: payment.membershipId, revision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 });
        transaction.create(receiptRef, { actorUserId: userId, groupId: input.groupId, operation, idempotencyKeyHash: hash(input.idempotencyKey), requestHash: expectedHash,
          paymentId: input.paymentId, correctionId, outcome: "CORRECTED", fromEconomicRevision: payment.economicRevision, toEconomicRevision: payment.economicRevision + 1, completedAt: at, schemaVersion: 3 });
        const updated = { ...payment, ...changes }; return Object.freeze({ outcome: "CORRECTED", recovered: false, resource: correctionResource(updated, correction) });
      });
      if (typeof testHooks.afterCorrectionCommit === "function") await testHooks.afterCorrectionCommit(result);
      return result;
    } catch (error) { const mapped = map(error); if (mapped instanceof PaymentDependencyUnavailableError) return Object.freeze({ outcome: "PENDING_RECOVERY" }); throw mapped; }
  }

  function waiverComposition(payment) {
    return Object.freeze({ paymentId: payment.paymentId, currentPrincipalMinor: payment.currentPrincipalMinor ?? payment.amountMinor,
      netConfirmedIncomeMinor: payment.netConfirmedIncomeMinor, grossWaivedAmountMinor: payment.grossWaivedAmountMinor || 0,
      reversedWaivedAmountMinor: payment.reversedWaivedAmountMinor || 0, currentWaivedAmountMinor: payment.currentWaivedAmountMinor || 0,
      balanceMinor: payment.balanceMinor, estado: payment.economicState, economicRevision: payment.economicRevision,
      waiverHistoryRevision: payment.waiverHistoryRevision || 0 });
  }
  function waiverState(principal, netIncome, currentWaived) {
    const balanceMinor = principal - netIncome - currentWaived;
    if (balanceMinor < 0) throw new PaymentIncompatibleStateError();
    return { balanceMinor, economicState: balanceMinor === 0 ? "SETTLED" : netIncome + currentWaived === 0 ? "PENDING" : "PARTIAL" };
  }
  async function assertNoReportedNotice(transaction, payment) {
    const snapshot = await transaction.get(db.collection("paymentDeliveries").where("membershipId", "==", payment.membershipId).where("decisionState", "==", "REPORTED").orderBy("__name__", "asc"));
    for (const doc of snapshot.docs) { const notice = doc.data(); if (notice?.deliveryId !== doc.id || notice.groupId !== payment.groupId || notice.membershipId !== payment.membershipId || notice.decisionState !== "REPORTED" || !Array.isArray(notice.lines)) throw new PaymentIncompatibleStateError(); if (notice.lines.some((line) => line?.paymentId === payment.paymentId)) throw new PaymentPendingNoticeError(); }
  }
  function waiverRootChanges(payment, { grossDelta = 0, reversedDelta = 0, eventId, at }) {
    const grossWaivedAmountMinor = (payment.grossWaivedAmountMinor || 0) + grossDelta;
    const reversedWaivedAmountMinor = (payment.reversedWaivedAmountMinor || 0) + reversedDelta;
    const currentWaivedAmountMinor = grossWaivedAmountMinor - reversedWaivedAmountMinor;
    const principal = payment.currentPrincipalMinor ?? payment.amountMinor; const derived = waiverState(principal, payment.netConfirmedIncomeMinor, currentWaivedAmountMinor);
    return { currentPrincipalMinor: principal, principalCorrectionCount: payment.principalCorrectionCount || 0,
      grossWaivedAmountMinor, reversedWaivedAmountMinor, currentWaivedAmountMinor,
      waiverEventCount: (payment.waiverEventCount || 0) + 1, waiverHistoryRevision: (payment.waiverHistoryRevision || 0) + 1,
      latestWaiverEventId: eventId, latestWaiverEventAt: at, balanceMinor: derived.balanceMinor,
      economicState: derived.economicState, estado: derived.economicState, economicRevision: payment.economicRevision + 1,
      confirmedIncomeMinor: payment.confirmedIncomeMinor, reversedIncomeMinor: payment.reversedIncomeMinor,
      netConfirmedIncomeMinor: payment.netConfirmedIncomeMinor, schemaVersion: 5 };
  }
  async function waivePaymentDebt(userId, input) {
    const operation = "WAIVE_PAYMENT_DEBT"; const rid = receiptId(userId, input.groupId, operation, input.idempotencyKey);
    const receiptRef = receipts.doc(rid); const expectedHash = requestHash(input); const paymentRef = payments.doc(input.paymentId);
    try { const result = await db.runTransaction(async (transaction) => {
      const [receiptSnapshot, paymentSnapshot] = await Promise.all([transaction.get(receiptRef), transaction.get(paymentRef)]);
      const stored = waiverReceipt(receiptSnapshot, operation); const payment = persistedPayment(paymentSnapshot); const group = await ownedGroup(transaction, userId, input.groupId, { active: false });
      if (!payment || payment.groupId !== input.groupId) throw new PaymentNotAccessibleError();
      if (stored) { if (stored.actorUserId !== userId || stored.groupId !== input.groupId || stored.paymentId !== input.paymentId || stored.requestHash !== expectedHash || payment.economicRevision < stored.toEconomicRevision) throw new PaymentIdempotencyConflictError(); const event = hydrateWaiverEvent(await transaction.get(paymentRef.collection("waiverEvents").doc(stored.waiverId))); if (!event || event.amountMinor !== stored.amountMinor || event.actorAccountId !== userId) throw new PaymentIncompatibleStateError(); return Object.freeze({ outcome: "EXISTING", recovered: true, resource: stored.result, current: waiverComposition(payment) }); }
      if (payment.lifecycle === "VOIDED") throw new PaymentVoidedError(); if (!prearchive(payment, group)) throw new PaymentNotPrearchiveError();
      if (payment.economicRevision !== input.expectedEconomicRevision || payment.balanceMinor !== input.expectedBalanceMinor) throw new PaymentEconomyStaleError();
      if (payment.balanceMinor <= 0) throw new PaymentHasNoBalanceError(); if (input.amountMinor <= 0) throw new PaymentWaiverAmountInvalidError();
      if (input.amountMinor > payment.balanceMinor) throw new PaymentWaiverExceedsBalanceError();
      if (input.mode === "TOTAL" && input.amountMinor !== input.expectedBalanceMinor) throw new PaymentWaiverTotalMismatchError();
      if (input.mode === "PARTIAL" && input.amountMinor >= input.expectedBalanceMinor) throw new PaymentWaiverAmountInvalidError();
      const guardRef = db.collection("paymentReceiptCandidateGuards").doc(opaqueId("payment-receipt-candidate-guard", input.groupId, payment.membershipId)); const guardSnapshot = await transaction.get(guardRef); const guard = guardSnapshot.data();
      if (guardSnapshot.exists && (guard?.guardId !== guardRef.id || guard.groupId !== input.groupId || guard.membershipId !== payment.membershipId || guard.schemaVersion !== 1 || !Number.isSafeInteger(guard.revision) || guard.revision < 1)) throw new PaymentIncompatibleStateError();
      await assertNoReportedNotice(transaction, payment);
      const waiverId = opaqueId("payment-waiver", userId, input.groupId, input.paymentId, input.idempotencyKey); const eventRef = paymentRef.collection("waiverEvents").doc(waiverId); if ((await transaction.get(eventRef)).exists) throw new PaymentIncompatibleStateError();
      if (typeof testHooks.afterWaiverReads === "function") await testHooks.afterWaiverReads({ transaction, payment, guardRef, eventRef });
      const at = now(); const changes = waiverRootChanges(payment, { grossDelta: input.amountMinor, eventId: waiverId, at });
      const event = { eventId: waiverId, kind: "WAIVER_CREATED", waiverId, paymentId: payment.paymentId, groupId: payment.groupId, amountMinor: input.amountMinor, mode: input.mode, publicReasonCode: input.reasonCode, internalExplanation: input.internalExplanation, actorAccountId: userId, occurredAt: at, economicRevisionBefore: payment.economicRevision, economicRevisionAfter: changes.economicRevision, waiverHistoryRevision: changes.waiverHistoryRevision, schemaVersion: 1 };
      const updated = { ...payment, ...changes }; const applied = Object.freeze({ waiverId, amountMinor: input.amountMinor, mode: input.mode, reasonCode: input.reasonCode, occurredAt: iso(at), composition: waiverComposition(updated) });
      transaction.create(eventRef, event); transaction.update(paymentRef, changes); transaction.set(guardRef, guardSnapshot.exists ? { ...guard, revision: guard.revision + 1, updatedAt: at } : { guardId: guardRef.id, groupId: input.groupId, membershipId: payment.membershipId, revision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 });
      transaction.create(receiptRef, { actorUserId: userId, groupId: input.groupId, operation, idempotencyKeyHash: hash(input.idempotencyKey), requestHash: expectedHash, paymentId: input.paymentId, waiverId, amountMinor: input.amountMinor, outcome: "WAIVED", fromEconomicRevision: payment.economicRevision, toEconomicRevision: changes.economicRevision, fromWaiverHistoryRevision: payment.waiverHistoryRevision || 0, toWaiverHistoryRevision: changes.waiverHistoryRevision, result: applied, completedAt: at, schemaVersion: 4 });
      return Object.freeze({ outcome: "WAIVED", recovered: false, resource: applied, current: applied.composition });
    }); if (typeof testHooks.afterWaiverCommit === "function") await testHooks.afterWaiverCommit(result); return result;
    } catch (error) { const mapped = map(error); if (mapped instanceof PaymentDependencyUnavailableError) return Object.freeze({ outcome: "PENDING_RECOVERY" }); throw mapped; }
  }
  async function reversePaymentWaiver(userId, input) {
    const operation = "REVERSE_PAYMENT_WAIVER"; const rid = receiptId(userId, input.groupId, operation, input.idempotencyKey); const receiptRef = receipts.doc(rid); const expectedHash = requestHash(input); const paymentRef = payments.doc(input.paymentId);
    const reversalId = opaqueId("payment-waiver-reversal", input.waiverId); const reversalRef = paymentRef.collection("waiverEvents").doc(reversalId); const waiverRef = paymentRef.collection("waiverEvents").doc(input.waiverId);
    try { const result = await db.runTransaction(async (transaction) => {
      const [receiptSnapshot, paymentSnapshot, waiverSnapshot, reversalSnapshot] = await Promise.all([transaction.get(receiptRef), transaction.get(paymentRef), transaction.get(waiverRef), transaction.get(reversalRef)]);
      const stored = waiverReceipt(receiptSnapshot, operation); const payment = persistedPayment(paymentSnapshot); const group = await ownedGroup(transaction, userId, input.groupId, { active: false });
      if (!payment || payment.groupId !== input.groupId) throw new PaymentNotAccessibleError();
      if (stored) { if (stored.actorUserId !== userId || stored.groupId !== input.groupId || stored.paymentId !== input.paymentId || stored.waiverId !== input.waiverId || stored.requestHash !== expectedHash || payment.economicRevision < stored.toEconomicRevision) throw new PaymentIdempotencyConflictError(); const event = hydrateWaiverEvent(reversalSnapshot); if (!event || event.reversalId !== stored.reversalId || event.amountMinor !== stored.amountMinor) throw new PaymentIncompatibleStateError(); return Object.freeze({ outcome: "EXISTING", recovered: true, resource: stored.result, current: waiverComposition(payment) }); }
      if (payment.lifecycle === "VOIDED") throw new PaymentVoidedError(); if (!prearchive(payment, group)) throw new PaymentNotPrearchiveError();
      if (payment.economicRevision !== input.expectedEconomicRevision) throw new PaymentEconomyStaleError(); if ((payment.waiverHistoryRevision || 0) !== input.expectedWaiverHistoryRevision) throw new PaymentWaiverHistoryStaleError();
      const waiver = hydrateWaiverEvent(waiverSnapshot); if (!waiver || waiver.kind !== "WAIVER_CREATED" || waiver.paymentId !== payment.paymentId || waiver.groupId !== input.groupId) throw new PaymentWaiverNotAccessibleError(); if (reversalSnapshot.exists) throw new PaymentWaiverAlreadyReversedError();
      const guardRef = db.collection("paymentReceiptCandidateGuards").doc(opaqueId("payment-receipt-candidate-guard", input.groupId, payment.membershipId)); const guardSnapshot = await transaction.get(guardRef); const guard = guardSnapshot.data();
      if (guardSnapshot.exists && (guard?.guardId !== guardRef.id || guard.groupId !== input.groupId || guard.membershipId !== payment.membershipId || guard.schemaVersion !== 1 || !Number.isSafeInteger(guard.revision) || guard.revision < 1)) throw new PaymentIncompatibleStateError(); await assertNoReportedNotice(transaction, payment);
      if (typeof testHooks.afterWaiverReversalReads === "function") await testHooks.afterWaiverReversalReads({ transaction, payment, waiver, guardRef, reversalRef });
      const at = now(); const changes = waiverRootChanges(payment, { reversedDelta: waiver.amountMinor, eventId: reversalId, at });
      if (changes.balanceMinor !== payment.balanceMinor + waiver.amountMinor || changes.economicState === "SETTLED") throw new PaymentIncompatibleStateError();
      const event = { eventId: reversalId, kind: "WAIVER_REVERSED", reversalId, waiverId: waiver.waiverId, paymentId: payment.paymentId, groupId: payment.groupId, amountMinor: waiver.amountMinor, internalReasonCode: input.reasonCode, internalExplanation: input.internalExplanation, actorAccountId: userId, occurredAt: at, economicRevisionBefore: payment.economicRevision, economicRevisionAfter: changes.economicRevision, waiverHistoryRevision: changes.waiverHistoryRevision, schemaVersion: 1 };
      const updated = { ...payment, ...changes }; const applied = Object.freeze({ reversalId, waiverId: waiver.waiverId, amountMinor: waiver.amountMinor, reasonCode: input.reasonCode, occurredAt: iso(at), composition: waiverComposition(updated) });
      transaction.create(reversalRef, event); transaction.update(paymentRef, changes); transaction.set(guardRef, guardSnapshot.exists ? { ...guard, revision: guard.revision + 1, updatedAt: at } : { guardId: guardRef.id, groupId: input.groupId, membershipId: payment.membershipId, revision: 1, createdAt: at, updatedAt: at, schemaVersion: 1 });
      transaction.create(receiptRef, { actorUserId: userId, groupId: input.groupId, operation, idempotencyKeyHash: hash(input.idempotencyKey), requestHash: expectedHash, paymentId: input.paymentId, reversalId, waiverId: input.waiverId, amountMinor: waiver.amountMinor, outcome: "REVERSED", fromEconomicRevision: payment.economicRevision, toEconomicRevision: changes.economicRevision, fromWaiverHistoryRevision: payment.waiverHistoryRevision, toWaiverHistoryRevision: changes.waiverHistoryRevision, result: applied, completedAt: at, schemaVersion: 5 });
      return Object.freeze({ outcome: "REVERSED", recovered: false, resource: applied, current: applied.composition });
    }); if (typeof testHooks.afterWaiverReversalCommit === "function") await testHooks.afterWaiverReversalCommit(result); return result;
    } catch (error) { const mapped = map(error); if (mapped instanceof PaymentDependencyUnavailableError) return Object.freeze({ outcome: "PENDING_RECOVERY" }); throw mapped; }
  }

  function waiverEventDto(event, audience) { const created = event.kind === "WAIVER_CREATED"; return Object.freeze({ eventId: event.eventId, kind: event.kind, waiverId: event.waiverId, amountMinor: event.amountMinor, ...(created ? { mode: event.mode, reasonCode: event.publicReasonCode, reasonLabel: ({ FINANCIAL_ASSISTANCE: "Apoyo económico", ORGANIZATIONAL_WAIVER: "Decisión de la organización", EXCEPTIONAL_WAIVER: "Situación excepcional" })[event.publicReasonCode] } : { label: "Condonación revertida" }), occurredAt: iso(event.occurredAt), economicRevisionBefore: event.economicRevisionBefore, economicRevisionAfter: event.economicRevisionAfter, waiverHistoryRevision: event.waiverHistoryRevision, ...(audience === "OWNER" ? { internalReasonCode: created ? event.publicReasonCode : event.internalReasonCode, internalExplanation: event.internalExplanation, actor: { label: "Owner del Grupo" } } : {}) }); }
  async function waiverHistoryPage(transaction, userId, payment, input, audience) {
    const scope = { contract: "payment-waiver-history-v1", userId, audience, paymentId: payment.paymentId, order: "revision-desc-id-desc", pageSize: input.pageSize }; const anchor = readCursor(input.cursor, scope); let seen = 0;
    let query = payments.doc(payment.paymentId).collection("waiverEvents").orderBy("waiverHistoryRevision", "desc").orderBy("__name__", "desc");
    if (anchor) { if (!exact(anchor, ["revision", "id", "seen", "total", "headId"]) || payment.waiverEventCount !== anchor.total || payment.latestWaiverEventId !== anchor.headId) { if ((payment.waiverEventCount || 0) > (anchor?.total || 0) && payment.latestWaiverEventId !== anchor?.headId) throw new PaymentConcurrentModificationError(); throw new PaymentIncompatibleStateError(); } const item = hydrateWaiverEvent(await transaction.get(payments.doc(payment.paymentId).collection("waiverEvents").doc(anchor.id))); if (!item || item.waiverHistoryRevision !== anchor.revision) throw new PaymentConcurrentModificationError(); seen = anchor.seen; query = query.startAfter(anchor.revision, anchor.id); }
    const snapshot = await transaction.get(query.limit(input.pageSize + 1)); const events = snapshot.docs.slice(0, input.pageSize).map(hydrateWaiverEvent); for (const event of events) if (event.paymentId !== payment.paymentId || event.groupId !== payment.groupId) throw new PaymentIncompatibleStateError();
    if (!input.cursor && payment.waiverEventCount) { const newest = events[0]; if (!newest || newest.eventId !== payment.latestWaiverEventId || newest.waiverHistoryRevision !== payment.waiverHistoryRevision) throw new PaymentIncompatibleStateError(); }
    if (snapshot.size <= input.pageSize && (payment.waiverEventCount || 0) !== seen + events.length) throw new PaymentIncompatibleStateError(); const last = events.at(-1);
    return Object.freeze({ audience, items: Object.freeze(events.map((event) => waiverEventDto(event, audience))), ...(snapshot.size > input.pageSize ? { nextCursor: cursor(scope, { revision: last.waiverHistoryRevision, id: last.eventId, seen: seen + events.length, total: payment.waiverEventCount, headId: payment.latestWaiverEventId }) } : {}) });
  }
  async function listPaymentWaiverHistory(userId, input) { try { return await db.runTransaction(async (transaction) => { const payment = persistedPayment(await transaction.get(payments.doc(input.paymentId))); if (!payment) throw new PaymentNotAccessibleError(); const audience = await authorizeCorrectionHistory(transaction, userId, payment); return waiverHistoryPage(transaction, userId, payment, input, audience); }); } catch (error) { throw map(error); } }

  function correctionDto(correction, audience) {
    return Object.freeze({ correctionId: correction.correctionId, fromPrincipalMinor: correction.fromPrincipalMinor,
      toPrincipalMinor: correction.toPrincipalMinor, deltaMinor: correction.deltaMinor, reasonCode: correction.reasonCode,
      fromEconomicRevision: correction.fromEconomicRevision, toEconomicRevision: correction.toEconomicRevision,
      correctedAt: iso(correction.correctedAt), ...(audience === "OWNER" ? { explanation: correction.explanation, actor: { label: "Owner del Grupo" } } : {}) });
  }
  async function authorizeCorrectionHistory(transaction, userId, payment) {
    const user = await account(transaction, userId, false); const groupSnapshot = await transaction.get(db.collection("groups").doc(payment.groupId));
    if (!groupSnapshot.exists) throw new PaymentNotAccessibleError();
    let group; try { group = hydrateGroup(groupSnapshot.id, groupSnapshot.data()); } catch (cause) { throw new PaymentIncompatibleStateError({ cause }); }
    if (group.ownerId === userId) return "OWNER";
    try { await identityAuthorization.compareSubject({ unitOfWork: transaction, accountId: userId, personId: payment.personId, operation: "PAYMENT_HISTORY_SUBJECT" }); } catch { /* shadow evaluation cannot alter the effective legacy response */ }
    if (!user.personaId || payment.personId !== user.personaId) throw new PaymentNotAccessibleError();
    const membership = await transaction.get(db.collection("memberships").doc(payment.membershipId)); const data = membership.data();
    if (!membership.exists || data?.personId !== payment.personId || data.groupId !== payment.groupId || data.seasonId !== payment.seasonId || !["activa", "finalizada"].includes(data.estado)) throw new PaymentNotAccessibleError();
    return "SUBJECT";
  }
  async function correctionPage(transaction, userId, payment, input, audience) {
    const scope = { contract: "payment-principal-corrections-v1", userId, audience, paymentId: payment.paymentId, order: "revision-desc-id-desc", pageSize: input.pageSize };
    const anchor = readCursor(input.cursor, scope); let seen = 0; let query = payments.doc(payment.paymentId).collection("principalCorrections").orderBy("toEconomicRevision", "desc").orderBy("__name__", "desc");
    if (anchor) {
      if (!exact(anchor, ["revision", "id", "seen", "total", "headId"]) || !Number.isSafeInteger(anchor.seen) || anchor.seen < 1
        || !Number.isSafeInteger(anchor.total) || anchor.total < anchor.seen || typeof anchor.headId !== "string" || !anchor.headId) throw new PaymentConcurrentModificationError();
      if (![4, 5].includes(payment.schemaVersion)) throw new PaymentIncompatibleStateError();
      if (payment.principalCorrectionCount !== anchor.total || payment.lastPrincipalCorrectionId !== anchor.headId) {
        if (payment.principalCorrectionCount > anchor.total && payment.lastPrincipalCorrectionId !== anchor.headId) throw new PaymentConcurrentModificationError();
        throw new PaymentIncompatibleStateError();
      }
      const anchorSnapshot = await transaction.get(payments.doc(payment.paymentId).collection("principalCorrections").doc(anchor.id)); const item = hydrateCorrection(anchorSnapshot);
      if (!item || item.paymentId !== payment.paymentId || item.toEconomicRevision !== anchor.revision) throw new PaymentConcurrentModificationError();
      seen = anchor.seen; query = query.startAfter(anchor.revision, anchor.id);
    }
    const snapshot = await transaction.get(query.limit(input.pageSize + 1)); const docs = snapshot.docs.slice(0, input.pageSize);
    const corrections = docs.map((doc) => hydrateCorrection(doc));
    for (const item of corrections) if (item.paymentId !== payment.paymentId || item.groupId !== payment.groupId) throw new PaymentIncompatibleStateError();
    if (!input.cursor && [4, 5].includes(payment.schemaVersion) && payment.principalCorrectionCount > 0) {
      const newest = corrections[0];
      if (!newest || newest.correctionId !== payment.lastPrincipalCorrectionId || newest.toEconomicRevision > payment.economicRevision || payment.principalCorrectionCount < corrections.length) throw new PaymentIncompatibleStateError();
    } else if (!input.cursor && (![4, 5].includes(payment.schemaVersion) || payment.principalCorrectionCount === 0) && corrections.length) throw new PaymentIncompatibleStateError();
    if ([4, 5].includes(payment.schemaVersion) && snapshot.size <= input.pageSize && payment.principalCorrectionCount !== seen + corrections.length) throw new PaymentIncompatibleStateError();
    const last = corrections.at(-1); return Object.freeze({ audience, items: Object.freeze(corrections.map((item) => correctionDto(item, audience))),
      ...(snapshot.size > input.pageSize ? { nextCursor: cursor(scope, { revision: last.toEconomicRevision, id: last.correctionId, seen: seen + corrections.length, total: payment.principalCorrectionCount, headId: payment.lastPrincipalCorrectionId }) } : {}) });
  }
  async function listPaymentPrincipalCorrections(userId, input) {
    try { return await db.runTransaction(async (transaction) => { const payment = persistedPayment(await transaction.get(payments.doc(input.paymentId))); if (!payment) throw new PaymentNotAccessibleError(); const audience = await authorizeCorrectionHistory(transaction, userId, payment); return correctionPage(transaction, userId, payment, input, audience); }); } catch (error) { throw map(error); }
  }

  async function getMyPaymentObligationDetail(userId, input) {
    try { return await db.runTransaction(async (transaction) => {
      const user = await account(transaction, userId, true); const payment = persistedPayment(await transaction.get(payments.doc(input.paymentId)));
      if (payment) { try { await identityAuthorization.compareSubject({ unitOfWork: transaction, accountId: userId, personId: payment.personId, operation: "PAYMENT_DETAIL_SUBJECT" }); } catch { /* shadow evaluation cannot alter the effective legacy response */ } }
      const effectiveSubject = payment
        ? await assertEffectivePerson({ identityAuthorization, unitOfWork: transaction, accountId: userId, personId: payment.personId }) : null;
      const identityAllowed = effectiveSubject?.access === "CONSOLIDATED_REQUIRED" ? effectiveSubject.allowed : payment?.personId === user.personaId;
      if (!payment || (!identityAllowed && payment.personId !== user.personaId)) throw new PaymentNotAccessibleError();
      const membership = await transaction.get(db.collection("memberships").doc(payment.membershipId)); const data = membership.data();
      if (!membership.exists || data?.personId !== payment.personId || data.groupId !== payment.groupId || data.seasonId !== payment.seasonId || !["activa", "finalizada"].includes(data.estado)) throw new PaymentNotAccessibleError();
      const presentedGroup = await groupPresentation.get({ unitOfWork: transaction, groupId: payment.groupId }); if (presentedGroup.status !== "AVAILABLE") throw new PaymentIncompatibleStateError();
      const season = await transaction.get(db.collection("seasons").doc(payment.seasonId)); if (!season.exists || season.data()?.groupId !== payment.groupId || typeof season.data()?.nombre !== "string") throw new PaymentIncompatibleStateError();
      const { overdue, createdAt, ...dto } = paymentDto(payment, { owner: false, groupName: presentedGroup.name });
      const corrections = await correctionPage(transaction, userId, payment, { pageSize: 20 }, "SUBJECT");
      const waivers = await waiverHistoryPage(transaction, userId, payment, { pageSize: 20 }, "SUBJECT");
      const applications = await subjectApplications.list({ unitOfWork: transaction, accountId: userId, personId: payment.personId, payment, pageSize: 20 });
      return Object.freeze({ ...dto, context: { groupName: presentedGroup.name, seasonName: season.data().nombre }, applications: applications.items, ...(applications.nextCursor ? { applicationNextCursor: applications.nextCursor } : {}), principalCorrections: corrections.items, ...(corrections.nextCursor ? { correctionNextCursor: corrections.nextCursor } : {}), waiverHistory: waivers.items, waiverHistoryRevision: payment.waiverHistoryRevision || 0, ...(waivers.nextCursor ? { waiverNextCursor: waivers.nextCursor } : {}) });
    }); } catch (error) { throw map(error); }
  }

  async function getOwnerGroupEconomySummary(userId, input) {
    try { return await db.runTransaction(async (transaction) => {
      await ownedGroup(transaction, userId, input.groupId, { active: false });
      const [paymentSnapshot, deliverySnapshot] = await Promise.all([
        transaction.get(payments.where("groupId", "==", input.groupId).where("estado", "in", ["PENDING", "PARTIAL"])),
        transaction.get(db.collection("paymentDeliveries").where("groupId", "==", input.groupId).where("decisionState", "==", "REPORTED")),
      ]);
      let pendingBalanceMinor = 0;
      for (const doc of paymentSnapshot.docs) {
        const payment = persistedPayment(doc);
        if (!payment || !["PENDING", "PARTIAL"].includes(payment.economicState)) throw new PaymentIncompatibleStateError();
        pendingBalanceMinor += payment.balanceMinor;
        if (!Number.isSafeInteger(pendingBalanceMinor)) throw new PaymentIncompatibleStateError();
      }
      for (const doc of deliverySnapshot.docs) {
        const data = doc.data();
        if (data?.deliveryId !== doc.id || data.groupId !== input.groupId || data.decisionState !== "REPORTED"
          || ![1, 2].includes(data.schemaVersion) || !iso(data.reportedAt)) throw new PaymentIncompatibleStateError();
      }
      return Object.freeze({
        pendingBalanceMinor,
        pendingObligationCount: paymentSnapshot.size,
        pendingNoticeCount: deliverySnapshot.size,
      });
    }); } catch (error) { throw map(error); }
  }

  return Object.freeze({
    createConcept: (userId, input) => mutateConcept(userId, input, "CREATE_CONCEPT"),
    renameConcept: (userId, input) => mutateConcept(userId, input, "RENAME_CONCEPT"),
    changeConceptAmount: (userId, input) => mutateConcept(userId, input, "CHANGE_CONCEPT_AMOUNT"),
    deactivateConcept: (userId, input) => mutateConcept(userId, input, "DEACTIVATE_CONCEPT"),
    listConcepts, listOccurrences, createOccurrence, listCandidates, generate,
    listGroupObligations: (userId, input) => listPayments(userId, input, false),
    listMyMembershipObligations,
    listMyObligations: (userId, input) => listPayments(userId, input, true),
    getOwnerGroupEconomySummary,
    voidPayment, correctPaymentPrincipal, listPaymentPrincipalCorrections, getMyPaymentObligationDetail,
    waivePaymentDebt, reversePaymentWaiver, listPaymentWaiverHistory,
    evaluateMembership,
  });
}

module.exports = { createFirestorePaymentStore };
