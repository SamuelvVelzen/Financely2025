import type { ILedgerAccount } from "@/features/shared/validation/schemas";

export function formatLedgerAccountKind(kind: ILedgerAccount["kind"]): string {
  const lower = kind.toLowerCase();
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}