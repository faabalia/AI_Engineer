import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fingerprint } from "./fingerprint.js";
import { findNearDuplicates, jaccard, shingles } from "./similarity.js";

describe("shingles", () => {
  it("genera las ventanas de k palabras", () => {
    expect([...shingles("puedes devolver una bici hoy", 3)]).toEqual([
      "puedes devolver una",
      "devolver una bici",
      "una bici hoy",
    ]);
  });

  it("no depende de cuántos espacios o saltos haya", () => {
    expect(shingles("uno   dos\n\ntres", 2)).toEqual(shingles("uno dos tres", 2));
  });

  it("un texto más corto que k es un único shingle", () => {
    expect([...shingles("hola mundo", 5)]).toEqual(["hola mundo"]);
  });

  it("un texto vacío no tiene shingles", () => {
    expect(shingles("  \n ", 5).size).toBe(0);
  });
});

describe("jaccard", () => {
  it("vale 1 con conjuntos iguales y 0 sin nada en común", () => {
    expect(jaccard(new Set(["a", "b"]), new Set(["b", "a"]))).toBe(1);
    expect(jaccard(new Set(["a"]), new Set(["b"]))).toBe(0);
  });

  it("es la intersección entre la unión", () => {
    expect(jaccard(new Set(["a", "b", "c"]), new Set(["b", "c", "d"]))).toBe(0.5);
  });

  it("dos conjuntos vacíos no son parecidos", () => {
    expect(jaccard(new Set(), new Set())).toBe(0);
  });
});

describe("findNearDuplicates sobre las fuentes", () => {
  // Como hará la ingesta: primero se descartan los duplicados exactos.
  const paths = ["wiki", "drive"].flatMap((dir) => readdirSync(`fuentes/${dir}`).map((file) => `${dir}/${file}`));
  const unique = new Map<string, { id: string; text: string }>();
  for (const id of paths) {
    const text = readFileSync(`fuentes/${id}`, "utf8");
    if (!unique.has(fingerprint(text))) unique.set(fingerprint(text), { id, text });
  }

  it("solo detecta las dos versiones de la política de reservas", () => {
    const pairs = findNearDuplicates([...unique.values()]);
    expect(pairs.map(({ a, b }) => [a, b].sort())).toEqual([
      ["drive/politica-reservas-v2.md", "wiki/politica-reservas.md"],
    ]);
    expect(pairs[0]!.similarity).toBeCloseTo(0.937, 3);
  });

  it("el segundo parecido queda muy lejos del umbral", () => {
    const all = findNearDuplicates([...unique.values()], 5, 0);
    const others = all.map((p) => p.similarity).filter((s) => s < 0.9);
    expect(Math.max(...others)).toBeLessThan(0.1);
  });
});
