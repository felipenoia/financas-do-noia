import { z } from "@/lib/zod";

// Cores oferecidas para categorias: as mesmas das categorias iniciais (P6).
export const CATEGORY_COLORS = [
  "#6EE7A5",
  "#7DD3FC",
  "#FCD34D",
  "#A5B4FC",
  "#F9A8D4",
  "#C4B5FD",
  "#FDBA74",
  "#5EEAD4",
  "#E879F9",
  "#BEF264",
  "#CBD5E1",
  "#F18B8B",
  "#A7B4AB",
] as const;

const name = z.string().trim().min(1, "Informe o nome.").max(100, "Use até 100 caracteres.");
const color = z.enum(CATEGORY_COLORS, { message: "Escolha uma cor." });

export const createCategorySchema = z.object({
  name,
  kind: z.enum(["expense", "income"], { message: "Escolha despesa ou receita." }),
  color,
});

// O tipo não muda depois de criada (garantido também no banco).
export const updateCategorySchema = z.object({
  id: z.uuid({ message: "Categoria inválida." }),
  name,
  color,
});

export const categoryIdSchema = z.uuid();
