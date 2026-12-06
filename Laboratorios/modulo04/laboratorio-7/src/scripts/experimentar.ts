import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { abrirAlmacen, crearEmbeddings } from "../almacen.js";
import { Buscador } from "../buscador.js";
import { leerConfig } from "../config.js";
import { cargarIndice, categoriasDe } from "../corpus.js";
import { formatearResultados } from "../formato.js";

interface Caso {
  grupo: string;
  consulta: string;
  categoria?: string;
}

const casos: Caso[] = [
  { grupo: "Sinónimos (no comparten palabras con el texto)", consulta: "contenedores virtuales ligeros para desplegar software" },
  { grupo: "Sinónimos (no comparten palabras con el texto)", consulta: "descansar bien por la noche" },
  { grupo: "Sinónimos (no comparten palabras con el texto)", consulta: "caminata hasta Galicia" },
  { grupo: "Sinónimos (no comparten palabras con el texto)", consulta: "dinero guardado para imprevistos" },
  { grupo: "Sin relación con los textos", consulta: "cómo reparar una bicicleta" },
  { grupo: "Sin relación con los textos", consulta: "cómo funciona un agujero negro" },
  { grupo: "Sin relación con los textos", consulta: "receta de pizza napolitana" },
  { grupo: "Mismo término, distinta categoría", consulta: "alimentación" },
  { grupo: "Mismo término, distinta categoría", consulta: "alimentación", categoria: "salud" },
  { grupo: "Mismo término, distinta categoría", consulta: "alimentación", categoria: "cocina" },
  { grupo: "Mismo término, distinta categoría", consulta: "alimentación", categoria: "deporte" },
];

const config = leerConfig(process.env);
const categorias = categoriasDe(await cargarIndice(join(import.meta.dirname, "../../datos")));
const buscador = new Buscador(abrirAlmacen(config, crearEmbeddings(config)), categorias);

const salida: string[] = [`Modelo: ${config.modeloEmbedding} | Colección: ${config.coleccion}`];
let grupoActual = "";
for (const { grupo, consulta, categoria } of casos) {
  if (grupo !== grupoActual) {
    salida.push("", `=== ${grupo} ===`);
    grupoActual = grupo;
  }
  const resultados = await buscador.buscar(consulta, categoria ? { categoria } : {});
  salida.push(formatearResultados(consulta, resultados, categoria));
}

const texto = salida.join("\n");
console.log(texto);

const sello = new Date().toISOString().replace(/[-:]/g, "").replace("T", "-").slice(0, 15);
const dir = join(import.meta.dirname, "../../evidencias");
await mkdir(dir, { recursive: true });
await writeFile(join(dir, `evidencia-${sello}.txt`), `${texto}\n`, "utf-8");
console.log(`\nEvidencia guardada en evidencias/evidencia-${sello}.txt`);
