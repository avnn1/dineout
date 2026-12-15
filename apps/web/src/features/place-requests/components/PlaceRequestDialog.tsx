import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { MapPin, Phone } from "lucide-react";
import { createPlaceRequestSchema, type CreatePlaceRequestInput } from "@dineout/shared";
import { Button } from "../../../components/ui/button";
import { Dialog } from "../../../components/ui/dialog";
import { Field, FormError, Input } from "../../../components/ui/form";
import { MenuFilesPicker } from "../../../components/ui/menu-files";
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
  const [menuFiles, setMenuFiles] = useState<File[]>([]);
  const [error, setError] = useState<string | null>(null);

  const form = useForm<CreatePlaceRequestInput>({
    resolver: zodResolver(createPlaceRequestSchema),
    defaultValues: { name: "", mapsUrl: "", contact: "" },
  });

  const close = () => {
    form.reset();
    setMenuFiles([]);
    setError(null);
    onClose();
  };

  const onSubmit = (values: CreatePlaceRequestInput) => {
    setError(null);
    mutation.mutate(
      { ...values, menuFiles },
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

        <Field label="Menu (gambar atau PDF)" hint="Opsional · bisa lebih dari 1 · maks 4 MB">
          <MenuFilesPicker
            files={menuFiles}
            onChange={setMenuFiles}
            emptyTitle="Pilih gambar atau PDF menu"
            emptyHint="Bisa unggah lebih dari 1 file (JPG, PNG, WebP, atau PDF)"
          />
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
