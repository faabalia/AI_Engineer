import { describe, expect, it } from "vitest";
import { renderCanonicalMarkdown } from "./export.js";

describe("renderCanonicalMarkdown", () => {
  const doc = {
    id: "web-a",
    source: "web" as const,
    title: 'Citas y "cancelaciones"',
    text: "# Citas\n\nTexto.",
    updatedAt: new Date("2026-12-01T08:00:00Z"),
    allowedGroups: ["empleados", "clientes"],
  };

  it("escribe los metadatos en la cabecera y el texto debajo", () => {
    expect(renderCanonicalMarkdown(doc)).toBe(
      [
        "---",
        "id: web-a",
        "source: web",
        'title: "Citas y \\"cancelaciones\\""',
        "updatedAt: 2026-12-01T08:00:00.000Z",
        'allowedGroups: ["empleados","clientes"]',
        "---",
        "",
        "# Citas",
        "",
        "Texto.",
        "",
      ].join("\n"),
    );
  });

  it("termina con un único salto de línea", () => {
    expect(renderCanonicalMarkdown(doc).endsWith("Texto.\n")).toBe(true);
  });
});
