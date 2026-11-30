import { useState } from "react";
import { RefreshCcw } from "lucide-react";
import type { VoteSummary } from "@dineout/shared";
import { Button } from "../../../components/ui/button";
import { Badge } from "../../../components/ui/badge";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { Field, FormError, Input } from "../../../components/ui/form";
import { errorMessage } from "../../../lib/api";
import { defaultVoteDeadline, fromJakartaInput } from "../../../lib/utils";
import { useStartRunoff } from "../queries";

export function RunoffPanel({ vote }: { vote: VoteSummary }) {
  const start = useStartRunoff(vote.id);
  const [voteDeadline, setVoteDeadline] = useState(defaultVoteDeadline());
  const [error, setError] = useState<string | null>(null);

  const active = vote.options.filter((option) => option.eliminatedRound === null);
  const candidates =
    vote.leaders.length > 0
      ? active.filter((option) => vote.leaders.includes(option.id))
      : active;
  const nextRound = vote.round + 1;

  const submit = () => {
    setError(null);
    if (new Date(fromJakartaInput(voteDeadline)) <= new Date()) {
      setError("The new voting deadline must be in the future");
      return;
    }
    start.mutate(
      { voteDeadline: fromJakartaInput(voteDeadline) },
      { onError: (err) => setError(errorMessage(err)) },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <RefreshCcw className="h-4 w-4 text-primary" /> Round {nextRound}
        </CardTitle>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Set a new voting deadline. Everyone’s pick is cleared so members can vote again.
        </p>
      </CardHeader>
      <CardBody className="space-y-3.5">
        <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[13px] text-amber-800">
          {vote.leaders.length > 1 ? (
            <>
              Tied vote:{" "}
              <strong>
                {candidates.map((option) => `${option.name} (${option.voteCount})`).join(", ")}
              </strong>
              . Only these places are in the new round.
            </>
          ) : (
            "No votes yet. Every remaining place is back in the runoff."
          )}
        </div>

        <ul className="divide-y divide-border rounded-md border border-border">
          {candidates.map((option) => (
            <li key={option.id} className="flex items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0 truncate text-[13px] font-medium">{option.name}</span>
              <Badge variant="outline">
                <span className="nums">{option.voteCount}</span> {option.voteCount === 1 ? "vote" : "votes"}
              </Badge>
            </li>
          ))}
        </ul>

        <p className="text-2xs text-muted-foreground">
          Places left out of the new round stay in the results marked as eliminated.
        </p>

        <Field label="New voting deadline">
          <Input
            type="datetime-local"
            value={voteDeadline}
            onChange={(event) => setVoteDeadline(event.target.value)}
          />
        </Field>

        <FormError>{error}</FormError>

        <div className="flex justify-end">
          <Button type="button" onClick={submit} loading={start.isPending}>
            Start round {nextRound}
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
