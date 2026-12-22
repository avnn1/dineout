import type { ItemType, PlaceRequestStatus, ServiceChargeType, VoteStatus } from "./constants.js";

export type Role = "admin" | "mod" | "member";

export interface SessionUser {
  id: string;
  accountType: "admin" | "member";
  email: string | null;
  displayName: string;
  mustPromptPasswordChange: boolean;
}

export interface GroupSummary {
  id: string;
  name: string;
  adminId: string;
  createdAt: string;
  role: Role;
  isDisabled: boolean;
  memberCount: number;
  activeVoteCount: number;
}

export interface MemberRow {
  userId: string;
  displayName: string;
  username: string | null;
  email: string | null;
  role: Role;
  isDisabled: boolean;
  joinedAt: string;
}

export interface VoteVoterSummary {
  userId: string;
  displayName: string;
  username: string | null;
}

export interface VoteOptionSummary {
  id: string;
  name: string;
  mapsUrl: string;
  voteCount: number;
  isWinner: boolean;
  eliminatedRound: number | null;
  voters: VoteVoterSummary[];
}

export interface MenuFileItem {
  id: string;
  url: string;
  fileType: "image" | "pdf";
  fileName: string;
}

export interface PlaceRequestItem {
  id: string;
  groupId: string;
  name: string;
  mapsUrl: string;
  contact: string | null;
  menuFileUrl: string | null;
  menuFileType: "image" | "pdf" | null;
  menuFileName: string | null;
  menuFiles: MenuFileItem[];
  status: PlaceRequestStatus;
  requestedBy: VoteVoterSummary;
  reviewedBy: { userId: string; displayName: string } | null;
  reviewedAt: string | null;
  createdAt: string;
}

export interface VoteSummary {
  id: string;
  groupId: string;
  storeName: string;
  mapsUrl: string;
  menuText: string | null;
  menuImageUrl: string | null;
  menuFiles: MenuFileItem[];
  menuUploaded: boolean;
  voteDeadline: string;
  orderDeadline: string | null;
  status: VoteStatus;
  round: number;
  options: VoteOptionSummary[];
  leaders: string[];
  winnerOptionId: string | null;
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
  subsidy: number;
  taxAmount: number;
  serviceChargeAmount: number;
  payable: number;
  isPaid: boolean;
  paidAt: string | null;
}

export interface BillResponse {
  id: string;
  voteId: string;
  summaryId: string;
  storeName: string;
  taxPercent: number;
  taxType: ServiceChargeType;
  taxValue: number;
  serviceChargeLabel: string;
  serviceChargeType: ServiceChargeType;
  serviceChargeValue: number;
  createdAt: string;
  createdBy: string;
  prices: BillPriceRow[];
  users: BillUserTotalRow[];
  totals: {
    food: number;
    drink: number;
    payable: number;
    subsidy: number;
    tax: number;
    serviceCharge: number;
  };
  warnings: Array<{ userId?: string; message: string }>;
}

export interface AuthMeResponse {
  user: SessionUser;
  group: { id: string; name: string; role: Role } | null;
}
