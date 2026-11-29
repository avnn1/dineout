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
  food: "Makanan",
  drink: "Minuman",
};

/**
 * Status dihitung dari waktu server, tidak pernah dari jam perangkat.
 * `pending` berarti batas voting sudah lewat tetapi menu belum diunggah,
 * sehingga form pesanan belum bisa dibuka.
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
  /** Suara terbanyak pada putaran ini. */
  max: number;
  /** Tempat yang memperoleh suara terbanyak (bisa lebih dari satu bila seri). */
  leaders: string[];
  /** Jumlah suara per tempat, hanya untuk tempat yang masih aktif. */
  counts: Map<string, number>;
}

/**
 * Hitung suara pada satu putaran. Hanya tempat aktif (belum tersingkir) yang
 * dihitung; suara untuk tempat lain diabaikan.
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
 * Pemenang voting tempat:
 * - pemenang yang sudah ditetapkan selalu dipakai;
 * - selama voting berjalan belum ada pemenang;
 * - setelah batas voting, suara terbanyak menang otomatis;
 * - bila seri, fungsi mengembalikan null sehingga voting diulang dengan
 *   hanya tempat yang seri.
 * `optionIds` harus berisi tempat yang masih aktif pada putaran berjalan.
 * Voting lama dengan satu tempat otomatis memakai tempat itu.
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
 * Subsidi bersifat per kategori dan tidak berpindah kategori.
 * Sisa subsidi yang melebihi tagihan kategorinya hangus.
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
  return "Rp" + new Intl.NumberFormat("id-ID").format(Math.trunc(value || 0));
}

export function normalizeItemName(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}
