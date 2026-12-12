import type pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { corpus } from "../src/corpus.js";
import { documentoExtra } from "../src/documento-extra.js";
import { indexarDocumentos } from "../src/indexar.js";
import { embeber } from "../src/openai.js"; // ya simulado por tests/setup.ts
import { vectorFalso1024 } from "./ayudas.js";
import { conectarBdTest, esquemaSql, prepararBd, urlBdTest } from "./bd.js";

describe.skipIf(!urlBdTest)("indexar (pgvector real)", () => {
  let bd: pg.Client;

  const contar = async () =>
    (await bd.query("SELECT count(*)::int AS n FROM chunks")).rows[0].n as number;

  beforeAll(async () => {
    bd = await conectarBdTest();
  });
  afterAll(async () => {
    await bd.end();
  });
  beforeEach(async () => {
    // La columna es vector(1024): usamos embeddings falsos de 1024 dimensiones.
    vi.mocked(embeber).mockImplementation(async (t) => t.map(vectorFalso1024));
    await prepararBd(bd);
  });

  describe("esquema.sql", () => {
    it("se puede ejecutar varias veces sin error", async () => {
      await expect(bd.query(esquemaSql)).resolves.toBeDefined();
      await expect(bd.query(esquemaSql)).resolves.toBeDefined();
    });

    it("crea la tabla chunks con embedding vector(1024)", async () => {
      const { rows } = await bd.query(
        `SELECT format_type(a.atttypid, a.atttypmod) AS tipo
           FROM pg_attribute a
          WHERE a.attrelid = 'chunks'::regclass AND a.attname = 'embedding'`,
      );
      expect(rows[0].tipo).toBe("vector(1024)");
    });

    it("crea un índice HNSW con vector_cosine_ops", async () => {
      const { rows } = await bd.query(
        "SELECT indexdef FROM pg_indexes WHERE tablename = 'chunks' AND indexname = 'chunks_embedding_hnsw'",
      );
      expect(rows).toHaveLength(1);
      expect(rows[0].indexdef).toMatch(/USING hnsw/i);
      expect(rows[0].indexdef).toContain("vector_cosine_ops");
    });
  });

  describe("indexarDocumentos", () => {
    it("guarda un documento por fila", async () => {
      await indexarDocumentos(bd, corpus);
      expect(await contar()).toBe(corpus.length);
    });

    it("ejecutarlo dos veces NO duplica filas", async () => {
      await indexarDocumentos(bd, corpus);
      await indexarDocumentos(bd, corpus);
      expect(await contar()).toBe(corpus.length);
    });

    it("guarda contenido, metadatos y un embedding de 1024 dimensiones", async () => {
      await indexarDocumentos(bd, corpus);
      const { rows } = await bd.query(
        "SELECT contenido, metadatos, vector_dims(embedding) AS dim FROM chunks WHERE id = $1",
        [2],
      );
      const original = corpus.find((d) => d.id === 2)!;
      expect(rows[0].contenido).toBe(original.texto);
      expect(rows[0].metadatos).toEqual({
        titulo: original.titulo,
        fuente: original.fuente,
        fecha: original.fecha,
      });
      expect(rows[0].dim).toBe(1024);
    });

    it("si el id ya existe, ACTUALIZA la fila (upsert)", async () => {
      await indexarDocumentos(bd, corpus);
      const modificado = { ...corpus[0], texto: "Texto nuevo.", fecha: "2030-01-01" };
      await indexarDocumentos(bd, [modificado]);

      expect(await contar()).toBe(corpus.length);
      const { rows } = await bd.query("SELECT contenido, metadatos FROM chunks WHERE id = $1", [
        modificado.id,
      ]);
      expect(rows[0].contenido).toBe("Texto nuevo.");
      expect(rows[0].metadatos.fecha).toBe("2030-01-01");
    });

    it("un documento nuevo (el extra) se añade sin tocar los demás", async () => {
      await indexarDocumentos(bd, corpus);
      await indexarDocumentos(bd, [documentoExtra]);
      expect(await contar()).toBe(corpus.length + 1);
    });

    it("si la dimensión no coincide, falla con un error claro y no inserta nada", async () => {
      vi.mocked(embeber).mockImplementation(async (t) => t.map(() => [0.1, 0.2, 0.3]));
      await expect(indexarDocumentos(bd, corpus)).rejects.toThrow(/3 dimensiones.*1024/);
      expect(await contar()).toBe(0);
    });
  });
});
