import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { FileText, ImagePlus, MapPin, Phone, X } from "lucide-react";
import { createPlaceRequestSchema, type CreatePlaceRequestInput } from "@dineout/shared";
import { Button } from "../../../components/ui/button";
import { Dialog } from "../../../components/ui/dialog";
import { Field, FormError, Input } from "../../../components/ui/form";
import { errorMessage } from "../../../lib/api";
import { toast } from "../../../lib/store";
import { useCreatePlaceRequest } from "../queries";

export function PlaceRequestDialog({
  open,
  onClose,
  groupId,
}: {
  open: boolean;
  onClose: () => void;
  groupId: string;
}) {
  const mutation = useCreatePlaceRequest(groupId);
  const [menuFile, setMenuFile] = useState<File | null>(null);
  const [imagePreview, setImagePreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<CreatePlaceRequestInput>({
    resolver: zodResolver(createPlaceRequestSchema),
    defaultValues: { name: "", mapsUrl: "", contact: "" },
  });

  useEffect(() => {
    if (!menuFile || !menuFile.type.startsWith("image/")) {
      setImagePreview(null);
      return;
    }
    const url = URL.createObjectURL(menuFile);
    setImagePreview(url);
    return () => URL.revokeObjectURL(url);
  }, [menuFile]);

  const close = () => {
    form.reset();
    setMenuFile(null);
    setImagePreview(null);
    setError(null);
    onClose();
  };

  const onSubmit = (values: CreatePlaceRequestInput) => {
    setError(null);
    mutation.mutate(
      { ...values, menuFile },
      {
        onSuccess: () => {
          toast("Request tempat dikirim", {
            description: "Menunggu persetujuan admin.",
            variant: "success",
          });
          close();
        },
        onError: (err) => setError(errorMessage(err)),
      },
    );
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Request tempat dineout"
      description="Usulan tempat masuk setelah disetujui admin."
    >
      <form className="space-y-3.5" onSubmit={form.handleSubmit(onSubmit)}>
        <Field label="Nama tempat" error={form.formState.errors.name?.message}>
          <Input
            autoFocus
            placeholder="cth. Warung Nasi Bu Sari"
            {...form.register("name")}
          />
        </Field>

        <Field
          label="Link Google Maps"
          hint="Wajib link Maps"
          error={form.formState.errors.mapsUrl?.message}
        >
          <div className="relative">
            <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              inputMode="url"
              placeholder="https://maps.app.goo.gl/…"
              {...form.register("mapsUrl")}
            />
          </div>
        </Field>

        <Field
          label="Kontak tempat"
          hint="Opsional"
          error={form.formState.errors.contact?.message}
        >
          <div className="relative">
            <Phone className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              className="pl-9"
              placeholder="cth. 0812-3456-7890 atau @ig_tempat"
              {...form.register("contact")}
            />
          </div>
        </Field>

        <Field label="Menu (gambar atau PDF)" hint="Opsional · maks 4 MB">
          {menuFile ? (
            imagePreview ? (
              <div className="relative overflow-hidden rounded-md border border-border">
                <img
                  src={imagePreview}
                  alt="Pratinjau menu"
                  className="max-h-52 w-full bg-muted/40 object-contain"
                />
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  className="absolute right-2 top-2 h-7 w-7"
                  onClick={() => setMenuFile(null)}
                  aria-label="Hapus file"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            ) : (
              <div className="flex items-center justify-between gap-2 rounded-md border border-border bg-muted/30 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2">
                  <FileText className="h-4 w-4 shrink-0 text-primary" />
                  <span className="truncate text-[13px] font-medium">{menuFile.name}</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="h-7 w-7 shrink-0"
                  onClick={() => setMenuFile(null)}
                  aria-label="Hapus file"
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            )
          ) : (
            <label className="flex cursor-pointer flex-col items-center justify-center gap-1 rounded-md border border-dashed border-border bg-muted/30 px-4 py-5 text-center transition-colors hover:border-primary/40">
              <ImagePlus className="h-5 w-5 text-muted-foreground" />
              <span className="text-[13px] font-medium">Pilih gambar atau PDF menu</span>
              <span className="text-2xs text-muted-foreground">JPG, PNG, WebP, atau PDF</span>
              <input
                type="file"
                accept="image/*,application/pdf"
                className="hidden"
                onChange={(event) => setMenuFile(event.target.files?.[0] ?? null)}
              />
            </label>
          )}
        </Field>

        <FormError>{error}</FormError>

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={close} disabled={mutation.isPending}>
            Cancel
          </Button>
          <Button type="submit" loading={mutation.isPending}>
            Submit request
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
