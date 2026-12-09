export type OwnGroupMembershipHistoryItem = {
  rowKey: string;
  group: { id: string; nombre: string; estado: "activo" | "archivado" };
  season: { id: string; nombre: string };
  status: "CURRENT" | "HISTORICAL";
  joinedAt: string;
  leftAt?: string;
  validityPeriodCount: number;
  continuity: "INITIAL" | "RENEWAL";
  finalizationReason?: "PROFILE_MERGE";
};

export type ListMyGroupMembershipHistoryResult = {
  items: OwnGroupMembershipHistoryItem[];
  nextCursor: string | null;
  hasMore: boolean;
};
