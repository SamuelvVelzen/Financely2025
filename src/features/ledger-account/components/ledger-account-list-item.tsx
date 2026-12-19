import { Currency } from "@/features/currency/components/currency";
import { useHighlightText } from "@/features/shared/hooks/useHighlightText";
import type { ILedgerAccount } from "@/features/shared/validation/schemas";
import { LedgerAccountListItemActions } from "@/features/ledger-account/components/ledger-account-list-item-actions";
import { formatLedgerAccountKind } from "@/features/ledger-account/utils/format-ledger-account-kind";
import { ListItem } from "@/features/ui/list/list-item";

type ILedgerAccountListItemProps = {
  account: ILedgerAccount;
  searchQuery?: string;
  onEdit?: (account: ILedgerAccount) => void;
  onCountCash?: (account: ILedgerAccount) => void;
  onDelete?: (account: ILedgerAccount) => void;
};

export function LedgerAccountListItem({
  account,
  searchQuery,
  onEdit,
  onCountCash,
  onDelete,
}: ILedgerAccountListItemProps) {
  const { highlightText } = useHighlightText();

  return (
    <ListItem className="py-3">
      <div className="flex w-full min-w-0 items-center justify-between gap-4">
        <div className="min-w-0 flex-1">
          <p className="font-medium truncate">
            {highlightText(account.name, searchQuery)}
          </p>
          <p className="text-xs text-text-muted mt-0.5">
            {formatLedgerAccountKind(account.kind)}
          </p>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Currency
            amount={account.balance ?? account.openingBalance}
            currency={account.currency}
          />
          <LedgerAccountListItemActions
            account={account}
            onEdit={onEdit}
            onCountCash={onCountCash}
            onDelete={onDelete}
          />
        </div>
      </div>
    </ListItem>
  );
}