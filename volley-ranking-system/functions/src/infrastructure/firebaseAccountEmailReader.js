"use strict";

const { normalizeEmail } = require("../administrativePersonLinks/infrastructure/administrativePersonLinkCandidateProjection");
const { AccountEmailRequiredError, PersonServiceUnavailableError } = require("../application/selfPersonBootstrapErrors");

function createFirebaseAccountEmailReader({ auth }) {
  if (!auth) throw new TypeError("auth is required");
  return {
    async getPrimaryEmail(userId) {
      let record;
      try { record = await auth.getUser(userId); }
      catch (error) { throw new PersonServiceUnavailableError({ cause: error }); }
      return normalizeEmail(record.email) || null;
    },
    async getRequiredPrimaryEmail(userId) {
      const email = await this.getPrimaryEmail(userId);
      if (!email) throw new AccountEmailRequiredError();
      return email;
    },
  };
}

module.exports = { createFirebaseAccountEmailReader };
