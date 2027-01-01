import "dotenv/config";
import { randomBytes } from "node:crypto";
import type pg from "pg";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { applySchema, countDocuments, createPool, getDocument } from "./db.js";
import { createPostgresLoader } from "./load.js";
import type { CanonicalDocument } from "./types.js";

// Cada ejecución trabaja en un esquema propio y lo borra al terminar:
// los datos reales de canonical_documents no se tocan.
const schema = `etl_test_${randomBytes(4).toString("hex")}`;
let admin: pg.Pool;
let pool: pg.Pool;

const doc = (overrides: Partial<CanonicalDocument> = {}): CanonicalDocument => ({
  id: "pdf-a",
  source: "fuentes/pdf/a.pdf",
  title: "Título",
  text: "# Título\n\nCafé con ñ y acentos: clínica.",
  updatedAt: new Date("2026-12-01T08:00:00Z"),
  allowedGroups: ["empleados", "directivos"],
  ...overrides,
});

beforeAll(async () => {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Falta DATABASE_URL en .env (y docker compose up -d)");
  admin = createPool(url);
  await admin.query(`CREATE SCHEMA ${schema}`);
  pool = createPool(url, { searchPath: schema });
  await applySchema(pool);
});

afterAll(async () => {
  await pool?.end();
  await admin?.query(`DROP SCHEMA IF EXISTS ${schema} CASCADE`);
  await admin?.end();
});

describe("esquema.sql", () => {
  it("se puede ejecutar varias veces sin error y sin perder datos", async () => {
    await createPostgresLoader(pool)(doc({ id: "esquema-1" }));
    await applySchema(pool);
    await applySchema(pool);
    const { rows } = await pool.query("SELECT 1 FROM canonical_documents WHERE id = 'esquema-1'");
    expect(rows).toHaveLength(1);
  });

  it("actualiza una tabla antigua cuyo CHECK solo admitía el tipo en source", async () => {
    await pool.query(
      "ALTER TABLE canonical_documents ADD CONSTRAINT canonical_documents_source_check CHECK (source IN ('pdf', 'web', 'ticket')) NOT VALID",
    );
    await expect(createPostgresLoader(pool)(doc({ id: "antigua" }))).rejects.toThrow();
    await applySchema(pool);
    await createPostgresLoader(pool)(doc({ id: "antigua" }));
    expect((await getDocument(pool, "antigua"))?.source).toBe("fuentes/pdf/a.pdf");
  });
});

describe("createPostgresLoader", () => {
  it("inserta un documento y lo devuelve íntegro (fechas, acentos, grupos)", async () => {
    await createPostgresLoader(pool)(doc({ id: "ida-vuelta" }));
    const { rows } = await pool.query("SELECT * FROM canonical_documents WHERE id = 'ida-vuelta'");
    expect(rows[0]).toMatchObject({
      id: "ida-vuelta",
      source: "fuentes/pdf/a.pdf",
      title: "Título",
      text: "# Título\n\nCafé con ñ y acentos: clínica.",
      updated_at: new Date("2026-12-01T08:00:00Z"),
      allowed_groups: ["empleados", "directivos"],
    });
  });

  it("cargar el mismo documento dos veces deja una sola fila", async () => {
    const load = createPostgresLoader(pool);
    const before = await countDocuments(pool);
    await load(doc({ id: "idem" }));
    await load(doc({ id: "idem" }));
    expect(await countDocuments(pool)).toBe(before + 1);
  });

  it("si el contenido cambia, actualiza la fila en lugar de crear otra", async () => {
    const load = createPostgresLoader(pool);
    await load(doc({ id: "cambia", title: "Antes", allowedGroups: ["empleados"] }));
    const before = await countDocuments(pool);
    await load(doc({ id: "cambia", title: "Después", text: "nuevo", allowedGroups: ["directivos"] }));
    expect(await countDocuments(pool)).toBe(before);
    const { rows } = await pool.query("SELECT title, text, allowed_groups FROM canonical_documents WHERE id = 'cambia'");
    expect(rows[0]).toEqual({ title: "Después", text: "nuevo", allowed_groups: ["directivos"] });
  });

  it("getDocument devuelve el documento tal como se cargó, o undefined si no existe", async () => {
    const original = doc({ id: "lectura" });
    await createPostgresLoader(pool)(original);
    expect(await getDocument(pool, "lectura")).toEqual(original);
    expect(await getDocument(pool, "no-existe")).toBeUndefined();
  });

  it("ids distintos son filas distintas", async () => {
    const load = createPostgresLoader(pool);
    const before = await countDocuments(pool);
    await load(doc({ id: "uno" }));
    await load(doc({ id: "dos" }));
    expect(await countDocuments(pool)).toBe(before + 2);
  });

  it("un cambio de nombre de fichero no crea documento nuevo: el id es el de la fuente", async () => {
    const load = createPostgresLoader(pool);
    await load(doc({ id: "pdf-renombrado", text: "mismo contenido" }));
    const before = await countDocuments(pool);
    await load(doc({ id: "pdf-renombrado", text: "mismo contenido", source: "fuentes/pdf/b.pdf" }));
    expect(await countDocuments(pool)).toBe(before);
    expect((await getDocument(pool, "pdf-renombrado"))?.source).toBe("fuentes/pdf/b.pdf");
  });

  it("un documento inválido no deja nada a medias", async () => {
    const before = await countDocuments(pool);
    await expect(createPostgresLoader(pool)(doc({ id: "roto", title: null as never }))).rejects.toThrow();
    expect(await countDocuments(pool)).toBe(before);
  });
});
