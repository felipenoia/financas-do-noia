import { describe, expect, it } from "vitest";
import {
  isActivePath,
  mobileMoreItems,
  mobilePrimaryItems,
  navItems,
  sidebarFooterItems,
  sidebarItems,
} from "@/components/layout/nav-items";

describe("navegação", () => {
  it("segue a decisão P8 no celular", () => {
    expect(mobilePrimaryItems.left.map((i) => i.label)).toEqual(["Painel", "Movimentações"]);
    expect(mobilePrimaryItems.right.map((i) => i.label)).toEqual(["Cartões"]);
    expect(mobileMoreItems.map((i) => i.label)).toEqual([
      "Contas",
      "Relatórios",
      "Metas",
      "Importar extrato",
      "Configurações",
    ]);
  });

  it("todo destino aparece no computador e no celular", () => {
    const all = Object.values(navItems)
      .map((i) => i.href)
      .sort();
    const desktop = [...sidebarItems, ...sidebarFooterItems].map((i) => i.href).sort();
    const mobile = [...mobilePrimaryItems.left, ...mobilePrimaryItems.right, ...mobileMoreItems]
      .map((i) => i.href)
      .sort();
    expect(desktop).toEqual(all);
    expect(mobile).toEqual(all);
  });

  it("usa rotas em português sem acento (decisão T2)", () => {
    for (const item of Object.values(navItems)) {
      expect(item.href).toMatch(/^\/[a-z-]+$/);
    }
  });

  it("marca o destino ativo, incluindo sub-rotas", () => {
    expect(isActivePath("/contas", "/contas")).toBe(true);
    expect(isActivePath("/contas/123", "/contas")).toBe(true);
    expect(isActivePath("/contas-antigas", "/contas")).toBe(false);
    expect(isActivePath("/painel", "/contas")).toBe(false);
  });
});
