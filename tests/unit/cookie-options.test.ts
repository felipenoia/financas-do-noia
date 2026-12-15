import { describe, expect, it } from "vitest";
import { hardenCookieOptions } from "@/lib/supabase/cookie-options";

describe("hardenCookieOptions (F3)", () => {
  it("força HttpOnly e SameSite=Lax mesmo se a biblioteca pedir o contrário", () => {
    const result = hardenCookieOptions(
      { httpOnly: false, sameSite: "none", path: "/x", maxAge: 100 },
      "http://localhost:3000",
    );
    expect(result).toMatchObject({ httpOnly: true, sameSite: "lax", path: "/", maxAge: 100 });
  });

  it("liga Secure em HTTPS e desliga em HTTP local", () => {
    expect(hardenCookieOptions({}, "https://financas.exemplo.com").secure).toBe(true);
    expect(hardenCookieOptions({}, "http://localhost:3000").secure).toBe(false);
  });
});
