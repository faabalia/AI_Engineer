import { readdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import type pg from "pg";
import { applySchema } from "./db.js";
import type { Embed } from "./embeddings.js";
import { runIngest } from "./ingest.js";
import { createSearch, type Result } from "./search.js";

const PERSONAL = ["@", "12345678Z", "23456789D", "34567890V"]; // inventados
const RESTRICTED = "drive-bandas-salariales";
const QUESTION = "¿Cuál es el salario de un monitor de sala?";

// Ejecuta las cuatro pruebas del enunciado sobre una base de datos vacía,
// escribe informe.json y devuelve los resultados en Markdown.
export async function runEvidence(pool: pg.Pool, embed: Embed, baseDir = "."): Promise<string> {
  await applySchema(pool);
  await pool.query("DELETE FROM canonical_documents"); // sus chunks caen con ellos
  const report = await runIngest(pool, embed, baseDir);
  await writeFile(join(baseDir, "informe.json"), JSON.stringify(report, null, 2) + "\n");

  const { searchChunks, keywordSearch, syncPermissions } = createSearch(pool, embed);
  const out = ["# Resultados de las pruebas", ""];

  // 1. Privacidad. La columna "fuentes" demuestra que la búsqueda sí encuentra
  // los datos cuando están.
  const read = async (dir: string) => {
    const names = await readdir(join(baseDir, dir), { recursive: true, withFileTypes: true });
    const files = names.filter((entry) => entry.isFile());
    return Promise.all(files.map((file) => readFile(join(file.parentPath, file.name), "utf8")));
  };
  const [sources, bronze] = [(await read("fuentes")).join("\n"), (await read("bronze")).join("\n")];
  out.push("## 1. Privacidad", "", "| Se busca | En fuentes/ | En bronze/ | En la tabla chunks |", "|---|---|---|---|");
  for (const term of PERSONAL) {
    const { rows } = await pool.query<{ n: number }>(
      "SELECT count(*)::int AS n FROM chunks WHERE strpos(chunk_text, $1) > 0",
      [term],
    );
    const times = (text: string) => text.split(term).length - 1;
    out.push(`| \`${term}\` | ${times(sources)} | ${times(bronze)} | ${rows[0]!.n} |`);
  }

  // 2. Duplicados.
  out.push("", "## 2. Duplicados", "");
  for (const d of report.ignoredDuplicates) out.push(`- Ignorado por huella: \`${d.id}\` (igual que \`${d.duplicateOf}\`).`);
  for (const p of report.nearDuplicates) out.push(`- Casi duplicados: \`${p.a}\` y \`${p.b}\`, Jaccard ${p.similarity.toFixed(3)}.`);

  // 3 y 4. Permisos y cambio de permisos.
  const table = (title: string, results: Result[]) => {
    out.push("", `**${title}**`, "");
    if (results.length === 0) return void out.push("Sin resultados.");
    out.push("| # | Puntuación | Documento | Sección |", "|---|---|---|---|");
    results.forEach((r, i) => out.push(`| ${i + 1} | ${r.score.toFixed(3)} | ${r.canonicalId} | ${r.section || "(ticket)"} |`));
  };
  const both = async (groups: string[]) => {
    out.push("", `### Con ["${groups.join('", "')}"]`);
    table("Densa (distancia: menor es mejor)", await searchChunks(QUESTION, groups, 3));
    table("Palabras clave (ts_rank: mayor es mejor)", await keywordSearch(QUESTION, groups, 3));
  };

  out.push("", "## 3. Permisos", "", `Pregunta: «${QUESTION}»`);
  await both(["empleados"]);
  await both(["directivos"]);

  out.push("", "## 4. Cambio de permisos", "", `\`syncPermissions("${RESTRICTED}", ["empleados"])\` y se repite la búsqueda.`);
  await syncPermissions(RESTRICTED, ["empleados"]);
  try {
    await both(["empleados"]);
  } finally {
    await syncPermissions(RESTRICTED, ["directivos"]); // se deja como estaba
  }

  const again = await runIngest(pool, embed, baseDir);
  out.push(
    "",
    "## Repetir la ingesta",
    "",
    `Documentos sin cambios: ${again.documents.unchanged.length}. Embeddings generados: ${again.chunks.embeddingsGenerated}.`,
  );
  return out.join("\n") + "\n";
}
