import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { loginSchema, type LoginInput } from "@dineout/shared";
import { api, errorMessage } from "../../../lib/api";
import { useAuth } from "../use-auth";
import { BrandMark } from "../../../components/layout/BrandMark";
import { Button } from "../../../components/ui/button";
import { Field, FormError, Input, PasswordInput } from "../../../components/ui/form";

const SAVED_IDENTIFIER_KEY = "dineout.savedIdentifier";

export function LoginPage() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const form = useForm<LoginInput>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      identifier: (() => {
        try {
          return localStorage.getItem(SAVED_IDENTIFIER_KEY) ?? "";
        } catch {
          return "";
        }
      })(),
      password: "",
      rememberMe: true,
    },
  });

  const loginMutation = useMutation({
    mutationFn: (data: LoginInput) => api.post("/auth/login", data),
    onSuccess: async (_res, variables) => {
      try {
        if (variables.rememberMe) {
          localStorage.setItem(SAVED_IDENTIFIER_KEY, variables.identifier);
        } else {
          localStorage.removeItem(SAVED_IDENTIFIER_KEY);
        }
      } catch {
        // ignore storage errors
      }
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      navigate("/", { replace: true });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  if (me) return <Navigate to="/" replace />;

  const busy = loginMutation.isPending;

  return (
    <div className="flex min-h-dvh flex-col justify-center px-5 py-10">
      <div className="t-enter mx-auto w-full max-w-[380px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandMark className="h-14 w-14" />
          <h1 className="mt-4 text-2xl font-semibold tracking-[-0.025em]">Masuk ke DineOut</h1>
          <p className="mt-1.5 text-sm text-muted-foreground">
            Voting makan bareng dan rekap pesanan.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-6">
          <form
            className="space-y-3.5"
            onSubmit={form.handleSubmit((data) => {
              setError(null);
              loginMutation.mutate(data);
            })}
          >
            <Field label="Email atau username" error={form.formState.errors.identifier?.message}>
              <Input
                type="text"
                autoComplete="username"
                placeholder="email atau username"
                {...form.register("identifier")}
              />
            </Field>
            <Field label="Password" error={form.formState.errors.password?.message}>
              <PasswordInput
                autoComplete="current-password"
                placeholder="Password"
                {...form.register("password")}
              />
            </Field>
            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-muted-foreground">
              <input
                type="checkbox"
                className="h-4 w-4 rounded accent-primary"
                {...form.register("rememberMe")}
              />
              <span>Remember me (simpan sesi login di perangkat ini)</span>
            </label>
            <FormError>{error}</FormError>
            <Button type="submit" fullWidth size="lg" loading={busy}>
              Sign in
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-[13px] text-muted-foreground">
          Akun dibuatkan oleh admin.
        </p>
      </div>
    </div>
  );
}
