export type PersonMergeSection = "PERSONS" | "MEMBERSHIPS" | "ADMISSIONS" | "CAPABILITIES";

export type PersonMergeManifest = {
  mergeRef: string;
  manifestRevision: number;
  consequenceDigest: string;
  preparedAt: string;
  expiresAt: string;
  coverage: "READY";
  sectionCounts: Record<PersonMergeSection, number>;
  recovered: boolean;
};

export type PersonMergePerson = { personRef: string; firstName: string; lastName: string; isCurrentPrimary: boolean; isCandidate: boolean; source: string };
export type PersonMergeMembership = { membershipRef: string; personRef: string; groupName: string; seasonName?: string; status: string; periodCount: number; classification: "CONFLICT" | "COMPATIBLE" | "HISTORY"; conflictRef?: string };
export type PersonMergeAdmission = { admissionRef: string; admissionType: "REQUEST" | "INVITATION"; personRef: string; groupName: string; seasonName?: string; outcome: "RETAINED" | "WILL_END" | "CHOOSE_ONE"; conflictRef?: string };
export type PersonMergeCapability = { capabilityRef: string; personRef: string; capabilityId: string; groupName: string; anchor: string; anchorMembershipRef?: string; outcome: "RETAINED" | "REVOKE_SELF_CONFLICT" | "DEPENDS_ON_MEMBERSHIP_CHOICE"; conflictRef?: string; selfConflictOnRetention?: boolean };
export type PersonMergeItem = PersonMergePerson | PersonMergeMembership | PersonMergeAdmission | PersonMergeCapability;
export type PersonMergePage = { items: PersonMergeItem[]; nextCursor?: string; manifestRevision: number; consequenceDigest: string; coverage: "READY" };
export type PersonMergeResult = { operationRef: string; status: "PREPARED" | "MERGING" | "FINALIZING" | "COMMITTING" | "COMMITTED" | "FAILED_RECOVERABLE"; primaryPersonRef?: string; recovered?: boolean };
