import type { ItemType, VoteStatus } from "./constants.js";

export type Role = "admin" | "mod" | "member";

export interface SessionUser {
  id: string;
  accountType: "admin" | "member";
  email: string | null;
  displayName: string;
}

export interface GroupSummary {
  id: string;
  name: string;
  adminId: string;
  createdAt: string;
  role: Role;
  memberCount: number;
  activeVoteCount: number;
}

export interface MemberRow {
  userId: string;
  displayName: string;
  username: string | null;
  email: string | null;
  role: Role;
  joinedAt: string;
}

export interface VoteOptionSummary {
  id: string;
  name: string;
  mapsUrl: string;
  voteCount: number;
  isWinner: boolean;
  /** The round this place was eliminated in; null while it is still in the vote. */
  eliminatedRound: number | null;
}

export interface VoteSummary {
  id: string;
  groupId: string;
  storeName: string;
  mapsUrl: string;
  menuText: string | null;
  menuImageUrl: string | null;
  menuUploaded: boolean;
  voteDeadline: string;
  orderDeadline: string | null;
  status: VoteStatus;
  /** The current voting round; starts at 1 and increases each time a tie is re-run. */
  round: number;
  options: VoteOptionSummary[];
  /** Places with the most votes in the current round. */
  leaders: string[];
  winnerOptionId: string | null;
  /** true when the voting deadline passed with no winner, so a runoff is needed. */
  needsRunoff: boolean;
  myOptionId: string | null;
  totalVotes: number;
  createdAt: string;
  updatedAt: string;
  createdBy: string;
  orderCount?: number;
  hasMyOrder?: boolean;
}

export interface OrderItem {
  id: string;
  itemType: ItemType;
  name: string;
  qty: number;
  note: string | null;
}

export interface OrderRow {
  id: string;
  userId: string;
  displayName: string;
  username: string | null;
  submittedAt: string;
  updatedAt: string;
  items: OrderItem[];
}

export interface OrdersResponse {
  vote: VoteSummary;
  orders: OrderRow[];
  notOrdered: Array<{ userId: string; displayName: string; username: string | null }>;
  totals: {
    foodItems: number;
    drinkItems: number;
    people: number;
  };
}

export interface MyOrderResponse {
  order: { id: string; submittedAt: string; updatedAt: string; items: OrderItem[] } | null;
  vote: VoteSummary;
}

export interface SummaryItem {
  id: string;
  itemType: ItemType;
  name: string;
  totalQty: number;
}

export interface OrderSummary {
  id: string;
  voteId: string;
  source: "manual";
  createdAt: string;
  createdBy: string;
  createdByName?: string;
  items: SummaryItem[];
}

export interface BillPriceRow {
  id: string;
  itemType: ItemType;
  name: string;
  price: number;
}

export interface BillUserTotalRow {
  userId: string;
  displayName: string;
  username: string | null;
  foodTotal: number;
  drinkTotal: number;
  foodSubsidy: number;
  drinkSubsidy: number;
  foodPayable: number;
  drinkPayable: number;
  payable: number;
}

export interface BillResponse {
  id: string;
  voteId: string;
  summaryId: string;
  storeName: string;
  createdAt: string;
  createdBy: string;
  prices: BillPriceRow[];
  users: BillUserTotalRow[];
  totals: {
    food: number;
    drink: number;
    payable: number;
    subsidy: number;
  };
  warnings: Array<{ userId?: string; message: string }>;
}

export interface AuthMeResponse {
  user: SessionUser;
  group: { id: string; name: string; role: Role } | null;
}
