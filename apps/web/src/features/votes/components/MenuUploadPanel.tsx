import { useState } from "react";
import { Trophy, Utensils } from "lucide-react";
import type { VoteSummary } from "@dineout/shared";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { Field, FormError, Input, Textarea } from "../../../components/ui/form";
import { MenuFilesPicker } from "../../../components/ui/menu-files";
import { errorMessage } from "../../../lib/api";
import { defaultOrderDeadline, formatDate, fromJakartaInput } from "../../../lib/utils";
import { useUploadVoteMenu } from "../queries";

export function MenuUploadPanel({ vote }: { vote: VoteSummary }) {
  const upload = useUploadVoteMenu(vote.id);
  const [menuText, setMenuText] = useState("");
  const [orderDeadline, setOrderDeadline] = useState(defaultOrderDeadline());
  const [menuFiles, setMenuFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const winner = vote.options.find((option) => option.id === vote.winnerOptionId);

  const submit = () => {
    setError(null);
    if (!vote.winnerOptionId) {
      setError("Belum ada pemenang. Mulai voting ulang dulu");
      return;
    }
    if (!menuText.trim() && menuFiles.length === 0) {
      setError("Isi teks menu atau unggah file menu (gambar/PDF)");
      return;
    }
    if (new Date(fromJakartaInput(orderDeadline)) <= new Date()) {
      setError("Batas order harus di masa depan");
      return;
    }
    upload.mutate(
      {
        menuText,
        orderDeadline: fromJakartaInput(orderDeadline),
        menuFiles,
      },
      { onError: (err) => setError(errorMessage(err)) },
    );
  };

  return (
    <Card>
      <CardHeader>
        <CardTitle className="flex items-center gap-2">
          <Utensils className="h-4 w-4 text-primary" /> Unggah menu & buka pesanan
        </CardTitle>
        <p className="mt-0.5 text-[13px] text-muted-foreground">
          Voting ditutup {formatDate(vote.voteDeadline)}. Unggah menu tempat terpilih supaya anggota bisa mulai pesan.
        </p>
      </CardHeader>
      <CardBody className="space-y-3.5">
        {winner ? (
          <div className="flex items-center gap-2 rounded-md border border-success/30 bg-success/5 px-3 py-2 text-[13px]">
            <Trophy className="h-4 w-4 text-success" />
            <span>
              Terpilih: <strong>{winner.name}</strong> ·{" "}
              <span className="nums">{winner.voteCount} suara</span>
            </span>
          </div>
        ) : (
          <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[13px] text-amber-800">
            Belum ada pemenang. Mulai voting ulang jika suara teratas masih seri.
          </div>
        )}

        <Field label="Teks menu" hint="Opsional jika unggah file menu">
          <Textarea
            rows={7}
            placeholder={"Makanan:\n- Nasi Goreng 25.000\n\nMinuman:\n- Es Teh 5.000"}
            value={menuText}
            onChange={(event) => setMenuText(event.target.value)}
          />
        </Field>

        <Field label="File menu (gambar atau PDF)" hint="Bisa lebih dari 1 · maks 5 MB per file">
          <MenuFilesPicker
            files={menuFiles}
            onChange={setMenuFiles}
            emptyTitle="Pilih gambar atau PDF menu"
            emptyHint="Bisa unggah lebih dari 1 file (JPG, PNG, WebP, atau PDF)"
          />
        </Field>

        <Field label="Batas waktu order">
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
