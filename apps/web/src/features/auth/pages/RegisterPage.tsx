import { useState } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { z } from "zod";
import { registerAdminSchema } from "@dineout/shared";
import { api, errorMessage } from "../../../lib/api";
import { useAuth } from "../use-auth";
import { BrandMark } from "../../../components/layout/BrandMark";
import { Button } from "../../../components/ui/button";
import { Field, FormError, Input } from "../../../components/ui/form";

const formSchema = registerAdminSchema
  .extend({ confirmPassword: z.string().min(1, "Please confirm your password") })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match",
    path: ["confirmPassword"],
  });

type FormValues = z.infer<typeof formSchema>;

export function RegisterPage() {
  const { me } = useAuth();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [error, setError] = useState<string | null>(null);

  const form = useForm<FormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: { displayName: "", email: "", password: "", confirmPassword: "" },
  });

  const mutation = useMutation({
    mutationFn: (values: FormValues) =>
      api.post("/auth/admin/register", {
        displayName: values.displayName,
        email: values.email,
        password: values.password,
      }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      navigate("/", { replace: true });
    },
    onError: (err) => setError(errorMessage(err)),
  });

  if (me) return <Navigate to="/" replace />;

  return (
    <div className="flex min-h-dvh flex-col justify-center px-5 py-10">
      <div className="mx-auto w-full max-w-[360px]">
        <div className="mb-7 flex flex-col items-center text-center">
          <BrandMark className="h-11 w-11 rounded-xl" iconClassName="h-5 w-5" />
          <h1 className="mt-4 text-xl font-semibold tracking-tight">Create an admin account</h1>
          <p className="mt-1 text-[13px] text-muted-foreground">
            Manage groups, members, and bills.
          </p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 shadow-sm">
          <form
            className="space-y-3.5"
            onSubmit={form.handleSubmit((values) => {
              setError(null);
              mutation.mutate(values);
            })}
          >
            <Field label="Display name" error={form.formState.errors.displayName?.message}>
              <Input placeholder="Your name" autoComplete="name" {...form.register("displayName")} />
            </Field>
            <Field label="Email" error={form.formState.errors.email?.message}>
              <Input
                type="email"
                placeholder="name@email.com"
                autoComplete="email"
                {...form.register("email")}
              />
            </Field>
            <Field
              label="Password"
              hint="At least 8 characters"
              error={form.formState.errors.password?.message}
            >
              <Input
                type="password"
                placeholder="Password"
                autoComplete="new-password"
                {...form.register("password")}
              />
            </Field>
            <Field label="Confirm password" error={form.formState.errors.confirmPassword?.message}>
              <Input
                type="password"
                placeholder="Repeat password"
                autoComplete="new-password"
                {...form.register("confirmPassword")}
              />
            </Field>

            <FormError>{error}</FormError>

            <Button type="submit" fullWidth size="lg" loading={mutation.isPending}>
              Create account
            </Button>
          </form>
        </div>

        <p className="mt-6 text-center text-[13px] text-muted-foreground">
          Already have an account?{" "}
          <Link to="/login" className="font-medium text-primary hover:underline">
            Sign in
          </Link>
        </p>
      </div>
    </div>
  );
}
