import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readSource, validateSources, type Source } from "./sources.js";

const sources: Source[] = JSON.parse(readFileSync("fuentes.json", "utf8"));
const byId = (id: string) => sources.find((s) => s.id === id)!;

describe("readSource", () => {
  it("convierte un Markdown en documento canónico", async () => {
    const { document, bronze } = await readSource(byId("drive-bandas-salariales"));
    expect(document).toMatchObject({ title: "Bandas salariales", allowedGroups: ["directivos"] });
    expect(document.text).toContain("DNI [DNI], [EMAIL]");
    expect(bronze.fileName).toBe("drive-bandas-salariales.md");
  });

  it("un ticket completo es un único documento", async () => {
    const { document } = await readSource(byId("ticket-T-1002"));
    expect(document.title).toBe("Ticket T-1002");
    expect(document.updatedAt).toBe("2026-11-12T17:40:00Z");
    expect(document.text.split("\n\n")).toHaveLength(4);
    expect(document.text).toContain("[TELEFONO]");
  });

  it("ni el documento ni la copia en bronze llevan datos personales", async () => {
    for (const source of validateSources(sources)) {
      const { document, bronze } = await readSource(source);
      const both = document.text + bronze.content;
      expect(both, source.id).not.toContain("@");
      expect(both, source.id).not.toMatch(/12345678Z|23456789D|34567890V/);
      expect(both.replace(/[ -]/g, ""), source.id).not.toMatch(/\d{9}/);
    }
  });
});

describe("validateSources", () => {
  const source = { id: "a", path: "a.md", source: "wiki", allowedGroups: ["empleados"] };

  it.each([
    ["id repetido", [source, source]],
    ["id con barras", [{ ...source, id: "../a" }]],
    ["sin grupos", [{ ...source, allowedGroups: [] }]],
    ["grupo desconocido", [{ ...source, allowedGroups: ["directivo"] }]],
  ])("rechaza %s", (_name, list) => expect(() => validateSources(list)).toThrow());
});
