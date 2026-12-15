import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import prettier from "eslint-config-prettier/flat";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  {
    rules: {
      // Tipagem: proibido usar `any` para contornar problemas.
      "@typescript-eslint/no-explicit-any": "error",
      // Segurança (decisão F3 do planejamento): sem HTML bruto injetado.
      "react/no-danger": "error",
      // Segurança (decisão F3): não existe cliente Supabase no navegador.
      // A sessão vive em cookies HttpOnly e só o servidor fala com o Supabase.
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "@supabase/ssr",
              importNames: ["createBrowserClient"],
              message:
                "Não use cliente Supabase no navegador. Use o cliente de servidor (ver docs/ARQUITETURA.md).",
            },
            {
              name: "zod",
              message:
                "Importe de @/lib/zod, que desliga o código gerado do Zod (a CSP não libera eval).",
            },
          ],
        },
      ],
    },
  },
  {
    files: ["lib/zod.ts"],
    rules: { "no-restricted-imports": "off" },
  },
  // Desliga regras de estilo que conflitam com o Prettier (deve vir por último).
  prettier,
  globalIgnores([
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    "coverage/**",
    "playwright-report/**",
    "test-results/**",
    "blob-report/**",
    "supabase/.temp/**",
    // Edge Functions rodam em Deno e terão configuração própria (Fase 4).
    "supabase/functions/**",
  ]),
]);

export default eslintConfig;
