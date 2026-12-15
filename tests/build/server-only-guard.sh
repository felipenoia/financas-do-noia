#!/usr/bin/env bash
# F3, teste 8: importar o cliente Supabase de servidor num componente de cliente
# tem de quebrar o build. Roda numa cópia temporária do projeto, para não tocar
# no código real.
set -euo pipefail
root="$(cd "$(dirname "$0")/../.." && pwd)"
# Mesmo sistema de arquivos do projeto, para copiar node_modules por hard link.
tmp="$(mktemp -d "$(dirname "$root")/.guard-XXXXXX")"
trap 'rm -rf "$tmp"' EXIT

tar -C "$root" --exclude=./node_modules --exclude=./.next --exclude=./.git \
  --exclude=./test-results --exclude=./playwright-report -cf - . | tar -C "$tmp" -xf -
cp -al "$root/node_modules" "$tmp/node_modules"

mkdir -p "$tmp/app/(app)/sonda"
cat > "$tmp/app/(app)/sonda/sonda.tsx" <<'TSX'
"use client";
import { createSupabaseServerClient } from "@/lib/supabase/server";
export function Sonda() {
  return <button onClick={() => void createSupabaseServerClient()}>x</button>;
}
TSX
cat > "$tmp/app/(app)/sonda/page.tsx" <<'TSX'
import { Sonda } from "./sonda";
export default function Page() {
  return <Sonda />;
}
TSX

cd "$tmp"
if output="$(npx next build 2>&1)"; then
  echo "FALHOU: o build passou com o cliente de servidor num componente de cliente."
  exit 1
fi
if grep -q "server-only" <<<"$output"; then
  echo "OK: o build foi bloqueado pelo server-only, como esperado."
else
  echo "FALHOU: o build quebrou, mas por outro motivo:"
  echo "$output" | tail -20
  exit 1
fi
