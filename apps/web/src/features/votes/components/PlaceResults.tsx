import { useState, type KeyboardEvent } from "react";
import { Check, Crown, ExternalLink, MapPin } from "lucide-react";
import type { VoteSummary } from "@dineout/shared";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { FormError } from "../../../components/ui/form";
import { errorMessage } from "../../../lib/api";
import { cn, hostOf } from "../../../lib/utils";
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
        <div role={isOpen ? "radiogroup" : undefined} aria-label={isOpen ? "Places" : undefined} className="space-y-2">
          {vote.options.map((option) => {
            const selected = vote.myOptionId === option.id;
            const winner = resultsReady && option.isWinner;
            const eliminated = option.eliminatedRound !== null;
            const canPick = isOpen && !eliminated;
            const share = Math.round((option.voteCount / maxVotes) * 100);

            const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
              if (!canPick || busy) return;
              if (event.key === "Enter" || event.key === " ") {
                event.preventDefault();
                choose(option.id);
              }
            };

            return (
              <div
                key={option.id}
                role={canPick ? "radio" : undefined}
                aria-checked={canPick ? selected : undefined}
                aria-disabled={canPick ? busy : undefined}
                tabIndex={canPick && !busy ? 0 : undefined}
                onClick={canPick ? () => choose(option.id) : undefined}
                onKeyDown={canPick ? handleKeyDown : undefined}
                className={cn(
                  "flex w-full items-center gap-3 rounded-md border px-3 py-2.5 text-left transition-colors",
                  canPick
                    ? cn(
                        "cursor-pointer",
                        busy ? "pointer-events-none opacity-70" : "",
                        selected
                          ? "border-primary bg-primary-soft/60"
                          : "border-border bg-card hover:border-foreground/25",
                      )
                    : cn(
                        winner
                          ? "border-success/40 bg-success/5"
                          : eliminated
                            ? "border-border bg-muted/30 opacity-70"
                            : "border-border bg-card",
                        selected ? "ring-1 ring-primary/30" : "",
                      ),
                )}
              >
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
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="truncate text-[13px] font-medium">{option.name}</span>
                    {winner ? (
                      <Badge variant="success">
                        <Crown className="h-3 w-3" /> Winner
                      </Badge>
                    ) : eliminated ? (
                      <Badge variant="outline">Eliminated</Badge>
                    ) : null}
                  </div>
                  {option.mapsUrl ? (
                    <a
                      href={option.mapsUrl}
                      target="_blank"
                      rel="noreferrer"
                      title={option.mapsUrl}
                      onClick={(event) => event.stopPropagation()}
                      onKeyDown={(event) => event.stopPropagation()}
                      className="mt-0.5 inline-flex max-w-full items-center gap-1 text-2xs text-primary hover:underline"
                    >
                      <MapPin className="h-3 w-3 shrink-0" />
                      <span className="truncate">{hostOf(option.mapsUrl)}</span>
                      <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                    </a>
                  ) : null}
                  <div className="mt-1 flex items-center gap-2">
                    <div className="h-1 flex-1 overflow-hidden rounded-full bg-muted">
                      <div
                        className={cn(
                          "h-full rounded-full",
                          winner
                            ? "bg-success"
                            : eliminated
                              ? "bg-muted-foreground/30"
                              : "bg-primary/70",
                        )}
                        style={{ width: `${share}%` }}
                      />
                    </div>
                    <span className="nums w-12 text-right text-2xs text-muted-foreground">
                      {option.voteCount} {option.voteCount === 1 ? "vote" : "votes"}
                    </span>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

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
