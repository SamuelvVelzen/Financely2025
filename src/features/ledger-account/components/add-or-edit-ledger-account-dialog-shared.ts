import { formatLedgerAccountKind } from "@/features/ledger-account/utils/format-ledger-account-kind";
import { LedgerAccountKindSchema } from "@/features/ledger-account/validation/schemas";
import type { ILedgerAccount } from "@/features/shared/validation/schemas";

export type IAddOrEditLedgerAccountDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  account?: ILedgerAccount;
  onSuccess?: () => void;
};

export const LEDGER_ACCOUNT_KIND_OPTIONS = LedgerAccountKindSchema.options.map(
  (kind) => ({
    value: kind,
    label: formatLedgerAccountKind(kind),
  }),
);

export function getLedgerAccountFormInitialState(account?: ILedgerAccount) {
  if (account) {
    return {
      name: account.name,
      currency: account.currency,
      kind: account.kind,
    };
  }
  return {
    name: "",
    currency: "EUR",
    kind: "BANK" as ILedgerAccount["kind"],
  };
}
