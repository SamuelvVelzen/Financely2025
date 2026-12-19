import type { ILedgerAccount } from "@/features/shared/validation/schemas";
import { Dropdown } from "@/features/ui/dropdown/dropdown";
import { DropdownItem } from "@/features/ui/dropdown/dropdown-item";
import { HiBanknotes, HiPencil, HiTrash } from "react-icons/hi2";

type ILedgerAccountListItemActionsProps = {
  account: ILedgerAccount;
  onEdit?: (account: ILedgerAccount) => void;
  onCountCash?: (account: ILedgerAccount) => void;
  onDelete?: (account: ILedgerAccount) => void;
};

export function LedgerAccountListItemActions({
  account,
  onEdit,
  onCountCash,
  onDelete,
}: ILedgerAccountListItemActionsProps) {
  const hasActions = onEdit || onCountCash || onDelete;
  if (!hasActions) {
    return null;
  }

  return (
    <div
      className="flex items-center gap-1"
      role="toolbar"
      onClick={(e) => e.stopPropagation()}
      onKeyDown={(e) => e.stopPropagation()}>
      <Dropdown size="sm">
        {onEdit ? (
          <DropdownItem
            icon={<HiPencil className="size-4" />}
            text="Edit"
            clicked={() => onEdit(account)}
          />
        ) : null}
        {account.kind === "CASH" && onCountCash ? (
          <DropdownItem
            icon={<HiBanknotes className="size-4" />}
            text="Count cash"
            clicked={() => onCountCash(account)}
          />
        ) : null}
        {onDelete ? (
          <DropdownItem
            icon={<HiTrash className="size-4" />}
            text="Delete"
            clicked={() => onDelete(account)}
            className="text-danger hover:bg-danger/10"
          />
        ) : null}
      </Dropdown>
    </div>
  );
}