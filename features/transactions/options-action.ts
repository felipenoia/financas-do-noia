"use server";

import { getTransactionFormOptions, type TransactionFormOptions } from "./queries";

/**
 * Carrega contas e categorias quando a folha de lançamento rápido abre.
 * Leitura com a sessão do usuário (RLS); nada é gravado.
 */
export async function loadTransactionFormOptionsAction(): Promise<
  { ok: true; options: TransactionFormOptions } | { ok: false; message: string }
> {
  try {
    return { ok: true, options: await getTransactionFormOptions() };
  } catch {
    return { ok: false, message: "Não foi possível carregar contas e categorias." };
  }
}
