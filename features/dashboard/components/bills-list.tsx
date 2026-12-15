import Link from "next/link";
import { MoneyText } from "@/components/shared/money-text";
import { formatDate } from "@/lib/dates";
import { cn } from "@/lib/utils";
import type { BillsOverview } from "../queries";

type BillsListProps = {
  title: string;
  /** Texto quando não há nada pendente. */
  emptyText: string;
  bills: BillsOverview;
  tone: "income" | "expense";
};

/** Contas a pagar ou a receber até o fim do mês escolhido, inclusive atrasadas. */
export function BillsList({ title, emptyText, bills, tone }: BillsListProps) {
  return (
    <section aria-label={title} className="rounded-2xl border bg-card p-5 md:p-6">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-base font-semibold">{title}</h2>
        {bills.count > 0 ? <MoneyText cents={bills.totalCents} tone={tone} /> : null}
      </div>
      {bills.count > 0 ? (
        <p className="mt-1 text-xs text-muted-foreground">
          {bills.count} {bills.count === 1 ? "pendência" : "pendências"}
          {bills.overdueCount > 0
            ? `, ${bills.overdueCount} ${bills.overdueCount === 1 ? "atrasada" : "atrasadas"}`
            : ""}
        </p>
      ) : null}

      {bills.count === 0 ? (
        <p className="mt-4 text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="mt-4 flex flex-col gap-3">
          {bills.items.map((bill) => (
            <li key={bill.id} className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium">
                  {bill.href ? (
                    <Link href={bill.href} className="hover:underline">
                      {bill.description}
                    </Link>
                  ) : (
                    bill.description
                  )}
                </p>
                <p
                  className={cn(
                    "text-xs",
                    bill.overdue ? "font-medium text-expense" : "text-muted-foreground",
                  )}
                >
                  {bill.overdue ? "Atrasada desde " : "Vence em "}
                  {formatDate(bill.dueOn)}
                  {bill.categoryName ? ` · ${bill.categoryName}` : ""}
                </p>
              </div>
              <MoneyText cents={bill.amountCents} className="shrink-0 text-sm" />
            </li>
          ))}
          {bills.count > bills.items.length ? (
            <li className="text-xs text-muted-foreground">
              E mais {bills.count - bills.items.length}.
            </li>
          ) : null}
        </ul>
      )}
    </section>
  );
}
