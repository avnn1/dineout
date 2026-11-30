import { useEffect, useState } from "react";
import { ImagePlus, Trophy, Utensils, X } from "lucide-react";
import type { VoteSummary } from "@dineout/shared";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { Field, FormError, Input, Textarea } from "../../../components/ui/form";
import { errorMessage } from "../../../lib/api";
import { defaultOrderDeadline, formatDate, fromJakartaInput } from "../../../lib/utils";
import { useUploadVoteMenu } from "../queries";

export function MenuUploadPanel({ vote }: { vote: VoteSummary }) {
  const upload = useUploadVoteMenu(vote.id);
  const [menuText, setMenuText] = useState("");
  const [orderDeadline, setOrderDeadline] = useState(defaultOrderDeadline());
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!imageFile) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(imageFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [imageFile]);

  const winner = vote.options.find((option) => option.id === vote.winnerOptionId);

  const submit = () => {
    setError(null);
    if (!vote.winnerOptionId) {
      setError("The vote has no winner yet. Start a runoff first");
      return;
    }
    if (!menuText.trim() && !imageFile) {
      setError("Enter the menu text or upload a menu screenshot");
      return;
    }
    if (new Date(fromJakartaInput(orderDeadline)) <= new Date()) {
      setError("The order deadline must be in the future");
      return;
    }
    upload.mutate(
      {
        menuText,
        orderDeadline: fromJakartaInput(orderDeadline),
        menuImage: imageFile,
      },
      { onError: (err) => setError(errorMessage(err)) },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Utensils className="h-4 w-4 text-primary" /> Upload menu & open orders
        </CardTitle>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Voting closed {formatDate(vote.voteDeadline)}. Upload the winning place’s menu so
          members can place orders.
        </p>
      </CardHeader>
      <CardBody className="space-y-3.5">
        {winner ? (
          <div className="flex items-center gap-2 rounded-md border border-success/30 bg-success/5 px-3 py-2 text-[13px]">
            <Trophy className="h-4 w-4 text-success" />
            <span>
              Winner: <strong>{winner.name}</strong> ·{" "}
              <span className="nums">{winner.voteCount} {winner.voteCount === 1 ? "vote" : "votes"}</span>
            </span>
          </div>
        ) : (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[13px] text-amber-800">
            The vote has no winner yet. Start a runoff if the top places are still tied.
          </div>
        )}

        <Field label="Menu text" hint="Optional if you upload a screenshot">
          <Textarea
            rows={7}
            placeholder={"Food:\n- Fried Rice 25,000\n\nDrinks:\n- Iced Tea 5,000"}
            value={menuText}
            onChange={(event) => setMenuText(event.target.value)}
          />
        </Field>

        <Field label="Menu screenshot" hint="JPG/PNG, up to 5 MB">
          {imagePreview ? (
            <div className="relative overflow-hidden rounded-md border border-border">
              <img
                src={imagePreview}
                alt="Menu preview"
                className="max-h-64 w-full bg-muted/40 object-contain"
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute right-2 top-2 h-7 w-7"
                onClick={() => setImageFile(null)}
                aria-label="Remove image"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border bg-muted/30 px-4 py-6 text-center transition-colors hover:border-primary/40">
              <ImagePlus className="h-5 w-5 text-muted-foreground" />
              <span className="text-[13px] font-medium">Choose a menu image</span>
              <span className="text-2xs text-muted-foreground">Images are compressed automatically</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
              />
            </label>
          )}
        </Field>

        <Field label="Order deadline">
          <Input
            type="datetime-local"
            value={orderDeadline}
            onChange={(event) => setOrderDeadline(event.target.value)}
          />
        </Field>

        <FormError>{error}</FormError>

        <div className="flex justify-end">
          <Button
            type="button"
            onClick={submit}
            loading={upload.isPending}
            disabled={!vote.winnerOptionId}
          >
            Save menu & open orders
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
