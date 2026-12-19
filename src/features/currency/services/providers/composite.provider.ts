import type {
  IExchangeRateProvider,
  IRateResponse,
} from "./exchange-rate-provider.interface";

function formatDateParam(date: Date): string {
  return date.toISOString().slice(0, 10);
}

export class CompositeProvider implements IExchangeRateProvider {
  constructor(
    private readonly primary: IExchangeRateProvider,
    private readonly secondary: IExchangeRateProvider,
  ) {}

  getBaseCurrency(): string {
    return this.primary.getBaseCurrency();
  }

  supportsHistorical(): boolean {
    return (
      this.primary.supportsHistorical() && this.secondary.supportsHistorical()
    );
  }

  getName(): string {
    return `${this.primary.getName()}+${this.secondary.getName()}`;
  }

  async getSupportedCurrencies(): Promise<string[]> {
    const [a, b] = await Promise.all([
      this.primary.getSupportedCurrencies(),
      this.secondary.getSupportedCurrencies(),
    ]);
    return [...new Set([...a, ...b])];
  }

  async fetchRates(date: Date): Promise<IRateResponse> {
    const requestedDate = formatDateParam(date);
    const baseCurrency = this.primary.getBaseCurrency();

    let primaryResult: IRateResponse | null = null;
    let secondaryResult: IRateResponse | null = null;

    try {
      primaryResult = await this.primary.fetchRates(date);
    } catch {
      // use secondary only
    }

    try {
      secondaryResult = await this.secondary.fetchRates(date);
    } catch {
      // use primary only
    }

    if (!primaryResult && !secondaryResult) {
      throw new Error(
        `All exchange rate providers failed for ${requestedDate}`,
      );
    }

    const primaryRates = primaryResult?.rates ?? { [baseCurrency]: 1 };
    const secondaryRates = secondaryResult?.rates ?? { [baseCurrency]: 1 };

    return {
      date: requestedDate,
      baseCurrency,
      rates: { ...secondaryRates, ...primaryRates },
    };
  }
}