import { addMonths, currentMonthKey, type MonthKey } from "@/lib/dates";
import { todayIso } from "@/lib/dates";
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

/** As 11 tabelas com dados de cada usuário. */
export const PRIVATE_TABLES = [
  "profiles",
  "accounts",
  "categories",
  "transactions",
  "cards",
  "card_invoices",
  "card_purchases",
  "card_transactions",
  "import_batches",
  "financial_goals",
  "goal_contributions",
] as const;

export type PrivateTable = (typeof PRIVATE_TABLES)[number];

type Rest = Awaited<ReturnType<typeof restAsUser>>;

export function only<T>(rows: T[], what: string): T {
  const [first] = rows;
  if (!first) throw new Error(`${what} não encontrado`);
  return first;
}

export type SeededUser = {
  user: TestUser;
  rest: Rest;
  ids: Record<PrivateTable, string>;
};

/** Um registro em cada tabela privada, criado pelo próprio usuário (passa pelo RLS). */
export async function seedAllTables(user: TestUser): Promise<SeededUser> {
  const rest = await restAsUser(user);
  const today = todayIso();

  const account = only(
    await rest.insert("accounts", [
      { name: "Conta secreta A", type: "checking", initial_balance_date: today },
    ]),
    "conta",
  );
  const category = only(
    await rest.insert("categories", [{ name: "Categoria secreta A", kind: "expense" }]),
    "categoria",
  );
  const transaction = only(
    await rest.insert("transactions", [
      {
        account_id: account.id,
        category_id: category.id,
        type: "expense",
        amount_cents: 12345,
        description: "Despesa secreta A",
        occurred_on: today,
        status: "paid",
        paid_on: today,
      },
    ]),
    "movimentação",
  );
  const card = only(
    await rest.insert("cards", [
      {
        name: "Cartão secreto A",
        limit_cents: 500000,
        closing_day: 10,
        due_day: 20,
        payment_account_id: account.id,
      },
    ]),
    "cartão",
  );
  const purchaseId = await rest.rpc<string>("create_card_purchase", {
    p_card_id: card.id,
    p_category_id: category.id,
    p_description: "Compra secreta A",
    p_purchase_date: today,
    p_total_cents: 30000,
    p_installment_count: 3,
  });
  const goal = only(
    await rest.insert("financial_goals", [{ name: "Meta secreta A", target_cents: 100000 }]),
    "meta",
  );
  const contribution = only(
    await rest.insert("goal_contributions", [
      { goal_id: goal.id, kind: "deposit", amount_cents: 5000, occurred_on: today },
    ]),
    "aporte",
  );
  const batchId = await rest.rpc<string>("confirm_import", {
    p_account_id: account.id,
    p_file_name: "extrato-a.ofx",
    p_file_type: "ofx",
    p_file_sha256: "a".repeat(64),
    p_rows_total: 1,
    p_rows: [
      {
        type: "expense",
        amount_cents: 999,
        description: "Importada secreta A",
        occurred_on: today,
        category_id: category.id,
        external_id: "FITID-A-1",
        dedupe_hash: "b".repeat(64),
      },
    ],
  });
  const invoice = only(
    await rest.select<{ id: string }>("card_invoices", `select=id&card_id=eq.${card.id}`),
    "fatura",
  );
  const line = only(
    await rest.select<{ id: string }>(
      "card_transactions",
      `select=id&purchase_id=eq.${purchaseId}`,
    ),
    "parcela",
  );

  return {
    user,
    rest,
    ids: {
      profiles: user.id,
      accounts: account.id,
      categories: category.id,
      transactions: transaction.id,
      cards: card.id,
      card_invoices: invoice.id,
      card_purchases: purchaseId,
      card_transactions: line.id,
      import_batches: batchId,
      financial_goals: goal.id,
      goal_contributions: contribution.id,
    },
  };
}
