import { MagicLinkForm } from "@/features/auth/components/magic-link-form";
import { SocialProviders } from "@/features/auth/components/social-providers";
import { Button } from "@/features/ui/button/button";
import { LinkButton } from "@/features/ui/button/link-button";
import { Form } from "@/features/ui/form/form";
import { useFinForm } from "@/features/ui/form/useForm";
import { BaseInput } from "@/features/ui/input/input";
import { PasswordInput } from "@/features/ui/input/password-input";
import { NavLink } from "@/features/ui/navigation/nav-link";
import { useToast } from "@/features/ui/toast";
import { getAuthConfig } from "@/lib/auth-config";
import { authClient } from "@/lib/auth-client";
import { zodResolver } from "@hookform/resolvers/zod";
import { useNavigate, useSearch } from "@tanstack/react-router";
import { useState } from "react";
import { z } from "zod";

type AuthMode = "login" | "magic-link";

// Validation schemas
const loginSchema = z.object({
  email: z.string().email("Invalid email address"),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

const magicLinkSchema = z.object({
  email: z.string().email("Invalid email address"),
});

type ILoginFormData = z.infer<typeof loginSchema>;
type IMagicLinkFormData = z.infer<typeof magicLinkSchema>;

export function LoginForm() {
  const authConfig = getAuthConfig();
  const {
    emailPassword: ENABLE_EMAIL_PASSWORD,
    magicLink: ENABLE_MAGIC_LINK,
    google: ENABLE_GOOGLE,
    microsoft: ENABLE_MICROSOFT,
    apple: ENABLE_APPLE,
  } = authConfig;

  const [mode, setMode] = useState<AuthMode>("login");
  const [loading, setLoading] = useState(false);
  const [magicLinkSent, setMagicLinkSent] = useState(false);
  const [resendLoading, setResendLoading] = useState(false);
  const toast = useToast();

  const navigate = useNavigate();
  const { redirect } = useSearch({ from: "/login" });

  // Create form instances
  const loginForm = useFinForm<ILoginFormData>({
    resolver: zodResolver(loginSchema),
    defaultValues: {
      email: "",
      password: "",
    },
  });

  const magicLinkForm = useFinForm<IMagicLinkFormData>({
    resolver: zodResolver(magicLinkSchema),
    defaultValues: {
      email: "",
    },
  });

  const handleLogin = async (data: ILoginFormData) => {
    setLoading(true);

    try {
      const result = await authClient.signIn.email(
        {
          email: data.email,
          password: data.password,
        },
        {
          onError: (ctx) => {
            if (ctx.error.status === 403) {
              toast.show({
                variant: "warning",
                title: "Email not verified",
                message: "Click to resend the verification email",
                onClick: () => {
                  void handleResendVerification();
                },
                duration: 0,
              });
            } else {
              toast.error(ctx.error.message || "An error occurred");
            }
          },
        },
      );

      if (result.error) {
        if (result.error.status === 403) {
          toast.show({
            variant: "warning",
            title: "Email not verified",
            message: "Click to resend the verification email",
            onClick: () => {
              void handleResendVerification();
            },
            duration: 0,
          });
        } else {
          toast.error(result.error.message || "An error occurred");
        }
        return;
      }

      toast.success("Welcome back!");
      void navigate({ to: redirect });
    } catch (err) {
      const message = err instanceof Error ? err.message : "An error occurred";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleResendVerification = async () => {
    const email = loginForm.getValues("email");
    if (!email) {
      toast.error("Please enter your email address");
      return;
    }

    setResendLoading(true);
    try {
      const result = await authClient.sendVerificationEmail({
        email,
        callbackURL: redirect || "/",
      });

      if (result.error) {
        toast.error(
          result.error.message || "Failed to send verification email",
        );
      } else {
        toast.success("Verification email sent! Please check your inbox.");
      }
    } catch (_err) {
      toast.error("Failed to send verification email");
    } finally {
      setResendLoading(false);
    }
  };

  const handleMagicLink = async (data: IMagicLinkFormData) => {
    setLoading(true);

    try {
      const result = await authClient.signIn.magicLink({
        email: data.email,
        callbackURL: redirect || "/",
      });

      if (result.error) {
        toast.error(result.error.message || "Failed to send magic link");
        return;
      }

      setMagicLinkSent(true);
      toast.success("Magic link sent! Check your email.");
    } catch (err) {
      const message = err instanceof Error ? err.message : "An error occurred";
      toast.error(message);
    } finally {
      setLoading(false);
    }
  };

  const handleSocialLogin = async (
    provider: "google" | "microsoft" | "apple",
  ) => {
    setLoading(true);

    try {
      await authClient.signIn.social({
        provider,
        callbackURL: redirect || "/",
      });
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "An error occurred");
      setLoading(false);
    }
  };

  const handleSwitchToMagicLink = () => {
    setMode("magic-link");
    magicLinkForm.reset();
  };

  const handleSwitchToPassword = () => {
    setMode("login");
    loginForm.reset();
  };

  const emailValue = loginForm.watch("email");

  return (
    <div className="space-y-6">
      {/* Email/Password Form */}
      {ENABLE_EMAIL_PASSWORD && mode === "login" && (
        <Form
          form={loginForm}
          onSubmit={handleLogin}
          className="space-y-4">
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
            autoComplete="current-password"
            disabled={loading}
          />

          <NavLink
            to="/reset-password"
            search={{ email: emailValue || null, token: null }}
            className="text-sm">
            Forgot your password?
          </NavLink>

          <Button
            type="submit"
            variant="primary"
            className="w-full"
            loading={{
              isLoading: loading,
              text: "Signing in",
            }}>
            Sign In
          </Button>
        </Form>
      )}

      {/* Magic Link Form */}
      {ENABLE_MAGIC_LINK && mode === "magic-link" && (
        <MagicLinkForm
          form={magicLinkForm}
          onSubmit={handleMagicLink}
          loading={loading}
          magicLinkSent={magicLinkSent}
          onSwitchToPassword={handleSwitchToPassword}
          showPasswordToggle={ENABLE_EMAIL_PASSWORD}
        />
      )}

      {/* Mode Toggle and Links */}
      <div className="flex flex-col gap-3 text-sm">
        {ENABLE_EMAIL_PASSWORD && ENABLE_MAGIC_LINK && mode === "login" && (
          <div className="flex gap-2 justify-center">
            <LinkButton
              clicked={() => handleSwitchToMagicLink()}
              variant="primary">
              Use magic link instead
            </LinkButton>
          </div>
        )}
        <div className="text-center">
          <span className="text-text-muted">Don&apos;t have an account? </span>
          <NavLink
            href="/register"
            to="/register"
            search={{ redirect }}>
            Create account
          </NavLink>
        </div>
      </div>

      {/* Social Providers */}
      <SocialProviders
        enabledProviders={{
          google: ENABLE_GOOGLE,
          microsoft: ENABLE_MICROSOFT,
          apple: ENABLE_APPLE,
        }}
        onProviderClick={handleSocialLogin}
        loading={loading || resendLoading}
      />
    </div>
  );
}