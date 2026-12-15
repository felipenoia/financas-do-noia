import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import {
  buildCsp,
  createNonce,
  REACT_SHELL_SCRIPT,
  REACT_SHELL_SCRIPT_HASH,
} from "@/lib/security/headers";

describe("CSP", () => {
  const production = buildCsp({ nonce: "abc", development: false, https: true });

  it("só libera scripts do próprio site, com o nonce ou o hash fixo do React", () => {
    expect(production).toContain(`script-src 'self' 'nonce-abc' '${REACT_SHELL_SCRIPT_HASH}';`);
    expect(production).not.toContain("unsafe-eval");
    expect(production).not.toMatch(/script-src[^;]*unsafe-inline/);
    expect(production).toContain("object-src 'none'");
    expect(production).toContain("frame-ancestors 'none'");
    expect(production).toContain("upgrade-insecure-requests");
  });

  it("o hash corresponde ao script fixo do React", () => {
    const hash = createHash("sha256").update(REACT_SHELL_SCRIPT).digest("base64");
    expect(REACT_SHELL_SCRIPT_HASH).toBe(`sha256-${hash}`);
  });

  it("em desenvolvimento libera eval e, sem HTTPS, não força HTTPS", () => {
    const development = buildCsp({ nonce: "abc", development: true, https: false });
    expect(development).toContain("'unsafe-eval'");
    expect(development).not.toContain("upgrade-insecure-requests");
  });

  it("gera um nonce diferente a cada chamada, com 128 bits", () => {
    const first = createNonce();
    expect(first).not.toBe(createNonce());
    expect(Buffer.from(first, "base64")).toHaveLength(16);
  });
});
