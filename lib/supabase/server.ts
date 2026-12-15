import "server-only";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "@/types/database";
import { cookies } from "next/headers";
import { connection } from "next/server";
import { getEnv } from "@/lib/env";
import { hardenCookieOptions } from "./cookie-options";

/**
 * Cliente Supabase para Server Components, Server Actions e Route Handlers.
 * Usa a chave publicável com a sessão do próprio usuário: o RLS decide o acesso.
 * Crie um cliente novo a cada requisição; nunca compartilhe entre usuários.
 */
export async function createSupabaseServerClient() {
  // Dados do usuário nunca são pré-renderizados nem cacheados entre pessoas:
  // connection() marca tudo a partir daqui como renderização por requisição
  // (cacheComponents, decisão D-08 reavaliada na Fase 4).
  await connection();
  const env = getEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(env.SUPABASE_URL, env.SUPABASE_PUBLISHABLE_KEY, {
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, hardenCookieOptions(options, env.SITE_URL));
          }
        } catch {
          // Server Components não podem gravar cookies. A sessão já foi
          // renovada pelo proxy antes da renderização, então isso é seguro.
        }
      },
    },
  });
}
