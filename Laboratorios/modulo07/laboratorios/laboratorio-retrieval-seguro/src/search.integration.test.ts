import pg from "pg";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";
import { applySchema } from "./db.js";
import { createSearch } from "./search.js";

process.loadEnvFile();
const schema = `test_search_${Date.now()}`;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schema},public` });
// Toda pregunta se convierte en el vector [1,0]: así las distancias se conocen.
const { searchChunks, keywordSearch, syncPermissions } = createSearch(pool, async (t) => t.map(() => [1, 0]));

const DIRECTORS = ["directivos"];
const STAFF = ["empleados"];

beforeAll(async () => {
  await pool.query(`CREATE SCHEMA ${schema}`);
  await applySchema(pool);
});
afterAll(async () => {
  await pool.query(`DROP SCHEMA ${schema} CASCADE`);
  await pool.end();
});

// Los restringidos son los MÁS parecidos: si se filtrara después del top-k,
// un empleado se quedaría sin resultados.
beforeEach(async () => {
  await pool.query("DELETE FROM canonical_documents");
  const rows: [string, string[], number[][], string[]][] = [
    ["bandas", DIRECTORS, [[1, 0], [1, 0.1]], ["salario de recepción", "salario de monitores"]],
    ["guia", STAFF, [[1, 1], [0, 1]], ["tu salario y el correo de bienvenida", "el bloqueo y el mantenimiento"]],
  ];
  for (const [id, groups, vectors, texts] of rows) {
    await pool.query("INSERT INTO canonical_documents VALUES ($1, 'wiki', $1, $1, now(), $2, $1)", [id, groups]);
    for (const [i, text] of texts.entries()) {
      await pool.query(
        "INSERT INTO chunks (canonical_id, section, chunk_text, embedding, allowed_groups) VALUES ($1, $2, $3, $4::vector, $5)",
        [id, `s${i}`, text, JSON.stringify(vectors[i]), groups],
      );
    }
  }
});

const ids = (results: { canonicalId: string }[]) => results.map((r) => r.canonicalId);

describe("searchChunks", () => {
  it("filtra dentro de la query: el empleado recibe sus k resultados", async () => {
    expect(ids(await searchChunks("sueldo", STAFF, 2))).toEqual(["guia", "guia"]);
    expect(ids(await searchChunks("sueldo", DIRECTORS, 2))).toEqual(["bandas", "bandas"]);
  });

  it("ordena por distancia coseno y basta con un grupo en común", async () => {
    const results = await searchChunks("x", [...STAFF, ...DIRECTORS], 4);
    expect(ids(results)).toEqual(["bandas", "bandas", "guia", "guia"]);
    expect(results.map((r) => r.score)).toEqual([...results.map((r) => r.score)].sort((a, b) => a - b));
    expect(results[0]!.score).toBeCloseTo(0);
  });

  it("sin grupos no se ve nada", async () => {
    expect(await searchChunks("x", [], 4)).toEqual([]);
  });
});

describe("keywordSearch", () => {
  it("basta con que coincida una palabra y aplica los permisos", async () => {
    const question = "¿Cuál es el salario de un astronauta?";
    expect(ids(await keywordSearch(question, STAFF, 5))).toEqual(["guia"]);
    expect(ids(await keywordSearch(question, DIRECTORS, 5))).toEqual(["bandas", "bandas"]);
  });

  // Estas tres fallan con to_tsquery porque recorta dos veces la raíz.
  it.each(["correo", "bloqueo", "mantenimiento"])("encuentra %s", async (word) => {
    expect(await keywordSearch(word, STAFF, 5)).toHaveLength(1);
  });

  it("una pregunta solo con palabras vacías no devuelve nada", async () => {
    expect(await keywordSearch("de la y el", STAFF, 5)).toEqual([]);
  });

  it("trata la entrada como texto, no como sintaxis de consulta ni SQL", async () => {
    await expect(keywordSearch("salario & ! ( ' ; DROP TABLE chunks", STAFF, 5)).resolves.toHaveLength(1);
  });
});

describe("syncPermissions", () => {
  it("abre el documento y sus chunks a la vez", async () => {
    await syncPermissions("bandas", STAFF);
    expect(ids(await searchChunks("x", STAFF, 1))).toEqual(["bandas"]);
    expect(ids(await keywordSearch("recepción", STAFF, 1))).toEqual(["bandas"]);
    const { rows } = await pool.query("SELECT allowed_groups FROM canonical_documents WHERE id = 'bandas'");
    expect(rows[0].allowed_groups).toEqual(STAFF);
  });

  it("y lo vuelve a cerrar", async () => {
    await syncPermissions("guia", DIRECTORS);
    expect(await searchChunks("x", STAFF, 4)).toEqual([]);
  });

  it.each([
    ["un documento que no existe", "nada", STAFF],
    ["una lista vacía", "bandas", []],
    ["un grupo desconocido", "bandas", ["todos"]],
  ])("rechaza %s", async (_name, id, groups) => {
    await expect(syncPermissions(id, groups)).rejects.toThrow();
  });
});
