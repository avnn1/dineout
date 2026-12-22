import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { Check, ClipboardList, Copy, Download, Printer, UsersRound } from "lucide-react";
import { toPng } from "html-to-image";
import { ITEM_TYPE_LABEL, normalizeItemName, type ItemType, type OrderRow } from "@dineout/shared";
import { useBill, useVoteBills } from "../../bills/queries";
import { useVote, useVoteOrders } from "../queries";
import { BackButton } from "../../../components/ui/back-button";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { EmptyState, LoadingBlock } from "../../../components/ui/feedback";
import { FormError, Input } from "../../../components/ui/form";
import { toast } from "../../../lib/store";
import { cn, copyText, formatDate, formatRupiah } from "../../../lib/utils";

type PrintViewMode = "people" | "recap";

interface AggregatedOrderMenu {
  key: string;
  itemType: ItemType;
  name: string;
  totalQty: number;
  notes: Array<{ note: string; qty: number }>;
}

function itemKey(itemType: ItemType, name: string): string {
  return `${itemType}|${normalizeItemName(name)}`;
}

/** Aggregates individual orders by category and normalized item name while preserving per-item notes. */
function buildOrderRecap(orders: OrderRow[]): AggregatedOrderMenu[] {
  const map = new Map<
    string,
    {
      key: string;
      itemType: ItemType;
      name: string;
      totalQty: number;
      noteMap: Map<string, { note: string; qty: number }>;
    }
  >();

  for (const order of orders) {
    for (const item of order.items) {
      const key = itemKey(item.itemType, item.name);
      let entry = map.get(key);
      if (!entry) {
        entry = {
          key,
          itemType: item.itemType,
          name: item.name.trim(),
          totalQty: 0,
          noteMap: new Map(),
        };
        map.set(key, entry);
      }
      entry.totalQty += item.qty;

      const trimmedNote = item.note?.trim();
      if (trimmedNote) {
        const noteKey = trimmedNote.toLowerCase();
        const existingNote = entry.noteMap.get(noteKey);
        if (existingNote) existingNote.qty += item.qty;
        else entry.noteMap.set(noteKey, { note: trimmedNote, qty: item.qty });
      }
    }
  }

  return [...map.values()]
    .map(({ noteMap, ...rest }) => ({
      ...rest,
      notes: [...noteMap.values()],
    }))
    .sort((a, b) => a.itemType.localeCompare(b.itemType) || a.name.localeCompare(b.name));
}

function formatNotes(notes: Array<{ note: string; qty: number }>): string {
  return notes
    .map((entry) => (notes.length > 1 || entry.qty > 1 ? `${entry.note} (${entry.qty}×)` : entry.note))
    .join(", ");
}

function recapToText(
  storeName: string,
  updatedAt: string,
  items: AggregatedOrderMenu[],
  prices: Record<string, number>,
  hasAnyPrice: boolean,
  peopleCount: number,
  totalQty: number,
  grandTotal: number,
): string {
  const lines: string[] = [];
  lines.push(`Pesanan — ${storeName}`);
  lines.push(new Date(updatedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }));
  lines.push("");

  for (const type of ["food", "drink"] as ItemType[]) {
    const group = items.filter((item) => item.itemType === type);
    if (group.length === 0) continue;
    lines.push(`${ITEM_TYPE_LABEL[type].toUpperCase()}`);
    for (const item of group) {
      const noteText = item.notes.length > 0 ? ` — catatan: ${formatNotes(item.notes)}` : "";
      const unitPrice = prices[item.key] ?? 0;
      const priceText =
        hasAnyPrice && unitPrice > 0
          ? ` — ${formatRupiah(unitPrice)} (${formatRupiah(unitPrice * item.totalQty)})`
          : "";
      lines.push(`- ${item.totalQty}× ${item.name}${noteText}${priceText}`);
    }
    lines.push("");
  }

  lines.push(`Total: ${totalQty} porsi (${peopleCount} orang)`);
  if (hasAnyPrice) lines.push(`Estimasi total: ${formatRupiah(grandTotal)}`);
  return lines.join("\n");
}

function peopleToText(
  storeName: string,
  updatedAt: string,
  orders: OrderRow[],
  prices: Record<string, number>,
  hasAnyPrice: boolean,
  totalQty: number,
  grandTotal: number,
): string {
  const lines: string[] = [];
  lines.push(`Daftar Pesanan (Per Orang) — ${storeName}`);
  lines.push(new Date(updatedAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }));
  lines.push("");

  for (const order of orders) {
    const header = order.displayName + (order.username ? ` (@${order.username})` : "");
    lines.push(header);
    let personTotal = 0;
    for (const item of order.items) {
      const unitPrice = prices[itemKey(item.itemType, item.name)] ?? 0;
      const lineTotal = unitPrice * item.qty;
      personTotal += lineTotal;
      const noteText = item.note?.trim() ? ` (${item.note.trim()})` : "";
      const priceText = hasAnyPrice && unitPrice > 0 ? ` — ${formatRupiah(lineTotal)}` : "";
      lines.push(`  - ${item.qty}× ${item.name}${noteText}${priceText}`);
    }
    if (hasAnyPrice && personTotal > 0) {
      lines.push(`  Subtotal: ${formatRupiah(personTotal)}`);
    }
    lines.push("");
  }

  lines.push(`Total: ${totalQty} porsi (${orders.length} orang)`);
  if (hasAnyPrice) lines.push(`Total harga: ${formatRupiah(grandTotal)}`);
  return lines.join("\n");
}

export function PrintOrdersPage() {
  const { voteId } = useParams<{ voteId: string }>();
  const location = useLocation();
  const locState = (location.state as { fromSummary?: boolean; view?: PrintViewMode } | null) ?? null;
  const fromSummary = Boolean(locState?.fromSummary);

  const voteQuery = useVote(voteId);
  const canView = voteQuery.data?.role === "admin" || voteQuery.data?.role === "mod";
  const ordersQuery = useVoteOrders(voteId, canView);
  const billsQuery = useVoteBills(voteId, canView);
  const latestBillId = billsQuery.data?.bills[0]?.id;
  const latestBillQuery = useBill(latestBillId);

  const captureRef = useRef<HTMLDivElement>(null);
  const [viewMode, setViewMode] = useState<PrintViewMode>(locState?.view ?? "people");
  const [prices, setPrices] = useState<Record<string, number>>({});
  const [prefilledFromBill, setPrefilledFromBill] = useState(false);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const orders = ordersQuery.data?.orders ?? [];
  const items = useMemo(() => buildOrderRecap(orders), [orders]);

  useEffect(() => {
    if (prefilledFromBill || !latestBillQuery.data?.bill || items.length === 0) return;
    const billPrices = latestBillQuery.data.bill.prices;
    setPrices((prev) => {
      const next = { ...prev };
      for (const item of items) {
        if (next[item.key] !== undefined) continue;
        const normalized = normalizeItemName(item.name);
        const match = billPrices.find(
          (bp) => bp.itemType === item.itemType && normalizeItemName(bp.name) === normalized,
        );
        if (match && match.price > 0) next[item.key] = match.price;
      }
      return next;
    });
    setPrefilledFromBill(true);
  }, [latestBillQuery.data, items, prefilledFromBill]);

  const totalFoodQty = useMemo(
    () => items.filter((i) => i.itemType === "food").reduce((sum, i) => sum + i.totalQty, 0),
    [items],
  );
  const totalDrinkQty = useMemo(
    () => items.filter((i) => i.itemType === "drink").reduce((sum, i) => sum + i.totalQty, 0),
    [items],
  );
  const totalQty = totalFoodQty + totalDrinkQty;

  const hasAnyPrice = useMemo(
    () => items.some((item) => (prices[item.key] ?? 0) > 0),
    [items, prices],
  );

  const grandTotal = useMemo(
    () => items.reduce((sum, item) => sum + (prices[item.key] ?? 0) * item.totalQty, 0),
    [items, prices],
  );

  const latestOrderTime = useMemo(() => {
    if (orders.length === 0) return new Date().toISOString();
    return orders.reduce(
      (latest, order) => (order.updatedAt > latest ? order.updatedAt : latest),
      orders[0].updatedAt,
    );
  }, [orders]);

  const vote = voteQuery.data?.vote;

  const text = useMemo(() => {
    if (!vote) return "";
    if (viewMode === "people") {
      return peopleToText(
        vote.storeName,
        latestOrderTime,
        orders,
        prices,
        hasAnyPrice,
        totalQty,
        grandTotal,
      );
    }
    return recapToText(
      vote.storeName,
      latestOrderTime,
      items,
      prices,
      hasAnyPrice,
      orders.length,
      totalQty,
      grandTotal,
    );
  }, [vote, viewMode, latestOrderTime, orders, items, prices, hasAnyPrice, totalQty, grandTotal]);

  if (!voteId) return null;
  if (voteQuery.isLoading || (canView && ordersQuery.isLoading)) {
    return <LoadingBlock label="Memuat pesanan" />;
  }
  if (voteQuery.isError || !vote) return <FormError>Voting tidak ditemukan.</FormError>;

  const backTo = fromSummary ? `/votes/${vote.id}/summary` : `/votes/${vote.id}`;

  if (!canView) {
    return (
      <div className="space-y-4">
        <BackButton fallback={`/votes/${vote.id}`} />
        <FormError>Hanya admin dan mod yang bisa cetak pesanan.</FormError>
      </div>
    );
  }

  if (ordersQuery.isError) return <FormError>Gagal memuat daftar pesanan.</FormError>;

  const updatePrice = (key: string, value: number) => {
    setPrices((prev) => ({
      ...prev,
      [key]: Math.max(0, Math.trunc(value || 0)),
    }));
  };

  const handleCopy = async () => {
    await copyText(text);
    setCopied(true);
    toast("Pesanan disalin", { variant: "success" });
    window.setTimeout(() => setCopied(false), 2000);
  };

  const handleDownload = async () => {
    if (!captureRef.current) return;
    setDownloading(true);
    try {
      const dataUrl = await toPng(captureRef.current, {
        pixelRatio: 2,
        backgroundColor: "#ffffff",
        cacheBust: true,
      });
      const link = document.createElement("a");
      const suffix = viewMode === "people" ? "per-orang" : "rekap";
      link.download = `pesanan-${suffix}-${vote.storeName.toLowerCase().replace(/\s+/g, "-")}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      toast("Gagal membuat gambar", { variant: "error" });
    } finally {
      setDownloading(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  return (
    <div className="space-y-5">
      <div className="print:hidden">
        <BackButton fallback={backTo} />
      </div>

      <div className="flex flex-wrap items-start justify-between gap-3 print:hidden">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <ClipboardList className="h-5 w-5 text-primary" /> Daftar pesanan
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {vote.storeName} · {formatDate(latestOrderTime)}
          </p>
        </div>
        {items.length > 0 ? (
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" size="sm" onClick={handleCopy}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy text"}
            </Button>
            <Button variant="outline" size="sm" onClick={handlePrint}>
              <Printer className="h-3.5 w-3.5" /> Print
            </Button>
            <Button size="sm" onClick={handleDownload} loading={downloading}>
              <Download className="h-3.5 w-3.5" /> Download image
            </Button>
          </div>
        ) : null}
      </div>

      {items.length === 0 ? (
        <EmptyState
          icon={<ClipboardList className="h-5 w-5" />}
          title="Belum ada pesanan"
          description="Pesanan muncul di sini setelah anggota mengisi form order."
        />
      ) : (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 print:hidden">
            <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
              {(
                [
                  { value: "people", label: "Per orang (dengan nama)" },
                  { value: "recap", label: "Rekap menu" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setViewMode(tab.value)}
                  className={cn(
                    "rounded px-3 py-1.5 text-[13px] font-medium transition-colors",
                    viewMode === tab.value
                      ? "bg-card text-foreground shadow-xs"
                      : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>

          <Card className="print:hidden">
            <CardHeader>
              <CardTitle>Harga menu (opsional)</CardTitle>
              <p className="mt-0.5 text-[13px] text-muted-foreground">
                Isi harga satuan agar ikut tercetak di daftar pesanan. Otomatis terisi jika tagihan sudah pernah dibuat.
              </p>
            </CardHeader>
            <CardBody className="grid gap-2 sm:grid-cols-2">
              {items.map((item) => (
                <div
                  key={item.key}
                  className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2"
                >
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 truncate text-[13px]">
                      <span className="nums rounded bg-muted px-1.5 py-0.5 text-2xs font-semibold">
                        {item.totalQty}×
                      </span>
                      <span className="truncate">{item.name}</span>
                    </p>
                    <p className="text-2xs text-muted-foreground">{ITEM_TYPE_LABEL[item.itemType]}</p>
                  </div>
                  <div className="relative w-32 shrink-0">
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-2xs text-muted-foreground">
                      Rp
                    </span>
                    <Input
                      type="number"
                      min={0}
                      step={500}
                      inputMode="numeric"
                      className="nums h-8 pl-7 text-right text-[13px]"
                      placeholder="0"
                      value={prices[item.key] || ""}
                      onChange={(event) =>
                        updatePrice(item.key, Number(event.target.value) || 0)
                      }
                    />
                  </div>
                </div>
              ))}
            </CardBody>
          </Card>

          <div ref={captureRef} className="space-y-4 bg-white p-1">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div>
                  <p className="text-2xs uppercase tracking-[0.14em] text-primary">DineOut</p>
                  <p className="text-base font-semibold tracking-tight">{vote.storeName}</p>
                  <p className="text-2xs text-muted-foreground">
                    {viewMode === "people" ? "Daftar pesanan per orang" : "Rekap menu pesanan"}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-2xs text-muted-foreground">Total pesanan</p>
                  <p className="nums text-lg font-semibold">{totalQty} porsi</p>
                  {hasAnyPrice ? (
                    <p className="nums text-2xs font-medium text-primary">
                      {formatRupiah(grandTotal)}
                    </p>
                  ) : null}
                </div>
              </div>

              {viewMode === "people" ? (
                <div className="divide-y divide-border">
                  {orders.map((order) => {
                    const personTotal = order.items.reduce(
                      (sum, item) => sum + (prices[itemKey(item.itemType, item.name)] ?? 0) * item.qty,
                      0,
                    );
                    return (
                      <div key={order.id} className="px-4 py-3">
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[13px] font-semibold">
                              {order.displayName}
                              {order.username ? (
                                <span className="ml-1.5 font-normal text-muted-foreground">
                                  @{order.username}
                                </span>
                              ) : null}
                            </p>
                          </div>
                          {hasAnyPrice ? (
                            <p className="nums shrink-0 text-[13px] font-semibold">
                              {formatRupiah(personTotal)}
                            </p>
                          ) : null}
                        </div>
                        <div className="mt-1.5 space-y-1">
                          {order.items.map((item) => {
                            const unitPrice = prices[itemKey(item.itemType, item.name)] ?? 0;
                            const lineTotal = unitPrice * item.qty;
                            return (
                              <div
                                key={item.id}
                                className="flex items-start justify-between gap-3 text-[13px]"
                              >
                                <div className="min-w-0">
                                  <span className="nums font-medium">{item.qty}×</span> {item.name}
                                  {item.note ? (
                                    <span className="text-muted-foreground"> ({item.note})</span>
                                  ) : null}
                                  <span className="ml-1.5 text-2xs text-muted-foreground">
                                    · {ITEM_TYPE_LABEL[item.itemType]}
                                  </span>
                                </div>
                                {hasAnyPrice ? (
                                  <span className="nums shrink-0 text-muted-foreground">
                                    {unitPrice > 0 ? formatRupiah(lineTotal) : "—"}
                                  </span>
                                ) : null}
                              </div>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                  {hasAnyPrice ? (
                    <div className="flex items-center justify-between bg-muted/40 px-4 py-2.5 text-[13px]">
                      <span className="font-semibold">Total harga</span>
                      <span className="nums font-semibold">{formatRupiah(grandTotal)}</span>
                    </div>
                  ) : null}
                </div>
              ) : (
                <>
                  <div className="divide-y divide-border sm:hidden">
                    {items.map((item) => {
                      const unitPrice = prices[item.key] ?? 0;
                      const lineTotal = unitPrice * item.totalQty;
                      return (
                        <div
                          key={item.key}
                          className="flex items-start justify-between gap-3 px-4 py-3"
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5">
                              <p className="text-[13px] font-medium">{item.name}</p>
                              <Badge variant="neutral" className="text-2xs">
                                {ITEM_TYPE_LABEL[item.itemType]}
                              </Badge>
                            </div>
                            {item.notes.length > 0 ? (
                              <p className="mt-0.5 text-2xs text-muted-foreground">
                                Catatan: {formatNotes(item.notes)}
                              </p>
                            ) : null}
                            {hasAnyPrice && unitPrice > 0 ? (
                              <p className="nums mt-0.5 text-2xs text-muted-foreground">
                                {formatRupiah(unitPrice)} × {item.totalQty}
                              </p>
                            ) : null}
                          </div>
                          <div className="shrink-0 text-right">
                            <p className="nums text-[13px] font-semibold">{item.totalQty}×</p>
                            {hasAnyPrice ? (
                              <p className="nums text-2xs text-muted-foreground">
                                {unitPrice > 0 ? formatRupiah(lineTotal) : "—"}
                              </p>
                            ) : null}
                          </div>
                        </div>
                      );
                    })}
                    <div className="flex items-center justify-between bg-muted/40 px-4 py-2.5 text-[13px]">
                      <span className="font-semibold">Total</span>
                      <span className="nums font-semibold">
                        {hasAnyPrice
                          ? formatRupiah(grandTotal)
                          : `${totalFoodQty} makan · ${totalDrinkQty} minum · ${totalQty} porsi`}
                      </span>
                    </div>
                  </div>

                  <div className="hidden overflow-x-auto sm:block">
                    <table className="w-full text-left text-[13px]">
                      <thead>
                        <tr className="border-b border-border bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
                          <th className="px-4 py-2 font-medium">Menu</th>
                          <th className="px-3 py-2 font-medium">Kategori</th>
                          <th className="px-3 py-2 font-medium">Catatan</th>
                          <th className="px-3 py-2 text-right font-medium">Jumlah</th>
                          {hasAnyPrice ? (
                            <>
                              <th className="px-3 py-2 text-right font-medium">Harga</th>
                              <th className="px-4 py-2 text-right font-medium">Subtotal</th>
                            </>
                          ) : null}
                        </tr>
                      </thead>
                      <tbody>
                        {items.map((item) => {
                          const unitPrice = prices[item.key] ?? 0;
                          const lineTotal = unitPrice * item.totalQty;
                          return (
                            <tr key={item.key} className="border-b border-border last:border-0">
                              <td className="px-4 py-2.5 font-medium">{item.name}</td>
                              <td className="px-3 py-2.5 text-muted-foreground">
                                {ITEM_TYPE_LABEL[item.itemType]}
                              </td>
                              <td className="px-3 py-2.5 text-muted-foreground">
                                {item.notes.length > 0 ? formatNotes(item.notes) : "—"}
                              </td>
                              <td className="nums px-3 py-2.5 text-right font-semibold">
                                {item.totalQty}×
                              </td>
                              {hasAnyPrice ? (
                                <>
                                  <td className="nums px-3 py-2.5 text-right text-muted-foreground">
                                    {unitPrice > 0 ? formatRupiah(unitPrice) : "—"}
                                  </td>
                                  <td className="nums px-4 py-2.5 text-right font-medium">
                                    {unitPrice > 0 ? formatRupiah(lineTotal) : "—"}
                                  </td>
                                </>
                              ) : null}
                            </tr>
                          );
                        })}
                      </tbody>
                      <tfoot>
                        <tr className="border-t border-border bg-muted/40 text-[13px]">
                          <td className="px-4 py-2.5 font-semibold">Total</td>
                          <td colSpan={2} className="nums px-3 py-2.5 text-muted-foreground">
                            {totalFoodQty} makanan · {totalDrinkQty} minuman
                          </td>
                          <td className="nums px-3 py-2.5 text-right font-semibold">
                            {totalQty} porsi
                          </td>
                          {hasAnyPrice ? (
                            <td colSpan={2} className="nums px-4 py-2.5 text-right font-semibold">
                              {formatRupiah(grandTotal)}
                            </td>
                          ) : null}
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </>
              )}

              <div className="flex items-center gap-2 border-t border-border px-4 py-2.5 text-2xs text-muted-foreground">
                <UsersRound className="h-3 w-3" /> <span className="nums">{orders.length}</span>{" "}
                orang pesan · <span className="nums">{items.length}</span> menu
              </div>
            </Card>
          </div>

          <div className="flex justify-end gap-2 print:hidden">
            <Button variant="outline" onClick={handleCopy}>
              <Copy className="h-4 w-4" /> Copy order as text
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
