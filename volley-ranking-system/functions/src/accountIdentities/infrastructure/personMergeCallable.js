"use strict";

const functions = require("firebase-functions/v1");

const codes = {
  ALREADY_CLAIMED: "already-exists",
  FEATURE_DISABLED: "failed-precondition",
  IDEMPOTENCY_CONFLICT: "already-exists",
  INCOMPATIBLE_STATE: "failed-precondition",
  MANIFEST_STALE: "aborted",
  MERGE_IN_PROGRESS: "aborted",
  NOT_FOUND: "not-found",
  PREVIEW_EXPIRED: "deadline-exceeded",
};

function handler(operation, validate) {
  return async (raw, context) => {
    if (!context.auth?.uid) throw new functions.https.HttpsError("unauthenticated", "Authentication is required");
    let input;
    try { input = validate(raw); } catch { throw new functions.https.HttpsError("invalid-argument", "Invalid IUX-11C request"); }
    try { return await operation({ actorUserId: context.auth.uid, input }); }
    catch (error) {
      if (error?.name === "PersonMergeError") {
        throw new functions.https.HttpsError(codes[error.reason] || "failed-precondition", error.message, { reason: error.reason });
      }
      console.error("person-merge", { name: error?.name, message: error?.message });
      throw new functions.https.HttpsError("internal", "Person merge operation failed");
    }
  };
}

module.exports = { handler };
