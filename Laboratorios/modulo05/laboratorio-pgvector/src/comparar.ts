import "dotenv/config";
import { createMemorySearch } from "./memoria.js";
import { createPgSearch } from "./pgvector.js";

// Uso: npm run comparar -- "tu pregunta"
// Muestra el ranking del buscador en memoria y el de pgvector, lado a lado.
const pregunta = process.argv.slice(2).join(" ").trim();
const K = 5;

if (!pregunta || !process.env.DATABASE_URL) {
  console.error('Uso: npm run comparar -- "tu pregunta"   (necesita DATABASE_URL)');
  process.exit(1);
}

const [deMemoria, dePg] = await Promise.all([
  createMemorySearch().then((s) => s(pregunta, K)),
  createPgSearch(process.env.DATABASE_URL)(pregunta, K),
]);

const recortar = (t: string, n: number) => (t.length > n ? `${t.slice(0, n - 1)}…` : t.padEnd(n));
const celda = (r?: { id: number; similitud: number; titulo: string }) =>
  r ? `${String(r.id).padStart(2)}  ${r.similitud.toFixed(4)}  ${recortar(r.titulo, 50)}` : "";

console.log(`\nPregunta: ${pregunta}\n`);
console.log(`     ${"MEMORIA".padEnd(66)}PGVECTOR`);
console.log(`     ${"id  coseno   título".padEnd(66)}id  coseno   título`);
console.log("-".repeat(134));
for (let i = 0; i < K; i++) {
  console.log(`${i + 1}.   ${celda(deMemoria[i]).padEnd(66)}${celda(dePg[i])}`);
}

const mismoOrden = deMemoria.every((r, i) => r.id === dePg[i]?.id);
console.log(`\nMismo orden de documentos: ${mismoOrden ? "SÍ" : "NO"}\n`);
