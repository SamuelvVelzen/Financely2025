import { useOrderedData } from "@/features/shared/hooks/use-ordered-data";
import { useScrollPosition } from "@/features/shared/hooks/use-scroll-position";
import { useResponsive } from "@/features/shared/hooks/useResponsive";
import { isOfflineMutationPlaceholder } from "@/features/shared/offline/offline-mutation-errors";
import type { ITransferDirection } from "@/features/shared/validation/enums";
import type {
  ICurrency,
  IPaymentMethod,
  ITransaction,
  ITransactionType,
} from "@/features/shared/validation/schemas";
import { SubscriptionDetectionDialog } from "@/features/subscription/components/subscription-detection-dialog";
import { useTags } from "@/features/tag/hooks/useTags";
import { useTransactionBulkSelection } from "@/features/transaction/hooks/use-transaction-bulk-selection";
import { useTransactionFilterProps } from "@/features/transaction/hooks/use-transaction-filter-props";
import { useTransactionViewMode } from "@/features/transaction/hooks/use-transaction-view-mode";
import { useTransactionFilters } from "@/features/transaction/hooks/useTransactionFilters";
import {
  useDeleteTransaction,
  useInfiniteTransactions,
} from "@/features/transaction/hooks/useTransactions";
import {
  useBulkDeleteTransactions,
  useBulkUpdateTransactionType,
} from "@/features/transaction/hooks/useTransfers";
import { calculateFilterCount } from "@/features/transaction/utils/filter-count";
import type { ITransactionFilterState } from "@/features/transaction/utils/transaction-filter-model";
import { serializeFilterStateToQuery } from "@/features/transaction/utils/transaction-filter-model";
import type { ITransactionFilterQueryParams } from "@/features/transaction/utils/transaction-filter-query-schema";
import type { ITransactionsQuery } from "@/features/transaction/validation/schemas";
import { Container } from "@/features/ui/container/container";
import { EmptyPage } from "@/features/ui/container/empty-container";
import { QueryErrorState } from "@/features/ui/container/query-error-state";
import { DeleteDialog } from "@/features/ui/dialog/delete-dialog";
import { Loading } from "@/features/ui/loading/loading";
import { useToast } from "@/features/ui/toast";
import { useDebouncedValue } from "@/features/util/use-debounced-value";
import { useActiveWorkspaceId } from "@/features/workspace/active-workspace-context";
import { workspaceIdToRouteParam } from "@/features/workspace/workspace-id";
import { useNavigate } from "@tanstack/react-router";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { HiArrowsRightLeft } from "react-icons/hi2";
import { exportTransactionsToCsv } from "../utils/export-csv";
import { AddOrEditTransactionDialog } from "./add-or-edit-transaction-dialog";
import { AllocateRefundDialog } from "./allocate-refund-dialog";
import { CreateLinkedTransferDialog } from "./create-linked-transfer-dialog";
import { OpenTransactionByIdDialog } from "./open-transaction-by-id-dialog";
import { TransactionBulkActionsBar } from "./transaction-bulk-actions-bar";
import { TransactionListGrouped } from "./transaction-list-grouped";
import { TransactionOverviewHeader } from "./transaction-overview-header";
import { TransactionTable } from "./transaction-table";
import { TripSummaryCard } from "./trip-summary-card";

const PAGE_SIZE = 20;

interface ITransactionOverviewProps {
  initialState?: Partial<ITransactionFilterState>;
  /** Open the create-transaction dialog once (e.g. PWA shortcut). */
  autoOpenCreate?: boolean;
}

export function TransactionOverview({
  initialState,
  autoOpenCreate = false,
}: ITransactionOverviewProps) {
  const navigate = useNavigate();
  const workspaceId = useActiveWorkspaceId();
  const workspaceRouteParam = workspaceIdToRouteParam(workspaceId);
  const { isMobile } = useResponsive();
  const expandedHeaderRef = useRef<HTMLDivElement>(null);
  const [isSticky, setExpandedHeaderElement] = useScrollPosition();
  const [isFilterSheetOpen, setIsFilterSheetOpen] = useState(false);

  const { layout, showDescriptions, setLayout, setShowDescriptions } =
    useTransactionViewMode(workspaceId);

  // Use shared filter state hook (includes form)
  const {
    filterState,
    form,
    setDateFilter,
    setPriceFilter,
    setTagFilter,
    setSearchQuery,
    setTransactionTypeFilter,
    setPaymentMethodFilter,
    setCurrencyFilter,
    clearAllFilters,
    hasActiveFilters,
  } = useTransactionFilters({ initialState });

  // Calculate filter count for sticky header
  const filterCount = useMemo(
    () => calculateFilterCount(filterState),
    [filterState],
  );

  // Set up scroll detection for expanded header
  useEffect(() => {
    if (expandedHeaderRef.current) {
      setExpandedHeaderElement(expandedHeaderRef.current);
    }
  }, [setExpandedHeaderElement]);

  const searchQuery = form.watch("searchQuery") ?? "";

  // Debounce filter state for URL updates to avoid excessive navigation
  const debouncedFilterState = useDebouncedValue(filterState, 300);

  // Sync filter state changes to query params
  useEffect(() => {
    const queryParams = serializeFilterStateToQuery(debouncedFilterState);
    navigate({
      to: "/$workspaceId/transactions",
      params: { workspaceId: workspaceRouteParam },
      search: queryParams as ITransactionFilterQueryParams,
      replace: true, // Use replace to avoid cluttering browser history
    });
  }, [debouncedFilterState, navigate, workspaceId, workspaceRouteParam]);

  // Build query with all filters (backend filtering) - no page param for infinite query
  const query = useMemo((): Omit<ITransactionsQuery, "page"> => {
    // Transaction type logic: if both selected or empty, send undefined (show all)
    // If only one selected, send that single type
    let typeFilter: ITransactionsQuery["type"] = undefined;
    if (filterState.transactionTypeFilter.length === 1) {
      const single = filterState.transactionTypeFilter[0];
      if (
        single === "EXPENSE" ||
        single === "INCOME" ||
        single === "TRANSFER"
      ) {
        typeFilter = single;
      }
    }

    return {
      limit: PAGE_SIZE,
      // Date filter
      from:
        filterState.dateFilter.type !== "allTime"
          ? filterState.dateFilter.from
          : undefined,
      to:
        filterState.dateFilter.type !== "allTime"
          ? filterState.dateFilter.to
          : undefined,
      // Transaction type filter
      type: typeFilter,
      // Tag filter
      tagIds:
        filterState.tagFilter.length > 0 ? filterState.tagFilter : undefined,
      // Search filter
      q: filterState.searchQuery.trim() || undefined,
      // Amount filter
      minAmount: filterState.priceFilter.min?.toString(),
      maxAmount: filterState.priceFilter.max?.toString(),
      // Payment method filter
      paymentMethod:
        filterState.paymentMethodFilter.length > 0
          ? (filterState.paymentMethodFilter as IPaymentMethod[])
          : undefined,
      // Currency filter
      currency:
        filterState.currencyFilter.length > 0
          ? (filterState.currencyFilter as ICurrency[])
          : undefined,
    };
  }, [filterState]);

  // Debounce query to reduce API calls during rapid filter changes
  const debouncedQuery = useDebouncedValue(query, 300);

  // Fetch transactions with infinite scroll (both expenses and incomes)
  const {
    data,
    isLoading,
    error,
    refetch,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
  } = useInfiniteTransactions(debouncedQuery);

  // Flatten all pages into a single array
  const transactions = useMemo(() => {
    return data?.pages.flatMap((page) => page.data) ?? [];
  }, [data]);

  const visibleTransactionIds = useMemo(
    () => transactions.map((transaction) => transaction.id),
    [transactions],
  );

  const {
    selectedIds,
    selectedIdList,
    selectedCount,
    toggle: toggleBulkSelect,
    isSelected: isBulkSelected,
    onSelectionChange: onBulkSelectionChange,
    clear: clearBulkSelection,
    selectAllVisible,
    allVisibleSelected,
  } = useTransactionBulkSelection(visibleTransactionIds);

  const { mutate: deleteTransaction } = useDeleteTransaction();
  const { mutate: bulkDeleteTransactions, isPending: isBulkDeletePending } =
    useBulkDeleteTransactions();
  const { mutate: bulkUpdateType, isPending: isBulkUpdatePending } =
    useBulkUpdateTransactionType();
  const toast = useToast();
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [isBulkDeleteDialogOpen, setIsBulkDeleteDialogOpen] = useState(false);
  const [isTransactionDialogOpen, setIsTransactionDialogOpen] =
    useState(autoOpenCreate);
  const [isLinkedTransferDialogOpen, setIsLinkedTransferDialogOpen] =
    useState(false);
  const [isDetectDialogOpen, setIsDetectDialogOpen] = useState(false);
  const [isAllocateRefundDialogOpen, setIsAllocateRefundDialogOpen] =
    useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<
    ITransaction | undefined
  >(undefined);
  const [allocateRefundTransaction, setAllocateRefundTransaction] =
    useState<ITransaction | null>(null);
  const [expenseToOpenId, setExpenseToOpenId] = useState<string | null>(null);

  // Tags for filter dropdown
  const { data: tagsData } = useTags();
  const tags = tagsData?.data ?? [];
  const orderedTags = useOrderedData(tags);

  const handleCreateTransaction = useCallback(() => {
    setSelectedTransaction(undefined);
    setIsTransactionDialogOpen(true);
  }, []);

  const handleStickyFiltersClick = () => {
    if (isMobile) {
      // On mobile, open the filter sheet
      setIsFilterSheetOpen(true);
    } else {
      // On desktop, scroll to top to show the filter dropdown
      expandedHeaderRef.current?.scrollIntoView({ behavior: "smooth" });
    }
  };

  const handleEditTransaction = (transaction: ITransaction) => {
    setSelectedTransaction(transaction);
    setIsTransactionDialogOpen(true);
  };

  const handleAllocateRefund = (transaction: ITransaction) => {
    setAllocateRefundTransaction(transaction);
    setIsAllocateRefundDialogOpen(true);
  };

  const handleDeleteClick = (transaction: ITransaction) => {
    setSelectedTransaction(transaction);
    setIsDeleteDialogOpen(true);
  };

  const handleDeleteConfirm = () => {
    if (selectedTransaction) {
      deleteTransaction(selectedTransaction.id, {
        onSuccess: (data) => {
          setIsDeleteDialogOpen(false);
          setSelectedTransaction(undefined);
          if (!isOfflineMutationPlaceholder(data)) {
            toast.success(
              `${selectedTransaction.type === "EXPENSE" ? "Expense" : "Income"} deleted successfully`,
            );
          }
        },
        onError: () => {
          toast.error("Failed to delete transaction");
        },
      });
    }
  };

  const handleDeleteCancel = () => {
    setIsDeleteDialogOpen(false);
    setSelectedTransaction(undefined);
  };

  const handleBulkDeleteClick = useCallback(() => {
    setIsBulkDeleteDialogOpen(true);
  }, []);

  const handleBulkDeleteConfirm = useCallback(() => {
    if (selectedIdList.length === 0) {
      return;
    }
    bulkDeleteTransactions(
      { transactionIds: selectedIdList },
      {
        onSuccess: (result) => {
          setIsBulkDeleteDialogOpen(false);
          clearBulkSelection();
          if (result.deleted > 0) {
            toast.success(
              `Deleted ${result.deleted} transaction${result.deleted === 1 ? "" : "s"}`,
            );
          }
          if (result.errors.length > 0) {
            toast.error(
              `Could not delete ${result.errors.length} transaction${result.errors.length === 1 ? "" : "s"}`,
            );
          }
        },
        onError: () => {
          toast.error("Failed to delete selected transactions");
        },
      },
    );
  }, [bulkDeleteTransactions, clearBulkSelection, selectedIdList, toast]);

  const handleBulkChangeType = useCallback(
    (type: ITransactionType, transferDirection?: ITransferDirection | null) => {
      if (selectedIdList.length === 0) {
        return;
      }
      bulkUpdateType(
        {
          transactionIds: selectedIdList,
          type,
          transferDirection:
            type === "TRANSFER" ? (transferDirection ?? undefined) : undefined,
        },
        {
          onSuccess: (result) => {
            clearBulkSelection();
            toast.success(
              `Updated ${result.updated} transaction${result.updated === 1 ? "" : "s"}`,
            );
          },
          onError: () => {
            toast.error("Failed to update selected transactions");
          },
        },
      );
    },
    [bulkUpdateType, clearBulkSelection, selectedIdList, toast],
  );

  const bulkActionsPending = isBulkDeletePending || isBulkUpdatePending;

  const isEmpty = useMemo(() => {
    return transactions.length === 0 && !hasActiveFilters;
  }, [transactions, hasActiveFilters]);

  const isEmptyWithFilters = useMemo(() => {
    return transactions.length === 0 && hasActiveFilters;
  }, [transactions, hasActiveFilters]);

  const showTransactionsLoading = isLoading && transactions.length === 0;
  const showTransactionsError = Boolean(error) && transactions.length === 0;
  const hasTransactions = transactions.length > 0;

  const handleCsvExport = useCallback(() => {
    exportTransactionsToCsv(
      transactions,
      ["Name", "Amount", "Date", "Description", "Tags", "Type"],
      "transactions",
    );
  }, [transactions]);

  const handleCsvImportClick = useCallback(() => {
    navigate({
      to: "/$workspaceId/transactions/import",
      params: { workspaceId: workspaceRouteParam },
    });
  }, [navigate, workspaceRouteParam]);

  // Group filter props using hook
  const filterProps = useTransactionFilterProps(
    filterState,
    form,
    {
      setDateFilter,
      setPriceFilter,
      setSearchQuery,
      setTagFilter,
      setTransactionTypeFilter,
      setPaymentMethodFilter,
      setCurrencyFilter,
      clearAllFilters,
    },
    orderedTags,
    {
      filterSheetOpen: isFilterSheetOpen,
      onFilterSheetOpenChange: setIsFilterSheetOpen,
    },
    hasActiveFilters,
  );

  // Group action handlers
  const actions = useMemo(
    () => ({
      onCreateTransaction: handleCreateTransaction,
      onCreateLinkedTransfer: () => setIsLinkedTransferDialogOpen(true),
      onCsvImportClick: handleCsvImportClick,
      onCsvExportClick: handleCsvExport,
      onDetectSubscriptions: () => setIsDetectDialogOpen(true),
    }),
    [handleCreateTransaction, handleCsvImportClick, handleCsvExport],
  );

  return (
    <>
      {/* Sentinel element - used to detect when header should become sticky */}
      <div ref={expandedHeaderRef} className="h-0" />

      <TransactionOverviewHeader
        filterProps={filterProps}
        actions={actions}
        isSticky={isSticky}
        filterCount={filterCount}
        onFiltersClick={handleStickyFiltersClick}
        viewMode={{
          layout,
          showDescriptions,
          onLayoutChange: setLayout,
          onShowDescriptionsChange: setShowDescriptions,
        }}
      />

      <Container>
        {filterState.tagFilter.length > 0 ? (
          <TripSummaryCard
            tagIds={filterState.tagFilter}
            from={
              filterState.dateFilter.type !== "allTime"
                ? filterState.dateFilter.from
                : undefined
            }
            to={
              filterState.dateFilter.type !== "allTime"
                ? filterState.dateFilter.to
                : undefined
            }
          />
        ) : null}

        {showTransactionsLoading && (
          <div className="flex items-center justify-center">
            <Loading text="Loading transactions" />
          </div>
        )}

        {showTransactionsError && (
          <QueryErrorState
            title="Unable to load transactions"
            message={error?.message ?? "Could not load transactions"}
            onRetry={() => void refetch()}
          />
        )}

        {isEmpty && !showTransactionsLoading && !showTransactionsError && (
          <EmptyPage
            icon={HiArrowsRightLeft}
            emptyText={
              "No transactions yet. Start by adding your first expense or income."
            }
            button={{
              buttonContent: "Add transaction",
              clicked: handleCreateTransaction,
            }}
          ></EmptyPage>
        )}

        {isEmptyWithFilters &&
          !showTransactionsLoading &&
          !showTransactionsError && (
            <EmptyPage
              icon={HiArrowsRightLeft}
              emptyText={
                "No transactions match your filters. Try adjusting your search criteria or clearing your filters."
              }
              button={{
                buttonContent: "Clear filters",
                clicked: clearAllFilters,
              }}
            />
          )}

        {hasTransactions ? (
          <div className="flex flex-col gap-3">
            <TransactionBulkActionsBar
              selectedCount={selectedCount}
              visibleCount={visibleTransactionIds.length}
              allVisibleSelected={allVisibleSelected}
              onClear={clearBulkSelection}
              onSelectAllVisible={selectAllVisible}
              onDelete={handleBulkDeleteClick}
              onChangeType={handleBulkChangeType}
              pending={bulkActionsPending}
            />
            {layout === "list" ? (
              <TransactionListGrouped
                data={transactions}
                searchQuery={searchQuery}
                showDescription={showDescriptions}
                onDelete={handleDeleteClick}
                onEdit={handleEditTransaction}
                onAllocateRefund={handleAllocateRefund}
                hasNextPage={hasNextPage}
                isFetchingNextPage={isFetchingNextPage}
                fetchNextPage={fetchNextPage}
                isSelected={isBulkSelected}
                onToggleSelect={toggleBulkSelect}
              />
            ) : (
              <TransactionTable
                data={transactions}
                searchQuery={searchQuery}
                onDelete={handleDeleteClick}
                onEdit={handleEditTransaction}
                onAllocateRefund={handleAllocateRefund}
                hasNextPage={hasNextPage}
                isFetchingNextPage={isFetchingNextPage}
                fetchNextPage={fetchNextPage}
                selectedKeys={selectedIds}
                onSelectionChange={onBulkSelectionChange}
              />
            )}
          </div>
        ) : null}
      </Container>

      <AddOrEditTransactionDialog
        open={isTransactionDialogOpen}
        onOpenChange={setIsTransactionDialogOpen}
        transaction={selectedTransaction}
      />

      <CreateLinkedTransferDialog
        open={isLinkedTransferDialogOpen}
        onOpenChange={setIsLinkedTransferDialogOpen}
      />

      <AllocateRefundDialog
        open={isAllocateRefundDialogOpen}
        onOpenChange={(open) => {
          setIsAllocateRefundDialogOpen(open);
          if (!open) {
            setAllocateRefundTransaction(null);
          }
        }}
        transaction={allocateRefundTransaction}
        onSaved={(updated) => setAllocateRefundTransaction(updated)}
        onOpenTransaction={setExpenseToOpenId}
      />
      <OpenTransactionByIdDialog
        transactionId={expenseToOpenId}
        onOpenChange={(open) => {
          if (!open) {
            setExpenseToOpenId(null);
          }
        }}
      />
      <DeleteDialog
        title={`Delete ${
          selectedTransaction?.type === "EXPENSE"
            ? "Expense"
            : selectedTransaction?.type === "INCOME"
              ? "Income"
              : "Transfer"
        }`}
        content={`Are you sure you want to delete "${selectedTransaction?.name}"? This action cannot be undone.`}
        open={isDeleteDialogOpen}
        onOpenChange={setIsDeleteDialogOpen}
        footerButtons={[
          {
            buttonContent: "Cancel",
            clicked: handleDeleteCancel,
          },
          {
            buttonContent: "Delete",
            clicked: handleDeleteConfirm,
            variant: "danger",
          },
        ]}
      />

      <DeleteDialog
        title="Delete selected transactions"
        content={`Are you sure you want to delete ${selectedCount} selected transaction${selectedCount === 1 ? "" : "s"}? Linked transfer pairs are removed together. This cannot be undone.`}
        open={isBulkDeleteDialogOpen}
        onOpenChange={setIsBulkDeleteDialogOpen}
        footerButtons={[
          {
            buttonContent: "Cancel",
            clicked: () => setIsBulkDeleteDialogOpen(false),
          },
          {
            buttonContent: "Delete",
            clicked: handleBulkDeleteConfirm,
            variant: "danger",
          },
        ]}
      />

      <SubscriptionDetectionDialog
        open={isDetectDialogOpen}
        onOpenChange={setIsDetectDialogOpen}
      />
    </>
  );
}
