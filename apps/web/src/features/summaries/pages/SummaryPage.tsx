import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, ArrowRight, ListChecks, Printer, Receipt } from "lucide-react";
import type { OrderSummary, SummaryItemInput } from "@dineout/shared";
import { ITEM_TYPE_LABEL } from "@dineout/shared";
import { useVote } from "../../votes/queries";
import { useVoteOrders } from "../../votes/queries";
import { useSaveManualSummary, useSummaries } from "../queries";
import { useVoteBills } from "../../bills/queries";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { EmptyState, LoadingBlock } from "../../../components/ui/feedback";
import { FormError } from "../../../components/ui/form";
import { toast } from "../../../lib/store";
import { errorMessage } from "../../../lib/api";
import { formatDate } from "../../../lib/utils";
import { SummaryEditor, aggregateOrders, type AggregatedItem } from "../components/SummaryEditor";
import { OrdersPanel } from "../../votes/components/OrdersPanel";

type EditorState = AggregatedItem[] | null;

export function SummaryPage() {
  const { voteId } = useParams<{ voteId: string }>();
  const voteQuery = useVote(voteId);
  const canView = voteQuery.data?.role === "admin" || voteQuery.data?.role === "mod";
  const ordersQuery = useVoteOrders(voteId, canView);
  const summariesQuery = useSummaries(voteId, canView);
  const billsQuery = useVoteBills(voteId, canView);

  const manual = useSaveManualSummary(voteId ?? "");

  const [editor, setEditor] = useState<EditorState>(null);
  const [error, setError] = useState<string | null>(null);

  if (!voteId) return null;
  if (voteQuery.isLoading) return <LoadingBlock label="Memuat rekap" />;
  if (voteQuery.isError || !voteQuery.data) return <FormError>Voting tidak ditemukan.</FormError>;

  const { vote, role } = voteQuery.data;
  const isAdmin = role === "admin";
  const canEdit = isAdmin || role === "mod";

  if (!canEdit) {
    return (
      <div className="space-y-4">
        <Link
          to={`/votes/${vote.id}`}
          className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali
        </Link>
        <FormError>Hanya admin dan mod yang bisa buka rekap dan tagihan.</FormError>
      </div>
    );
  }

  const startManual = () => {
    setError(null);
    if (!ordersQuery.data) {
      setError("Data pesanan belum siap. Coba sebentar lagi.");
      return;
    }
    setEditor(aggregateOrders(ordersQuery.data.orders));
  };

  const handleSave = (items: SummaryItemInput[]) => {
    if (!editor) return;
    manual.mutate(items, {
      onSuccess: () => {
        toast("Rekap disimpan", { variant: "success" });
        setEditor(null);
      },
      onError: (err) => setError(errorMessage(err)),
    });
  };

  return (
    <div className="space-y-5">
      <Link
        to={`/votes/${vote.id}`}
        className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="h-3.5 w-3.5" /> Kembali
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Rekap pesanan</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {vote.storeName} ·{" "}
            <span className="nums">{ordersQuery.data?.orders.length ?? 0} pesanan</span>
            {" · "}
            {vote.status === "closed"
              ? "voting selesai"
              : vote.status === "pending"
                ? "tunggu menu"
                : "sedang jalan"}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          {(ordersQuery.data?.orders.length ?? 0) > 0 ? (
            <Link to={`/votes/${vote.id}/print`} state={{ fromSummary: true }}>
              <Button variant="outline" size="sm">
                <Printer className="h-3.5 w-3.5" /> Cetak pesanan
              </Button>
            </Link>
          ) : null}
          {isAdmin ? (
            <Link to={`/votes/${vote.id}`}>
              <Button variant="outline" size="sm">
                All orders
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {!canEdit ? <FormError>Hanya admin dan mod yang bisa buat rekap.</FormError> : null}

      {vote.status === "open" || vote.status === "pending" ? (
        <FormError>
          {vote.status === "open"
            ? "Voting masih jalan. Rekap baru bisa dibuat setelah voting selesai."
            : "Menu belum diunggah. Rekap bisa dibuat setelah form order dibuka."}
        </FormError>
      ) : null}

      {canEdit && vote.status !== "open" && vote.status !== "pending" ? (
        <Card>
          <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-3">
            <div>
              <CardTitle>Buat rekap</CardTitle>
              <p className="mt-0.5 text-[13px] text-muted-foreground">
                Gabungkan pesanan yang sama sebelum hitung tagihan.
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={startManual} disabled={Boolean(editor)}>
                <ListChecks className="h-3.5 w-3.5" /> Sort manually
              </Button>
            </div>
          </CardHeader>
          <CardBody className="space-y-3">
            <FormError>{error}</FormError>

            {editor ? (
              <SummaryEditor
                initialItems={editor}
                saving={manual.isPending}
                saveLabel="Save recap"
                onCancel={() => setEditor(null)}
                onSave={handleSave}
              />
            ) : (
              <p className="text-[13px] text-muted-foreground">
                Klik Sort manually untuk mulai gabung pesanan.
              </p>
            )}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Rekap tersimpan</CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Perubahan pesanan setelah rekap disimpan tidak mengubah tagihan lama.
          </p>
        </CardHeader>
        <CardBody>
          {summariesQuery.isLoading ? (
            <LoadingBlock label="Memuat rekap" />
          ) : !summariesQuery.data?.summaries.length ? (
            <EmptyState
              icon={<Receipt className="h-5 w-5" />}
              title="Belum ada rekap"
              description="Buat rekap setelah pesanan masuk."
            />
          ) : (
            <div className="space-y-2.5">
              {summariesQuery.data.summaries.map((summary) => (
                <SummaryCard key={summary.id} summary={summary} canBuildBill={isAdmin} />
              ))}
            </div>
          )}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Tagihan dibuat</CardTitle>
        </CardHeader>
        <CardBody>
          {billsQuery.data?.bills.length ? (
            <div className="grid gap-2">
              {billsQuery.data.bills.map((bill) => (
                <Link
                  key={bill.id}
                  to={`/bills/${bill.id}`}
                  className="t-card-link flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3.5 py-3"
                >
                  <div>
                    <p className="text-[13px] font-medium">{formatDate(bill.createdAt)}</p>
                    <p className="text-2xs text-muted-foreground">
                      <span className="nums">{bill.totalUsers}</span> anggota
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="nums font-mono text-[13px] font-medium">
                      Rp{bill.totalPayable.toLocaleString("en-US")}
                    </span>
                    <ArrowRight className="h-3.5 w-3.5 text-muted-foreground" />
                  </div>
                </Link>
              ))}
            </div>
          ) : (
            <p className="text-[13px] text-muted-foreground">Belum ada tagihan.</p>
          )}
        </CardBody>
      </Card>

      <OrdersPanel voteId={vote.id} canRecap={false} />
    </div>
  );
}

function SummaryCard({
  summary,
  canBuildBill,
}: {
  summary: OrderSummary;
  canBuildBill: boolean;
}) {
  return (
    <div className="rounded-md border border-border p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Badge variant="neutral">Manual</Badge>
          <span className="text-2xs text-muted-foreground">
            {formatDate(summary.createdAt)}
            {summary.createdByName ? ` · ${summary.createdByName}` : ""}
          </span>
        </div>
        {canBuildBill ? (
          <Link to={`/summaries/${summary.id}/bill`}>
            <Button size="sm" variant="outline">
              Create bill <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </Link>
        ) : null}
      </div>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {summary.items.map((item) => (
          <span
            key={item.id}
            className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-2xs"
            title={ITEM_TYPE_LABEL[item.itemType]}
          >
            <span className="nums font-semibold">{item.totalQty}×</span> {item.name}
          </span>
        ))}
      </div>
    </div>
  );
}
