import type { NextRequest } from "next/server";
import { handleEmailConfirmation } from "@/features/auth/confirm";

// Link do e-mail de recuperação de senha.
export async function GET(request: NextRequest) {
  return handleEmailConfirmation(request, "recovery");
}
