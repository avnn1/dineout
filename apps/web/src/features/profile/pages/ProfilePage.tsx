import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { changePasswordSchema, updateProfileSchema } from "@dineout/shared";
import { useAuth } from "../../auth/use-auth";
import { Button } from "../../../components/ui/button";
import { RoleBadge } from "../../../components/ui/badge";
import { Card, CardBody, CardFooter, CardHeader, CardTitle } from "../../../components/ui/card";
import { Field, FormError, Input } from "../../../components/ui/form";
import { api, errorMessage } from "../../../lib/api";
import { toast } from "../../../lib/store";
import { initials } from "../../../lib/utils";

export function ProfilePage() {
  const { me, role, refresh } = useAuth();
  const queryClient = useQueryClient();

  const [displayName, setDisplayName] = useState(me?.user.displayName ?? "");
  const [profileError, setProfileError] = useState<string | null>(null);

  const [passwordForm, setPasswordForm] = useState({ currentPassword: "", newPassword: "" });
  const [passwordError, setPasswordError] = useState<string | null>(null);

  const profileMutation = useMutation({
    mutationFn: (value: string) => api.patch("/profile", { displayName: value }),
    onSuccess: async () => {
      toast("Name updated", { variant: "success" });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      await refresh();
    },
    onError: (err) => setProfileError(errorMessage(err)),
  });

  const passwordMutation = useMutation({
    mutationFn: (values: { currentPassword: string; newPassword: string }) =>
      api.patch("/auth/password", values),
    onSuccess: async () => {
      toast("Password updated", { description: "Other sessions have been signed out.", variant: "success" });
      setPasswordForm({ currentPassword: "", newPassword: "" });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    },
    onError: (err) => setPasswordError(errorMessage(err)),
  });

  const saveProfile = () => {
    setProfileError(null);
    const parsed = updateProfileSchema.safeParse({ displayName });
    if (!parsed.success) {
      setProfileError(parsed.error.issues[0]?.message ?? "Invalid name");
      return;
    }
    profileMutation.mutate(parsed.data.displayName);
  };

  const savePassword = () => {
    setPasswordError(null);
    const parsed = changePasswordSchema.safeParse(passwordForm);
    if (!parsed.success) {
      setPasswordError(parsed.error.issues[0]?.message ?? "Invalid password");
      return;
    }
    passwordMutation.mutate(parsed.data);
  };

  if (!me) return null;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Profile & settings</h1>
        <p className="mt-1 text-[13px] text-muted-foreground">
          Manage your account name and password.
        </p>
      </div>

      <Card>
        <CardBody className="flex items-center gap-3 p-4">
          <span className="flex h-11 w-11 items-center justify-center rounded-full bg-primary-soft text-sm font-semibold text-primary">
            {initials(me.user.displayName)}
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2">
              <p className="truncate text-[15px] font-semibold">{me.user.displayName}</p>
              {role ? <RoleBadge role={role} /> : null}
            </div>
            <p className="mt-0.5 truncate text-2xs text-muted-foreground">
              {me.user.email ?? me.group?.name ?? "member"}
            </p>
          </div>
        </CardBody>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Display name</CardTitle>
        </CardHeader>
        <CardBody className="space-y-3">
          <Field label="Name">
            <Input value={displayName} onChange={(event) => setDisplayName(event.target.value)} />
          </Field>
          <FormError>{profileError}</FormError>
        </CardBody>
        <CardFooter className="justify-end">
          <Button size="sm" onClick={saveProfile} loading={profileMutation.isPending}>
            Save name
          </Button>
        </CardFooter>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Change password</CardTitle>
          <p className="mt-0.5 text-[13px] text-muted-foreground">
            All other sessions will be signed out after the password changes.
          </p>
        </CardHeader>
        <CardBody className="grid gap-3 sm:grid-cols-2">
          <Field label="Current password">
            <Input
              type="password"
              autoComplete="current-password"
              value={passwordForm.currentPassword}
              onChange={(event) =>
                setPasswordForm((prev) => ({ ...prev, currentPassword: event.target.value }))
              }
            />
          </Field>
          <Field label="New password" hint="At least 8 characters">
            <Input
              type="password"
              autoComplete="new-password"
              value={passwordForm.newPassword}
              onChange={(event) =>
                setPasswordForm((prev) => ({ ...prev, newPassword: event.target.value }))
              }
            />
          </Field>
          <div className="sm:col-span-2">
            <FormError>{passwordError}</FormError>
          </div>
        </CardBody>
        <CardFooter className="justify-end">
          <Button size="sm" onClick={savePassword} loading={passwordMutation.isPending}>
            Update password
          </Button>
        </CardFooter>
      </Card>
    </div>
  );
}
