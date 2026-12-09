export type AdministrativePersonLinkBucket = "PENDING" | "REJECTED" | "PENDING_MERGE";
export type AdministrativePersonLinkPresenceStatus = "PRESENT" | "ABSENT" | "UNKNOWN";
export type AdministrativePersonLinkPresence = { pending: AdministrativePersonLinkPresenceStatus; pendingMerge: AdministrativePersonLinkPresenceStatus; coverage: "COMPLETE" | "PARTIAL" };

export type AdministrativePersonLinkCandidate = {
  candidateRef: string;
  firstName: string;
  lastName: string;
  maskedEmail: string;
  originGroupId: string;
  emailRevision: number;
  decision: "REJECTED" | "RECOGNIZED_PENDING_MERGE" | "MERGE_IN_PROGRESS" | "MERGED" | "ADOPTED" | null;
  decisionRevision: number;
};

export type AdministrativePersonLinkDetail = {
  candidateRef: string;
  firstName: string;
  lastName: string;
  maskedEmail: string;
  originGroup: { groupId: string; name: string; archived: boolean };
  participation: null | {
    membershipId: string;
    status: string;
    seasonId: string;
    seasonName: string | null;
    seasonStatus: string | null;
  };
  emailRevision: number;
  decision: "REJECTED" | "RECOGNIZED_PENDING_MERGE" | "MERGE_IN_PROGRESS" | "MERGED" | "ADOPTED" | null;
  decisionRevision: number;
  mergeInProgress?: boolean;
  mergeAvailability: "NEW_DISABLED" | "NEW_ALLOWED" | "RECOVERY_ONLY" | "CONSOLIDATED";
};

export type AdministrativePersonLinkCommandResult = {
  outcome: "REJECTED" | "RECONSIDERED" | "ADOPTED" | "RECOGNIZED_PENDING_MERGE" | "RECOVERED";
  personId: string;
  currentPersonId?: string;
  decisionRevision: number;
  operationRef: string;
};
