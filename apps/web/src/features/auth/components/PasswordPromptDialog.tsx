import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  changePasswordSchema,
  type AuthMeResponse,
  type ChangePasswordInput,
} from "@dineout/shared";
import { Button } from "../../../components/ui/button";
import { Dialog } from "../../../components/ui/dialog";
import { Field, FormError, PasswordInput } from "../../../components/ui/form";
import { api, errorMessage } from "../../../lib/api";
import { toast } from "../../../lib/store";

export function PasswordPromptDialog({ open }: { open: boolean }) {
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const form = useForm<ChangePasswordInput>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: { currentPassword: "", newPassword: "" },
  });

  const markPromptHandled = () => {
    queryClient.setQueryData<AuthMeResponse | null>(["me"], (prev) =>
      prev ? { ...prev, user: { ...prev.user, mustPromptPasswordChange: false } } : prev,
    );
    form.reset();
    setError(null);
  };

  const dismiss = () => {
    markPromptHandled();
    void api.post("/auth/password-prompt/dismiss").catch(() => undefined);
  };

  const updateMutation = useMutation({
    mutationFn: (values: ChangePasswordInput) => api.patch("/auth/password", values),
    onSuccess: () => {
      toast("Password updated", {
        description: "Other sessions have been signed out.",
        variant: "success",
      });
      markPromptHandled();
    },
    onError: (err) => setError(errorMessage(err)),
  });

  return (
    <Dialog
      open={open}
      onClose={dismiss}
      title="Change your password"
      description="Your account was created by an admin. Set your own password now, or skip to keep your current one. This reminder only appears once."
    >
      <form
        className="space-y-3.5"
        onSubmit={form.handleSubmit((values) => {
          setError(null);
          updateMutation.mutate(values);
        })}
      >
        <Field
          label="Current password"
          error={form.formState.errors.currentPassword?.message}
        >
          <PasswordInput
            autoFocus
            autoComplete="current-password"
            placeholder="Current password"
            {...form.register("currentPassword")}
          />
        </Field>
        <Field
          label="New password"
          hint="At least 8 characters"
          error={form.formState.errors.newPassword?.message}
        >
          <PasswordInput
            autoComplete="new-password"
            placeholder="New password"
            {...form.register("newPassword")}
          />
        </Field>
        <FormError>{error}</FormError>
        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="outline" onClick={dismiss} disabled={updateMutation.isPending}>
            Skip for now
          </Button>
          <Button type="submit" loading={updateMutation.isPending}>
            Update password
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
