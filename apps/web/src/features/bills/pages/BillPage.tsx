import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Check, Copy, Download, FileSpreadsheet, Receipt, UsersRound } from "lucide-react";
import { toPng } from "html-to-image";
import {
  DEFAULT_DRINK_SUBSIDY,
  DEFAULT_OTHER_FEE_LABEL,
  ITEM_TYPE_LABEL,
  LIMITS,
  buildXlsx,
  normalizeItemName,
  type BillResponse,
  type ExcelColumn,
  type ExcelRow,
  type ItemType,
  type ServiceChargeType,
} from "@dineout/shared";
import { useSummary } from "../../summaries/queries";
import { useVoteOrders } from "../../votes/queries";
import { useBill, useCreateBill, useSetBillUserPayment } from "../queries";
import { BackButton } from "../../../components/ui/back-button";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { Field, FormError, Input } from "../../../components/ui/form";
import { EmptyState, LoadingBlock } from "../../../components/ui/feedback";
import { errorMessage } from "../../../lib/api";
import { toast } from "../../../lib/store";
import { cn, copyText, formatDate, formatRupiah } from "../../../lib/utils";

export function BillPage() {
  const { summaryId, billId } = useParams<{ summaryId?: string; billId?: string }>();
  if (billId) return <BillDetail billId={billId} />;
  if (summaryId) return <BillBuilder summaryId={summaryId} />;
  return null;
}

interface PriceRow {
  key: string;
  itemType: ItemType;
  name: string;
  qty: number;
  price: number;
  extra?: boolean;
}

function BillBuilder({ summaryId }: { summaryId: string }) {
  const navigate = useNavigate();
  const summaryQuery = useSummary(summaryId);
  const voteId = summaryQuery.data?.voteId;
  const ordersQuery = useVoteOrders(voteId);
  const createBill = useCreateBill(summaryId);

  const [prices, setPrices] = useState<PriceRow[]>([]);
  const [subsidies, setSubsidies] = useState<Record<string, string>>({});
  const [taxType, setTaxType] = useState<ServiceChargeType>("percent");
  const [taxValue, setTaxValue] = useState("");
  const [serviceChargeLabel, setServiceChargeLabel] = useState(DEFAULT_OTHER_FEE_LABEL);
  const [serviceChargeType, setServiceChargeType] = useState<ServiceChargeType>("percent");
  const [serviceChargeValue, setServiceChargeValue] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [initialized, setInitialized] = useState(false);

  const summary = summaryQuery.data?.summary;

  useEffect(() => {
    if (!summary || initialized) return;
    const base: PriceRow[] = summary.items.map((item) => ({
      key: item.id,
      itemType: item.itemType,
      name: item.name,
      qty: item.totalQty,
      price: 0,
    }));

    const covered = (itemType: ItemType, name: string) => {
      const target = normalizeItemName(name);
      return base.some((row) => {
        if (row.itemType !== itemType) return false;
        const current = normalizeItemName(row.name);
        return current === target || current.includes(target) || target.includes(current);
      });
    };

    const extras = new Map<string, PriceRow>();
    for (const order of ordersQuery.data?.orders ?? []) {
      for (const item of order.items) {
        if (covered(item.itemType, item.name)) continue;
        const key = `${item.itemType}|${normalizeItemName(item.name)}`;
        const existing = extras.get(key);
        if (existing) {
          existing.qty += item.qty;
        } else {
          extras.set(key, {
            key,
            itemType: item.itemType,
            name: item.name,
            qty: item.qty,
            price: 0,
            extra: true,
          });
        }
      }
    }
    setPrices([...base, ...extras.values()]);
    setInitialized(true);
  }, [summary, ordersQuery.data, initialized]);

  useEffect(() => {
    if (!ordersQuery.data) return;
    setSubsidies((prev) => {
      const next = { ...prev };
      for (const order of ordersQuery.data.orders) {
        if (next[order.userId] === undefined) next[order.userId] = String(DEFAULT_DRINK_SUBSIDY);
      }
      return next;
    });
  }, [ordersQuery.data]);

  const updatePrice = (key: string, price: number) => {
    setPrices((prev) => prev.map((row) => (row.key === key ? { ...row, price } : row)));
  };

  const updateSubsidy = (userId: string, value: string) => {
    setSubsidies((prev) => ({
      ...prev,
      [userId]: value,
    }));
  };

  const submit = () => {
    setError(null);
    if (prices.some((row) => row.price < 0 || !Number.isFinite(row.price))) {
      setError("Harga tidak valid");
      return;
    }
    const parsedTax = taxValue.trim() === "" ? 0 : Number(taxValue);
    if (!Number.isFinite(parsedTax) || parsedTax < 0) {
      setError("Pajak tidak valid");
      return;
    }
    if (taxType === "percent" && parsedTax > LIMITS.taxPercent) {
      setError("Persentase pajak harus antara 0% sampai 100%");
      return;
    }
    if (taxType === "fixed" && parsedTax > LIMITS.taxFixed) {
      setError("Nominal pajak terlalu besar");
      return;
    }
    const parsedService = serviceChargeValue.trim() === "" ? 0 : Number(serviceChargeValue);
    if (!Number.isFinite(parsedService) || parsedService < 0) {
      setError("Biaya lain-lain tidak valid");
      return;
    }
    if (serviceChargeType === "percent" && parsedService > LIMITS.serviceChargePercent) {
      setError("Biaya lain-lain persen harus antara 0% sampai 100%");
      return;
    }
    if (serviceChargeType === "fixed" && parsedService > LIMITS.serviceChargeFixed) {
      setError("Nominal biaya lain-lain terlalu besar");
      return;
    }
    const payload = {
      prices: prices.map((row) => ({
        itemType: row.itemType,
        name: row.name,
        price: Math.trunc(row.price),
      })),
      subsidies: (ordersQuery.data?.orders ?? []).map((order) => ({
        userId: order.userId,
        subsidy: Math.max(0, Math.trunc(Number(subsidies[order.userId] ?? 0) || 0)),
      })),
      taxPercent: taxType === "percent" ? parsedTax : 0,
      taxType,
      taxValue: taxType === "fixed" ? Math.round(parsedTax) : parsedTax,
      serviceChargeLabel: serviceChargeLabel.trim() || DEFAULT_OTHER_FEE_LABEL,
      serviceChargeType,
      serviceChargeValue: serviceChargeType === "fixed" ? Math.round(parsedService) : parsedService,
    };

    createBill.mutate(payload, {
      onSuccess: (data) => {
        toast("Tagihan dibuat", { variant: "success" });
        navigate(`/bills/${data.bill.id}`, { replace: true });
      },
      onError: (err) => setError(errorMessage(err)),
    });
  };

  if (summaryQuery.isLoading) return <LoadingBlock label="Memuat rekap" />;
  if (summaryQuery.isError || !summary) return <FormError>Rekap tidak ditemukan.</FormError>;

  return (
    <div className="space-y-5">
      <BackButton fallback={`/votes/${summary.voteId}/summary`} />

      <div>
        <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
          <Receipt className="h-5 w-5 text-primary" /> Buat tagihan
        </h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Isi harga per menu, lalu subsidi minuman per orang (default Rp10,000, sisa hangus).
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Harga menu</CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            <span className="nums">{prices.length}</span> item dari rekap.
          </p>
        </CardHeader>
        <CardBody className="space-y-3">
          {(["food", "drink"] as ItemType[]).map((type) => {
            const rows = prices.filter((row) => row.itemType === type);
            if (rows.length === 0) return null;
            const totalQty = rows.reduce((sum, row) => sum + row.qty, 0);
            return (
              <div key={type} className="rounded-md border border-border">
                <div className="flex items-center justify-between border-b border-border px-3 py-2 text-[13px] font-semibold">
                  <span>{ITEM_TYPE_LABEL[type]}</span>
                  <span className="nums text-2xs font-medium text-muted-foreground">
                    Total {totalQty} porsi
                  </span>
                </div>
                <div className="divide-y divide-border">
                  {rows.map((row) => (
                    <div key={row.key} className="flex items-center gap-2 px-3 py-2">
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-[13px]">
                          <span className="nums inline-flex shrink-0 items-center rounded bg-muted px-1.5 py-0.5 text-2xs font-semibold text-foreground">
                            {row.qty}×
                          </span>
                          <span className="truncate">{row.name}</span>
                        </p>
                        {row.extra ? (
                          <p className="mt-0.5 text-2xs text-amber-700">Ditambahkan dari pesanan</p>
                        ) : null}
                      </div>
                      <div className="relative w-36 shrink-0">
                        <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-2xs text-muted-foreground">
                          Rp
                        </span>
                        <Input
                          type="number"
                          min={0}
                          step={500}
                          inputMode="numeric"
                          className="nums h-9 pl-7 text-right"
                          value={row.price || ""}
                          placeholder="0"
                          onChange={(event) =>
                            updatePrice(row.key, Math.max(0, Math.trunc(Number(event.target.value) || 0)))
                          }
                        />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
          {prices.length === 0 ? (
            <p className="text-[13px] text-muted-foreground">Rekap masih kosong.</p>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Subsidi minuman per anggota</CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Subsidi hanya memotong minuman dan sisa hangus. Ubah ke 0 jika tidak ada subsidi.
          </p>
        </CardHeader>
        <CardBody>
          {ordersQuery.isLoading ? (
            <LoadingBlock label="Memuat anggota" />
          ) : !ordersQuery.data?.orders.length ? (
            <EmptyState title="Belum ada pesanan" description="Tagihan butuh pesanan anggota." />
          ) : (
            <div className="divide-y divide-border rounded-md border border-border">
              {ordersQuery.data.orders.map((order) => (
                <div key={order.id} className="grid gap-2 px-3 py-2.5 sm:grid-cols-[1fr_160px] sm:items-center">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{order.displayName}</p>
                    <p className="text-2xs text-muted-foreground">
                      {order.items.length} item
                    </p>
                  </div>
                  <Field label="Subsidi minum">
                    <Input
                      type="number"
                      min={0}
                      step={1000}
                      inputMode="numeric"
                      className="nums h-9 text-right"
                      placeholder="0"
                      value={subsidies[order.userId] ?? ""}
                      onChange={(event) => updateSubsidy(order.userId, event.target.value)}
                    />
                  </Field>
                </div>
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Pajak &amp; biaya lain-lain</CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Opsional. Pajak dan biaya lain-lain bisa dalam persen (%) atau Rupiah (Rp), dan nama biaya lain-lain bisa diubah.
          </p>
        </CardHeader>
        <CardBody className="grid gap-5 sm:grid-cols-2">
          <Field
            label="Pajak"
            hint={
              taxType === "percent"
                ? "Dihitung dalam persen dari subtotal pesanan"
                : "Total pajak di struk, dibagi proporsional"
            }
          >
            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
                {(
                  [
                    { value: "percent", label: "% Persen" },
                    { value: "fixed", label: "Rp Nominal" },
                  ] as const
                ).map((mode) => (
                  <button
                    key={mode.value}
                    type="button"
                    onClick={() => {
                      setTaxType(mode.value);
                      setTaxValue("");
                    }}
                    className={cn(
                      "rounded px-2.5 py-1 text-2xs font-medium transition-colors",
                      taxType === mode.value
                        ? "bg-card text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground",
                    )}
                  >
                    {mode.label}
                  </button>
                ))}
              </div>
              <div className="relative w-36">
                {taxType === "fixed" ? (
                  <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-2xs text-muted-foreground">
                    Rp
                  </span>
                ) : null}
                <Input
                  type="number"
                  min={0}
                  max={taxType === "percent" ? LIMITS.taxPercent : LIMITS.taxFixed}
                  step={taxType === "percent" ? "any" : 500}
                  inputMode={taxType === "percent" ? "decimal" : "numeric"}
                  className={cn(
                    "nums h-9 text-right",
                    taxType === "fixed" ? "pl-7" : "pr-8",
                  )}
                  placeholder="0"
                  value={taxValue}
                  onChange={(event) => setTaxValue(event.target.value)}
                />
                {taxType === "percent" ? (
                  <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-2xs text-muted-foreground">
                    %
                  </span>
                ) : null}
              </div>
            </div>
          </Field>

          <Field
            label="Nama biaya lain-lain"
            hint={
              serviceChargeType === "percent"
                ? "Dihitung dalam persen dari subtotal pesanan"
                : "Total biaya di struk, dibagi proporsional"
            }
          >
            <div className="space-y-2">
              <Input
                type="text"
                maxLength={LIMITS.serviceChargeLabel}
                className="h-9"
                placeholder={DEFAULT_OTHER_FEE_LABEL}
                value={serviceChargeLabel}
                onChange={(event) => setServiceChargeLabel(event.target.value)}
              />
              <div className="flex flex-wrap items-center gap-2">
                <div className="inline-flex rounded-md border border-border bg-muted/40 p-0.5">
                  {(
                    [
                      { value: "percent", label: "% Persen" },
                      { value: "fixed", label: "Rp Nominal" },
                    ] as const
                  ).map((mode) => (
                    <button
                      key={mode.value}
                      type="button"
                      onClick={() => {
                        setServiceChargeType(mode.value);
                        setServiceChargeValue("");
                      }}
                      className={cn(
                        "rounded px-2.5 py-1 text-2xs font-medium transition-colors",
                        serviceChargeType === mode.value
                          ? "bg-card text-foreground shadow-xs"
                          : "text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {mode.label}
                    </button>
                  ))}
                </div>
                <div className="relative w-36">
                  {serviceChargeType === "fixed" ? (
                    <span className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-2xs text-muted-foreground">
                      Rp
                    </span>
                  ) : null}
                  <Input
                    type="number"
                    min={0}
                    max={
                      serviceChargeType === "percent"
                        ? LIMITS.serviceChargePercent
                        : LIMITS.serviceChargeFixed
                    }
                    step={serviceChargeType === "percent" ? "any" : 500}
                    inputMode={serviceChargeType === "percent" ? "decimal" : "numeric"}
                    className={cn(
                      "nums h-9 text-right",
                      serviceChargeType === "fixed" ? "pl-7" : "pr-8",
                    )}
                    placeholder="0"
                    value={serviceChargeValue}
                    onChange={(event) => setServiceChargeValue(event.target.value)}
                  />
                  {serviceChargeType === "percent" ? (
                    <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 text-2xs text-muted-foreground">
                      %
                    </span>
                  ) : null}
                </div>
              </div>
            </div>
          </Field>
        </CardBody>
      </Card>

      <FormError>{error}</FormError>

      <div className="flex justify-end gap-2">
        <Link to={`/votes/${summary.voteId}/summary`}>
          <Button variant="outline">Cancel</Button>
        </Link>
        <Button onClick={submit} loading={createBill.isPending} disabled={prices.length === 0}>
          Calculate bill
        </Button>
      </div>
    </div>
  );
}

function BillDetail({ billId }: { billId: string }) {
  const query = useBill(billId);
  const paymentMutation = useSetBillUserPayment(billId);
  const captureRef = useRef<HTMLDivElement>(null);
  const [copied, setCopied] = useState(false);
  const [downloading, setDownloading] = useState(false);

  const bill = query.data?.bill;

  const text = useMemo(() => (bill ? billToText(bill) : ""), [bill]);

  if (query.isLoading) return <LoadingBlock label="Memuat tagihan" />;
  if (query.isError || !bill) return <FormError>Tagihan tidak ditemukan.</FormError>;

  const paidUsers = bill.users.filter((u) => u.isPaid);

  const togglePaid = (userId: string, current: boolean) => {
    paymentMutation.mutate(
      { userId, isPaid: !current },
      {
        onSuccess: (res) => {
          toast(res.user.isPaid ? "Ditandai sudah bayar" : "Status bayar dibatalkan", {
            variant: "success",
          });
        },
        onError: (err) => toast(errorMessage(err), { variant: "error" }),
      },
    );
  };

  const hasTax = (bill.taxValue ?? bill.taxPercent) > 0;
  const effectiveTaxValue = bill.taxValue ?? bill.taxPercent;
  const taxLabel = bill.taxType === "fixed" ? "Pajak" : `Pajak (${effectiveTaxValue}%)`;
  const hasService = bill.serviceChargeValue > 0;
  const otherFeeName = bill.serviceChargeLabel?.trim() || DEFAULT_OTHER_FEE_LABEL;
  const serviceLabel =
    bill.serviceChargeType === "percent"
      ? `${otherFeeName} (${bill.serviceChargeValue}%)`
      : otherFeeName;

  const handleExportExcel = () => {
    if (paidUsers.length === 0) {
      toast("Tandai minimal 1 anggota sudah bayar dulu", { variant: "error" });
      return;
    }

    const columns: ExcelColumn[] = [
      { header: "No", width: 6 },
      { header: "Nama", width: 24 },
      { header: "Username", width: 18 },
      { header: "Makan", width: 14, numeric: true },
      { header: "Minum", width: 14, numeric: true },
      { header: "Subsidi Minum", width: 16, numeric: true },
      ...(hasTax ? [{ header: taxLabel, width: 15, numeric: true }] : []),
      ...(hasService ? [{ header: serviceLabel, width: 16, numeric: true }] : []),
      { header: "Total Bayar", width: 16, numeric: true },
      { header: "Status", width: 14 },
      { header: "Waktu Bayar", width: 20 },
    ];

    const rows: ExcelRow[] = paidUsers.map((user, index) => ({
      values: [
        index + 1,
        user.displayName,
        user.username ? `@${user.username}` : "-",
        user.foodTotal,
        user.drinkTotal,
        user.subsidy,
        ...(hasTax ? [user.taxAmount] : []),
        ...(hasService ? [user.serviceChargeAmount] : []),
        user.payable,
        "Sudah bayar",
        user.paidAt ? formatDate(user.paidAt) : "-",
      ],
    }));

    rows.push({
      bold: true,
      values: [
        "",
        "TOTAL SUDAH BAYAR",
        `${paidUsers.length} orang`,
        paidUsers.reduce((s, u) => s + u.foodTotal, 0),
        paidUsers.reduce((s, u) => s + u.drinkTotal, 0),
        paidUsers.reduce((s, u) => s + u.subsidy, 0),
        ...(hasTax ? [paidUsers.reduce((s, u) => s + u.taxAmount, 0)] : []),
        ...(hasService
          ? [paidUsers.reduce((s, u) => s + u.serviceChargeAmount, 0)]
          : []),
        paidUsers.reduce((s, u) => s + u.payable, 0),
        "",
        "",
      ],
    });

    const bytes = buildXlsx("Sudah Bayar", columns, rows);
    const blob = new Blob([bytes.slice()], {
      type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `sudah-bayar-${bill.storeName.toLowerCase().replace(/\s+/g, "-")}.xlsx`;
    link.click();
    URL.revokeObjectURL(url);
    toast(`Export ${paidUsers.length} data sudah bayar`, { variant: "success" });
  };

  const handleCopy = async () => {
    await copyText(text);
    setCopied(true);
    toast("Tagihan disalin", { variant: "success" });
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
      link.download = `tagihan-${bill.storeName.toLowerCase().replace(/\s+/g, "-")}.png`;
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
      <BackButton fallback={`/votes/${bill.voteId}/summary`} />

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="flex items-center gap-2 text-xl font-semibold tracking-tight">
            <Receipt className="h-5 w-5 text-primary" /> Tagihan
          </h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {bill.storeName} · {formatDate(bill.createdAt)}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" size="sm" onClick={handleCopy}>
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? "Copied" : "Copy text"}
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={handleExportExcel}
            title="Export list yang sudah bayar ke Excel"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> Export Excel
          </Button>
          <Button size="sm" onClick={handleDownload} loading={downloading}>
            <Download className="h-3.5 w-3.5" /> Download image
          </Button>
        </div>
      </div>

      {bill.warnings.length > 0 ? (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[13px] text-amber-800">
          <p className="font-medium">Catatan hitungan</p>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {bill.warnings.map((warning, index) => (
              <li key={index}>{warning.message}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <div ref={captureRef} className="space-y-4 bg-white p-1">
        <Card className="overflow-hidden">
          <div className="flex items-center justify-between border-b border-border px-4 py-3">
            <div>
              <p className="text-2xs uppercase tracking-[0.14em] text-primary">DineOut</p>
              <p className="text-base font-semibold tracking-tight">{bill.storeName}</p>
            </div>
            <div className="text-right">
              <p className="text-2xs text-muted-foreground">Total tagihan</p>
              <p className="nums text-lg font-semibold">{formatRupiah(bill.totals.payable)}</p>
              {hasTax || hasService ? (
                <p className="nums text-2xs text-muted-foreground">
                  Termasuk{" "}
                  {[
                    hasTax ? `${taxLabel.toLowerCase()} (${formatRupiah(bill.totals.tax)})` : null,
                    hasService
                      ? `${serviceLabel.toLowerCase()} (${formatRupiah(bill.totals.serviceCharge)})`
                      : null,
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </p>
              ) : null}
            </div>
          </div>

          <div className="divide-y divide-border sm:hidden">
            {bill.users.map((user) => (
              <div key={user.userId} className="px-4 py-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-[13px] font-medium">{user.displayName}</p>
                    {user.username ? (
                      <p className="text-2xs text-muted-foreground">@{user.username}</p>
                    ) : null}
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <button
                      type="button"
                      disabled={paymentMutation.isPending}
                      onClick={() => togglePaid(user.userId, user.isPaid)}
                      className={cn(
                        "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs font-medium transition-colors",
                        user.isPaid
                          ? "border-success/40 bg-success/10 text-success"
                          : "border-border bg-muted/40 text-muted-foreground hover:text-foreground",
                      )}
                    >
                      {user.isPaid ? <Check className="h-3 w-3" /> : null}
                      {user.isPaid ? "Sudah bayar" : "Belum"}
                    </button>
                    <p className="nums text-[13px] font-semibold">{formatRupiah(user.payable)}</p>
                  </div>
                </div>
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {(
                    [
                      { label: "Makanan", total: user.foodTotal },
                      { label: "Minuman", total: user.drinkTotal },
                    ] as const
                  ).map((group) => (
                    <div key={group.label} className="rounded border border-border bg-muted/20 px-2 py-1.5">
                      <p className="text-2xs uppercase tracking-wide text-muted-foreground">{group.label}</p>
                      <p className="nums mt-0.5 text-[13px]">{formatRupiah(group.total)}</p>
                    </div>
                  ))}
                </div>
                {user.subsidy > 0 ? (
                  <div className="mt-1.5 flex items-center justify-between rounded border border-border bg-muted/20 px-2 py-1 text-2xs">
                    <span className="uppercase tracking-wide text-muted-foreground">Subsidi minum</span>
                    <span className="nums text-success">−{formatRupiah(user.subsidy)}</span>
                  </div>
                ) : null}
                {hasTax ? (
                  <div className="mt-1.5 flex items-center justify-between rounded border border-border bg-muted/20 px-2 py-1 text-2xs">
                    <span className="uppercase tracking-wide text-muted-foreground">
                      {taxLabel}
                    </span>
                    <span className="nums text-foreground">+{formatRupiah(user.taxAmount)}</span>
                  </div>
                ) : null}
                {hasService ? (
                  <div className="mt-1.5 flex items-center justify-between rounded border border-border bg-muted/20 px-2 py-1 text-2xs">
                    <span className="uppercase tracking-wide text-muted-foreground">
                      {serviceLabel}
                    </span>
                    <span className="nums text-foreground">
                      +{formatRupiah(user.serviceChargeAmount)}
                    </span>
                  </div>
                ) : null}
              </div>
            ))}
            <div className="flex items-center justify-between bg-muted/40 px-4 py-2.5 text-[13px]">
              <span className="font-semibold">Total</span>
              <span className="nums font-semibold">{formatRupiah(bill.totals.payable)}</span>
            </div>
          </div>

          <div className="hidden overflow-x-auto sm:block">
            <table className="w-full text-left text-[13px]">
              <thead>
                <tr className="border-b border-border bg-muted/50 text-2xs uppercase tracking-wide text-muted-foreground">
                  <th className="px-4 py-2 font-medium">Anggota</th>
                  <th className="px-3 py-2 text-right font-medium">Makan</th>
                  <th className="px-3 py-2 text-right font-medium">Minum</th>
                  <th className="px-3 py-2 text-right font-medium">Subsidi minum</th>
                  {hasTax ? (
                    <th className="px-3 py-2 text-right font-medium">{taxLabel}</th>
                  ) : null}
                  {hasService ? (
                    <th className="px-3 py-2 text-right font-medium">{serviceLabel}</th>
                  ) : null}
                  <th className="px-4 py-2 text-right font-medium">Total</th>
                  <th className="px-4 py-2 text-right font-medium">Status</th>
                </tr>
              </thead>
              <tbody>
                {bill.users.map((user) => (
                  <tr key={user.userId} className="border-b border-border last:border-0">
                    <td className="px-4 py-2.5">
                      <p className="font-medium">{user.displayName}</p>
                      {user.username ? (
                        <p className="text-2xs text-muted-foreground">@{user.username}</p>
                      ) : null}
                    </td>
                    <td className="nums px-3 py-2.5 text-right">{formatRupiah(user.foodTotal)}</td>
                    <td className="nums px-3 py-2.5 text-right">{formatRupiah(user.drinkTotal)}</td>
                    <td
                      className={cn(
                        "nums px-3 py-2.5 text-right",
                        user.subsidy > 0 ? "text-success" : "text-muted-foreground",
                      )}
                    >
                      {user.subsidy > 0 ? `−${formatRupiah(user.subsidy)}` : "—"}
                    </td>
                    {hasTax ? (
                      <td className="nums px-3 py-2.5 text-right text-muted-foreground">
                        +{formatRupiah(user.taxAmount)}
                      </td>
                    ) : null}
                    {hasService ? (
                      <td className="nums px-3 py-2.5 text-right text-muted-foreground">
                        +{formatRupiah(user.serviceChargeAmount)}
                      </td>
                    ) : null}
                    <td className="nums px-4 py-2.5 text-right font-semibold">
                      {formatRupiah(user.payable)}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      <button
                        type="button"
                        disabled={paymentMutation.isPending}
                        onClick={() => togglePaid(user.userId, user.isPaid)}
                        title={
                          user.isPaid && user.paidAt
                            ? `Dibayar ${formatDate(user.paidAt)}`
                            : "Tandai sudah bayar"
                        }
                        className={cn(
                          "inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-2xs font-medium transition-colors",
                          user.isPaid
                            ? "border-success/40 bg-success/10 text-success"
                            : "border-border bg-card text-muted-foreground hover:border-foreground/30 hover:text-foreground",
                        )}
                      >
                        {user.isPaid ? <Check className="h-3 w-3" /> : null}
                        {user.isPaid ? "Sudah bayar" : "Belum"}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="border-t border-border bg-muted/40 text-[13px]">
                  <td className="px-4 py-2.5 font-semibold">Total</td>
                  <td className="nums px-3 py-2.5 text-right">{formatRupiah(bill.totals.food)}</td>
                  <td className="nums px-3 py-2.5 text-right">{formatRupiah(bill.totals.drink)}</td>
                  <td className="nums px-3 py-2.5 text-right text-success">
                    −{formatRupiah(bill.totals.subsidy)}
                  </td>
                  {hasTax ? (
                    <td className="nums px-3 py-2.5 text-right text-muted-foreground">
                      +{formatRupiah(bill.totals.tax)}
                    </td>
                  ) : null}
                  {hasService ? (
                    <td className="nums px-3 py-2.5 text-right text-muted-foreground">
                      +{formatRupiah(bill.totals.serviceCharge)}
                    </td>
                  ) : null}
                  <td className="nums px-4 py-2.5 text-right font-semibold">
                    {formatRupiah(bill.totals.payable)}
                  </td>
                  <td className="nums px-4 py-2.5 text-right text-2xs text-muted-foreground">
                    {paidUsers.length}/{bill.users.length} lunas
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>
          <div className="flex flex-wrap items-center gap-2 border-t border-border px-4 py-2.5 text-2xs text-muted-foreground">
            <UsersRound className="h-3 w-3" /> <span className="nums">{bill.users.length}</span> anggota ·{" "}
            <span className="nums">{paidUsers.length}</span> sudah bayar ·{" "}
            <span>subsidi hanya untuk minuman</span>
          </div>
        </Card>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Daftar harga</CardTitle>
        </CardHeader>
        <CardBody className="flex flex-wrap gap-1.5">
          {bill.prices.map((price) => (
            <Badge key={price.id} variant="outline" className="normal-case tracking-normal">
              {price.name} · {formatRupiah(price.price)}
            </Badge>
          ))}
        </CardBody>
      </Card>

      <div className="flex justify-end">
        <Button variant="outline" onClick={handleCopy}>
          <Copy className="h-4 w-4" /> Copy bill as text
        </Button>
      </div>
    </div>
  );
}

function billToText(bill: BillResponse): string {
  const lines: string[] = [];
  lines.push(`Tagihan — ${bill.storeName}`);
  lines.push(new Date(bill.createdAt).toLocaleString("id-ID", { timeZone: "Asia/Jakarta" }));
  lines.push("");
  const effectiveTaxValue = bill.taxValue ?? bill.taxPercent;
  const hasTax = effectiveTaxValue > 0;
  const taxLabel = bill.taxType === "fixed" ? "Pajak" : `Pajak (${effectiveTaxValue}%)`;
  const otherFeeName = bill.serviceChargeLabel?.trim() || DEFAULT_OTHER_FEE_LABEL;
  const serviceLabel =
    bill.serviceChargeType === "percent"
      ? `${otherFeeName} (${bill.serviceChargeValue}%)`
      : otherFeeName;
  for (const user of bill.users) {
    lines.push(
      user.displayName +
        (user.username ? ` (@${user.username})` : "") +
        (user.isPaid ? " [Sudah bayar]" : ""),
    );
    lines.push(`  Makan   : ${formatRupiah(user.foodTotal)}`);
    lines.push(`  Minum   : ${formatRupiah(user.drinkTotal)}`);
    if (user.subsidy > 0) lines.push(`  Subsidi minum : -${formatRupiah(user.subsidy)}`);
    if (hasTax) lines.push(`  ${taxLabel} : +${formatRupiah(user.taxAmount)}`);
    if (bill.serviceChargeValue > 0) {
      lines.push(`  ${serviceLabel} : +${formatRupiah(user.serviceChargeAmount)}`);
    }
    lines.push(`  TOTAL   : ${formatRupiah(user.payable)}`);
    lines.push("");
  }
  lines.push(`Total semua: ${formatRupiah(bill.totals.payable)}`);
  return lines.join("\n");
}
