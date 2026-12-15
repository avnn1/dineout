import { useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  ArrowRight,
  CalendarClock,
  Clock,
  ExternalLink,
  MapPin,
  Pencil,
  ReceiptText,
  Utensils,
} from "lucide-react";
import { ITEM_TYPE_LABEL } from "@dineout/shared";
import { useMyOrder, useVote } from "../queries";
import { Badge, StatusBadge } from "../../../components/ui/badge";
import { BackButton } from "../../../components/ui/back-button";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { LoadingBlock } from "../../../components/ui/feedback";
import { FormError } from "../../../components/ui/form";
import { MenuFilesViewer } from "../../../components/ui/menu-files";
import { formatDate, hostOf } from "../../../lib/utils";
import { Countdown } from "../components/Countdown";
import { ExtendOrderDialog } from "../components/ExtendOrderDialog";
import { OrderForm } from "../components/OrderForm";
import { OrdersPanel } from "../components/OrdersPanel";
import { PlaceResults } from "../components/PlaceResults";
import { MenuUploadPanel } from "../components/MenuUploadPanel";
import { RunoffPanel } from "../components/RunoffPanel";
import { useQueryClient } from "@tanstack/react-query";

export function VoteDetailPage() {
  const { voteId } = useParams<{ voteId: string }>();
  const queryClient = useQueryClient();
  const voteQuery = useVote(voteId);
  const myOrder = useMyOrder(voteId);
  const [extendOpen, setExtendOpen] = useState(false);

  if (!voteId) return null;
  if (voteQuery.isLoading) return <LoadingBlock label="Memuat voting" />;
  if (voteQuery.isError || !voteQuery.data) {
    return <FormError>Voting tidak ditemukan atau akses ditolak.</FormError>;
  }

  const { vote, role, isDisabled = false } = voteQuery.data;
  const canManage = (role === "admin" || role === "mod") && !isDisabled;
  const isAdmin = role === "admin";
  const isOpen = vote.status === "open";
  const isPending = vote.status === "pending";
  const isOrdering = vote.status === "ordering";
  const isClosed = vote.status === "closed";
  const showOrderPhase = isOrdering || isClosed;
  const showPlaceLink = vote.winnerOptionId || vote.options.length <= 1;

  return (
    <div className="space-y-5">
      <BackButton fallback={`/groups/${vote.groupId}`} />

      <div className="t-enter flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-[-0.025em]">{vote.storeName}</h1>
            <StatusBadge status={vote.status} round={vote.round} needsRunoff={vote.needsRunoff} />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-muted-foreground">
            {showPlaceLink ? (
              <a
                href={vote.mapsUrl}
                target="_blank"
                rel="noreferrer"
                className="t-link inline-flex items-center gap-1 font-medium text-primary"
              >
                <MapPin className="h-3.5 w-3.5" /> {hostOf(vote.mapsUrl)}
                <ExternalLink className="h-3 w-3" />
              </a>
            ) : null}
            <span className="inline-flex items-center gap-1">
              <CalendarClock className="h-3.5 w-3.5" /> Voting: {formatDate(vote.voteDeadline)}
            </span>
            {vote.orderDeadline ? (
              <span className="inline-flex items-center gap-1">
                <Utensils className="h-3.5 w-3.5" /> Order: {formatDate(vote.orderDeadline)}
              </span>
            ) : null}
          </div>
        </div>

        <div className="flex flex-wrap gap-2">
          {canManage && isOpen ? (
            <Link to={`/votes/${vote.id}/edit`}>
              <Button variant="outline" size="sm">
                <Pencil className="h-3.5 w-3.5" /> Edit
              </Button>
            </Link>
          ) : null}
          {canManage && showOrderPhase ? (
            <Link to={`/votes/${vote.id}/summary`}>
              <Button variant="outline" size="sm">
                <ReceiptText className="h-3.5 w-3.5" /> Recap & bills
              </Button>
            </Link>
          ) : null}
        </div>
      </div>

      {isDisabled ? (
        <div className="rounded-md border border-amber-500/30 bg-amber-500/10 px-3.5 py-2.5 text-[13px] text-amber-800">
          Akun kamu sedang dinonaktifkan sementara untuk dineout ini, jadi kamu tidak bisa ikut vote atau mengisi pesanan.
        </div>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2">
        <Card>
          <CardBody className="space-y-2 p-4">
            <div className="flex items-center justify-between gap-2">
              <p className="text-2xs uppercase tracking-wide text-muted-foreground">
                {isOpen
                  ? vote.round > 1
                    ? `Sisa waktu putaran ${vote.round}`
                    : "Sisa waktu voting"
                  : isOrdering
                    ? "Sisa waktu order"
                    : "Status"}
              </p>
              {isAdmin && showOrderPhase && vote.orderDeadline ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-7 px-2.5 text-2xs"
                  onClick={() => setExtendOpen(true)}
                >
                  <Clock className="h-3 w-3" /> Extend order time
                </Button>
              ) : null}
            </div>
            {isClosed || isPending ? (
              <p className="text-lg font-semibold">
                {isPending
                  ? vote.needsRunoff
                    ? "Suara seri"
                    : "Tunggu menu"
                  : "Voting selesai"}
              </p>
            ) : (
              <p className="nums text-lg font-semibold">
                <Countdown deadline={isOpen ? vote.voteDeadline : vote.orderDeadline!} />
              </p>
            )}
            <p className="text-2xs text-muted-foreground">
              {isOpen
                ? vote.round > 1
                  ? "Pilih tempat tersisa. Pemenang ditentukan otomatis."
                  : "Pilih tempat sebelum batas voting. Pemenang ditentukan otomatis."
                : isPending
                  ? vote.needsRunoff
                    ? "Suara masih seri. Admin akan buka putaran ulang."
                    : "Menunggu admin unggah menu tempat terpilih."
                  : isOrdering
                    ? "Pesanan masih bisa diubah sampai batas waktu order."
                    : "Pesanan dan tagihan sudah dikunci."}
            </p>
          </CardBody>
        </Card>

        <Card>
          <CardBody className="flex items-center justify-between gap-3 p-4">
            {isOpen || isPending ? (
              <>
                <div>
                  <p className="text-2xs uppercase tracking-wide text-muted-foreground">
                    Suara masuk
                  </p>
                  <p className="nums mt-1 text-lg font-semibold">{vote.totalVotes}</p>
                  <p className="text-2xs text-muted-foreground">
                    {vote.myOptionId ? "Pilihan kamu tersimpan" : "Kamu belum memilih"}
                  </p>
                </div>
                {isPending && canManage ? (
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      document
                        .getElementById(vote.needsRunoff ? "runoff" : "menu-upload")
                        ?.scrollIntoView({ behavior: "smooth" })
                    }
                  >
                    {vote.needsRunoff ? "Start runoff" : "Upload menu"}{" "}
                    <ArrowRight className="h-3.5 w-3.5" />
                  </Button>
                ) : null}
              </>
            ) : (
              <>
                <div>
                  <p className="text-2xs uppercase tracking-wide text-muted-foreground">
                    Pesanan masuk
                  </p>
                  <p className="nums mt-1 text-lg font-semibold">{vote.orderCount ?? 0}</p>
                  <p className="text-2xs text-muted-foreground">
                    {vote.hasMyOrder ? "Pesanan kamu tersimpan" : "Kamu belum pesan"}
                  </p>
                </div>
                {vote.orderCount && canManage ? (
                  <Link to={`/votes/${vote.id}/summary`}>
                    <Button size="sm" variant="secondary">
                      View recap <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                ) : null}
              </>
            )}
          </CardBody>
        </Card>
      </div>

      <PlaceResults vote={vote} disabled={isDisabled} />

      {isPending ? (
        canManage ? (
          vote.needsRunoff ? (
            <div id="runoff">
              <RunoffPanel vote={vote} />
            </div>
          ) : (
            <div id="menu-upload">
              <MenuUploadPanel vote={vote} />
            </div>
          )
        ) : (
          <div className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-6 text-center">
            <p className="text-[13px] font-medium">
              {vote.needsRunoff ? "Suara seri, tunggu voting ulang" : "Menunggu menu dari admin"}
            </p>
            <p className="mt-1 text-2xs text-muted-foreground">
              {vote.needsRunoff
                ? "Admin akan buka voting ulang khusus tempat yang seri."
                : "Form order terbuka setelah admin unggah menu."}
            </p>
          </div>
        )
      ) : null}

      {vote.menuUploaded ? (
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle>Menu</CardTitle>
            <a href={vote.mapsUrl} target="_blank" rel="noreferrer">
              <Button variant="ghost" size="sm">
                Open Maps <ExternalLink className="h-3 w-3" />
              </Button>
            </a>
          </CardHeader>
          <CardBody className="space-y-3">
            {vote.menuFiles.length > 0 ? (
              <MenuFilesViewer files={vote.menuFiles} storeName={vote.storeName} />
            ) : vote.menuImageUrl ? (
              <a
                href={vote.menuImageUrl}
                target="_blank"
                rel="noreferrer"
                className="t-media-zoom block rounded-lg border border-border bg-muted/30"
              >
                <img
                  src={vote.menuImageUrl}
                  alt={`Menu ${vote.storeName}`}
                  className="max-h-96 w-full object-contain"
                />
              </a>
            ) : null}
            {vote.menuText ? (
              <pre className="max-h-72 overflow-auto whitespace-pre-wrap rounded-md border border-border bg-muted/30 p-3 font-sans text-[13px] leading-relaxed text-foreground">
                {vote.menuText}
              </pre>
            ) : null}
          </CardBody>
        </Card>
      ) : null}

      <Card>
        <CardHeader>
          <CardTitle>Form pesanan</CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {isOpen
              ? "Form dibuka setelah voting selesai dan menu diunggah."
              : isPending
                ? vote.needsRunoff
                  ? "Voting ulang jalan dulu. Form dibuka setelah pemenang dapat dan menu diunggah."
                  : "Form dibuka setelah admin unggah menu."
                : isOrdering
                  ? "Tulis nama menu sesuai daftar, atur jumlah, dan tambah catatan kalau perlu."
                  : "Batas order sudah lewat. Pesanan dikunci."}
          </p>
        </CardHeader>
        <CardBody>
          {isOpen || isPending ? (
            <div className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-6 text-center">
              <p className="text-[13px] font-medium">
                {isOpen
                  ? "Voting masih jalan"
                  : vote.needsRunoff
                    ? "Tunggu voting ulang"
                    : "Menu belum diunggah"}
              </p>
              <p className="mt-1 text-2xs text-muted-foreground">
                {isOpen
                  ? `Form dibuka setelah ${formatDate(vote.voteDeadline)} dan menu diunggah.`
                  : vote.needsRunoff
                    ? "Form dibuka setelah voting ulang selesai dan menu diunggah."
                    : "Admin akan unggah menu setelah pemenang terpilih."}
              </p>
            </div>
          ) : (
            <div className="space-y-4">
              {isClosed ? (
                myOrder.isLoading ? (
                  <LoadingBlock label="Memuat pesanan" />
                ) : myOrder.data?.order ? (
                  <div className="rounded-md border border-border">
                    <div className="flex items-center justify-between border-b border-border px-3 py-2">
                      <span className="text-[13px] font-semibold">Pesanan kamu</span>
                      <Badge variant="outline">{formatDate(myOrder.data.order.updatedAt)}</Badge>
                    </div>
                    <div className="divide-y divide-border">
                      {(["food", "drink"] as const).map((type) => {
                        const items = myOrder.data.order?.items.filter((i) => i.itemType === type) ?? [];
                        if (items.length === 0) return null;
                        return (
                          <div key={type} className="px-3 py-2">
                            <p className="text-2xs uppercase tracking-wide text-muted-foreground">
                              {ITEM_TYPE_LABEL[type]}
                            </p>
                            <ul className="mt-1 space-y-0.5 text-[13px]">
                              {items.map((item) => (
                                <li key={item.id}>
                                  <span className="nums font-medium">{item.qty}×</span> {item.name}
                                  {item.note ? (
                                    <span className="text-muted-foreground"> — {item.note}</span>
                                  ) : null}
                                </li>
                              ))}
                            </ul>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  <div className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-6 text-center">
                    <p className="text-[13px] font-medium">Kamu belum pesan</p>
                    <p className="mt-1 text-2xs text-muted-foreground">
                      Batas waktu order sudah lewat sebelum kamu simpan pesanan.
                    </p>
                  </div>
                )
              ) : isDisabled ? (
                <div className="rounded-md border border-dashed border-border bg-muted/30 px-4 py-6 text-center">
                  <p className="text-[13px] font-medium">Tidak ikut dineout ini</p>
                  <p className="mt-1 text-2xs text-muted-foreground">
                    Akun kamu sedang dinonaktifkan sementara oleh admin untuk dineout ini.
                  </p>
                </div>
              ) : myOrder.isLoading ? (
                <LoadingBlock label="Memuat pesanan" />
              ) : (
                <OrderForm
                  voteId={vote.id}
                  myOrder={myOrder.data}
                  disabled={!isOrdering}
                  onSaved={() => {
                    queryClient.invalidateQueries({ queryKey: ["vote", vote.id] });
                    queryClient.invalidateQueries({ queryKey: ["vote", vote.id, "orders"] });
                  }}
                />
              )}
            </div>
          )}
        </CardBody>
      </Card>

      {canManage && showOrderPhase ? (
        <OrdersPanel voteId={vote.id} canRecap={isAdmin || canManage} />
      ) : null}

      {isAdmin && showOrderPhase && vote.orderDeadline ? (
        <ExtendOrderDialog
          open={extendOpen}
          onClose={() => setExtendOpen(false)}
          voteId={vote.id}
          currentDeadline={vote.orderDeadline}
        />
      ) : null}
    </div>
  );
}
