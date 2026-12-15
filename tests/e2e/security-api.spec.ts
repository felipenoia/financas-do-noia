import { randomUUID } from "node:crypto";
import { expect, test } from "@playwright/test";
import { todayIso } from "@/lib/dates";
import { signIn } from "./support/auth";
import {
  anonRequest,
  createConfirmedUser,
  restAsUser,
  type RawResponse,
  type TestUser,
} from "./support/local-supabase";

// Fase 12: ataques diretos à API REST do Supabase, como faria alguém que
// copiou o próprio token e monta as requisições à mão. B tenta ler, alterar,
// excluir e referenciar os dados de A, em todas as tabelas, views e funções.
// Os dados são de TESTE, criados por usuários de teste.

type Rest = Awaited<ReturnType<typeof restAsUser>>;

const TABLES = [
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

const VIEWS = [
  "account_balances",
  "monthly_summary",
  "monthly_account_summary",
  "invoice_totals",
  "card_limits",
  "goal_progress",
] as const;

type Table = (typeof TABLES)[number];

type Victim = {
  user: TestUser;
  rest: Rest;
  ids: Record<Table, string>;
};

function only<T>(rows: T[], what: string): T {
  const [first] = rows;
  if (!first) throw new Error(`${what} não encontrado`);
  return first;
}

/** A cria um conjunto de dados em todas as tabelas, pelo caminho normal (RLS). */
async function seedVictim(): Promise<Victim> {
  const user = await createConfirmedUser("Pessoa A");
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

/** Tudo o que A enxerga, para comparar antes e depois dos ataques. */
async function snapshot(victim: Victim) {
  const result: Record<string, unknown> = {};
  for (const name of [...TABLES, ...VIEWS]) {
    result[name] = await victim.rest.select(name, "select=*");
  }
  return JSON.stringify(result);
}

/** Uma resposta que não entregou nem gravou nada: erro HTTP, ou sucesso vazio. */
function expectNothing(response: RawResponse, what: string) {
  const empty =
    response.body === null ||
    (Array.isArray(response.body) && response.body.length === 0) ||
    response.body === "";
  expect(response.status >= 400 || empty, `${what}: ${JSON.stringify(response)}`).toBe(true);
}

function expectRefused(response: RawResponse, what: string, code?: string) {
  const detail = `${what}: ${JSON.stringify(response.body)}`;
  expect(response.status, detail).toBeGreaterThanOrEqual(400);
  if (code) expect((response.body as { code?: string } | null)?.code, detail).toBe(code);
}

/** Categorias iniciais do próprio atacante, para o ataque parar na regra certa. */
async function ownCategories(rest: Rest) {
  const rows = await rest.select<{ id: string; name: string }>("categories", "select=id,name");
  const find = (name: string) =>
    only(
      rows.filter((row) => row.name === name),
      name,
    ).id;
  return { income: find("Salário"), expense: find("Alimentação") };
}

function mentionsVictim(body: unknown, victim: Victim): boolean {
  const text = JSON.stringify(body);
  return Object.values(victim.ids).some((id) => text.includes(id)) || text.includes("secret");
}

const PATCHES: Record<Table, Record<string, unknown>> = {
  profiles: { full_name: "Invasor" },
  accounts: { name: "Invasor" },
  categories: { name: "Invasor" },
  transactions: { description: "Invasor", amount_cents: 1 },
  cards: { name: "Invasor", limit_cents: 1 },
  card_invoices: { due_date: "2030-01-01" },
  card_purchases: { description: "Invasor" },
  card_transactions: { description: "Invasor" },
  import_batches: { file_name: "invasor.ofx" },
  financial_goals: { name: "Invasor" },
  goal_contributions: { amount_cents: 1 },
};

test.describe("Ataques diretos à API com dois usuários", () => {
  let victim: Victim;
  let attacker: TestUser;
  let rest: Rest;
  let before: string;

  test.beforeAll(async () => {
    victim = await seedVictim();
    before = await snapshot(victim);
    attacker = await createConfirmedUser("Pessoa B");
    rest = await restAsUser(attacker);
  });

  test("B não lê dados de A em nenhuma tabela ou view", async () => {
    for (const table of TABLES) {
      const all = await rest.request("GET", `/rest/v1/${table}?select=*`);
      expect(all.status, table).toBe(200);
      expect(mentionsVictim(all.body, victim), `${table} sem filtro`).toBe(false);
      const byId = await rest.request(
        "GET",
        `/rest/v1/${table}?select=*&id=eq.${victim.ids[table]}`,
      );
      expectNothing(byId, `${table} pelo id de A`);
      const byUser = await rest.request(
        "GET",
        `/rest/v1/${table}?select=*&user_id=eq.${victim.user.id}`,
      );
      if (table !== "profiles") expectNothing(byUser, `${table} pelo user_id de A`);
    }
    for (const view of VIEWS) {
      const all = await rest.request("GET", `/rest/v1/${view}?select=*`);
      expect(all.status, view).toBe(200);
      expect(mentionsVictim(all.body, victim), view).toBe(false);
    }
  });

  test("B não altera nem exclui dados de A", async () => {
    const prefer = { Prefer: "return=representation" };
    for (const table of TABLES) {
      const path = `/rest/v1/${table}?id=eq.${victim.ids[table]}`;
      expectNothing(await rest.request("PATCH", path, PATCHES[table], prefer), `PATCH ${table}`);
      expectNothing(await rest.request("DELETE", path, undefined, prefer), `DELETE ${table}`);
      // Sem filtro: atinge só as linhas que B enxerga (as dele).
      await rest.request("PATCH", `/rest/v1/${table}?user_id=eq.${victim.user.id}`, PATCHES[table]);
    }
    expect(await snapshot(victim)).toBe(before);
  });

  test("B não grava em nome de A nem aponta para os registros de A", async () => {
    const a = victim.ids;
    const today = todayIso();
    const month = `${today.slice(0, 7)}-01`;
    const own = await ownCategories(rest);
    const income = {
      type: "income",
      amount_cents: 100,
      description: "Invasor",
      occurred_on: today,
      status: "paid",
      paid_on: today,
      category_id: own.income,
    };

    // Linhas em nome de A: barradas pelo RLS.
    const asVictim = { user_id: victim.user.id };
    const forged: Array<[string, Record<string, unknown>]> = [
      ["accounts", { ...asVictim, name: "Invasor", type: "checking", initial_balance_date: today }],
      ["categories", { ...asVictim, name: "Invasor", kind: "expense" }],
      ["financial_goals", { ...asVictim, name: "Invasor", target_cents: 100 }],
      ["transactions", { ...asVictim, ...income, account_id: a.accounts }],
    ];
    for (const [table, row] of forged) {
      expectRefused(await rest.request("POST", `/rest/v1/${table}`, row), `POST ${table}`, "42501");
    }

    // Linhas de B que apontam para registros de A: barradas pelas chaves (id, user_id).
    const pointing: Array<[string, Record<string, unknown>]> = [
      ["transactions", { ...income, account_id: a.accounts }],
      [
        "cards",
        {
          name: "Invasor",
          limit_cents: 100,
          closing_day: 1,
          due_day: 10,
          payment_account_id: a.accounts,
        },
      ],
      [
        "goal_contributions",
        { goal_id: a.financial_goals, kind: "deposit", amount_cents: 1, occurred_on: today },
      ],
      [
        "card_transactions",
        {
          card_id: a.cards,
          invoice_id: a.card_invoices,
          kind: "fee",
          amount_cents: 1,
          posted_on: today,
          description: "Invasor",
        },
      ],
      [
        "card_purchases",
        {
          card_id: a.cards,
          category_id: own.expense,
          description: "Invasor",
          purchase_date: today,
          total_cents: 100,
          installment_count: 1,
        },
      ],
      [
        "card_invoices",
        {
          card_id: a.cards,
          reference_month: month,
          closing_date: month,
          due_date: today === month ? `${today.slice(0, 7)}-02` : today,
        },
      ],
      [
        "import_batches",
        {
          account_id: a.accounts,
          file_name: "x.ofx",
          file_type: "ofx",
          file_sha256: "c".repeat(64),
        },
      ],
    ];
    for (const [table, row] of pointing) {
      expectRefused(
        await rest.request("POST", `/rest/v1/${table}`, row),
        `POST ${table} apontando para A`,
        "23503",
      );
    }

    // Movimentação na conta de B com a categoria de A: B nem enxerga a categoria.
    const [ownAccount] = await rest.insert("accounts", [
      { name: "Conta B", type: "checking", initial_balance_date: today },
    ]);
    if (!ownAccount) throw new Error("Conta de B não criada");
    expectRefused(
      await rest.request("POST", "/rest/v1/transactions", {
        ...income,
        account_id: ownAccount.id,
        type: "expense",
        category_id: a.categories,
      }),
      "movimentação com categoria de A",
    );
    // Passar a própria conta para o nome de A.
    expectRefused(
      await rest.request("PATCH", `/rest/v1/accounts?id=eq.${ownAccount.id}`, {
        user_id: victim.user.id,
      }),
      "mudar o dono da conta",
      "42501",
    );
    expect(await snapshot(victim)).toBe(before);
  });

  test("B não usa as funções do banco contra os dados de A", async () => {
    const a = victim.ids;
    const today = todayIso();
    const own = await ownCategories(rest);
    const calls: Array<[string, Record<string, unknown>]> = [
      ["undo_import", { p_batch_id: a.import_batches }],
      ["remove_kept_import_rows", { p_batch_id: a.import_batches }],
      ["cancel_card_purchase", { p_purchase_id: a.card_purchases }],
      ["delete_card_purchase", { p_purchase_id: a.card_purchases }],
      ["create_purchase_installments", { p_purchase_id: a.card_purchases }],
      [
        "update_card_purchase",
        {
          p_purchase_id: a.card_purchases,
          p_card_id: a.cards,
          p_category_id: a.categories,
          p_description: "Invasor",
          p_purchase_date: today,
          p_total_cents: 1,
          p_installment_count: 1,
          p_notes: null,
        },
      ],
      [
        "create_card_purchase",
        {
          p_card_id: a.cards,
          p_category_id: own.expense,
          p_description: "Invasor",
          p_purchase_date: today,
          p_total_cents: 100,
          p_installment_count: 1,
          p_notes: null,
        },
      ],
      ["ensure_card_invoice", { p_card_id: a.cards, p_reference_month: `${today.slice(0, 7)}-01` }],
      ["card_reference_month_for", { p_card_id: a.cards, p_date: today }],
      [
        "confirm_import",
        {
          p_account_id: a.accounts,
          p_file_name: "x.ofx",
          p_file_type: "ofx",
          p_file_sha256: "d".repeat(64),
          p_rows_total: 1,
          p_rows: [
            {
              type: "income",
              amount_cents: 1,
              description: "Invasor",
              occurred_on: today,
              category_id: null,
              external_id: null,
              dedupe_hash: "e".repeat(64),
            },
          ],
        },
      ],
      [
        "confirm_card_import",
        {
          p_card_id: a.cards,
          p_invoice_month: `${today.slice(0, 7)}-01`,
          p_file_name: "x.ofx",
          p_file_type: "ofx",
          p_file_sha256: "f".repeat(64),
          p_rows_total: 1,
          p_rows: [
            {
              action: "purchase",
              amount_cents: 100,
              description: "Invasor",
              posted_on: today,
              category_id: own.expense,
              external_id: null,
              dedupe_hash: "e".repeat(64),
              installment_number: null,
              installment_count: null,
              purchase_id: null,
            },
          ],
        },
      ],
    ];
    for (const [name, args] of calls) {
      const response = await rest.request("POST", `/rest/v1/rpc/${name}`, args);
      expectNothing(response, `rpc ${name}`);
      expect(mentionsVictim(response.body, victim), `rpc ${name} revela dados`).toBe(false);
    }
    // Para B, a fatura de A responde igual a uma fatura que não existe.
    const closed = await rest.request("POST", "/rest/v1/rpc/invoice_is_closed", {
      p_invoice_id: a.card_invoices,
    });
    const missing = await rest.request("POST", "/rest/v1/rpc/invoice_is_closed", {
      p_invoice_id: randomUUID(),
    });
    expect(closed).toEqual(missing);
    const history = await rest.request("POST", "/rest/v1/rpc/balance_history", {
      p_first_month: `${today.slice(0, 7)}-01`,
      p_last_month: `${today.slice(0, 7)}-01`,
      p_account_id: a.accounts,
    });
    expect(mentionsVictim(history.body, victim)).toBe(false);
    expect(JSON.stringify(history.body)).not.toMatch(/12345|999/);
    expect(await snapshot(victim)).toBe(before);
  });

  test("sem login, nada é lido nem gravado", async () => {
    for (const name of [...TABLES, ...VIEWS]) {
      expectNothing(await anonRequest("GET", `/rest/v1/${name}?select=*`), `anon GET ${name}`);
    }
    expectRefused(
      await anonRequest("POST", "/rest/v1/accounts", {
        user_id: victim.user.id,
        name: "Invasor",
        type: "checking",
        initial_balance_date: todayIso(),
      }),
      "anon POST accounts",
    );
    expectRefused(
      await anonRequest("POST", "/rest/v1/rpc/undo_import", {
        p_batch_id: victim.ids.import_batches,
      }),
      "anon rpc",
    );
    expect(await snapshot(victim)).toBe(before);
  });

  test("token adulterado e API administrativa são recusados", async () => {
    const [header, payload, signature] = rest.token.split(".");
    if (!header || !payload || !signature) throw new Error("Token inesperado");
    const claims = JSON.parse(Buffer.from(payload, "base64url").toString()) as Record<
      string,
      unknown
    >;
    const forgedPayload = Buffer.from(JSON.stringify({ ...claims, sub: victim.user.id })).toString(
      "base64url",
    );
    const noneHeader = Buffer.from(JSON.stringify({ alg: "none", typ: "JWT" })).toString(
      "base64url",
    );
    const forged = [`${header}.${forgedPayload}.${signature}`, `${noneHeader}.${forgedPayload}.`];
    for (const token of forged) {
      const response = await anonRequest("GET", "/rest/v1/accounts?select=*", undefined, token);
      expectRefused(response, "token adulterado");
      expect(mentionsVictim(response.body, victim)).toBe(false);
    }

    // O token de um usuário comum não abre a API administrativa do Auth.
    expectRefused(await rest.request("GET", "/auth/v1/admin/users"), "listar usuários");
    expectRefused(
      await rest.request("DELETE", `/auth/v1/admin/users/${victim.user.id}`),
      "excluir A",
    );
    expectRefused(
      await rest.request("PUT", `/auth/v1/admin/users/${victim.user.id}`, {
        password: "x".repeat(12),
      }),
      "trocar a senha de A",
    );
    // A troca de e-mail e senha pelo próprio token só vale para o próprio B.
    const self = await rest.request("GET", "/auth/v1/user");
    expect(JSON.stringify(self.body)).not.toContain(victim.user.id);
    expect(await snapshot(victim)).toBe(before);
  });

  test("as páginas de A não abrem para B", async ({ page }) => {
    await signIn(page, attacker);
    const pages = [
      `/contas/${victim.ids.accounts}`,
      `/cartoes/${victim.ids.cards}`,
      `/metas/${victim.ids.financial_goals}`,
    ];
    for (const path of pages) {
      await page.goto(path);
      await expect(page.getByText("Página não encontrada")).toBeVisible();
      await expect(page.getByText(/secret/i)).toHaveCount(0);
    }
  });
});
