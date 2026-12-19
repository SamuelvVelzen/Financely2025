import { Alert } from "@/features/ui/alert/alert";

type IBudgetUnconvertedCurrenciesWarningProps = {
  currencies: string[];
  budgetCurrency: string;
};

export function BudgetUnconvertedCurrenciesWarning({
  currencies,
  budgetCurrency,
}: IBudgetUnconvertedCurrenciesWarningProps) {
  if (currencies.length === 0) {
    return null;
  }

  const list = currencies.join(", ");

  return (
    <Alert
      variant="warning"
      title="Some amounts are excluded from totals"
      className="mb-4">
      Transactions in {list} could not be converted to {budgetCurrency} because
      no exchange rate was available for their dates. Those amounts are not
      included in budget totals.
    </Alert>
  );
}