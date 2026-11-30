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
  price: 100_000_000,
  subsidy: 100_000_000,
} as const;

export const VOTE_STATUSES = ["open", "pending", "ordering", "closed"] as const;
export type VoteStatus = (typeof VOTE_STATUSES)[number];

export const ITEM_TYPES = ["food", "drink"] as const;
export type ItemType = (typeof ITEM_TYPES)[number];

export const ITEM_TYPE_LABEL: Record<ItemType, string> = {
  food: "Food",
  drink: "Drink",
};

/**
 * Status is derived from server time, never the device clock.
 * `pending` means the voting deadline has passed but the menu has not been
 * uploaded yet, so the order form cannot open.
 */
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
  /** Highest vote count in this round. */
  max: number;
  /** Places with the highest vote count (more than one on a tie). */
  leaders: string[];
  /** Votes per place, for active places only. */
  counts: Map<string, number>;
}

/**
 * Count votes for one round. Only active places (not eliminated) are counted;
 * votes for other places are ignored.
 */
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

/**
 * Place vote winner:
 * - an already stored winner is always used;
 * - while voting is running there is no winner;
 * - after the deadline the most votes win automatically;
 * - on a tie this returns null so the vote is re-run with only the tied
 *   places.
 * `optionIds` must contain the places still active in the current round.
 * Legacy votes with a single place automatically use that place.
 */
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

export interface BillLine {
  foodTotal: number;
  drinkTotal: number;
  foodSubsidy: number;
  drinkSubsidy: number;
  foodPayable: number;
  drinkPayable: number;
  payable: number;
}

/**
 * Subsidies are per category and never move between categories.
 * Leftover subsidy beyond that category's bill is forfeited.
 */
export function calculateBillLine(
  foodTotal: number,
  drinkTotal: number,
  foodSubsidy: number,
  drinkSubsidy: number,
): BillLine {
  const clamp = (n: number) => Math.max(0, Math.trunc(n || 0));
  const ft = clamp(foodTotal);
  const dt = clamp(drinkTotal);
  const fs = clamp(foodSubsidy);
  const ds = clamp(drinkSubsidy);
  const foodPayable = Math.max(0, ft - fs);
  const drinkPayable = Math.max(0, dt - ds);
  return {
    foodTotal: ft,
    drinkTotal: dt,
    foodSubsidy: fs,
    drinkSubsidy: ds,
    foodPayable,
    drinkPayable,
    payable: foodPayable + drinkPayable,
  };
}

export function formatRupiah(value: number): string {
  return "Rp" + new Intl.NumberFormat("en-US").format(Math.trunc(value || 0));
}

export function normalizeItemName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}
