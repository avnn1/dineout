import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { loginAdminSchema, loginMemberSchema, type LoginAdminInput, type LoginMemberInput } from "@dineout/shared";
import { api, errorMessage } from "../../../lib/api";
import { useAuth } from "../use-auth";
import { BrandMark } from "../../../components/layout/BrandMark";
import { Button } from "../../../components/ui/button";
import { Field, FormError, Input, PasswordInput } from "../../../components/ui/form";
import { cn } from "../../../lib/utils";

type Mode = "admin" | "member";

export function LoginPage() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [mode, setMode] = useState<Mode>("admin");
  const [error, setError] = useState<string | null>(null);

  const adminForm = useForm<LoginAdminInput>({
    resolver: zodResolver(loginAdminSchema),
    defaultValues: { email: "", password: "" },
  });
  const memberForm = useForm<LoginMemberInput>({
    resolver: zodResolver(loginMemberSchema),
    defaultValues: { username: "", password: "" },
  });

  const loginMutation = useMutation({
    mutationFn: (payload: { mode: Mode; data: LoginAdminInput | LoginMemberInput }) =>
      api.post(`/auth/${payload.mode}/login`, payload.data),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      navigate("/", { replace: true });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  if (me) return <Navigate to="/" replace />;

  const busy = loginMutation.isPending;

  return (
    <div className="flex min-h-dvh flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-[360px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandMark className="h-11 w-11 rounded-xl" iconClassName="h-5 w-5" />
          <h1 className="mt-4 text-xl font-semibold tracking-tight">Sign in to DineOut</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Team lunch voting and orders.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <div
            role="group"
            aria-label="Account type"
            className="grid grid-cols-2 gap-1 rounded-lg bg-muted p-1"
          >
            {(["admin", "member"] as Mode[]).map((item) => (
              <button
                key={item}
                type="button"
                aria-pressed={mode === item}
                onClick={() => {
                  setMode(item);
                  setError(null);
                }}
                className={cn(
                  "h-10 rounded-md text-[13px] font-medium transition-colors",
                  mode === item
                    ? "bg-card text-foreground shadow-sm"
                    : "text-muted-foreground hover:text-foreground",
                )}
              >
                {item === "admin" ? "Admin" : "Member"}
              </button>
            ))}
          </div>

          {mode === "admin" ? (
            <form
              key="admin"
              className="mt-4 space-y-3.5"
              onSubmit={adminForm.handleSubmit((data) => {
                setError(null);
                loginMutation.mutate({ mode: "admin", data });
              })}
            >
              <Field label="Email" error={adminForm.formState.errors.email?.message}>
                <Input
                  type="email"
                  autoComplete="email"
                  placeholder="name@email.com"
                  {...adminForm.register("email")}
                />
              </Field>
              <Field label="Password" error={adminForm.formState.errors.password?.message}>
                <PasswordInput
                  autoComplete="current-password"
                  placeholder="Password"
                  {...adminForm.register("password")}
                />
              </Field>
              <FormError>{error}</FormError>
              <Button type="submit" fullWidth size="lg" loading={busy}>
                Sign in
              </Button>
            </form>
          ) : (
            <form
              key="member"
              className="mt-4 space-y-3.5"
              onSubmit={memberForm.handleSubmit((data) => {
                setError(null);
                loginMutation.mutate({ mode: "member", data });
              })}
            >
              <Field label="Username" error={memberForm.formState.errors.username?.message}>
                <Input autoComplete="username" placeholder="username" {...memberForm.register("username")} />
              </Field>
              <Field label="Password" error={memberForm.formState.errors.password?.message}>
                <PasswordInput
                  autoComplete="current-password"
                  placeholder="Password"
                  {...memberForm.register("password")}
                />
              </Field>
              <FormError>{error}</FormError>
              <Button type="submit" fullWidth size="lg" loading={busy}>
                Sign in
              </Button>
            </form>
          )}
        </div>

        <p className="mt-6 text-center text-[13px] text-muted-foreground">
          {mode === "admin" ? (
            <>
              New here?{" "}
              <Link to="/register" className="font-medium text-primary hover:underline">
                Create an admin account
              </Link>
            </>
          ) : (
            "Member accounts are created by an admin."
          )}
        </p>
      </div>
    </div>
  );
}
