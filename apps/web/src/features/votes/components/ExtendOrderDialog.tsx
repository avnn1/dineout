import { useEffect, useState } from "react";
import { Button } from "../../../components/ui/button";
import { Dialog } from "../../../components/ui/dialog";
import { Field, FormError, Input } from "../../../components/ui/form";
import { errorMessage } from "../../../lib/api";
import { toast } from "../../../lib/store";
import { formatDate, fromJakartaInput, jakartaInputAt } from "../../../lib/utils";
import { useExtendOrderDeadline } from "../queries";

const PRESET_MINUTES = [
  { label: "+15 min", minutes: 15 },
  { label: "+30 min", minutes: 30 },
  { label: "+1 hour", minutes: 60 },
  { label: "+2 hours", minutes: 120 },
];

function extendedInput(currentDeadline: string, addMinutes: number): string {
  const base = Math.max(Date.now(), new Date(currentDeadline).getTime());
  return jakartaInputAt(new Date(base + addMinutes * 60_000));
}

export function ExtendOrderDialog({
  open,
  onClose,
  voteId,
  currentDeadline,
}: {
  open: boolean;
  onClose: () => void;
  voteId: string;
  currentDeadline: string;
}) {
  const mutation = useExtendOrderDeadline(voteId);
  const [orderDeadline, setOrderDeadline] = useState(() => extendedInput(currentDeadline, 30));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setOrderDeadline(extendedInput(currentDeadline, 30));
      setError(null);
    }
  }, [open, currentDeadline]);

  const submit = () => {
    setError(null);
    const iso = fromJakartaInput(orderDeadline);
    const nextDate = new Date(iso);
    if (Number.isNaN(nextDate.getTime())) {
      setError("Batas waktu order tidak valid");
      return;
    }
    if (nextDate <= new Date()) {
      setError("Batas waktu baru harus di masa depan");
      return;
    }
    if (nextDate <= new Date(currentDeadline)) {
      setError("Batas waktu baru harus lebih lama dari sekarang");
      return;
    }
    mutation.mutate(
      { orderDeadline: iso },
      {
        onSuccess: () => {
          toast("Batas waktu order diperpanjang", { variant: "success" });
          onClose();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Perpanjang waktu order"
      description={`Batas sekarang: ${formatDate(currentDeadline)}`}
    >
      <form
        className="space-y-3.5"
        onSubmit={(event) => {
          event.preventDefault();
          submit();
        }}
      >
        <div className="flex flex-wrap gap-1.5">
          {PRESET_MINUTES.map((preset) => (
            <Button
              key={preset.minutes}
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setOrderDeadline(extendedInput(currentDeadline, preset.minutes));
                setError(null);
              }}
            >
              {preset.label}
            </Button>
          ))}
        </div>

        <Field label="Batas order baru">
          <Input
            type="datetime-local"
            value={orderDeadline}
            onChange={(event) => setOrderDeadline(event.target.value)}
          />
        </Field>

        <FormError>{error}</FormError>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={onClose} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Save deadline
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
