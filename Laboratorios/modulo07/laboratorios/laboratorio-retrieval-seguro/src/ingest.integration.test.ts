import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { runIngest } from "./ingest.js";

// Trabaja sobre una copia de las fuentes y en un esquema temporal de Postgres:
// no toca las tablas reales ni los ficheros del proyecto.
process.loadEnvFile();
const schema = `test_${Date.now()}`;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schema},public` });
let dir: string;

// Embeddings simulados: ni red ni clave. Apuntan qué textos se han pedido.
let requested: string[] = [];
let apiDown = false;
const fakeEmbed = async (texts: string[]) => {
  if (apiDown) throw new Error("API caída");
  requested.push(...texts);
  return texts.map((text) => [text.length, 1, 0]);
};
const chunkRows = async () =>
  (await pool.query("SELECT id, canonical_id, chunk_text, allowed_groups FROM chunks ORDER BY id")).rows;

beforeAll(async () => {
  await pool.query(`CREATE SCHEMA ${schema}`);
  dir = await mkdtemp(join(tmpdir(), "ingest-"));
  await cp("fuentes", join(dir, "fuentes"), { recursive: true });
  await cp("fuentes.json", join(dir, "fuentes.json"));
});

afterAll(async () => {
  await pool.query(`DROP SCHEMA ${schema} CASCADE`);
  await pool.end();
  await rm(dir, { recursive: true, force: true });
});

const count = async () => (await pool.query("SELECT count(*)::int AS n FROM canonical_documents")).rows[0].n;

describe("runIngest contra Postgres", () => {
  it("carga 14 documentos, ignora el duplicado y señala el casi duplicado", async () => {
    const report = await runIngest(pool, fakeEmbed, dir);
    expect(report.documents.inserted).toHaveLength(14);
    expect(report.ignoredDuplicates).toEqual([
      { id: "drive-politica-cancelacion-copia", duplicateOf: "wiki-politica-cancelacion" },
    ]);
    expect(report.nearDuplicates).toHaveLength(1);
    expect(await count()).toBe(14);
  });

  it("repetirla no cambia nada", async () => {
    const report = await runIngest(pool, fakeEmbed, dir);
    expect(report.documents.unchanged).toHaveLength(14);
    expect(await count()).toBe(14);
  });

  it("solo actualiza el documento que cambia", async () => {
    const path = join(dir, "fuentes/wiki/normas-sala.md");
    await writeFile(path, (await readFile(path, "utf8")).replace("16 años", "15 años"));
    const report = await runIngest(pool, fakeEmbed, dir);
    expect(report.documents.updated).toEqual(["wiki-normas-sala"]);
    expect(report.documents.unchanged).toHaveLength(13);
  });

  it("dos documentos pueden intercambiar su contenido", async () => {
    const [a, b] = ["fuentes/wiki/normas-sala.md", "fuentes/wiki/atencion-al-socio.md"].map((p) => join(dir, p));
    const [textA, textB] = [await readFile(a!, "utf8"), await readFile(b!, "utf8")];
    await writeFile(a!, textB);
    await writeFile(b!, textA);
    expect((await runIngest(pool, fakeEmbed, dir)).documents.updated).toHaveLength(2);
  });

  it("borra lo que desaparece de las fuentes", async () => {
    const path = join(dir, "fuentes.json");
    const sources = JSON.parse(await readFile(path, "utf8"));
    await writeFile(path, JSON.stringify(sources.filter((s: { id: string }) => s.id !== "ticket-T-1004")));
    expect((await runIngest(pool, fakeEmbed, dir)).documents.deleted).toEqual(["ticket-T-1004"]);
    expect(await count()).toBe(13);
  });

  it("si una fuente falla, la base de datos no se toca", async () => {
    await rm(join(dir, "fuentes/wiki/normas-sala.md"));
    await expect(runIngest(pool, fakeEmbed, dir)).rejects.toThrow();
    expect(await count()).toBe(13);
  });
});

describe("chunks", () => {
  beforeAll(async () => {
    await cp("fuentes", join(dir, "fuentes"), { recursive: true });
    await cp("fuentes.json", join(dir, "fuentes.json"));
    await pool.query("DELETE FROM canonical_documents");
  });

  const run = async () => {
    requested = [];
    return (await runIngest(pool, fakeEmbed, dir)).chunks;
  };

  it("crea 40 chunks con permisos, tsv y sin datos personales", async () => {
    expect(await run()).toMatchObject({ total: 40, embeddingsGenerated: 40 });
    const { rows } = await pool.query(
      `SELECT count(*) FILTER (WHERE tsv = ''::tsvector)::int AS sin_tsv,
              count(*) FILTER (WHERE chunk_text ~ '@|12345678Z|23456789D|34567890V')::int AS con_pii,
              count(*) FILTER (WHERE allowed_groups = '{directivos}')::int AS restringidos
       FROM chunks`,
    );
    expect(rows[0]).toEqual({ sin_tsv: 0, con_pii: 0, restringidos: 4 });
  });

  it("repetir no pide ningún embedding ni toca los chunks", async () => {
    const before = await chunkRows();
    expect(await run()).toMatchObject({ embeddingsGenerated: 0, regeneratedDocuments: [] });
    expect(await chunkRows()).toEqual(before);
  });

  it("al cambiar un documento solo regenera sus chunks", async () => {
    const others = async () => (await chunkRows()).filter((c) => c.canonical_id !== "wiki-normas-sala");
    const before = await others();
    const path = join(dir, "fuentes/wiki/normas-sala.md");
    await writeFile(path, (await readFile(path, "utf8")).replace("16 años", "15 años"));
    expect(await run()).toMatchObject({ total: 40, regeneratedDocuments: ["wiki-normas-sala"] });
    expect(requested).toHaveLength(3);
    expect(await others()).toEqual(before);
  });

  it("si la API falla no cambia ni el documento ni sus chunks", async () => {
    const state = async () => [
      await chunkRows(),
      (await pool.query("SELECT text FROM canonical_documents ORDER BY id")).rows,
    ];
    const before = await state();
    const path = join(dir, "fuentes/wiki/normas-sala.md");
    await writeFile(path, (await readFile(path, "utf8")).replace("15 años", "14 años"));
    apiDown = true;
    await expect(run()).rejects.toThrow("API caída");
    apiDown = false;
    expect(await state()).toEqual(before);
  });

  it("un cambio de permisos llega a los chunks sin recalcular embeddings", async () => {
    await run(); // recoge el cambio pendiente del test anterior
    const path = join(dir, "fuentes.json");
    const sources = JSON.parse(await readFile(path, "utf8"));
    sources.find((s: { id: string }) => s.id === "drive-bandas-salariales").allowedGroups = ["empleados"];
    await writeFile(path, JSON.stringify(sources));
    expect(await run()).toMatchObject({ embeddingsGenerated: 0, permissionsSynced: 4 });
    expect((await chunkRows()).every((c) => c.allowed_groups.join() === "empleados")).toBe(true);
  });

  it("borrar una fuente borra sus chunks", async () => {
    const path = join(dir, "fuentes.json");
    const sources = JSON.parse(await readFile(path, "utf8"));
    await writeFile(path, JSON.stringify(sources.filter((s: { id: string }) => s.id !== "ticket-T-1004")));
    expect(await run()).toMatchObject({ total: 39 });
  });
});
