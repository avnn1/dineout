import { Link } from "react-router-dom";
import { CalendarClock, ChevronRight } from "lucide-react";
import type { VoteSummary } from "@dineout/shared";
import { StatusBadge } from "../../../components/ui/badge";
import { cn, formatDateShort, hostOf } from "../../../lib/utils";
import { Countdown } from "./Countdown";

export function VoteCard({ vote }: { vote: VoteSummary }) {
  const deadline =
    vote.status === "open"
      ? vote.voteDeadline
      : vote.status === "ordering"
        ? vote.orderDeadline
        : null;

  const shownDeadline = vote.status === "ordering" && vote.orderDeadline
    ? vote.orderDeadline
    : vote.voteDeadline;

  const placeLabel = vote.winnerOptionId
    ? hostOf(vote.mapsUrl)
    : vote.options.length > 0
      ? vote.options.map((option) => option.name).join(" · ")
      : vote.storeName;

  const myStatus =
    vote.status === "open"
      ? vote.myOptionId
        ? { label: "Sudah pilih", tone: "text-success" }
        : { label: "Belum pilih", tone: "text-primary" }
      : vote.status === "ordering"
        ? vote.hasMyOrder
          ? { label: "Sudah pesan", tone: "text-success" }
          : { label: "Belum pesan", tone: "text-primary" }
        : {
            label:
              vote.status === "pending"
                ? vote.needsRunoff
                  ? "Tunggu voting ulang"
                  : "Tunggu menu"
                : "Selesai",
            tone: "text-muted-foreground",
          };

  return (
    <Link
      to={`/votes/${vote.id}`}
      className="t-card-link group flex items-center gap-3 rounded-xl border border-border bg-card p-4"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-[15px] font-semibold tracking-tight">{vote.storeName}</h3>
          <StatusBadge status={vote.status} round={vote.round} needsRunoff={vote.needsRunoff} />
        </div>

        <p className="mt-1 truncate text-sm text-muted-foreground">{placeLabel}</p>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-muted-foreground">
          <span className="nums">{vote.totalVotes} suara</span>
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3 w-3" /> {formatDateShort(shownDeadline)}
          </span>
          {deadline ? <Countdown deadline={deadline} compact /> : null}
          <span className={cn("font-medium", myStatus.tone)}>{myStatus.label}</span>
        </div>
      </div>

      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/70 transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-foreground" />
    </Link>
  );
}
