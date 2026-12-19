/**
 * Register Form Component
 *
 * Registration form supporting:
 * - Email/password registration
 */

import { Button } from "@/features/ui/button/button";
import { Form } from "@/features/ui/form/form";
import { useFinForm } from "@/features/ui/form/useForm";
import { BaseInput } from "@/features/ui/input/input";
import { PasswordInput } from "@/features/ui/input/password-input";
import { TextInput } from "@/features/ui/input/text-input";
import { NavLink } from "@/features/ui/navigation/nav-link";
import { useToast } from "@/features/ui/toast";
import { authClient } from "@/lib/auth-client";
import { getAuthConfig } from "@/lib/auth-config";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

// Validation schema
const registerSchema = z
  .object({
    firstname: z.string().min(1, "Firstname is required"),
    suffix: z.string().optional(),
    lastname: z.string().min(1, "Lastname is required"),
    email: z.string().email("Invalid email address"),
    password: z.string().min(8, "Password must be at least 8 characters"),
    passwordConfirm: z.string().min(8, "Confirm your password"),
  })
  .refine((data) => data.password === data.passwordConfirm, {
    message: "Passwords do not match",
    path: ["passwordConfirm"],
  });

type RegisterFormData = z.infer<typeof registerSchema>;

export function RegisterForm() {
  const { emailPassword: ENABLE_EMAIL_PASSWORD } = getAuthConfig();
  const [loading, setLoading] = useState(false);
  const toast = useToast();
  const navigate = useNavigate({ from: "/register" });

  const { redirect } = useSearch({ from: "/register" });

  const registerForm = useFinForm<RegisterFormData>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      firstname: "",
      suffix: undefined,
      lastname: "",
      email: "",
      password: "",
      passwordConfirm: "",
    },
  });

  const handleRegister = async (data: RegisterFormData) => {
    setLoading(true);

    try {
      const suffix = data.suffix ? `${data.suffix} ` : "";
      const name = `${data.firstname} ${suffix}${data.lastname}`;

      const result = await authClient.signUp.email({
        email: data.email,
        password: data.password,
        name,
        firstName: data.firstname,
        lastName: data.lastname,
        suffix: data.suffix || undefined,
      });

      if (result.error) {
        toast.error(result.error.message || "Registration failed");
        return;
      }

      toast.success(
        "Account created! Check your email to verify, then sign in.",
      );
      void navigate({
        to: "/login",
        search: { redirect },
      });
    } catch (err) {
      const message = err instanceof Error ? err.message : "An error occurred";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  if (!ENABLE_EMAIL_PASSWORD) {
    return (
      <div className="p-4 bg-warning/10 border border-warning rounded-2xl">
        <p className="text-warning text-sm">
          Email/password registration is currently disabled.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <Form form={registerForm} onSubmit={handleRegister} className="space-y-4">
        <div className="gap-4 grid grid-cols-[70%_30%]">
          <TextInput
            name="firstname"
            label="Firstname"
            placeholder="Your firstname"
            autoComplete="given-name"
            disabled={loading}
          />

          <TextInput
            name="suffix"
            label="Suffix (optional)"
            placeholder="Your suffix"
            autoComplete="additional-name"
            disabled={loading}
          />
        </div>

        <TextInput
          name="lastname"
          label="Lastname"
          placeholder="Your lastname"
          autoComplete="family-name"
          disabled={loading}
        />

        <BaseInput
          name="email"
          type="email"
          label="Email"
          placeholder="you@example.com"
          autoComplete="username"
          disabled={loading}
        />
        <PasswordInput
          name="password"
          label="Password"
          placeholder="••••••••"
          autoComplete="new-password"
          disabled={loading}
          hint="Password must be at least 8 characters"
        />
        <PasswordInput
          name="passwordConfirm"
          label="Confirm password"
          placeholder="••••••••"
          autoComplete="new-password"
          disabled={loading}
        />

        <Button
          type="submit"
          variant="primary"
          className="w-full"
          loading={{
            isLoading: loading,
            text: "Creating account",
          }}
        >
          Sign Up
        </Button>
      </Form>

      <div className="text-center text-sm">
        <span className="text-text-muted">Already have an account? </span>
        <NavLink to="/login" search={{ redirect }}>
          Sign in instead
        </NavLink>
      </div>
    </div>
  );
}
