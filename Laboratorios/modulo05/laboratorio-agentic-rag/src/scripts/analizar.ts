import { readFile, writeFile } from "node:fs/promises";
import { analizar, formatearInforme } from "../analisis.js";
import { preguntas } from "../preguntas.js";
import type { Traza } from "../traza.js";

const entrada = process.argv[2] ?? "trazas.json";
const salida = process.argv[3] ?? "informe.md";

const trazas = JSON.parse(await readFile(entrada, "utf8")) as Traza[];
const informe = formatearInforme(analizar(trazas, preguntas));
await writeFile(salida, informe, "utf8");
console.log(informe);
console.log(`\nInforme guardado en ${salida}`);
