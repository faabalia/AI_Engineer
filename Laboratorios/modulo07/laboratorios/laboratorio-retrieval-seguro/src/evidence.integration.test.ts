import { cp, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import pg from "pg";
import { afterAll, beforeAll, expect, it } from "vitest";
import { runEvidence } from "./evidence.js";

process.loadEnvFile();
const schema = `test_evidence_${Date.now()}`;
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, options: `-c search_path=${schema},public` });
let dir: string;

beforeAll(async () => {
  await pool.query(`CREATE SCHEMA ${schema}`);
  dir = await mkdtemp(join(tmpdir(), "evidence-"));
  await cp("fuentes", join(dir, "fuentes"), { recursive: true });
  await cp("fuentes.json", join(dir, "fuentes.json"));
});
afterAll(async () => {
  await pool.query(`DROP SCHEMA ${schema} CASCADE`);
  await pool.end();
  await rm(dir, { recursive: true, force: true });
});

it("genera las cuatro pruebas y deja los permisos como estaban", async () => {
  const markdown = await runEvidence(pool, async (texts) => texts.map((t) => [t.length, 1]), dir);
  expect(markdown).toMatch(/\| `@` \| [1-9]\d* \| 0 \| 0 \|/);
  const [, employees, , opened] = markdown.split(/### Con /);
  expect(employees).not.toContain("drive-bandas-salariales");
  expect(opened).toContain("drive-bandas-salariales");
  expect(markdown).toContain("Embeddings generados: 0.");
  const { rows } = await pool.query("SELECT DISTINCT allowed_groups FROM chunks WHERE canonical_id = 'drive-bandas-salariales'");
  expect(rows).toEqual([{ allowed_groups: ["directivos"] }]);
});
