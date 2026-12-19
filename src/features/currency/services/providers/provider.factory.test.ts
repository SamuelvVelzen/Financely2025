import { afterEach, describe, expect, it, vi } from "vitest";
import { CompositeProvider } from "./composite.provider";
import { MockProvider } from "./mock.provider";
import {
  getExchangeRateProvider,
  resetExchangeRateProviderForTests,
} from "./provider.factory";

describe("getExchangeRateProvider", () => {
  afterEach(() => {
    resetExchangeRateProviderForTests();
    vi.unstubAllEnvs();
  });

  it("returns MockProvider outside production", () => {
    vi.stubEnv("NODE_ENV", "development");
    expect(getExchangeRateProvider()).toBeInstanceOf(MockProvider);
  });

  it("returns CompositeProvider in production", () => {
    vi.stubEnv("NODE_ENV", "production");
    expect(getExchangeRateProvider()).toBeInstanceOf(CompositeProvider);
  });

  it("reuses the cached provider instance", () => {
    vi.stubEnv("NODE_ENV", "test");
    const first = getExchangeRateProvider();
    const second = getExchangeRateProvider();
    expect(first).toBe(second);
  });
});
