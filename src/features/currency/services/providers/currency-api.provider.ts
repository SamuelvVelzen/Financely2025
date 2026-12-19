import { isKnownCurrency } from "@/features/currency/config/currencies";
import type {
  IExchangeRateProvider,
  IRateResponse,
} from "./exchange-rate-provider.interface";

const BASE_CURRENCY = "EUR";

function formatDateParam(date: Date): string {
  return date.toISOString().slice(0, 10);
}

type IEurRatesPayload = {
  date?: string;
  eur?: Record<string, number>;
};

function parseEurRates(
  data: IEurRatesPayload,
  requestedDateKey: string,
): IRateResponse {
  const eurRates = data.eur ?? {};
  const rates: Record<string, number> = { [BASE_CURRENCY]: 1 };

  for (const [code, rate] of Object.entries(eurRates)) {
    const upper = code.toUpperCase();
    if (!isKnownCurrency(upper)) {
      continue;
    }
    rates[upper] = rate;
  }

  return {
    date: data.date ?? requestedDateKey,
    baseCurrency: BASE_CURRENCY,
    rates,
  };
}

export class CurrencyApiProvider implements IExchangeRateProvider {
  getBaseCurrency(): string {
    return BASE_CURRENCY;
  }

  supportsHistorical(): boolean {
    return true;
  }

  getName(): string {
    return "currency-api";
  }

  async getSupportedCurrencies(): Promise<string[]> {
    const latest = await this.fetchRates(new Date());
    return Object.keys(latest.rates);
  }

  async fetchRates(date: Date): Promise<IRateResponse> {
    const dateParam = formatDateParam(date);
    const today = formatDateParam(new Date());
    const apiDate = dateParam === today ? "latest" : dateParam;

    const primaryUrl = `https://cdn.jsdelivr.net/npm/@fawazahmed0/currency-api@${apiDate}/v1/currencies/eur.json`;
    const fallbackUrl = `https://${apiDate}.currency-api.pages.dev/v1/currencies/eur.json`;

    let lastError: Error | undefined;

    for (const url of [primaryUrl, fallbackUrl]) {
      try {
        const response = await fetch(url);
        if (!response.ok) {
          lastError = new Error(
            `Currency API request failed for ${dateParam}: ${response.status}`,
          );
          continue;
        }
        const data = (await response.json()) as IEurRatesPayload;
        return parseEurRates(data, dateParam);
      } catch (err) {
        lastError =
          err instanceof Error
            ? err
            : new Error(`Currency API request failed for ${dateParam}`);
      }
    }

    throw lastError ?? new Error(`Currency API request failed for ${dateParam}`);
  }
}