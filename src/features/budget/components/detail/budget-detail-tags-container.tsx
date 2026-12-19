import { useExchangeRatesForDates } from "@/features/currency/hooks/useExchangeRates";
import {
  extractUniqueTransactionDates,
  getTransactionAmountInCurrency,
} from "@/features/currency/services/conversion.service";
import { formatCurrency } from "@/features/currency/utils/currencyhelpers";
import type {
  IBudgetComparison,
  IBudgetMonthlyBreakdown,
  ITransaction,
} from "@/features/shared/validation/schemas";
import { useTags } from "@/features/tag/hooks/useTags";
import { Accordion } from "@/features/ui/accordion/accordion";
import { Dialog } from "@/features/ui/dialog/dialog/dialog";
import { List } from "@/features/ui/list/list";
import { ListItem } from "@/features/ui/list/list-item";
import { cn } from "@/features/util/cn";
import { formatDate } from "@/features/util/date/date-helpers";
import { useMemo, useState } from "react";
import { HiChevronRight, HiSquares2X2 } from "react-icons/hi2";
import {
  BudgetStatusIcon,
} from "./budget-status-badge";
import {
  getActualColor,
  getDifferenceColor,
  isBudgetViewPeriodEnded,
  narrowBudgetCategoryType,
  type IBudgetCategoryType,
} from "./budget-status";

type IDisplayItem = {
  id: string;
  tagId: string | null;
  categoryType?: "EXPENSE" | "INCOME" | null;
  expected: string;
  actual: string;
  difference: string;
  percentage: number;
  transactions: IBudgetComparison["items"][0]["transactions"];
};

type IBudgetDetailTagsContainerProps = {
  items: IBudgetComparison["items"];
  budget: IBudgetComparison["budget"];
  monthlyBreakdown?: IBudgetMonthlyBreakdown | null;
  onTransactionClick?: (transaction: ITransaction) => void;
};

export function BudgetDetailTagsContainer({
  items,
  budget,
  monthlyBreakdown,
  onTransactionClick,
}: IBudgetDetailTagsContainerProps) {
  const [selectedItem, setSelectedItem] = useState<IDisplayItem | null>(null);
  const [isTransactionsDialogOpen, setIsTransactionsDialogOpen] =
    useState(false);

  const { data: tagsData } = useTags();
  const tags = useMemo(() => tagsData?.data ?? [], [tagsData?.data]);

  const tagMap = useMemo(() => {
    const map = new Map<
      string,
      {
        name: string;
        color: string | null;
        emoticon: string | null;
        transactionType: "EXPENSE" | "INCOME";
      }
    >();
    tags.forEach((tag) => {
      map.set(tag.id, {
        name: tag.name,
        color: tag.color,
        emoticon: tag.emoticon,
        transactionType: tag.transactionType,
      });
    });
    return map;
  }, [tags]);

  // Normalize items to a common display shape; stable id = tagId or misc_${categoryType}
  const displayItems: IDisplayItem[] = useMemo(() => {
    if (monthlyBreakdown) {
      return monthlyBreakdown.items.map((mi) => ({
        id: mi.tagId ?? `misc_${mi.categoryType ?? "EXPENSE"}`,
        tagId: mi.tagId,
        categoryType: narrowBudgetCategoryType(mi.categoryType),
        expected: mi.expected,
        actual: mi.actual,
        difference: mi.difference,
        percentage: mi.percentage,
        transactions: mi.transactions,
      }));
    }

    return items.map((ic) => ({
      id:
        ic.item.tagId !== null
          ? ic.item.id
          : `misc_${ic.item.categoryType ?? "EXPENSE"}`,
      tagId: ic.item.tagId,
      categoryType: narrowBudgetCategoryType(ic.item.categoryType),
      expected: ic.expected,
      actual: ic.actual,
      difference: ic.difference,
      percentage: ic.percentage,
      transactions: ic.transactions,
    }));
  }, [items, monthlyBreakdown]);

  const groupedItems = useMemo(() => {
    const expenseItems: IDisplayItem[] = [];
    const incomeItems: IDisplayItem[] = [];

    displayItems.forEach((item) => {
      if (item.tagId === null) {
        if (item.categoryType === "INCOME") {
          incomeItems.push(item);
        } else {
          expenseItems.push(item);
        }
        return;
      }

      const tagInfo = tagMap.get(item.tagId);
      const transactionType = tagInfo?.transactionType;

      if (transactionType === "EXPENSE") {
        expenseItems.push(item);
      } else if (transactionType === "INCOME") {
        incomeItems.push(item);
      } else {
        expenseItems.push(item);
      }
    });

    // Tagged items first, misc last
    const sortTaggedFirst = (a: IDisplayItem, b: IDisplayItem) =>
      (a.tagId === null ? 1 : 0) - (b.tagId === null ? 1 : 0);
    expenseItems.sort(sortTaggedFirst);
    incomeItems.sort(sortTaggedFirst);

    return { expenseItems, incomeItems };
  }, [displayItems, tagMap]);

  const getTagDisplay = (item: IDisplayItem) => {
    if (item.tagId === null) {
      return {
        name:
          item.categoryType === "INCOME"
            ? "Miscellaneous (Income)"
            : "Miscellaneous (Expense)",
        color: null,
        emoticon: null,
      };
    }

    const tagInfo = tagMap.get(item.tagId);
    if (tagInfo) {
      return tagInfo;
    }

    const firstTx = item.transactions[0];
    return {
      name: firstTx?.primaryTag?.name ?? `Tag ${item.tagId}`,
      color: firstTx?.primaryTag?.color ?? null,
      emoticon: firstTx?.primaryTag?.emoticon ?? null,
    };
  };

  const openTransactionsDialog = (item: IDisplayItem) => {
    if (item.transactions.length === 0) {
      return;
    }
    setSelectedItem(item);
    setIsTransactionsDialogOpen(true);
  };

  const handleTransactionsDialogOpenChange = (open: boolean) => {
    setIsTransactionsDialogOpen(open);
    if (!open) {
      setSelectedItem(null);
    }
  };

  const resolvedSelectedItem = useMemo(() => {
    if (!selectedItem || !isTransactionsDialogOpen) return null;
    return (
      displayItems.find((item) => item.id === selectedItem.id) ?? selectedItem
    );
  }, [selectedItem, displayItems, isTransactionsDialogOpen]);

  const selectedTransactionDates = useMemo(
    () =>
      resolvedSelectedItem
        ? extractUniqueTransactionDates(resolvedSelectedItem.transactions)
        : [],
    [resolvedSelectedItem],
  );

  const { ratesByDate, isLoading: isLoadingRates } = useExchangeRatesForDates(
    isTransactionsDialogOpen ? selectedTransactionDates : [],
  );

  const handleTransactionClick = (tx: ITransaction) => {
    onTransactionClick?.(tx);
  };

  const isPeriodEnded = useMemo(
    () => isBudgetViewPeriodEnded(budget.endDate, monthlyBreakdown),
    [budget.endDate, monthlyBreakdown],
  );

  const renderBudgetItem = (
    item: IDisplayItem,
    categoryType: IBudgetCategoryType,
  ) => {
    const percentage = item.percentage;
    const tagDisplay = getTagDisplay(item);
    const hasTransactions = item.transactions.length > 0;
    const expectedAmount = parseFloat(item.expected);
    const actualAmount = parseFloat(item.actual);
    const differenceAmount = parseFloat(item.difference);
    const statusOptions = {
      transactionCount: item.transactions.length,
      isPeriodEnded,
      expectedAmount,
    };

    return (
      <div className="border-b border-border last:border-b-0">
        <ListItem
          className="flex-col overflow-hidden"
          clicked={
            hasTransactions ? () => openTransactionsDialog(item) : undefined
          }>
          <div className="flex items-center justify-between gap-4 w-full">
            <div className="flex items-center gap-3 flex-1 min-w-0 h-10">
              {tagDisplay.emoticon || tagDisplay.color ? (
                <div className="size-5 flex items-center justify-center shrink-0">
                  {tagDisplay.emoticon ? (
                    <span className="text-lg">{tagDisplay.emoticon}</span>
                  ) : (
                    <span
                      className="size-3 rounded-full block"
                      style={{ backgroundColor: tagDisplay.color ?? undefined }}
                    />
                  )}
                </div>
              ) : (
                <HiSquares2X2 className="size-5 shrink-0 text-text-muted" />
              )}
              <div className="flex-1 min-w-0">
                <div className="font-medium truncate">{tagDisplay.name}</div>
                <div className="text-xs text-text-muted">
                  {item.transactions.length} transaction
                  {item.transactions.length !== 1 ? "s" : ""}
                </div>
              </div>
            </div>
            <div className="flex items-stretch gap-4 sm:gap-6 overflow-x-auto">
              <div className="text-right min-w-[80px]">
                <div className="text-xs text-text-muted">Expected</div>
                <div className="text-sm font-medium">
                  {formatCurrency(item.expected, budget.currency)}
                </div>
              </div>
              <div className="text-right min-w-[80px]">
                <div className="text-xs text-text-muted">Actual</div>
                <div
                  className={cn(
                    "text-sm font-medium",
                    getActualColor(
                      actualAmount,
                      expectedAmount,
                      categoryType,
                    ),
                  )}>
                  {formatCurrency(item.actual, budget.currency)}
                </div>
              </div>
              <div className="text-right min-w-[80px]">
                <div className="text-xs text-text-muted">Difference</div>
                <div
                  className={cn(
                    "text-sm font-medium",
                    getDifferenceColor(differenceAmount, categoryType),
                  )}>
                  {formatCurrency(item.difference, budget.currency)}
                </div>
              </div>
              <div className="flex w-5 shrink-0 justify-center self-center">
                <BudgetStatusIcon
                  percentage={percentage}
                  categoryType={categoryType}
                  {...statusOptions}
                />
              </div>
              <div className="w-4 self-center">
                {hasTransactions && (
                  <HiChevronRight className="size-4 text-text-muted" />
                )}
              </div>
            </div>
          </div>
        </ListItem>
      </div>
    );
  };

  const selectedTagName = resolvedSelectedItem
    ? getTagDisplay(resolvedSelectedItem).name
    : "Transactions";

  return (
    <>
      <h3 className="text-lg font-semibold">Per-Tag Breakdown</h3>

      {groupedItems.expenseItems.length > 0 && (
        <Accordion
          title="Expense Tags"
          defaultOpen={true}>
          <List
            data={groupedItems.expenseItems}
            getItemKey={(item) => item.id}>
            {(item) => renderBudgetItem(item, "EXPENSE")}
          </List>
        </Accordion>
      )}

      {groupedItems.incomeItems.length > 0 && (
        <Accordion
          title="Income Tags"
          defaultOpen={true}>
          <List
            data={groupedItems.incomeItems}
            getItemKey={(item) => item.id}>
            {(item) => renderBudgetItem(item, "INCOME")}
          </List>
        </Accordion>
      )}

      <Dialog
        title={selectedTagName}
        open={isTransactionsDialogOpen}
        onOpenChange={handleTransactionsDialogOpenChange}
        size="lg"
        footerButtons={[
          {
            buttonContent: "Close",
            clicked: () => handleTransactionsDialogOpenChange(false),
          },
        ]}>
        {resolvedSelectedItem && (
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm text-text-muted">
              <span>
                {resolvedSelectedItem.transactions.length} transaction
                {resolvedSelectedItem.transactions.length !== 1 ? "s" : ""}
              </span>
              <span>
                {formatCurrency(resolvedSelectedItem.actual, budget.currency)}{" "}
                actual
              </span>
            </div>
            <List
              data={resolvedSelectedItem.transactions}
              getItemKey={(tx) => tx.id}>
              {(tx) => (
                <ListItem
                  className="p-2"
                  clicked={() => handleTransactionClick(tx)}>
                  <div className="flex items-center justify-between w-full gap-3">
                    <div className="flex-1 min-w-0">
                      <div className="text-sm font-medium truncate">
                        {tx.name}
                      </div>
                      <div className="text-xs text-text-muted">
                        {formatDate(tx.transactionDate)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <div className="text-sm font-medium">
                          {formatCurrency(tx.amount, tx.currency)}
                        </div>
                        {tx.currency !== budget.currency && (
                          <div className="text-xs text-text-muted">
                            {isLoadingRates
                              ? "…"
                              : (() => {
                                  const converted =
                                    getTransactionAmountInCurrency(
                                      tx.amount,
                                      tx.currency,
                                      budget.currency,
                                      tx.transactionDate,
                                      ratesByDate,
                                    );
                                  if (converted === null) {
                                    return "No exchange rate";
                                  }
                                  return formatCurrency(
                                    String(converted),
                                    budget.currency,
                                  );
                                })()}
                          </div>
                        )}
                      </div>
                      <HiChevronRight className="size-4 text-text-muted" />
                    </div>
                  </div>
                </ListItem>
              )}
            </List>
          </div>
        )}
      </Dialog>
    </>
  );
}
