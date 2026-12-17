import { readFileSync } from "node:fs";
import pg from "pg";
import "dotenv/config";
import { afterAll, beforeAll, describe, expect, it } from "vitest";

const BD_TEST = "rag_test";
let disponible = false;
let admin: pg.Client | undefined;

// Usa una base aparte (rag_test) para no tocar los datos reales.
beforeAll(async () => {
  const base = process.env.DATABASE_URL;
  if (!base) return;
  try {
    admin = new pg.Client({ connectionString: base });
    await admin.connect();
    const { rowCount } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [BD_TEST]);
    if (!rowCount) await admin.query(`CREATE DATABASE ${BD_TEST}`);

    const url = new URL(base);
    url.pathname = `/${BD_TEST}`;
    process.env.DATABASE_URL = url.toString();

    const cliente = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await cliente.connect();
    await cliente.query(readFileSync(new URL("../esquema.sql", import.meta.url), "utf8"));
    await cliente.query("TRUNCATE chunks");
    const vectorNulo = JSON.stringify(new Array(1024).fill(0.1));
    const docs: [number, string, string][] = [
      [1, "Política de desistimiento y devoluciones", "El consumidor dispone de 14 días para devolver el pedido."],
      [2, "Ficha BK-220 · Brisa Urbana", "Código BK-220. Precio 429 €. Stock actual: 12 unidades."],
      [3, "Ficha BK-225 · Brisa Urbana", "Código BK-225. Precio 439 €. Stock actual: 0 unidades."],
    ];
    for (const [id, titulo, texto] of docs) {
      await cliente.query(
        "INSERT INTO chunks (id, titulo, fecha, texto, embedding) VALUES ($1, $2, '2026-01-01', $3, $4::vector)",
        [id, titulo, texto, vectorNulo],
      );
    }
    await cliente.end();
    disponible = true;
  } catch {
    disponible = false;
  }
});

afterAll(async () => {
  const { cerrarPool } = await import("../src/db.js");
  await cerrarPool();
  await admin?.end().catch(() => {});
});

describe("keywordSearch (Postgres full-text)", () => {
  it("encuentra por la raíz de la palabra y une las palabras con OR", async (ctx) => {
    if (!disponible) return ctx.skip();
    const { keywordSearch } = await import("../src/busqueda.js");
    // "devoluciones" y "devolver" comparten raíz; las demás palabras no existen y no deben bloquear.
    const hits = await keywordSearch("quiero devoluciones de mi pedido urgente zzz", 5);
    expect(hits[0].id).toBe(1);
  });

  it("distingue códigos casi idénticos", async (ctx) => {
    if (!disponible) return ctx.skip();
    const { keywordSearch } = await import("../src/busqueda.js");
    const hits = await keywordSearch("stock del BK-225", 5);
    expect(hits[0].id).toBe(3);
    expect(hits[0]).toEqual(expect.objectContaining({ titulo: expect.any(String), texto: expect.any(String), score: expect.any(Number) }));
  });

  it("devuelve una lista vacía si nada coincide", async (ctx) => {
    if (!disponible) return ctx.skip();
    const { keywordSearch } = await import("../src/busqueda.js");
    expect(await keywordSearch("xyzzy", 5)).toEqual([]);
  });
});
