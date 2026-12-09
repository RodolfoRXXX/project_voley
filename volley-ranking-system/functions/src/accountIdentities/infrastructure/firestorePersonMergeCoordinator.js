"use strict";

const { Timestamp } = require("firebase-admin/firestore");
const {
  IdentityMergeIncompatibleStateError,
  digest,
  normalizePlan,
  validId,
} = require("../domain/personMerge");

const PERSON_BATCH = 20;
const COORDINATIONS = "identityMergeCoordinations";
const LOCKS = "personIdentityMergeLocks";
const OUTBOX = "identityReprojectionOutbox";

function createFirestorePersonMergeCoordinator({
  db,
  effectWriters,
  now = () => Timestamp.now(),
  failureHook = async () => {},
  prepareGuard = async () => {},
  commitGuard = async () => {},
}) {
  if (!db || !effectWriters?.execute || typeof now !== "function" || typeof failureHook !== "function"
    || typeof prepareGuard !== "function" || typeof commitGuard !== "function") {
    throw new TypeError("merge coordinator dependencies are required");
  }
  const coordinations = db.collection(COORDINATIONS);
  const identities = db.collection("accountIdentities");
  const assignments = db.collection("personIdentityAssignments");
  const users = db.collection("users");
  const people = db.collection("personas");
  const locks = db.collection(LOCKS);
  const outbox = db.collection(OUTBOX);

  function coordinationRef(operationRef) { return coordinations.doc(operationRef); }

  async function prepare(input, { guardContext = null } = {}) {
    const plan = normalizePlan(input);
    if (plan.resourceTypes.length > 20) throw new TypeError("at most 20 resource types are supported per coordination");
    const planHash = digest(plan);
    return db.runTransaction(async (transaction) => {
      const ref = coordinationRef(plan.operationRef);
      const existing = await transaction.get(ref);
      if (existing.exists) {
        const value = existing.data();
        if (value.planHash !== planHash || value.accountId !== plan.accountId) {
          throw new IdentityMergeIncompatibleStateError("operationRef was reused with another plan");
        }
        return Object.freeze({ operationRef: plan.operationRef, state: value.state, recovered: true });
      }
      const identityRef = identities.doc(plan.accountId);
      const userRef = users.doc(plan.accountId);
      const [identitySnapshot, userSnapshot] = await transaction.getAll(identityRef, userRef);
      const identity = identitySnapshot.data();
      if (!identitySnapshot.exists || !userSnapshot.exists || identity.accountId !== plan.accountId
        || identity.identityRevision !== plan.expectedIdentityRevision
        || !["MIRRORED_SINGLE", "READY"].includes(identity.state)
        || userSnapshot.data().personaId !== identity.primaryPersonId) {
        throw new IdentityMergeIncompatibleStateError("identity revision is stale or incompatible");
      }
      const personSnapshots = await transaction.getAll(...plan.personIds.map((personId) => people.doc(personId)));
      if (personSnapshots.some((snapshot) => !snapshot.exists)) throw new IdentityMergeIncompatibleStateError("merge Person is missing");
      const assignmentSnapshots = await transaction.getAll(...plan.personIds.map((personId) => assignments.doc(personId)));
      for (let index = 0; index < plan.personIds.length; index += 1) {
        const value = assignmentSnapshots[index].data();
        if (assignmentSnapshots[index].exists && (value.accountId !== plan.accountId || value.personId !== plan.personIds[index]
          || value.state !== "ACTIVE")) throw new IdentityMergeIncompatibleStateError("Person is assigned to another or incompatible identity");
      }
      const preparedAt = now();
      await prepareGuard({ transaction, plan, planHash, preparedAt, guardContext });
      transaction.create(ref, {
        operationRef: plan.operationRef,
        accountId: plan.accountId,
        expectedIdentityRevision: plan.expectedIdentityRevision,
        plan,
        planHash,
        state: "PREPARED",
        acquiredCount: 0,
        effectIndex: 0,
        releasedCount: 0,
        preparedAt,
        updatedAt: preparedAt,
        schemaVersion: 1,
      });
      return Object.freeze({ operationRef: plan.operationRef, state: "PREPARED", recovered: false });
    });
  }

  async function acquireBatch(operationRef) {
    return db.runTransaction(async (transaction) => {
      const ref = coordinationRef(operationRef);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new IdentityMergeIncompatibleStateError("merge coordination is missing");
      const value = snapshot.data();
      if (!["PREPARED", "MERGING"].includes(value.state)) return value.state;
      const plan = normalizePlan(value.plan);
      const identityRef = identities.doc(plan.accountId);
      const identitySnapshot = await transaction.get(identityRef);
      const identity = identitySnapshot.data();
      if (!identitySnapshot.exists || identity.identityRevision !== (value.state === "PREPARED"
        ? plan.expectedIdentityRevision : plan.expectedIdentityRevision + 1)) {
        throw new IdentityMergeIncompatibleStateError("identity changed during acquisition");
      }
      if (value.state === "MERGING" && (identity.state !== "MERGING" || identity.activeMergeId !== operationRef)) {
        throw new IdentityMergeIncompatibleStateError("merge ownership was lost");
      }
      const batch = plan.personIds.slice(value.acquiredCount, value.acquiredCount + PERSON_BATCH);
      const assignmentRefs = batch.map((personId) => assignments.doc(personId));
      const lockRefs = batch.map((personId) => locks.doc(personId));
      const snapshots = batch.length ? await transaction.getAll(...assignmentRefs, ...lockRefs) : [];
      const assignmentSnapshots = snapshots.slice(0, batch.length);
      const lockSnapshots = snapshots.slice(batch.length);
      for (let index = 0; index < batch.length; index += 1) {
        const assignment = assignmentSnapshots[index].data();
        if (assignmentSnapshots[index].exists && (assignment.accountId !== plan.accountId || assignment.personId !== batch[index]
          || !["ACTIVE", "PENDING_MERGE"].includes(assignment.state))) {
          throw new IdentityMergeIncompatibleStateError("Person assignment changed during acquisition");
        }
        if (lockSnapshots[index].exists && lockSnapshots[index].data()?.mergeId !== operationRef) {
          throw new IdentityMergeIncompatibleStateError("Person is locked by another merge");
        }
      }
      const updatedAt = now();
      if (value.state === "PREPARED") {
        transaction.update(identityRef, {
          state: "MERGING", activeMergeId: operationRef,
          identityRevision: plan.expectedIdentityRevision + 1, updatedAt,
        });
      }
      for (let index = 0; index < batch.length; index += 1) {
        if (!lockSnapshots[index].exists) transaction.create(lockRefs[index], {
          personId: batch[index], accountId: plan.accountId, mergeId: operationRef, acquiredAt: updatedAt, schemaVersion: 1,
        });
        if (!assignmentSnapshots[index].exists) transaction.create(assignmentRefs[index], {
          personId: batch[index], accountId: plan.accountId, state: "PENDING_MERGE", source: "PROFILE_MERGE",
          assignedAt: updatedAt, mergeId: operationRef, schemaVersion: 1,
        });
      }
      const acquiredCount = value.acquiredCount + batch.length;
      const nextState = acquiredCount === plan.personIds.length ? "FINALIZING" : "MERGING";
      transaction.update(ref, { state: nextState, acquiredCount, updatedAt });
      return nextState;
    });
  }

  async function advanceEffect(operationRef) {
    const snapshot = await coordinationRef(operationRef).get();
    if (!snapshot.exists) throw new IdentityMergeIncompatibleStateError("merge coordination is missing");
    const value = snapshot.data();
    if (value.state !== "FINALIZING") return value.state;
    const plan = normalizePlan(value.plan);
    const effect = plan.effects[value.effectIndex];
    if (!effect) {
      await db.runTransaction(async (transaction) => {
        const current = await transaction.get(coordinationRef(operationRef));
        if (current.data()?.state === "FINALIZING" && current.data()?.effectIndex === plan.effects.length) {
          transaction.update(current.ref, { state: "COMMITTING", updatedAt: now() });
        }
      });
      return "COMMITTING";
    }
    try {
      await effectWriters.execute({ mergeId: operationRef, effect });
      await failureHook("AFTER_EFFECT", { operationRef, effectId: effect.effectId });
      await db.runTransaction(async (transaction) => {
        const current = await transaction.get(coordinationRef(operationRef));
        const data = current.data();
        if (data?.state !== "FINALIZING") return;
        if (data.effectIndex > value.effectIndex) return;
        if (data.effectIndex !== value.effectIndex || data.planHash !== value.planHash) {
          throw new IdentityMergeIncompatibleStateError("effect cursor changed concurrently");
        }
        transaction.update(current.ref, { effectIndex: value.effectIndex + 1, updatedAt: now() });
      });
      return "FINALIZING";
    } catch (error) {
      await db.runTransaction(async (transaction) => {
        const current = await transaction.get(coordinationRef(operationRef));
        if (current.exists && current.data().state === "FINALIZING") {
          transaction.update(current.ref, { state: "FAILED_RECOVERABLE", resumeState: "FINALIZING", updatedAt: now() });
        }
      });
      throw error;
    }
  }

  async function releaseBatchAndCommit(operationRef) {
    return db.runTransaction(async (transaction) => {
      const ref = coordinationRef(operationRef);
      const snapshot = await transaction.get(ref);
      const value = snapshot.data();
      if (!snapshot.exists) throw new IdentityMergeIncompatibleStateError("merge coordination is missing");
      if (value.state !== "COMMITTING") return value.state;
      const plan = normalizePlan(value.plan);
      const batch = plan.personIds.slice(value.releasedCount, value.releasedCount + PERSON_BATCH);
      const lockRefs = batch.map((personId) => locks.doc(personId));
      const assignmentRefs = batch.map((personId) => assignments.doc(personId));
      const readRefs = [...lockRefs, ...assignmentRefs, identities.doc(plan.accountId)];
      const snapshots = await transaction.getAll(...readRefs);
      const identity = snapshots.at(-1).data();
      if (!identity || identity.state !== "MERGING" || identity.activeMergeId !== operationRef
        || identity.identityRevision !== plan.expectedIdentityRevision + 1) {
        throw new IdentityMergeIncompatibleStateError("identity changed before commit");
      }
      for (let index = 0; index < batch.length; index += 1) {
        const lock = snapshots[index].data();
        const assignment = snapshots[batch.length + index].data();
        if (!lock || lock.mergeId !== operationRef || !assignment || assignment.accountId !== plan.accountId) {
          throw new IdentityMergeIncompatibleStateError("merge lock or assignment is incompatible");
        }
      }
      const updatedAt = now();
      const releasedCount = value.releasedCount + batch.length;
      if (releasedCount === plan.personIds.length) {
        await commitGuard({ transaction, plan, identity, operationRef, committedAt: updatedAt });
      }
      for (let index = 0; index < batch.length; index += 1) {
        const assignment = snapshots[batch.length + index].data();
        transaction.delete(lockRefs[index]);
        transaction.set(assignmentRefs[index], {
          personId: batch[index], accountId: plan.accountId, state: "ACTIVE", source: assignment.source,
          assignedAt: assignment.assignedAt, schemaVersion: 1,
        });
      }
      if (releasedCount < plan.personIds.length) {
        transaction.update(ref, { releasedCount, updatedAt });
        return "COMMITTING";
      }
      const finalRevision = plan.expectedIdentityRevision + 2;
      transaction.set(identities.doc(plan.accountId), {
        accountId: plan.accountId,
        primaryPersonId: plan.primaryPersonId,
        state: "READY",
        identityRevision: finalRevision,
        createdAt: identity.createdAt,
        updatedAt,
        schemaVersion: 1,
      });
      transaction.update(users.doc(plan.accountId), { personaId: plan.primaryPersonId });
      for (const resourceType of plan.resourceTypes) {
        const eventId = digest(["identity-reprojection", operationRef, resourceType]);
        transaction.create(outbox.doc(eventId), {
          eventId, mergeId: operationRef, accountId: plan.accountId, resourceType,
          identityRevision: finalRevision, state: "PENDING", createdAt: updatedAt, schemaVersion: 1,
        });
      }
      transaction.update(ref, {
        state: "COMMITTED", releasedCount, finalIdentityRevision: finalRevision,
        committedAt: updatedAt, updatedAt,
      });
      return "COMMITTED";
    });
  }

  async function resume(operationRef) {
    await db.runTransaction(async (transaction) => {
      const ref = coordinationRef(operationRef);
      const snapshot = await transaction.get(ref);
      if (!snapshot.exists) throw new IdentityMergeIncompatibleStateError("merge coordination is missing");
      if (snapshot.data().state === "FAILED_RECOVERABLE") {
        transaction.update(ref, { state: snapshot.data().resumeState, resumeState: null, updatedAt: now() });
      }
    });
  }

  async function execute({ operationRef }) {
    if (!validId(operationRef)) throw new TypeError("operationRef is required");
    await resume(operationRef);
    for (;;) {
      const snapshot = await coordinationRef(operationRef).get();
      if (!snapshot.exists) throw new IdentityMergeIncompatibleStateError("merge coordination is missing");
      const state = snapshot.data().state;
      if (state === "COMMITTED") return getResult({ operationRef });
      if (["PREPARED", "MERGING"].includes(state)) {
        await acquireBatch(operationRef);
        await failureHook("AFTER_ACQUIRE", { operationRef });
      } else if (state === "FINALIZING") await advanceEffect(operationRef);
      else if (state === "COMMITTING") {
        await releaseBatchAndCommit(operationRef);
        await failureHook("AFTER_COMMIT_BATCH", { operationRef });
      } else if (state === "FAILED_RECOVERABLE") await resume(operationRef);
      else throw new IdentityMergeIncompatibleStateError(`unsupported merge state ${state}`);
    }
  }

  async function getResult({ operationRef }) {
    const snapshot = await coordinationRef(operationRef).get();
    if (!snapshot.exists) return Object.freeze({ status: "MISSING" });
    const value = snapshot.data();
    return Object.freeze({
      status: value.state,
      operationRef,
      accountId: value.accountId,
      ...(value.state === "COMMITTED" ? {
        primaryPersonId: value.plan.primaryPersonId,
        identityRevision: value.finalIdentityRevision,
      } : {}),
    });
  }

  return Object.freeze({ execute, getResult, prepare });
}

module.exports = {
  COORDINATIONS,
  LOCKS,
  OUTBOX,
  PERSON_BATCH,
  createFirestorePersonMergeCoordinator,
};
