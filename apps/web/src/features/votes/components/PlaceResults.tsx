import { useState } from "react";
import { Check, Crown } from "lucide-react";
import type { VoteSummary } from "@dineout/shared";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { FormError } from "../../../components/ui/form";
import { errorMessage } from "../../../lib/api";
import { cn } from "../../../lib/utils";
import { useCastBallot, useRemoveBallot } from "../queries";

export function PlaceResults({ vote }: { vote: VoteSummary }) {
  const castBallot = useCastBallot(vote.id);
  const removeBallot = useRemoveBallot(vote.id);
  const [error, setError] = useState<string | null>(null);

  const isOpen = vote.status === "open";
  const resultsReady = !isOpen;
  const busy = castBallot.isPending || removeBallot.isPending;
  const maxVotes = Math.max(1, ...vote.options.map((option) => option.voteCount));

  if (vote.options.length === 0) return null;

  const choose = (optionId: string) => {
    if (!isOpen || busy) return;
    setError(null);
    castBallot.mutate(optionId, { onError: (err) => setError(errorMessage(err)) });
  };

  const clear = () => {
    setError(null);
    removeBallot.mutate(undefined, { onError: (err) => setError(errorMessage(err)) });
  };

  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
        <div>
          <CardTitle>
            {isOpen
              ? vote.round > 1
                ? `Round ${vote.round}: pick a place`
                : "Pick a place"
              : "Voting results"}
          </CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {isOpen
              ? vote.round > 1
                ? "Pick one of the remaining places. You can change your pick before the voting deadline."
                : "Pick one place. You can change your pick before the voting deadline."
              : vote.winnerOptionId
                ? "The place with the most votes becomes the order place automatically."
                : vote.totalVotes > 0
                  ? "Tied vote. The runoff includes only the tied places."
                  : "No votes yet. The runoff opens with all places."}
          </p>
        </div>
        <Badge variant="outline">
          <span className="nums">{vote.totalVotes}</span> {vote.totalVotes === 1 ? "vote" : "votes"}
        </Badge>
      </CardHeader>
      <CardBody className="space-y-2">
        {vote.options.map((option) => {
          const selected = vote.myOptionId === option.id;
          const winner = resultsReady && option.isWinner;
          const eliminated = option.eliminatedRound !== null;
          const canPick = isOpen && !eliminated;
          const share = Math.round((option.voteCount / maxVotes) * 100);

          const content = (
            <>
              <span
                className={cn(
                  "flex h-5 w-5 shrink-0 items-center justify-center rounded-full border",
                  selected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-input bg-card text-transparent",
                )}
              >
                <Check className="h-3 w-3" />
              </span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate text-[13px] font-medium">{option.name}</span>
                  {winner ? (
                    <Badge variant="success">
                      <Crown className="h-3 w-3" /> Winner
                    </Badge>
                  ) : eliminated ? (
                    <Badge variant="outline">Eliminated</Badge>
                  ) : null}
                </span>
                <span className="mt-1 flex items-center gap-2">
                  <span className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                    <span
                      className={cn(
                        "block h-full rounded-full",
                        winner
                          ? "bg-success"
                          : eliminated
                            ? "bg-muted-foreground/30"
                            : "bg-primary/70",
                      )}
                      style={{ width: `${share}%` }}
                    />
                  </span>
                  <span className="nums w-12 text-right text-2xs text-muted-foreground">
                    {option.voteCount} {option.voteCount === 1 ? "vote" : "votes"}
                  </span>
                </span>
              </span>
            </>
          );

          return canPick ? (
            <button
              key={option.id}
              type="button"
              onClick={() => choose(option.id)}
              disabled={busy}
              className={cn(
                "flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors disabled:opacity-70",
                selected
                  ? "border-primary bg-primary-soft/60"
                  : "border-border bg-card hover:border-foreground/25",
              )}
            >
              {content}
            </button>
          ) : (
            <div
              key={option.id}
              className={cn(
                "flex w-full items-center gap-3 rounded-md border px-3 py-2.5",
                winner
                  ? "border-success/40 bg-success/5"
                  : eliminated
                    ? "border-border bg-muted/30 opacity-70"
                    : "border-border bg-card",
                selected ? "ring-1 ring-primary/30" : "",
              )}
            >
              {content}
            </div>
          );
        })}

        <FormError>{error}</FormError>

        {isOpen ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-2xs text-muted-foreground">
              {vote.myOptionId
                ? "Your pick is saved and can be changed before the voting deadline."
                : "You haven’t picked a place yet."}
            </p>
            {vote.myOptionId ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-muted-foreground"
                onClick={clear}
                disabled={busy}
              >
                Clear pick
              </Button>
            ) : null}
          </div>
        ) : (
          <p className="pt-1 text-2xs text-muted-foreground">
            {vote.myOptionId
              ? "Your pick is saved."
              : "You didn’t vote in this round."}
          </p>
        )}
      </CardBody>
    </Card>
  );
}
