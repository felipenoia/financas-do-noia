// Tipos mínimos do Deno usados pela Edge Function (supabase/functions), só para
// o TypeScript do projeto conferir o código dela no `npm run typecheck`. No
// Supabase a função roda com os tipos reais do Deno; este arquivo não vai junto.
declare namespace Deno {
  const env: { get(name: string): string | undefined };
  function serve(handler: (request: Request) => Response | Promise<Response>): unknown;
}
