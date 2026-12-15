import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type ProfileView = { email: string; fullName: string };

/** Perfil do usuário logado. O RLS garante que só o próprio perfil é lido. */
export async function getMyProfile(): Promise<ProfileView | null> {
  const supabase = await createSupabaseServerClient();
  const { data: claims } = await supabase.auth.getClaims();
  const userId = claims?.claims.sub;
  if (typeof userId !== "string") return null;

  const { data, error } = await supabase
    .from("profiles")
    .select("full_name")
    .eq("id", userId)
    .maybeSingle();
  if (error) throw new Error("Não foi possível carregar o perfil.");

  const email = typeof claims?.claims.email === "string" ? claims.claims.email : "";
  return { email, fullName: data?.full_name ?? "" };
}
