import { AddOrEditLedgerAccountDialogContent } from "@/features/ledger-account/components/add-or-edit-ledger-account-dialog-content";
import type { IAddOrEditLedgerAccountDialogProps } from "@/features/ledger-account/components/add-or-edit-ledger-account-dialog-shared";

export type { IAddOrEditLedgerAccountDialogProps } from "@/features/ledger-account/components/add-or-edit-ledger-account-dialog-shared";

export function AddOrEditLedgerAccountDialog(
  props: IAddOrEditLedgerAccountDialogProps,
) {
  const sessionKey = props.open ? (props.account?.id ?? "create") : "closed";

  return <AddOrEditLedgerAccountDialogContent key={sessionKey} {...props} />;
}
