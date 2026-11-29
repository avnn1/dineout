import { Link } from "react-router-dom";
import { ArrowUpRight, CalendarClock, MapPin, Store, Utensils } from "lucide-react";
import type { VoteSummary } from "@dineout/shared";
import { StatusBadge } from "../../../components/ui/badge";
import { formatDateShort, hostOf } from "../../../lib/utils";
import { Countdown } from "./Countdown";

export function VoteCard({ vote }: { vote: VoteSummary }) {
  const deadline =
    vote.status === "open"
      ? vote.voteDeadline
      : vote.status === "ordering"
        ? vote.orderDeadline
        : null;

  const placeLabel = vote.winnerOptionId
    ? vote.storeName
    : vote.options.length > 0
      ? vote.options.map((option) => option.name).join(" · ")
      : vote.storeName;

  return (
    <Link
      to={`/votes/${vote.id}`}
      className="group block rounded-lg border border-border bg-card p-4 transition-colors hover:border-foreground/25"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <h3 className="truncate text-[15px] font-semibold tracking-tight">{vote.storeName}</h3>
            <StatusBadge status={vote.status} round={vote.round} needsRunoff={vote.needsRunoff} />
          </div>
          <p className="mt-1 flex items-center gap-1 text-[13px] text-muted-foreground">
            {vote.winnerOptionId ? (
              <>
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{hostOf(vote.mapsUrl)}</span>
              </>
            ) : (
              <>
                <Store className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{placeLabel}</span>
              </>
            )}
          </p>
        </div>
        <ArrowUpRight className="h-4 w-4 shrink-0 text-muted-foreground/50 transition-colors group-hover:text-primary" />
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-2xs text-muted-foreground">
        <span className="inline-flex items-center gap-1">
          <CalendarClock className="h-3 w-3" /> Voting: {formatDateShort(vote.voteDeadline)}
        </span>
        {vote.orderDeadline ? (
          <span className="inline-flex items-center gap-1">
            <Utensils className="h-3 w-3" /> Pesanan: {formatDateShort(vote.orderDeadline)}
          </span>
        ) : null}
      </div>

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border pt-2.5">
        {deadline ? (
          <Countdown
            deadline={deadline}
            label={vote.status === "open" ? "Sisa voting" : "Sisa form"}
            compact
          />
        ) : (
          <span className="text-2xs text-muted-foreground">
            {vote.status === "pending"
              ? vote.needsRunoff
                ? "Putaran ulang menunggu admin"
                : "Menunggu menu dari admin"
              : "Voting selesai"}
          </span>
        )}
        <div className="flex items-center gap-2 text-2xs">
          {vote.status === "open" ? (
            <>
              <span
                className={
                  vote.myOptionId
                    ? "whitespace-nowrap font-medium text-success"
                    : "whitespace-nowrap font-medium text-primary"
                }
              >
                {vote.myOptionId ? "Pilihan terkirim" : "Belum memilih"}
              </span>
              <span className="nums whitespace-nowrap text-muted-foreground">
                {vote.totalVotes} suara
              </span>
            </>
          ) : vote.status === "ordering" ? (
            <>
              <span
                className={
                  vote.hasMyOrder
                    ? "whitespace-nowrap font-medium text-success"
                    : "whitespace-nowrap font-medium text-primary"
                }
              >
                {vote.hasMyOrder ? "Pesanan terkirim" : "Belum pesan"}
              </span>
              {typeof vote.orderCount === "number" ? (
                <span className="nums whitespace-nowrap text-muted-foreground">
                  {vote.orderCount} pesanan
                </span>
              ) : null}
            </>
          ) : null}
        </div>
      </div>
    </Link>
  );
}
