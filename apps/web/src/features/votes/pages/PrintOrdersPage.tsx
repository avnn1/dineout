import { useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { ArrowLeft, Check, ClipboardList, Copy, Download, UsersRound } from "lucide-react";
import { toPng } from "html-to-image";
import { ITEM_TYPE_LABEL, normalizeItemName, type ItemType, type OrderRow } from "@dineout/shared";
import { useVote, useVoteOrders } from "../queries";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { EmptyState, LoadingBlock } from "../../../components/ui/feedback";
import { FormError } from "../../../components/ui/form";
import { toast } from "../../../lib/store";
import { copyText, formatDate } from "../../../lib/utils";

interface AggregatedOrderMenu {
  key: string;
  itemType: ItemType;
  name: string;
  totalQty: number;
  notes: Array<{ note: string; qty: number }>;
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
      const key = `${item.itemType}|${normalizeItemName(item.name)}`;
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
  return notes.map((entry) => (notes.length > 1 || entry.qty > 1 ? `${entry.note} (${entry.qty}×)` : entry.note)).join(", ");
}

function ordersToText(
  storeName: string,
  updatedAt: string,
  items: AggregatedOrderMenu[],
  peopleCount: number,
  totalQty: number,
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
      lines.push(`- ${item.totalQty}× ${item.name}${noteText}`);
    }
    lines.push("");
  }

  lines.push(`Total: ${totalQty} porsi (${peopleCount} orang)`);
  return lines.join("\n");
}

export function PrintOrdersPage() {
  const { voteId } = useParams<{ voteId: string }>();
  const location = useLocation();
  const fromSummary = Boolean((location.state as { fromSummary?: boolean } | null)?.fromSummary);

  const voteQuery = useVote(voteId);
  const canView = voteQuery.data?.role === "admin" || voteQuery.data?.role === "mod";
  const ordersQuery = useVoteOrders(voteId, canView);

  const captureRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const orders = ordersQuery.data?.orders ?? [];
  const items = useMemo(() => buildOrderRecap(orders), [orders]);

  const totalFoodQty = useMemo(
    () => items.filter((i) => i.itemType === "food").reduce((sum, i) => sum + i.totalQty, 0),
    [items],
  );
  const totalDrinkQty = useMemo(
    () => items.filter((i) => i.itemType === "drink").reduce((sum, i) => sum + i.totalQty, 0),
    [items],
  );
  const totalQty = totalFoodQty + totalDrinkQty;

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
    return ordersToText(vote.storeName, latestOrderTime, items, orders.length, totalQty);
  }, [vote, latestOrderTime, items, orders.length, totalQty]);

  if (!voteId) return null;
  if (voteQuery.isLoading || (canView && ordersQuery.isLoading)) {
    return <LoadingBlock label="Memuat pesanan" />;
  }
  if (voteQuery.isError || !vote) return <FormError>Voting tidak ditemukan.</FormError>;

  const backTo = fromSummary ? `/votes/${vote.id}/summary` : `/votes/${vote.id}`;
  const backLabel = fromSummary ? "Kembali ke rekap" : "Kembali ke voting";

  if (!canView) {
    return (
      <div className="space-y-4">
        <Link
          to={`/votes/${vote.id}`}
          className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali
        </Link>
        <FormError>Hanya admin dan mod yang bisa cetak pesanan.</FormError>
      </div>
    );
  }

  if (ordersQuery.isError) return <FormError>Gagal memuat daftar pesanan.</FormError>;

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
      link.download = `pesanan-${vote.storeName.toLowerCase().replace(/\s+/g, "-")}.png`;
      link.href = dataUrl;
      link.click();
    } catch {
      toast("Gagal membuat gambar", { variant: "error" });
    } finally {
      setDownloading(false);
    }
  };

  return (
    <div className="space-y-5">
      <Link
        to={backTo}
        className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> {backLabel}
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <ClipboardList className="h-5 w-5 text-primary" /> Daftar pesanan
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {vote.storeName} · {formatDate(latestOrderTime)}
          </p>
        </div>
        {items.length > 0 ? (
          <div className="flex gap-2">
            <Button variant="outline" size="sm" onClick={handleCopy}>
              {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
              {copied ? "Copied" : "Copy text"}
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
          <div ref={captureRef} className="space-y-4 bg-white p-1">
            <Card className="overflow-hidden">
              <div className="flex items-center justify-between border-b border-border px-4 py-3">
                <div>
                  <p className="text-2xs uppercase tracking-[0.14em] text-primary">DineOut</p>
                  <p className="text-base font-semibold tracking-tight">{vote.storeName}</p>
                </div>
                <div className="text-right">
                  <p className="text-2xs text-muted-foreground">Total pesanan</p>
                  <p className="nums text-lg font-semibold">{totalQty} porsi</p>
                </div>
              </div>

              <div className="divide-y divide-border sm:hidden">
                {items.map((item) => (
                  <div key={item.key} className="flex items-start justify-between gap-3 px-4 py-3">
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
                    </div>
                    <p className="nums shrink-0 text-[13px] font-semibold">{item.totalQty}×</p>
                  </div>
                ))}
                <div className="flex items-center justify-between bg-muted/40 px-4 py-2.5 text-[13px]">
                  <span className="font-semibold">Total</span>
                  <span className="nums font-semibold">
                    {totalFoodQty} makan · {totalDrinkQty} minum · {totalQty} porsi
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
                      <th className="px-4 py-2 text-right font-medium">Jumlah</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item) => (
                      <tr key={item.key} className="border-b border-border last:border-0">
                        <td className="px-4 py-2.5 font-medium">{item.name}</td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {ITEM_TYPE_LABEL[item.itemType]}
                        </td>
                        <td className="px-3 py-2.5 text-muted-foreground">
                          {item.notes.length > 0 ? formatNotes(item.notes) : "—"}
                        </td>
                        <td className="nums px-4 py-2.5 text-right font-semibold">
                          {item.totalQty}×
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr className="border-t border-border bg-muted/40 text-[13px]">
                      <td className="px-4 py-2.5 font-semibold">Total</td>
                      <td colSpan={2} className="nums px-3 py-2.5 text-muted-foreground">
                        {totalFoodQty} makanan · {totalDrinkQty} minuman
                      </td>
                      <td className="nums px-4 py-2.5 text-right font-semibold">
                        {totalQty} porsi
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              <div className="flex items-center gap-2 border-t border-border px-4 py-2.5 text-2xs text-muted-foreground">
                <UsersRound className="h-3 w-3" /> <span className="nums">{orders.length}</span>{" "}
                orang pesan · <span className="nums">{items.length}</span> menu
              </div>
            </Card>
          </div>

          <Card>
            <CardHeader>
              <CardTitle>Ringkasan per orang</CardTitle>
            </CardHeader>
            <CardBody className="flex flex-wrap gap-1.5">
              {orders.map((order) => (
                <Badge key={order.id} variant="outline" className="normal-case tracking-normal">
                  {order.displayName} ·{" "}
                  {order.items.map((item) => `${item.qty}× ${item.name}`).join(", ")}
                </Badge>
              ))}
            </CardBody>
          </Card>

          <div className="flex justify-end">
            <Button variant="outline" onClick={handleCopy}>
              <Copy className="h-4 w-4" /> Copy order as text
            </Button>
          </div>
        </>
      )}
    </div>
  );
}
