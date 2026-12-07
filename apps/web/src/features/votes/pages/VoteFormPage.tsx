import { useEffect, useMemo } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, CalendarClock, MapPin, Plus, Store, Trash2 } from "lucide-react";
import { useFieldArray, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { LIMITS, mapsUrlSchema } from "@dineout/shared";
import { useCreateVote, useUpdateVote, useVote } from "../queries";
import { useGroup } from "../../groups/queries";
import { usePlaceRequests } from "../../place-requests/queries";
import { Button } from "../../../components/ui/button";
import { Card, CardBody, CardHeader, CardTitle } from "../../../components/ui/card";
import { Field, FormError, Input } from "../../../components/ui/form";
import { LoadingBlock } from "../../../components/ui/feedback";
import { errorMessage } from "../../../lib/api";
import {
  defaultVoteDeadline,
  fromJakartaInput,
  toJakartaInput,
} from "../../../lib/utils";
import { toast } from "../../../lib/store";

const optionSchema = z.object({
  name: z
    .string()
    .trim()
    .min(LIMITS.storeName.min, "Nama tempat min. 2 karakter")
    .max(LIMITS.storeName.max, "Nama tempat maks. 150 karakter"),
  mapsUrl: mapsUrlSchema,
});

const schema = z
  .object({
    options: z
      .array(optionSchema)
      .min(2, "Minimal 2 tempat")
      .max(10, "Maksimal 10 tempat")
      .superRefine((options, ctx) => {
        const seen = new Set<string>();
        options.forEach((option, index) => {
          const key = option.name.trim().toLowerCase();
          if (seen.has(key)) {
            ctx.addIssue({
              code: z.ZodIssueCode.custom,
              message: "Nama tempat tidak boleh sama",
              path: [index, "name"],
            });
          }
          seen.add(key);
        });
      }),
    voteDeadline: z
      .string()
      .min(1, "Batas voting wajib diisi")
      .refine(
        (value) => new Date(fromJakartaInput(value)) > new Date(),
        "Batas voting harus di masa depan",
      ),
  });

type Values = z.infer<typeof schema>;

const emptyOption = { name: "", mapsUrl: "" };

export function VoteFormPage() {
  const { groupId, voteId } = useParams<{ groupId?: string; voteId?: string }>();
  const isEdit = Boolean(voteId);
  const navigate = useNavigate();
  const voteQuery = useVote(voteId);
  const groupQuery = useGroup(groupId);
  const activeGroupId = groupId ?? voteQuery.data?.vote.groupId;
  const requestsQuery = usePlaceRequests(activeGroupId);

  const createMutation = useCreateVote(activeGroupId ?? "");
  const updateMutation = useUpdateVote(voteId ?? "");

  const vote = voteQuery.data?.vote;
  const role = groupQuery.data?.group.role ?? voteQuery.data?.role;
  const canManage = role === "admin" || role === "mod";
  const hasVotes = (vote?.totalVotes ?? 0) > 0;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      options: [emptyOption, emptyOption],
      voteDeadline: defaultVoteDeadline(),
    },
  });
  const { fields, append, remove } = useFieldArray({ control: form.control, name: "options" });

  useEffect(() => {
    if (isEdit && vote) {
      form.reset({
        options: vote.options.map((option) => ({ name: option.name, mapsUrl: option.mapsUrl })),
        voteDeadline: toJakartaInput(vote.voteDeadline),
      });
    }
  }, [isEdit, vote, form]);

  const title = useMemo(() => (isEdit ? "Edit voting" : "Buat voting baru"), [isEdit]);

  if (isEdit && voteQuery.isLoading) return <LoadingBlock label="Memuat voting" />;

  if (role && !canManage) {
    return <FormError>Hanya admin dan mod yang bisa buat atau ubah voting.</FormError>;
  }

  if (isEdit && vote && vote.status !== "open") {
    return (
      <div className="space-y-4">
        <Link
          to={`/votes/${vote.id}`}
          className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali
        </Link>
        <FormError>Batas voting sudah lewat, voting tidak bisa diubah lagi.</FormError>
      </div>
    );
  }

  const onSubmit = (values: Values) => {
    if (!activeGroupId) return;

    const payload = {
      options: values.options,
      voteDeadline: fromJakartaInput(values.voteDeadline),
    };

    if (isEdit && voteId) {
      updateMutation.mutate(
        { ...payload, options: hasVotes ? undefined : payload.options },
        {
          onSuccess: () => {
            toast("Voting diperbarui", { variant: "success" });
            navigate(`/votes/${voteId}`);
          },
          onError: (err) => form.setError("root", { message: errorMessage(err) }),
        },
      );
    } else {
      createMutation.mutate(payload, {
        onSuccess: (data) => {
          toast("Voting dibuat", { variant: "success" });
          navigate(`/votes/${data.vote.id}`);
        },
        onError: (err) => form.setError("root", { message: errorMessage(err) }),
      });
    }
  };

  const busy = createMutation.isPending || updateMutation.isPending;
  const optionsError = form.formState.errors.options;
  const watchedOptions = form.watch("options");
  const usedNames = new Set(watchedOptions.map((o) => o.name.trim().toLowerCase()).filter(Boolean));
  const approvedRequests = (requestsQuery.data?.requests ?? []).filter(
    (r) => r.status === "approved" && !usedNames.has(r.name.trim().toLowerCase()),
  );

  const addApprovedPlace = (name: string, mapsUrl: string) => {
    const emptyIdx = watchedOptions.findIndex((o) => !o.name.trim() && !o.mapsUrl.trim());
    if (emptyIdx !== -1) {
      form.setValue(`options.${emptyIdx}.name`, name, { shouldDirty: true, shouldValidate: true });
      form.setValue(`options.${emptyIdx}.mapsUrl`, mapsUrl, { shouldDirty: true, shouldValidate: true });
      return;
    }
    if (fields.length < 10) {
      append({ name, mapsUrl });
    }
  };

  return (
    <form className="space-y-5" onSubmit={form.handleSubmit(onSubmit)}>
      <div>
        <Link
          to={voteId ? `/votes/${voteId}` : `/groups/${activeGroupId}`}
          className="inline-flex items-center gap-1.5 text-[13px] text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Kembali
        </Link>
        <h1 className="mt-2 text-xl font-semibold tracking-tight">{title}</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Anggota pilih satu tempat sebelum batas waktu. Suara terbanyak otomatis menang; kalau seri bisa voting ulang.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Store className="h-4 w-4 text-primary" /> Daftar tempat
          </CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Minimal 2 tempat. Menu diunggah setelah pemenang keluar.
          </p>
        </CardHeader>
        <CardBody className="space-y-3.5">
          {hasVotes ? (
            <div className="rounded-md border border-border bg-muted/40 px-3 py-2 text-[13px] text-muted-foreground">
              Sudah ada suara masuk, daftar tempat dikunci. Batas waktu voting masih bisa diubah.
            </div>
          ) : null}

          {!hasVotes && approvedRequests.length > 0 && fields.length <= 10 ? (
            <div className="rounded-md border border-border bg-muted/30 px-3 py-2.5">
              <p className="text-2xs font-medium text-muted-foreground">
                Request disetujui (klik untuk masukkan):
              </p>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {approvedRequests.map((reqItem) => (
                  <Button
                    key={reqItem.id}
                    type="button"
                    variant="outline"
                    size="sm"
                    className="h-7 px-2.5 text-2xs"
                    disabled={
                      fields.length >= 10 &&
                      watchedOptions.every((o) => o.name.trim() || o.mapsUrl.trim())
                    }
                    onClick={() => addApprovedPlace(reqItem.name, reqItem.mapsUrl)}
                  >
                    <Plus className="h-3 w-3" /> {reqItem.name}
                  </Button>
                ))}
              </div>
            </div>
          ) : null}

          {fields.map((field, index) => {
            const optionErrors = optionsError?.[index];
            return (
              <div key={field.id} className="rounded-md border border-border p-3">
                <div className="mb-2 flex items-center justify-between">
                  <p className="text-2xs font-semibold uppercase tracking-wide text-muted-foreground">
                    Tempat {index + 1}
                  </p>
                  {fields.length > 2 ? (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-7 px-2 text-muted-foreground"
                      onClick={() => remove(index)}
                      disabled={hasVotes}
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Remove
                    </Button>
                  ) : null}
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <Field label="Nama tempat" error={optionErrors?.name?.message}>
                    <Input
                      placeholder={index === 0 ? "Warung Nasi Bu Sari" : "Tempat lainnya"}
                      disabled={hasVotes}
                      {...form.register(`options.${index}.name`)}
                    />
                  </Field>
                  <Field
                    label="Link Google Maps"
                    hint="Dibuka di aplikasi Maps"
                    error={optionErrors?.mapsUrl?.message}
                  >
                    <div className="relative">
                      <MapPin className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        className="pl-9"
                        placeholder="https://maps.app.goo.gl/…"
                        inputMode="url"
                        disabled={hasVotes}
                        {...form.register(`options.${index}.mapsUrl`)}
                      />
                    </div>
                  </Field>
                </div>
              </div>
            );
          })}

          {typeof optionsError?.message === "string" ? (
            <p className="text-[13px] text-destructive">{optionsError.message}</p>
          ) : null}

          {fields.length < 10 ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => append(emptyOption)}
              disabled={hasVotes}
            >
              <Plus className="h-3.5 w-3.5" /> Add place
            </Button>
          ) : null}
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <CalendarClock className="h-4 w-4 text-primary" /> Batas waktu
          </CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            Waktu WIB (Asia/Jakarta). Lewat jam ini pemenang ditentukan otomatis.
          </p>
        </CardHeader>
        <CardBody>
          <Field label="Batas voting" error={form.formState.errors.voteDeadline?.message}>
            <Input
              type="datetime-local"
              {...form.register("voteDeadline")}
            />
          </Field>
        </CardBody>
      </Card>

      <FormError>{form.formState.errors.root?.message}</FormError>

      <div className="flex items-center justify-end gap-2">
        <Button
          type="button"
          variant="outline"
          onClick={() => navigate(voteId ? `/votes/${voteId}` : `/groups/${activeGroupId}`)}
        >
          Cancel
        </Button>
        <Button type="submit" loading={busy}>
          {isEdit ? "Save changes" : "Create vote"}
        </Button>
      </div>
    </form>
  );
}
