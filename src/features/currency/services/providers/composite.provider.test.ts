import { describe, expect, it, vi } from "vitest";
import { CompositeProvider } from "./composite.provider";
import type {
  IExchangeRateProvider,
  IRateResponse,
} from "./exchange-rate-provider.interface";

function stubProvider(
  name: string,
  fetchImpl: (date: Date) => Promise<IRateResponse>,
): IExchangeRateProvider {
  return {
    getBaseCurrency: () => "EUR",
    supportsHistorical: () => true,
    getName: () => name,
    getSupportedCurrencies: async () => ["EUR", "USD"],
    fetchRates: vi.fn(fetchImpl),
  };
}

describe("CompositeProvider", () => {
  it("merges rates with primary winning on conflicts", async () => {
    const primary = stubProvider("primary", async () => ({
      date: "2024-01-05",
      baseCurrency: "EUR",
      rates: { EUR: 1, USD: 1.1, GBP: 0.85 },
    }));
    const secondary = stubProvider("secondary", async () => ({
      date: "2024-01-05",
      baseCurrency: "EUR",
      rates: { EUR: 1, USD: 1.2, PLN: 4.3 },
    }));

    const composite = new CompositeProvider(primary, secondary);
    const result = await composite.fetchRates(
      new Date("2024-01-06T12:00:00.000Z"),
    );

    expect(result.date).toBe("2024-01-06");
    expect(result.rates.USD).toBe(1.1);
    expect(result.rates.PLN).toBe(4.3);
    expect(result.rates.GBP).toBe(0.85);
  });

  it("returns secondary rates when primary fails", async () => {
    const primary = stubProvider("primary", async () => {
      throw new Error("primary down");
    });
    const secondary = stubProvider("secondary", async () => ({
      date: "2024-02-01",
      baseCurrency: "EUR",
      rates: { EUR: 1, USD: 1.08 },
    }));

    const composite = new CompositeProvider(primary, secondary);
    const result = await composite.fetchRates(
      new Date("2024-02-01T00:00:00.000Z"),
    );

    expect(result.rates.USD).toBe(1.08);
  });

  it("throws when both providers fail", async () => {
    const primary = stubProvider("primary", async () => {
      throw new Error("primary down");
    });
    const secondary = stubProvider("secondary", async () => {
      throw new Error("secondary down");
    });

    const composite = new CompositeProvider(primary, secondary);

    await expect(
      composite.fetchRates(new Date("2024-02-01T00:00:00.000Z")),
    ).rejects.toThrow(/All exchange rate providers failed/);
  });
});
