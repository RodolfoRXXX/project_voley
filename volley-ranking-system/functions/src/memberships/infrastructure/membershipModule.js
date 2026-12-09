"use strict";

const { db } = require("../../firebase");
const { createAccountService } = require("../../users/application/accountService");
const { createFirestoreUserRepository } = require("../../users/infrastructure/firestoreUserRepository");
const { createFirestoreUserPersonLinkRepository } = require("../../users/infrastructure/firestoreUserPersonLinkRepository");
const { createFirestorePersonRepository } = require("../../persons/infrastructure/firestorePersonRepository");
const { createFirestoreSelfPersonReader } = require("../../infrastructure/firestoreSelfPersonReader");
const { createFirestoreAccountIdentityStore } = require("../../accountIdentities/infrastructure/firestoreAccountIdentityStore");
const { createIdentitySubjectAuthorization } = require("../../accountIdentities/application/identitySubjectAuthorization");
const groupService = require("../../groups/infrastructure/groupModule");
const seasonService = require("../../groups/infrastructure/seasonModule");
const memberContext = require("../../groups/infrastructure/memberContextModule");
const { createFirestoreGroupRepository } = require("../../groups/infrastructure/firestoreGroupRepository");
const { createFirestoreSeasonRepository } = require("../../groups/infrastructure/firestoreSeasonRepository");
const { createFirestoreSelfAccountReader } = require("../../groups/infrastructure/firestoreSelfAccountReader");
const { createMembershipService } = require("../application/membershipService");
const { createFirestoreActiveMembershipGuard } = require("./firestoreActiveMembershipGuard");
const { createFirestoreMembershipRepository } = require("./firestoreMembershipRepository");
const { createFirestoreMembershipLifecycleGuard } = require("./firestoreMembershipLifecycleGuard");
const { createFirestoreMembershipSelfExitStore } = require("./firestoreMembershipSelfExitStore");
const { createFirestoreMembershipAdministrativeFinalizationStore } = require("./firestoreMembershipAdministrativeFinalizationStore");
const { createFirestoreMembershipCargoStore } = require("./firestoreMembershipCargoStore");
const { createFirestoreMyMembershipReader } = require("./firestoreMyMembershipReader");
const { createFirestoreMyCurrentGroupMembershipsReader } = require("./firestoreMyCurrentGroupMembershipsReader");
const { createFirestoreActiveGroupMembersForOwnerReader } = require("./firestoreActiveGroupMembersForOwnerReader");
const { createFirestoreOwnGroupMembershipHistoryReader } = require("./firestoreOwnGroupMembershipHistoryReader");
const { createFirestoreActiveRosterCounter } = require("./firestoreActiveRosterCounter");
const { createFirestoreActiveRosterSearchProjection } = require("./firestoreActiveRosterSearchProjection");
const { createMemberGroupContextAdapter, createOpenSeasonContextAdapter, createOwnedGroupContextAdapter, createSelfPersonContextAdapter } = require("./membershipExternalContexts");
const { createGroupRosterContextCapability } = require("../../groups/public/groupRosterContextCapability");
const { createActiveGroupMemberPersonCapability } = require("../../persons/public/activeGroupMemberPersonCapability");
const { createAdministrativeMembershipFinalizationContextCapability } = require("../../groups/public/administrativeMembershipFinalizationContextCapability");
const { createAdministrativeMembershipFinalizationPersonCapability } = require("../../persons/public/administrativeMembershipFinalizationPersonCapability");
const { createGroupJoinRequestSeasonCapability } = require("../../groups/public/groupJoinRequestSeasonCapability");
const { createOwnMembershipHistoryContextCapability } = require("../../groups/public/ownMembershipHistoryContextCapability");
const { createOwnMembershipHistoryPersonCapability } = require("../../persons/public/ownMembershipHistoryPersonCapability");

const accountService = createAccountService({ userRepository: createFirestoreUserRepository({ db }) });
const selfAccountReader = createFirestoreSelfAccountReader({ accountService });
const personRepository = createFirestorePersonRepository({ db });
const userPersonLinkRepository = createFirestoreUserPersonLinkRepository({ db });
const accountIdentityStore = createFirestoreAccountIdentityStore({ db });
const groupRepository = createFirestoreGroupRepository({ db });
const membershipRepository = createFirestoreMembershipRepository({ db });
const seasonRepository = createFirestoreSeasonRepository({ db });
const membershipSeasonCapability = createGroupJoinRequestSeasonCapability({ db });
const rosterGroupCapability = createGroupRosterContextCapability({ db });
const rosterPersonCapability = createActiveGroupMemberPersonCapability({ db });
const activeRosterCounter = createFirestoreActiveRosterCounter({ db, membershipRepository, groupCapability: rosterGroupCapability });
const activeRosterSearchProjection = createFirestoreActiveRosterSearchProjection({ db, membershipRepository, groupCapability: rosterGroupCapability, personCapability: rosterPersonCapability });
const lifecycleGuard = createFirestoreMembershipLifecycleGuard({ db, groupRepository, seasonCapability: membershipSeasonCapability, activeRosterCounter, activeRosterSearchProjection });
const selfExitStore = createFirestoreMembershipSelfExitStore({
  db,
  membershipRepository,
  groupRepository,
  seasonRepository,
  userPersonLinkRepository,
  personRepository,
  lifecycleGuard,
  activeRosterCounter,
  activeRosterSearchProjection,
});
const administrativeGroupCapability = createAdministrativeMembershipFinalizationContextCapability({ db });
const administrativeFinalizationStore = createFirestoreMembershipAdministrativeFinalizationStore({
  db,
  membershipRepository,
  groupCapability: administrativeGroupCapability,
  personCapability: createAdministrativeMembershipFinalizationPersonCapability({ db }),
  activeRosterCounter,
  activeRosterSearchProjection,
});

module.exports = createMembershipService({
  selfAccountReader,
  selfPersonContext: createSelfPersonContextAdapter({
    selfPersonReader: createFirestoreSelfPersonReader({ personRepository, userRepository: userPersonLinkRepository, accountIdentityStore }),
  }),
  ownedGroupContext: createOwnedGroupContextAdapter({ groupService }),
  openSeasonContext: createOpenSeasonContextAdapter({ seasonService }),
  membershipRepository,
  activeMembershipGuard: createFirestoreActiveMembershipGuard({ db, groupRepository, seasonCapability: membershipSeasonCapability, activeRosterCounter, activeRosterSearchProjection }),
  lifecycleGuard,
  selfExitStore,
  administrativeFinalizationStore,
  membershipCargoStore: createFirestoreMembershipCargoStore({
    db,
    membershipRepository,
    groupCapability: administrativeGroupCapability,
    personCapability: rosterPersonCapability,
  }),
  myMembershipReader: createFirestoreMyMembershipReader({ db, groupRepository, membershipRepository }),
  myCurrentGroupMembershipsReader: createFirestoreMyCurrentGroupMembershipsReader({ db, membershipRepository }),
  ownGroupMembershipHistoryReader: createFirestoreOwnGroupMembershipHistoryReader({
    db,
    personCapability: createOwnMembershipHistoryPersonCapability({ db }),
    contextCapability: createOwnMembershipHistoryContextCapability({ db }),
  }),
  memberGroupContext: createMemberGroupContextAdapter({ memberContext }),
  ownerActiveGroupMembersReader: createFirestoreActiveGroupMembersForOwnerReader({
    db,
    membershipRepository,
    groupCapability: rosterGroupCapability,
    personCapability: rosterPersonCapability,
  }),
  activeRosterCounter,
  activeRosterSearchProjection,
  identitySubjectAuthorization: createIdentitySubjectAuthorization({ db }),
});
