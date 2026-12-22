import {
  calculateBillLine,
  normalizeItemName,
  type ItemType,
  type ServiceChargeType,
} from "@dineout/shared";

export interface PriceEntry {
  itemType: ItemType;
  name: string;
  price: number;
}

export interface SubsidyEntry {
  userId: string;
  subsidy: number;
}

export interface BillOrderInput {
  userId: string;
  items: Array<{ itemType: ItemType; name: string; qty: number }>;
}

export interface BillUserRow {
  userId: string;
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

export interface BillComputation {
  rows: BillUserRow[];
  warnings: Array<{ userId?: string; message: string }>;
}

interface IndexedPrice extends PriceEntry {
  normalized: string;
  tokens: string[];
}

const STOP_WORDS = new Set(["dan", "with", "tanpa", "extra", "pakai", "the", "a", "an"]);

function tokenize(value: string): string[] {
  return normalizeItemName(value)
    .split(/[^a-z0-9]+/g)
    .filter((t) => t.length > 1 && !STOP_WORDS.has(t));
}

function buildIndex(prices: PriceEntry[]): Map<string, IndexedPrice[]> {
  const index = new Map<string, IndexedPrice[]>();
  for (const price of prices) {
    const entry: IndexedPrice = {
      ...price,
      normalized: normalizeItemName(price.name),
      tokens: tokenize(price.name),
    };
    const list = index.get(price.itemType) ?? [];
    list.push(entry);
    index.set(price.itemType, list);
  }
  return index;
}

function overlapScore(a: string[], b: string[]): number {
  if (!a.length || !b.length) return 0;
  const setB = new Set(b);
  let shared = 0;
  for (const token of a) if (setB.has(token)) shared += 1;
  return shared / Math.max(a.length, b.length);
}

export function matchPrice(
  index: Map<string, IndexedPrice[]>,
  itemType: ItemType,
  name: string,
): IndexedPrice | null {
  const candidates = index.get(itemType) ?? [];
  if (!candidates.length) return null;

  const normalized = normalizeItemName(name);
  const exact = candidates.find((c) => c.normalized === normalized);
  if (exact) return exact;

  const contains = candidates
    .filter(
      (c) =>
        normalized.includes(c.normalized) ||
        c.normalized.includes(normalized),
    )
    .sort((a, b) => b.normalized.length - a.normalized.length)[0];
  if (contains) return contains;

  const tokens = tokenize(name);
  let best: { candidate: IndexedPrice; score: number } | null = null;
  for (const candidate of candidates) {
    const score = overlapScore(tokens, candidate.tokens);
    if (!best || score > best.score) best = { candidate, score };
  }
  if (best && best.score >= 0.5) return best.candidate;
  return null;
}

function allocateServiceCharges(
  subtotals: number[],
  serviceChargeType: ServiceChargeType,
  serviceChargeValue: number,
): number[] {
  if (subtotals.length === 0 || serviceChargeValue <= 0) {
    return subtotals.map(() => 0);
  }
  if (serviceChargeType === "percent") {
    return subtotals.map((sub) => Math.round((sub * serviceChargeValue) / 100));
  }
  const totalFixed = Math.max(0, Math.round(serviceChargeValue));
  const totalWeight = subtotals.reduce((s, w) => s + w, 0);
  const weights = totalWeight > 0 ? subtotals : subtotals.map(() => 1);
  const denom = totalWeight > 0 ? totalWeight : subtotals.length;

  const exact = weights.map((w) => (w * totalFixed) / denom);
  const floors = exact.map((v) => Math.floor(v));
  const remainder = totalFixed - floors.reduce((s, v) => s + v, 0);

  const byRemainder = exact
    .map((v, idx) => ({ idx, frac: v - floors[idx] }))
    .sort((a, b) => b.frac - a.frac || a.idx - b.idx);

  for (let i = 0; i < remainder; i += 1) {
    floors[byRemainder[i % byRemainder.length].idx] += 1;
  }
  return floors;
}

export function computeBill(
  orders: BillOrderInput[],
  prices: PriceEntry[],
  subsidies: SubsidyEntry[],
  taxPercent = 0,
  serviceChargeType: ServiceChargeType = "percent",
  serviceChargeValue = 0,
  taxType: ServiceChargeType = "percent",
  taxValue?: number,
): BillComputation {
  const index = buildIndex(prices);
  const subsidyMap = new Map(subsidies.map((s) => [s.userId, s]));
  const warnings: BillComputation["warnings"] = [];

  const unmatched = new Map<string, { name: string; itemType: ItemType }>();

  const orderTotals = orders.map((order) => {
    let foodTotal = 0;
    let drinkTotal = 0;

    for (const item of order.items) {
      const price = matchPrice(index, item.itemType, item.name);
      if (!price) {
        unmatched.set(`${item.itemType}|${normalizeItemName(item.name)}`, {
          name: item.name,
          itemType: item.itemType,
        });
        continue;
      }
      const lineTotal = price.price * item.qty;
      if (item.itemType === "food") foodTotal += lineTotal;
      else drinkTotal += lineTotal;
    }

    return { userId: order.userId, foodTotal, drinkTotal };
  });

  const subtotals = orderTotals.map((o) => o.foodTotal + o.drinkTotal);
  const effectiveTaxValue = taxValue ?? taxPercent;
  const fixedTaxes =
    taxType === "fixed"
      ? allocateServiceCharges(subtotals, "fixed", effectiveTaxValue)
      : undefined;

  const serviceCharges = allocateServiceCharges(
    subtotals,
    serviceChargeType,
    serviceChargeValue,
  );

  const rows: BillUserRow[] = orderTotals.map(({ userId, foodTotal, drinkTotal }, idx) => {
    const subsidy = subsidyMap.get(userId)?.subsidy ?? 0;
    const line = calculateBillLine(
      foodTotal,
      drinkTotal,
      subsidy,
      taxType === "percent" ? effectiveTaxValue : 0,
      serviceCharges[idx] ?? 0,
      fixedTaxes ? (fixedTaxes[idx] ?? 0) : undefined,
    );

    if (subsidy > drinkTotal) {
      warnings.push({
        userId,
        message: `Subsidi minuman melebihi total minuman; sisa Rp${subsidy - drinkTotal} hangus.`,
      });
    }

    return { userId, ...line };
  });

  for (const item of unmatched.values()) {
    warnings.push({
      message: `No price set for "${item.name}" (${
        item.itemType === "food" ? "food" : "drinks"
      }), so it counts as Rp0.`,
    });
  }

  const ordererIds = new Set(orders.map((o) => o.userId));
  for (const subsidy of subsidies) {
    if (!ordererIds.has(subsidy.userId) && subsidy.subsidy > 0) {
      warnings.push({
        userId: subsidy.userId,
        message: "A subsidy was set for a member with no orders, so it was ignored.",
      });
    }
  }

  return { rows, warnings };
}
