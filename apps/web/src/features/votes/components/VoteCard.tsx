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
        ? { label: "Vote sent", tone: "text-success" }
        : { label: "Not voted yet", tone: "text-primary" }
      : vote.status === "ordering"
        ? vote.hasMyOrder
          ? { label: "Order sent", tone: "text-success" }
          : { label: "No order yet", tone: "text-primary" }
        : {
            label:
              vote.status === "pending"
                ? vote.needsRunoff
                  ? "Waiting for runoff"
                  : "Waiting for menu"
                : "Closed",
            tone: "text-muted-foreground",
          };

  return (
    <Link
      to={`/votes/${vote.id}`}
      className="group flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:border-foreground/25"
    >
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="truncate text-[15px] font-semibold tracking-tight">{vote.storeName}</h3>
          <StatusBadge status={vote.status} round={vote.round} needsRunoff={vote.needsRunoff} />
        </div>

        <p className="mt-1 truncate text-[13px] text-muted-foreground">{placeLabel}</p>

        <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-2xs text-muted-foreground">
          <span className="nums">{vote.totalVotes} {vote.totalVotes === 1 ? "vote" : "votes"}</span>
          <span className="inline-flex items-center gap-1">
            <CalendarClock className="h-3 w-3" /> {formatDateShort(shownDeadline)}
          </span>
          {deadline ? <Countdown deadline={deadline} compact /> : null}
          <span className={cn("font-medium", myStatus.tone)}>{myStatus.label}</span>
        </div>
      </div>

      <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground/60 transition-colors group-hover:text-foreground" />
    </Link>
  );
}
