import {
  ArrowDownLeft,
  ArrowLeftRight,
  ArrowUpRight,
  CreditCard,
  type LucideIcon,
} from "lucide-react";
import { MoneyText } from "@/components/shared/money-text";
import { formatDate } from "@/lib/dates";
import type { RecentTransaction, TransactionKind } from "../queries";

const kindDisplay: Record<
  TransactionKind,
  { icon: LucideIcon; label: string; tone: "income" | "expense" | "neutral"; sign: 1 | -1 }
> = {
  income: { icon: ArrowDownLeft, label: "Receita", tone: "income", sign: 1 },
  expense: { icon: ArrowUpRight, label: "Despesa", tone: "expense", sign: -1 },
  transfer: { icon: ArrowLeftRight, label: "Transferência", tone: "neutral", sign: 1 },
  invoice_payment: { icon: CreditCard, label: "Pagamento de fatura", tone: "neutral", sign: -1 },
};

type RecentTransactionsProps = { items: RecentTransaction[] };

export function RecentTransactions({ items }: RecentTransactionsProps) {
  return (
    <ul className="-mx-2 flex flex-col" aria-label="Últimas movimentações">
      {items.map((item) => {
        const display = kindDisplay[item.type];
        const Icon = display.icon;
        const detail =
          item.type === "transfer"
            ? `${item.accountName} → ${item.destinationAccountName ?? ""}`
            : [item.categoryName ?? display.label, item.accountName].filter(Boolean).join(" · ");
        return (
          <li key={item.id} className="flex items-center gap-3 rounded-xl px-2 py-2.5">
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-secondary">
              <Icon
                className="size-4 text-muted-foreground"
                aria-label={display.label}
                role="img"
              />
            </span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{item.description}</p>
              <p className="truncate text-xs text-muted-foreground">
                {formatDate(item.occurredOn)} · {detail}
              </p>
            </div>
            <div className="flex shrink-0 flex-col items-end">
              <MoneyText
                cents={display.sign * item.amountCents}
                tone={display.tone}
                className="text-sm"
              />
              {item.status === "pending" ? (
                <span className="text-xs text-muted-foreground">Pendente</span>
              ) : null}
            </div>
          </li>
        );
      })}
    </ul>
  );
}
