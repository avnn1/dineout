export const TIMEZONE = "Asia/Jakarta";

export const LIMITS = {
  displayName: { min: 2, max: 100 },
  groupName: { min: 2, max: 100 },
  username: { min: 3, max: 50 },
  password: { min: 8, max: 72 },
  storeName: { min: 2, max: 150 },
  mapsUrl: 500,
  menuText: 20000,
  itemName: 150,
  itemNote: 255,
  itemsPerOrder: 25,
  qty: { min: 1, max: 99 },
  bulkMembers: 50,
  menuImageBytes: 5 * 1024 * 1024,
  requestMenuFileBytes: 4 * 1024 * 1024,
  maxMenuFiles: 10,
  placeContact: 120,
  price: 100_000_000,
  subsidy: 100_000_000,
  taxPercent: 100,
  taxFixed: 100_000_000,
  serviceChargePercent: 100,
  serviceChargeFixed: 100_000_000,
  serviceChargeLabel: 100,
} as const;

export const VOTE_STATUSES = ["open", "pending", "ordering", "closed"] as const;
export type VoteStatus = (typeof VOTE_STATUSES)[number];

export const PLACE_REQUEST_STATUSES = ["pending", "approved", "rejected"] as const;
export type PlaceRequestStatus = (typeof PLACE_REQUEST_STATUSES)[number];

export const ITEM_TYPES = ["food", "drink"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  food: "Makanan",
  drink: "Minuman",
};

export function voteStatusAt(
  now: Date,
  voteDeadline: Date | string,
  orderDeadline: Date | string | null,
  menuUploaded = true,
): VoteStatus {
  const t = now.getTime();
  if (t < new Date(voteDeadline).getTime()) return "open";
  if (!menuUploaded || !orderDeadline) return "pending";
  if (t < new Date(orderDeadline).getTime()) return "ordering";
  return "closed";
}

export interface VoteTally {
  max: number;
  leaders: string[];
  counts: Map<string, number>;
}

export function tallyVotes(optionIds: string[], ballotOptionIds: string[]): VoteTally {
  const counts = new Map<string, number>();
  for (const optionId of ballotOptionIds) {
    if (!optionIds.includes(optionId)) continue;
    counts.set(optionId, (counts.get(optionId) ?? 0) + 1);
  }

  let max = 0;
  let leaders: string[] = [];
  for (const optionId of optionIds) {
    const count = counts.get(optionId) ?? 0;
    if (count > max) {
      max = count;
      leaders = [optionId];
    } else if (count === max && count > 0) {
      leaders.push(optionId);
    }
  }

  return { max, leaders, counts };
}

export function resolveVoteWinner(
  now: Date,
  voteDeadline: Date | string,
  optionIds: string[],
  ballotOptionIds: string[],
  storedWinnerId?: string | null,
): string | null {
  if (storedWinnerId && optionIds.includes(storedWinnerId)) return storedWinnerId;
  if (now.getTime() < new Date(voteDeadline).getTime()) return null;
  if (optionIds.length === 0) return null;
  if (optionIds.length === 1) return optionIds[0];

  const { max, leaders } = tallyVotes(optionIds, ballotOptionIds);
  if (max === 0) return null;
  return leaders.length === 1 ? leaders[0] : null;
}

export type ChargeType = "percent" | "fixed";
export type ServiceChargeType = ChargeType;

export const DEFAULT_OTHER_FEE_LABEL = "Biaya lain-lain";

export interface BillLine {
  foodTotal: number;
  drinkTotal: number;
  subsidy: number;
  foodSubsidy: number;
  drinkSubsidy: number;
  foodPayable: number;
  drinkPayable: number;
  taxAmount: number;
  serviceChargeAmount: number;
  payable: number;
}

export const DEFAULT_DRINK_SUBSIDY = 10_000;

/** Calculates per-member payable after deducting drink-only subsidy, optional tax, and optional other fee amount. */
export function calculateBillLine(
  foodTotal: number,
  drinkTotal: number,
  drinkSubsidy = 0,
  taxPercent = 0,
  serviceChargeAmount = 0,
  taxFixedAmount?: number,
): BillLine {
  const clamp = (n: number) => Math.max(0, Math.trunc(n || 0));
  const ft = clamp(foodTotal);
  const dt = clamp(drinkTotal);
  const ds = clamp(drinkSubsidy);
  const sc = clamp(serviceChargeAmount);
  const taxPct = Math.min(LIMITS.taxPercent, Math.max(0, Number.isFinite(taxPercent) ? taxPercent : 0));
  const drinkPayable = Math.max(0, dt - ds);
  const taxAmount =
    taxFixedAmount !== undefined
      ? clamp(taxFixedAmount)
      : Math.round(((ft + dt) * taxPct) / 100);
  return {
    foodTotal: ft,
    drinkTotal: dt,
    subsidy: ds,
    foodSubsidy: 0,
    drinkSubsidy: ds,
    foodPayable: ft,
    drinkPayable,
    taxAmount,
    serviceChargeAmount: sc,
    payable: ft + drinkPayable + taxAmount + sc,
  };
}

export function formatRupiah(value: number): string {
  return "Rp" + new Intl.NumberFormat("en-US").format(Math.trunc(value || 0));
}

export function normalizeItemName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}
