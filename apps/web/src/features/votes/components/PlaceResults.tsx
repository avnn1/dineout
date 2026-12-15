import { useState, type KeyboardEvent } from "react";
import { Check, Crown, ExternalLink, MapPin } from "lucide-react";
import type { VoteSummary } from "@dineout/shared";
import { Badge } from "../../../components/ui/badge";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { FormError } from "../../../components/ui/form";
import { errorMessage } from "../../../lib/api";
import { cn, hostOf, initials } from "../../../lib/utils";
import { useAuth } from "../../auth/use-auth";
import { useCastBallot, useRemoveBallot } from "../queries";

export function PlaceResults({
  vote,
  disabled = false,
}: {
  vote: VoteSummary;
  disabled?: boolean;
}) {
  const { me } = useAuth();
  const castBallot = useCastBallot(vote.id);
  const removeBallot = useRemoveBallot(vote.id);
  const [error, setError] = useState<string | null>(null);

  const isOpen = vote.status === "open";
  const resultsReady = !isOpen;
  const busy = castBallot.isPending || removeBallot.isPending;
  const maxVotes = Math.max(1, ...vote.options.map((option) => option.voteCount));

  if (vote.options.length === 0) return null;

  const choose = (optionId: string) => {
    if (!isOpen || busy || disabled) return;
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
                ? `Putaran ${vote.round}: pilih tempat`
                : "Pilih tempat"
              : "Hasil voting"}
          </CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            {isOpen
              ? vote.round > 1
                ? "Pilih salah satu tempat tersisa. Pilihan bisa diubah sebelum batas voting."
                : "Pilih satu tempat. Pilihan bisa diubah sebelum batas voting."
              : vote.winnerOptionId
                ? "Tempat dengan suara terbanyak otomatis jadi lokasi order."
                : vote.totalVotes > 0
                  ? "Suara seri. Voting ulang hanya untuk tempat yang seri."
                  : "Belum ada suara. Voting ulang dibuka untuk semua tempat."}
          </p>
        </div>
        <Badge variant="outline">
          <span className="nums">{vote.totalVotes}</span> suara
        </Badge>
      </CardHeader>
      <CardBody className="space-y-2">
        <div role={isOpen ? "radiogroup" : undefined} aria-label={isOpen ? "Daftar tempat" : undefined} className="space-y-2">
          {vote.options.map((option) => {
            const selected = vote.myOptionId === option.id;
            const winner = resultsReady && option.isWinner;
            const eliminated = option.eliminatedRound !== null;
            const canPick = isOpen && !eliminated && !disabled;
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
                        <Crown className="h-3 w-3" /> Terpilih
                      </Badge>
                    ) : eliminated ? (
                      <Badge variant="outline">Gugur</Badge>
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
                      className="t-link mt-0.5 inline-flex max-w-full items-center gap-1 text-2xs font-medium text-primary"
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
                      {option.voteCount} suara
                    </span>
                  </div>
                  {option.voters.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1">
                      {option.voters.map((voter) => {
                        const isMe = voter.userId === me?.user.id;
                        return (
                          <span
                            key={voter.userId}
                            title={voter.username ? `@${voter.username}` : voter.displayName}
                            className={cn(
                              "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-2xs",
                              isMe
                                ? "border-primary/40 bg-primary-soft text-primary font-medium"
                                : "border-border bg-muted/40 text-muted-foreground",
                            )}
                          >
                            <span className="flex h-3.5 w-3.5 items-center justify-center rounded-full bg-background/80 text-[9px] font-semibold text-foreground">
                              {initials(voter.displayName)}
                            </span>
                            <span className="max-w-[120px] truncate">
                              {isMe ? `${voter.displayName} (kamu)` : voter.displayName}
                            </span>
                          </span>
                        );
                      })}
                    </div>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        <FormError>{error}</FormError>

        {isOpen ? (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <p className="text-2xs text-muted-foreground">
              {disabled
                ? "Akun kamu dinonaktifkan sementara untuk dineout ini."
                : vote.myOptionId
                  ? "Pilihan tersimpan, masih bisa diubah sebelum batas waktu."
                  : "Belum memilih tempat."}
            </p>
            {vote.myOptionId && !disabled ? (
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
              ? "Pilihan kamu tersimpan."
              : "Kamu tidak ikut memilih di putaran ini."}
          </p>
        )}
      </CardBody>
    </Card>
  );
}
