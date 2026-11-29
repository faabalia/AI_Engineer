import { describe, expect, it } from "vitest";
import { esAfirmativa } from "./soloFacturacion.js";

describe("esAfirmativa", () => {
  it.each(["SI", "Sí", "sí.", "  si, trata de facturación"])("'%s' es afirmativa", (r) => {
    expect(esAfirmativa(r)).toBe(true);
  });

  it.each(["NO", "no", "", "Siempre", "Claro que sí"])("'%s' no es afirmativa", (r) => {
    expect(esAfirmativa(r)).toBe(false);
  });
});
