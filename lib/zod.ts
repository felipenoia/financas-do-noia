import { z } from "zod";

// A CSP não libera 'unsafe-eval' (Fase 12). Sem isto, o Zod testa se pode
// gerar código com Function() e o navegador registra uma violação da política.
// Com jitless a validação é a mesma, só sem o atalho de código gerado.
z.config({ jitless: true });

export { z };
