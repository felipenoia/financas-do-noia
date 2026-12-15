import "server-only";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export type CategoryRow = {
  id: string;
  name: string;
  kind: "income" | "expense";
  color: string;
  isDefault: boolean;
  archived: boolean;
};

/** Todas as categorias do usuário, inclusive arquivadas. */
export async function listCategories(): Promise<CategoryRow[]> {
  const supabase = await createSupabaseServerClient();
  const { data, error } = await supabase
    .from("categories")
    .select("id, name, kind, color, is_default, archived_at")
    .order("name");
  if (error) throw new Error("Não foi possível carregar as categorias.");
  return data.flatMap((row) =>
    row.kind === "income" || row.kind === "expense"
      ? [
          {
            id: row.id,
            name: row.name,
            kind: row.kind,
            color: row.color,
            isDefault: row.is_default,
            archived: row.archived_at !== null,
          },
        ]
      : [],
  );
}
