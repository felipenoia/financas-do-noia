import { addMonths, currentMonthKey, type MonthKey } from "@/lib/dates";
import { restAsUser, type TestUser } from "./local-supabase";

// Dados de TESTE, criados pelo próprio usuário de teste (passam pelo RLS).
// As datas são relativas ao mês atual de São Paulo, para o teste valer em
// qualquer dia.

function day(month: MonthKey, dayOfMonth: number): string {
  return `${month}-${String(dayOfMonth).padStart(2, "0")}`;
}

export async function seedFinances(user: TestUser) {
  const rest = await restAsUser(user);
  const month = currentMonthKey();
  const previous = addMonths(month, -1);
  const categories = await rest.select<{ id: string; name: string }>(
    "categories",
    "select=id,name",
  );
  const category = (name: string) => {
    const found = categories.find((item) => item.name === name);
    if (!found) throw new Error(`Categoria inicial ausente: ${name}`);
    return found.id;
  };

  const [account] = await rest.insert("accounts", [
    {
      name: "Conta de teste",
      type: "checking",
      initial_balance_cents: 100000,
      initial_balance_date: day(previous, 1),
    },
  ]);
  if (!account) throw new Error("Conta de teste não criada");

  const base = { account_id: account.id };
  const paid = (date: string) => ({ status: "paid", paid_on: date, occurred_on: date });
  await rest.insert("transactions", [
    // Mês anterior: receitas 4.000, despesas 1.200 (uma pendente atrasada).
    {
      ...base,
      ...paid(day(previous, 5)),
      type: "income",
      amount_cents: 400000,
      description: "Salário anterior",
      category_id: category("Salário"),
    },
    {
      ...base,
      ...paid(day(previous, 15)),
      type: "expense",
      amount_cents: 100000,
      description: "Mercado anterior",
      category_id: category("Alimentação"),
    },
    {
      ...base,
      type: "expense",
      amount_cents: 20000,
      description: "Conta de luz",
      occurred_on: day(previous, 20),
      due_on: day(previous, 25),
      status: "pending",
      paid_on: null,
      category_id: category("Contas domésticas"),
    },
    // Mês atual: receitas 5.800 (800 pendentes), despesas 1.800 (1.500 pendentes).
    {
      ...base,
      ...paid(day(month, 5)),
      type: "income",
      amount_cents: 500000,
      description: "Salário do mês",
      category_id: category("Salário"),
    },
    {
      ...base,
      ...paid(day(month, 3)),
      type: "expense",
      amount_cents: 30000,
      description: "Feira",
      category_id: category("Alimentação"),
    },
    {
      ...base,
      type: "expense",
      amount_cents: 150000,
      description: "Aluguel",
      occurred_on: day(month, 1),
      due_on: day(month, 10),
      status: "pending",
      paid_on: null,
      category_id: category("Moradia"),
    },
    {
      ...base,
      type: "income",
      amount_cents: 80000,
      description: "Freela de site",
      occurred_on: day(month, 20),
      status: "pending",
      paid_on: null,
      category_id: category("Freelance"),
    },
  ]);
  return { month, previous };
}

/** Cria uma conta de teste pelo próprio usuário e devolve o id. */
export async function seedAccount(
  user: TestUser,
  name = "Conta de teste",
  initialBalanceCents = 0,
) {
  const rest = await restAsUser(user);
  const [account] = await rest.insert("accounts", [
    {
      name,
      type: "checking",
      initial_balance_cents: initialBalanceCents,
      initial_balance_date: day(currentMonthKey(), 1),
    },
  ]);
  if (!account) throw new Error("Conta de teste não criada");
  return account.id;
}
