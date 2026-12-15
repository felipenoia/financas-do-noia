import type { EmailOtpType } from "@supabase/supabase-js";
import { NextResponse, type NextRequest } from "next/server";
import { HOME_PATH, LOGIN_PATH } from "@/lib/auth/routes";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Recebe os links de confirmação de cadastro e de recuperação de senha
// (token_hash). Funciona mesmo se o link for aberto em outro aparelho.
const allowedTypes = new Set<EmailOtpType>(["email", "recovery"]);

export async function GET(request: NextRequest) {
  const tokenHash = request.nextUrl.searchParams.get("token_hash");
  const type = request.nextUrl.searchParams.get("type") as EmailOtpType | null;

  if (tokenHash && type && allowedTypes.has(type)) {
    const supabase = await createSupabaseServerClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });
    if (!error) {
      const destination = type === "recovery" ? "/redefinir-senha" : HOME_PATH;
      return NextResponse.redirect(new URL(destination, request.url));
    }
  }

  const url = new URL(LOGIN_PATH, request.url);
  url.searchParams.set("erro", "link-invalido");
  return NextResponse.redirect(url);
}
