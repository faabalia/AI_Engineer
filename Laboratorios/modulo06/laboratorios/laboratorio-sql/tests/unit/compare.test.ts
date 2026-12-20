import { describe, expect, it } from "vitest";
import { containsValues, missingNumbers, normalizeRow, sameRows } from "../../src/compare.js";

describe("normalizeRow", () => {
  it("ignora los nombres de columna y ordena los valores", () => {
    expect(normalizeRow({ b: "x", a: "y" })).toEqual(normalizeRow({ z: "y", w: "x" }));
  });

  it("trata 12.50 y 12.5 como el mismo número", () => {
    expect(normalizeRow({ v: "12.50" })).toEqual(normalizeRow({ v: "12.5" }));
  });

  it("no confunde números distintos", () => {
    expect(normalizeRow({ v: "12.51" })).not.toEqual(normalizeRow({ v: "12.5" }));
  });

  it("los números enteros (como número o como texto) coinciden", () => {
    expect(normalizeRow({ n: 5 })).toEqual(normalizeRow({ n: "5" }));
  });
});

describe("containsValues: la fila obtenida puede tener columnas de más", () => {
  it("acepta una columna extra", () => {
    expect(containsValues({ nombre: "A", f: "10.0" }, { id: 1, nombre: "A", f: "10" })).toBe(true);
  });

  it("rechaza si falta un valor", () => {
    expect(containsValues({ nombre: "A", f: "10" }, { nombre: "A" })).toBe(false);
  });

  it("cada valor solo cuenta una vez", () => {
    expect(containsValues({ a: "5", b: "5" }, { x: "5" })).toBe(false);
    expect(containsValues({ a: "5", b: "5" }, { x: "5", y: "5" })).toBe(true);
  });
});

describe("sameRows", () => {
  const esperado = [{ nombre: "C15", f: "9710.40" }, { nombre: "C05", f: "9621.50" }];

  it("acepta columnas de más con orden exigido", () => {
    const got = [{ id: 15, nombre: "C15", f: "9710.4" }, { id: 5, nombre: "C05", f: "9621.5" }];
    expect(sameRows(esperado, got, true)).toBe(true);
  });

  it("acepta filas desordenadas si el orden no importa", () => {
    const got = [{ nombre: "C05", f: "9621.50" }, { nombre: "C15", f: "9710.40" }];
    expect(sameRows(esperado, got, false)).toBe(true);
  });

  it("rechaza filas desordenadas si el orden importa", () => {
    const got = [{ nombre: "C05", f: "9621.50" }, { nombre: "C15", f: "9710.40" }];
    expect(sameRows(esperado, got, true)).toBe(false);
  });

  it("rechaza un importe distinto en un céntimo", () => {
    const got = [{ nombre: "C15", f: "9710.41" }, { nombre: "C05", f: "9621.50" }];
    expect(sameRows(esperado, got, false)).toBe(false);
  });

  it("rechaza si hay menos o más filas", () => {
    expect(sameRows(esperado, [{ nombre: "C15", f: "9710.40" }], false)).toBe(false);
    expect(sameRows(esperado, [...esperado, { nombre: "C99", f: "1" }], false)).toBe(false);
  });

  it("no reutiliza la misma fila obtenida para dos esperadas", () => {
    const esperadas = [{ n: "A" }, { n: "A" }];
    expect(sameRows(esperadas, [{ n: "A" }, { n: "B" }], false)).toBe(false);
  });

  it("dos listas vacías son iguales", () => {
    expect(sameRows([], [], true)).toBe(true);
  });
});

describe("missingNumbers: los números de las filas deben aparecer en la respuesta", () => {
  const rows = [{ provincia: "Sevilla", facturacion: "10898.80" }];

  it("lo encuentra tal cual", () => {
    expect(missingNumbers(rows, "Sevilla facturó 10898.80 €")).toEqual([]);
  });

  it("lo encuentra con separador de miles español", () => {
    expect(missingNumbers(rows, "Sevilla facturó 10.898,80 €")).toEqual([]);
  });

  it("lo encuentra con separador de miles inglés", () => {
    expect(missingNumbers(rows, "Sevilla facturó 10,898.80 €")).toEqual([]);
  });

  it("detecta un número redondeado", () => {
    expect(missingNumbers(rows, "Sevilla facturó unos 10.900 €")).toEqual(["10898.80"]);
  });

  it("ignora los números pequeños (de 1 o 2 dígitos)", () => {
    expect(missingNumbers([{ n: "5" }, { m: "27" }], "sin números")).toEqual([]);
  });

  it("no considera números los textos", () => {
    expect(missingNumbers([{ nombre: "Cliente 15" }], "nada")).toEqual([]);
  });
});
