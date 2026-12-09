"use strict";
const functions = require("firebase-functions/v1");
const service = require("../src/accountIdentities/infrastructure/personMergeModule");
const { handler } = require("../src/accountIdentities/infrastructure/personMergeCallable");
const { validateRecovery } = require("../src/accountIdentities/application/personMergeContract");
module.exports = functions.https.onCall(handler(service.recover, validateRecovery));
