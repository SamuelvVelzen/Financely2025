import { useResponsive } from "@/features/shared/hooks/useResponsive";
import { Button } from "@/features/ui/button/button";
import { IconButton } from "@/features/ui/button/icon-button";
import { Container } from "@/features/ui/container/container";
import { cn } from "@/features/util/cn";
import { HiPlus, HiWallet } from "react-icons/hi2";

export type ILedgerAccountsOverviewHeaderProps = {
  onAddAccount: () => void;
  isSticky: boolean;
};

export function LedgerAccountsOverviewHeader({
  onAddAccount,
  isSticky,
}: ILedgerAccountsOverviewHeaderProps) {
  const { isMobile } = useResponsive();
  const buttonSize = isMobile ? "xs" : "sm";
  const addIconClass = isMobile ? "size-4" : isSticky ? "size-5" : "size-6";

  return (
    <Container className={cn("sticky z-10 top-0 transition-all")}>
      <div className="flex items-center justify-between gap-2 transition-all">
        <div className="flex gap-2 items-center shrink-0">
          <HiWallet
            className={cn(
              "shrink-0 transition-all",
              isSticky ? "size-5" : "size-6",
            )}
          />
          <span
            className={cn(
              "transition-all",
              isSticky ? "text-base font-semibold" : "text-xl font-bold",
            )}>
            Accounts
          </span>
        </div>

        <div className="flex gap-2 items-center min-w-0">
          {isMobile ? (
            <IconButton
              clicked={onAddAccount}
              variant="primary"
              size={buttonSize}
              ariaLabel="Add account">
              <HiPlus className={addIconClass} />
            </IconButton>
          ) : (
            <Button
              clicked={onAddAccount}
              variant="primary"
              size={buttonSize}>
              <HiPlus className={addIconClass} /> Add
            </Button>
          )}
        </div>
      </div>
    </Container>
  );
}