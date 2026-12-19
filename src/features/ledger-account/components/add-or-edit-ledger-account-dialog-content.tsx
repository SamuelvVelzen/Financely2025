import {
  LEDGER_ACCOUNT_KIND_OPTIONS,
  getLedgerAccountFormInitialState,
  type IAddOrEditLedgerAccountDialogProps,
} from "@/features/ledger-account/components/add-or-edit-ledger-account-dialog-shared";
import {
  useCreateLedgerAccount,
  useUpdateLedgerAccount,
} from "@/features/ledger-account/hooks/useLedgerAccounts";
import type { ILedgerAccount } from "@/features/shared/validation/schemas";
import { Button } from "@/features/ui/button/button";
import { ResponsiveDialog } from "@/features/ui/dialog/responsive-dialog";
import { TextInput } from "@/features/ui/input/text-input";
import { NativeSelect } from "@/features/ui/select/native-select";
import { useState } from "react";

export function AddOrEditLedgerAccountDialogContent({
  open,
  onOpenChange,
  account,
  onSuccess,
}: IAddOrEditLedgerAccountDialogProps) {
  const isEdit = account != null;
  const createAccount = useCreateLedgerAccount();
  const updateAccount = useUpdateLedgerAccount();
  const initial = getLedgerAccountFormInitialState(account);
  const [name, setName] = useState(() => initial.name);
  const [currency, setCurrency] = useState(() => initial.currency);
  const [kind, setKind] = useState(() => initial.kind);

  const isPending = createAccount.isPending || updateAccount.isPending;

  const handleSave = () => {
    const trimmedName = name.trim();
    if (!trimmedName) return;

    if (isEdit && account) {
      updateAccount.mutate(
        {
          accountId: account.id,
          input: {
            name: trimmedName,
            currency,
            kind,
          },
        },
        {
          onSuccess: () => {
            onOpenChange(false);
            onSuccess?.();
          },
        },
      );
      return;
    }

    createAccount.mutate(
      {
        name: trimmedName,
        kind,
        currency,
        openingBalance: "0",
      },
      {
        onSuccess: () => {
          onOpenChange(false);
          onSuccess?.();
        },
      },
    );
  };

  return (
    <ResponsiveDialog
      open={open}
      onOpenChange={onOpenChange}
      title={isEdit ? "Edit account" : "Add account"}
      content={
        <div className="space-y-3">
          <TextInput
            label="Name"
            value={name}
            onChange={(value) => setName(String(value ?? ""))}
          />
          <NativeSelect
            label="Type"
            options={LEDGER_ACCOUNT_KIND_OPTIONS}
            value={kind}
            onChange={(value) => {
              if (typeof value === "string" && value) {
                setKind(value as ILedgerAccount["kind"]);
              }
            }}
          />
          <TextInput
            label="Currency"
            value={currency}
            onChange={(value) => setCurrency(String(value ?? "").toUpperCase())}
          />
          <Button clicked={handleSave} disabled={isPending || !name.trim()}>
            Save
          </Button>
        </div>
      }
    />
  );
}
