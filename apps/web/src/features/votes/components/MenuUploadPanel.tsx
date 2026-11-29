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
  const [winnerOptionId, setWinnerOptionId] = useState(vote.winnerOptionId ?? "");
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
  const needsChoice = !vote.winnerOptionId;
  const tied = Math.max(0, ...vote.options.map((option) => option.voteCount));
  const leaders = vote.options.filter((option) => option.voteCount === tied && tied > 0);

  const submit = () => {
    setError(null);
    if (!winnerOptionId) {
      setError("Pilih tempat pemenang terlebih dahulu");
      return;
    }
    if (!menuText.trim() && !imageFile) {
      setError("Isi teks menu atau unggah screenshot menu");
      return;
    }
    if (new Date(fromJakartaInput(orderDeadline)) <= new Date()) {
      setError("Batas isi form harus setelah waktu sekarang");
      return;
    }
    upload.mutate(
      {
        menuText,
        orderDeadline: fromJakartaInput(orderDeadline),
        winnerOptionId: needsChoice ? winnerOptionId : undefined,
        menuImage: imageFile,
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
          Voting selesai {formatDate(vote.voteDeadline)}. Tentukan pemenang bila seri, lalu unggah
          menu tempat terpilih agar anggota bisa mengisi pesanan.
        </p>
      </CardHeader>
      <CardBody className="space-y-3.5">
        {winner ? (
          <div className="flex items-center gap-2 rounded-md border border-success/30 bg-success/5 px-3 py-2 text-[13px]">
            <Trophy className="h-4 w-4 text-success" />
            <span>
              Pemenang: <strong>{winner.name}</strong>
            </span>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="rounded-md border border-amber-500/30 bg-amber-500/5 px-3 py-2 text-[13px] text-amber-800">
              {vote.totalVotes === 0
                ? "Belum ada suara. Pilih tempat pemenang terlebih dahulu."
                : `Suara seri${
                    leaders.length > 0
                      ? `: ${leaders
                          .map((option) => `${option.name} (${option.voteCount})`)
                          .join(", ")}`
                      : ""
                  }. Admin perlu memilih pemenang.`}
            </div>
            <Field label="Tempat pemenang">
              <select
                className="h-10 w-full rounded-md border border-input bg-card px-3 text-sm text-foreground focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
                value={winnerOptionId}
                onChange={(event) => setWinnerOptionId(event.target.value)}
              >
                <option value="">Pilih tempat…</option>
                {vote.options.map((option) => (
                  <option key={option.id} value={option.id}>
                    {option.name} · {option.voteCount} suara
                  </option>
                ))}
              </select>
            </Field>
          </div>
        )}

        <Field label="Teks menu" hint="Opsional jika mengunggah screenshot">
          <Textarea
            rows={7}
            placeholder={"Makanan:\n- Nasi Goreng 25.000\n\nMinuman:\n- Es Teh 5.000"}
            value={menuText}
            onChange={(event) => setMenuText(event.target.value)}
          />
        </Field>

        <Field label="Screenshot menu" hint="JPG/PNG, maks 5 MB">
          {imagePreview ? (
            <div className="relative overflow-hidden rounded-md border border-border">
              <img
                src={imagePreview}
                alt="Preview menu"
                className="max-h-64 w-full bg-muted/40 object-contain"
              />
              <Button
                type="button"
                variant="secondary"
                size="icon"
                className="absolute right-2 top-2 h-7 w-7"
                onClick={() => setImageFile(null)}
                aria-label="Hapus gambar"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border bg-muted/30 px-4 py-6 text-center transition-colors hover:border-primary/40">
              <ImagePlus className="h-5 w-5 text-muted-foreground" />
              <span className="text-[13px] font-medium">Pilih gambar menu</span>
              <span className="text-2xs text-muted-foreground">Gambar dikompres otomatis</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(event) => setImageFile(event.target.files?.[0] ?? null)}
              />
            </label>
          )}
        </Field>

        <Field label="Batas isi form">
          <Input
            type="datetime-local"
            value={orderDeadline}
            onChange={(event) => setOrderDeadline(event.target.value)}
          />
        </Field>

        <FormError>{error}</FormError>

        <div className="flex justify-end">
          <Button type="button" onClick={submit} loading={upload.isPending}>
            Simpan menu & buka pesanan
          </Button>
        </div>
      </CardBody>
    </Card>
  );
}
