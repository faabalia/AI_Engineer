import { describe, expect, it } from "vitest";
import { loadSources, parseSources } from "./sources.js";

const valid = { id: "pdf-a", type: "pdf", path: "fuentes/pdf/a.pdf", allowedGroups: ["empleados"] };

describe("parseSources", () => {
  it("acepta una fuente válida y la devuelve igual", () => {
    expect(parseSources([valid])).toEqual([valid]);
  });

  it("conserva ticketId en los tickets", () => {
    const ticket = { id: "t-1", type: "ticket", path: "fuentes/tickets.json", ticketId: "TK-1", allowedGroups: ["empleados"] };
    expect(parseSources([ticket])).toEqual([ticket]);
  });

  it("ignora campos desconocidos en lugar de arrastrarlos", () => {
    const [source] = parseSources([{ ...valid, extra: "x" }]);
    expect(source).not.toHaveProperty("extra");
  });

  it("rechaza lo que no sea una lista", () => {
    expect(() => parseSources({})).toThrow("debe ser una lista");
  });

  it("rechaza elementos que no son objetos", () => {
    expect(() => parseSources(["hola"])).toThrow("debe ser un objeto");
    expect(() => parseSources([null])).toThrow("debe ser un objeto");
  });

  it("rechaza un type desconocido", () => {
    expect(() => parseSources([{ ...valid, type: "email" }])).toThrow("type debe ser pdf, web, ticket");
  });

  it("rechaza id vacío o ausente", () => {
    expect(() => parseSources([{ ...valid, id: "" }])).toThrow("falta el id");
    expect(() => parseSources([{ ...valid, id: undefined }])).toThrow("falta el id");
  });

  it("rechaza ids repetidos", () => {
    expect(() => parseSources([valid, valid])).toThrow('el id "pdf-a" está repetido');
  });

  it("rechaza path ausente", () => {
    expect(() => parseSources([{ ...valid, path: undefined }])).toThrow("falta la ruta");
  });

  it("rechaza allowedGroups vacío, no lista o con elementos no texto", () => {
    expect(() => parseSources([{ ...valid, allowedGroups: [] }])).toThrow("allowedGroups");
    expect(() => parseSources([{ ...valid, allowedGroups: "empleados" }])).toThrow("allowedGroups");
    expect(() => parseSources([{ ...valid, allowedGroups: [1] }])).toThrow("allowedGroups");
  });

  it("exige ticketId solo a los tickets", () => {
    const ticket = { id: "t-1", type: "ticket", path: "x.json", allowedGroups: ["empleados"] };
    expect(() => parseSources([ticket])).toThrow("necesitan ticketId");
    expect(() => parseSources([valid])).not.toThrow();
  });

  it("junta todos los problemas en un solo error indicando la posición", () => {
    const bad = [
      { ...valid, type: "email" },
      { ...valid, id: "pdf-b", path: "" },
    ];
    expect.assertions(2);
    try {
      parseSources(bad);
    } catch (error) {
      const message = (error as Error).message;
      expect(message).toContain("fuente #1");
      expect(message).toContain("fuente #2");
    }
  });
});

describe("loadSources", () => {
  it("lee y valida el fuentes.json real del laboratorio", async () => {
    const sources = await loadSources("fuentes.json");
    expect(sources).toHaveLength(12);
    expect(sources.filter((s) => s.type === "pdf")).toHaveLength(4);
    expect(sources.filter((s) => s.type === "web")).toHaveLength(3);
    expect(sources.filter((s) => s.type === "ticket")).toHaveLength(5);
  });

  it("falla si el fichero no existe", async () => {
    await expect(loadSources("no-existe.json")).rejects.toThrow();
  });
});
