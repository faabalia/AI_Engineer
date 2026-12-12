import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { corpus, textoIndexable } from "../src/corpus.js";
import { indexarDocumentos } from "../src/indexar.js";
import { coseno, createMemorySearch } from "../src/memoria.js";
import { embeber } from "../src/openai.js"; // ya simulado por tests/setup.ts
import { createPgSearch, createPgSearchFiltrado } from "../src/pgvector.js";
import { vectorFalso1024 } from "./ayudas.js";
import { conectarBdTest, prepararBd, urlBdTest } from "./bd.js";

describe.skipIf(!urlBdTest)("createPgSearch (pgvector real)", () => {
  let bd: pg.Client;

  beforeAll(async () => {
    vi.mocked(embeber).mockImplementation(async (t) => t.map(vectorFalso1024));
    bd = await conectarBdTest();
    await prepararBd(bd);
    await indexarDocumentos(bd, corpus);
  });
  afterAll(async () => {
    await bd.end();
  });

  const buscador = () => createPgSearch(urlBdTest!);

  it("cumple el contrato Resultado (y no menciona el almacén)", async () => {
    const [r] = await buscador()("baja cancelación", 1);
    expect(Object.keys(r).sort()).toEqual(
      ["fecha", "fuente", "id", "similitud", "texto", "titulo"].sort(),
    );
    const original = corpus.find((d) => d.id === r.id)!;
    expect(r).toMatchObject({
      titulo: original.titulo,
      fuente: original.fuente,
      fecha: original.fecha,
      texto: original.texto,
    });
  });

  it("devuelve los más parecidos primero", async () => {
    const resultados = await buscador()("baja cancelación", 2);
    expect(resultados.map((r) => r.id).sort()).toEqual([1, 2]);
  });

  it("ordena de mayor a menor similitud", async () => {
    const resultados = await buscador()("clases de yoga y spinning", corpus.length);
    for (let i = 1; i < resultados.length; i++) {
      expect(resultados[i - 1].similitud).toBeGreaterThanOrEqual(resultados[i].similitud);
    }
    expect(resultados[0].id).toBe(6); // el documento de clases dirigidas
  });

  it("respeta k", async () => {
    expect(await buscador()("baja", 1)).toHaveLength(1);
    expect(await buscador()("baja", 5)).toHaveLength(5);
  });

  it("la similitud es 1 - distancia: coincide con el coseno calculado a mano", async () => {
    const pregunta = "baja cancelación";
    const [vPregunta] = await embeber([pregunta]);
    const resultados = await buscador()(pregunta, corpus.length);

    for (const r of resultados) {
      const vDoc = vectorFalso1024(textoIndexable(corpus.find((d) => d.id === r.id)!));
      // pgvector guarda float de 32 bits, así que la coincidencia no es exacta.
      expect(r.similitud).toBeCloseTo(coseno(vPregunta, vDoc), 5);
    }
  });

  it("da los mismos resultados que el buscador en memoria (mismo contrato, mismo valor)", async () => {
    const memoria = await createMemorySearch();
    const pg = buscador();
    for (const pregunta of ["baja cancelación", "clases de yoga y spinning"]) {
      const deMemoria = await memoria(pregunta, 2);
      const dePg = await pg(pregunta, 2);
      expect(dePg.map((r) => r.id)).toEqual(deMemoria.map((r) => r.id));
      dePg.forEach((r, i) => expect(r.similitud).toBeCloseTo(deMemoria[i].similitud, 5));
    }
  });

  it("con la tabla vacía devuelve una lista vacía", async () => {
    // Vaciamos la tabla, comprobamos, y la dejamos como estaba para los demás tests.
    await bd.query("TRUNCATE chunks");
    try {
      expect(await buscador()("baja", 3)).toEqual([]);
    } finally {
      await indexarDocumentos(bd, corpus);
    }
  });

  describe("filtro por fecha mínima", () => {
    const filtrado = () => createPgSearchFiltrado(urlBdTest!);

    it("sin fecha mínima no filtra nada", async () => {
      const resultados = await filtrado()("baja", corpus.length);
      expect(resultados).toHaveLength(corpus.length);
    });

    it("excluye los documentos anteriores a la fecha (adiós a la política de 2024)", async () => {
      const resultados = await filtrado()("baja cancelación", corpus.length, "2026-01-01");
      const ids = resultados.map((r) => r.id);
      expect(ids).not.toContain(1); // política 2024
      expect(ids).not.toContain(3); // desistimiento, 2025
      expect(ids).toContain(2); // política 2026
      for (const r of resultados) expect(r.fecha >= "2026-01-01").toBe(true);
    });

    it("la fecha mínima es inclusiva", async () => {
      const ids = (await filtrado()("baja", corpus.length, "2026-01-15")).map((r) => r.id);
      expect(ids).toContain(2); // fecha 2026-01-15: igual al límite, entra
      expect(ids).toContain(6); // fecha 2026-02-01: posterior, entra
      expect(ids).not.toContain(10); // fecha 2025-11-12: anterior, no entra
    });

    it("una fecha futura no devuelve nada", async () => {
      expect(await filtrado()("baja", 5, "2030-01-01")).toEqual([]);
    });

    it("el filtro y k trabajan juntos: como mucho k resultados", async () => {
      const resultados = await filtrado()("baja", 2, "2026-01-01");
      expect(resultados.length).toBeLessThanOrEqual(2);
      for (const r of resultados) expect(r.fecha >= "2026-01-01").toBe(true);
    });

    it("sigue siendo asignable a Search (el tercer parámetro es opcional)", async () => {
      const comoSearch: import("../src/tipos.js").Search = filtrado();
      expect(await comoSearch("baja", 2)).toHaveLength(2);
    });
  });
});
