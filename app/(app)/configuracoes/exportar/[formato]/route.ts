import { NextResponse, type NextRequest } from "next/server";
import { exportCsv, exportJson, readUserExport } from "@/features/account/export";
import { todayIso } from "@/lib/dates";
import { createSupabaseServerClient } from "@/lib/supabase/server";

// Download dos dados do próprio usuário (P7): /configuracoes/exportar/json e
// /configuracoes/exportar/csv. O proxy já exige login; aqui a sessão é
// conferida de novo no servidor de autenticação, e o RLS limita a leitura.
export async function GET(
  _request: NextRequest,
  context: RouteContext<"/configuracoes/exportar/[formato]">,
) {
  const { formato } = await context.params;
  if (formato !== "json" && formato !== "csv") {
    return new NextResponse("Formato não encontrado.", { status: 404 });
  }

  const supabase = await createSupabaseServerClient();
  const { data: auth, error } = await supabase.auth.getUser();
  if (error || !auth.user) return new NextResponse("Sessão expirada.", { status: 401 });

  let data;
  try {
    data = await readUserExport(supabase);
  } catch {
    return new NextResponse("Não foi possível exportar agora. Tente de novo.", { status: 500 });
  }

  const day = todayIso();
  const body =
    formato === "json" ? exportJson(data, auth.user.email ?? "", new Date()) : exportCsv(data);
  const fileName =
    formato === "json"
      ? `financas-do-noia-${day}.json`
      : `financas-do-noia-movimentacoes-${day}.csv`;
  return new NextResponse(body, {
    headers: {
      "Content-Type":
        formato === "json" ? "application/json; charset=utf-8" : "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${fileName}"`,
      "Cache-Control": "private, no-store",
    },
  });
}
