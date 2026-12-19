import { AddOrEditLedgerAccountDialog } from "@/features/ledger-account/components/add-or-edit-ledger-account-dialog";
import { LedgerAccountListItem } from "@/features/ledger-account/components/ledger-account-list-item";
import { LedgerAccountsOverviewHeader } from "@/features/ledger-account/components/ledger-accounts-overview-header";
import {
  useCashCount,
  useDeleteLedgerAccount,
  useLedgerAccounts,
} from "@/features/ledger-account/hooks/useLedgerAccounts";
import { useScrollPosition } from "@/features/shared/hooks/use-scroll-position";
import { isOfflineMutationPlaceholder } from "@/features/shared/offline/offline-mutation-errors";
import type { ILedgerAccount } from "@/features/shared/validation/schemas";
import { Button } from "@/features/ui/button/button";
import { Container } from "@/features/ui/container/container";
import { EmptyPage } from "@/features/ui/container/empty-container";
import { QueryErrorState } from "@/features/ui/container/query-error-state";
import { DeleteDialog } from "@/features/ui/dialog/delete-dialog";
import { ResponsiveDialog } from "@/features/ui/dialog/responsive-dialog";
import { TextInput } from "@/features/ui/input/text-input";
import { List } from "@/features/ui/list/list";
import { Loading } from "@/features/ui/loading/loading";
import { useToast } from "@/features/ui/toast";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HiWallet } from "react-icons/hi2";

export function LedgerAccountsOverview() {
  const expandedHeaderRef = useRef<HTMLDivElement>(null);
  const [isSticky, setExpandedHeaderElement] = useScrollPosition();
  const { data, isLoading, error, refetch } = useLedgerAccounts();
  const deleteAccount = useDeleteLedgerAccount();
  const cashCount = useCashCount();
  const toast = useToast();

  const [isAccountDialogOpen, setIsAccountDialogOpen] = useState(false);
  const [selectedAccount, setSelectedAccount] = useState<
    ILedgerAccount | undefined
  >(undefined);
  const [deleteTarget, setDeleteTarget] = useState<ILedgerAccount | null>(null);
  const [cashTarget, setCashTarget] = useState<ILedgerAccount | null>(null);
  const [actualBalance, setActualBalance] = useState("");

  useEffect(() => {
    if (expandedHeaderRef.current) {
      setExpandedHeaderElement(expandedHeaderRef.current);
    }
  }, [setExpandedHeaderElement]);

  const accounts = useMemo(() => data?.data ?? [], [data?.data]);

  const handleAddAccount = useCallback(() => {
    setSelectedAccount(undefined);
    setIsAccountDialogOpen(true);
  }, []);

  const handleEditAccount = useCallback((account: ILedgerAccount) => {
    setSelectedAccount(account);
    setIsAccountDialogOpen(true);
  }, []);

  const handleDeleteConfirm = useCallback(() => {
    if (!deleteTarget) return;
    deleteAccount.mutate(deleteTarget.id, {
      onSuccess: (result) => {
        if (!isOfflineMutationPlaceholder(result)) {
          toast.success("Account deleted");
        }
        setDeleteTarget(null);
      },
      onError: () => {
        toast.error("Failed to delete account");
      },
    });
  }, [deleteAccount, deleteTarget, toast]);

  return (
    <>
      <div ref={expandedHeaderRef} className="h-0" />

      <LedgerAccountsOverviewHeader
        onAddAccount={handleAddAccount}
        isSticky={isSticky}
      />

      <Container>
        {isLoading && accounts.length === 0 ? (
          <div className="flex items-center justify-center py-8">
            <Loading text="Loading accounts" />
          </div>
        ) : null}

        {error && accounts.length === 0 ? (
          <QueryErrorState
            title="Unable to load accounts"
            message={error.message}
            onRetry={() => void refetch()}
          />
        ) : null}

        {!isLoading && !error && accounts.length === 0 ? (
          <EmptyPage
            icon={HiWallet}
            emptyText="Create ING, N26, or a cash wallet to track transfers and balances."
            button={{
              buttonContent: "Add account",
              clicked: handleAddAccount,
            }}
          />
        ) : null}

        {accounts.length > 0 ? (
          <List data={accounts}>
            {(account) => (
              <LedgerAccountListItem
                account={account}
                onEdit={handleEditAccount}
                onCountCash={setCashTarget}
                onDelete={setDeleteTarget}
              />
            )}
          </List>
        ) : null}
      </Container>

      <AddOrEditLedgerAccountDialog
        open={isAccountDialogOpen}
        onOpenChange={(open) => {
          setIsAccountDialogOpen(open);
          if (!open) setSelectedAccount(undefined);
        }}
        account={selectedAccount}
      />

      <ResponsiveDialog
        open={cashTarget != null}
        onOpenChange={(open) => {
          if (!open) {
            setCashTarget(null);
            setActualBalance("");
          }
        }}
        title="Count my cash"
        content={
          <div className="space-y-3">
            <TextInput
              label="Cash in wallet"
              value={actualBalance}
              onChange={(value) => setActualBalance(String(value ?? ""))}
            />
            <Button
              clicked={() => {
                if (!cashTarget || !actualBalance.trim()) return;
                cashCount.mutate(
                  {
                    accountId: cashTarget.id,
                    input: { actualBalance: actualBalance.trim() },
                  },
                  {
                    onSuccess: () => {
                      setCashTarget(null);
                      setActualBalance("");
                    },
                  },
                );
              }}
            >
              Save
            </Button>
          </div>
        }
      />

      <DeleteDialog
        open={deleteTarget != null}
        onOpenChange={(open) => {
          if (!open) setDeleteTarget(null);
        }}
        title="Delete account"
        content={`Are you sure you want to delete "${deleteTarget?.name}"? Linked transactions will stay in your history but won't be tied to this account anymore.`}
        footerButtons={[
          {
            buttonContent: "Cancel",
            clicked: () => setDeleteTarget(null),
          },
          {
            buttonContent: "Delete",
            clicked: handleDeleteConfirm,
            variant: "danger",
          },
        ]}
      />
    </>
  );
}
