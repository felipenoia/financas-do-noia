import type { NextRequest } from "next/server";
import { handleEmailConfirmation } from "@/features/auth/confirm";

// Link do e-mail de confirmação de cadastro (e links antigos de recuperação com token_hash).
export async function GET(request: NextRequest) {
  return handleEmailConfirmation(request, "signup");
}
