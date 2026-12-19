/**
 * Authentication Configuration Helper
 *
 * Centralized helper to track which authentication methods are enabled.
 * Works on both server-side (Node.js) and client-side (browser).
 */

export type IAuthConfig = {
  emailPassword: boolean;
  magicLink: boolean;
  google: boolean;
  microsoft: boolean;
  apple: boolean;
};

function readEnvFlag(
  runtimeKey: string,
  viteKey: string,
  defaultEnabled: boolean,
): boolean {
  const runtime = process.env[runtimeKey]?.trim();
  if (runtime !== undefined && runtime !== "") {
    return runtime !== "false";
  }
  if (typeof import.meta !== "undefined" && import.meta.env) {
    const env = import.meta.env as Record<string, string | undefined>;
    const vite = env[viteKey]?.trim();
    if (vite !== undefined && vite !== "") {
      return vite !== "false";
    }
    const runtimeClient = env[runtimeKey]?.trim();
    if (runtimeClient !== undefined && runtimeClient !== "") {
      return runtimeClient !== "false";
    }
  }
  return defaultEnabled;
}

function readEnvOptIn(runtimeKey: string, viteKey: string): boolean {
  const runtime = process.env[runtimeKey]?.trim();
  if (runtime !== undefined && runtime !== "") {
    return runtime === "true";
  }
  if (typeof import.meta !== "undefined" && import.meta.env) {
    const env = import.meta.env as Record<string, string | undefined>;
    const vite = env[viteKey]?.trim();
    if (vite !== undefined && vite !== "") {
      return vite === "true";
    }
    const runtimeClient = env[runtimeKey]?.trim();
    if (runtimeClient !== undefined && runtimeClient !== "") {
      return runtimeClient === "true";
    }
  }
  return false;
}

/**
 * Get authentication configuration based on environment variables
 * Works on both server and client side
 */
export function getAuthConfig(): IAuthConfig {
  return {
    emailPassword: readEnvFlag(
      "ENABLE_EMAIL_PASSWORD",
      "VITE_ENABLE_EMAIL_PASSWORD",
      true,
    ),
    magicLink: readEnvFlag("ENABLE_MAGIC_LINK", "VITE_ENABLE_MAGIC_LINK", true),
    google: readEnvOptIn("ENABLE_GOOGLE", "VITE_ENABLE_GOOGLE"),
    microsoft: readEnvOptIn("ENABLE_MICROSOFT", "VITE_ENABLE_MICROSOFT"),
    apple: readEnvOptIn("ENABLE_APPLE", "VITE_ENABLE_APPLE"),
  };
}

/**
 * Get list of enabled social providers
 */
export function getEnabledSocialProviders(): Array<
  "google" | "microsoft" | "apple"
> {
  const config = getAuthConfig();
  const providers: Array<"google" | "microsoft" | "apple"> = [];

  if (config.apple) providers.push("apple");
  if (config.google) providers.push("google");
  if (config.microsoft) providers.push("microsoft");

  return providers;
}

/**
 * Check if a specific provider is enabled
 */
export function isProviderEnabled(
  provider: "google" | "microsoft" | "apple"
): boolean {
  const config = getAuthConfig();
  return config[provider];
}
