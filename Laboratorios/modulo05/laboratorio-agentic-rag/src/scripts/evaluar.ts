import "dotenv/config";
import { readFile } from "node:fs/promises";
import { PROMPTS_AGENTE, runAgent } from "../agente.js";
import { crearBuscador } from "../buscador.js";
import { corpus } from "../corpus.js";
import { leerEntorno } from "../entorno.js";
import type { Indice } from "../indice.js";
import { ejecutarLote, type Sistema } from "../lote.js";
import { answerQuestion } from "../naive.js";
import { leerOpciones } from "../opciones.js";
import { crearChat, crearClienteOpenAI, crearEmbedder } from "../openai.js";
import { preguntas } from "../preguntas.js";
import { registrarTraza } from "../traza.js";

const opciones = leerOpciones(process.argv.slice(2), preguntas);
const seleccion = opciones.ids ? preguntas.filter((p) => opciones.ids!.includes(p.id)) : preguntas;

const entorno = leerEntorno(process.env);
const rutaIndice = process.env.INDICE ?? "indice.json";
const cliente = crearClienteOpenAI(entorno);
const indice = JSON.parse(await readFile(rutaIndice, "utf8")) as Indice;
const search = crearBuscador(corpus, indice, crearEmbedder(cliente, entorno.modeloEmbedding));
const chat = crearChat(cliente, entorno.modelo);

const sistemas: Sistema[] = [
  { nombre: "naive", ejecutar: (s, q, c) => answerQuestion(s, q, c) },
  { nombre: "agentic", ejecutar: (s, q, c) => runAgent(s, q, c, PROMPTS_AGENTE[opciones.prompt]) },
];

const total = seleccion.length * sistemas.length * opciones.repeticiones;
console.log(
  `Lanzando ${total} ejecuciones (${seleccion.length} preguntas x ${sistemas.length} sistemas x ${opciones.repeticiones} repeticiones), ` +
    `prompt del agente ${opciones.prompt}, pausa ${opciones.pausaMs} ms, salida ${opciones.salida}\n`,
);

const { ejecutadas, errores } = await ejecutarLote({
  preguntas: seleccion,
  sistemas,
  repeticiones: opciones.repeticiones,
  pausaMs: opciones.pausaMs,
  search,
  chat,
  registrar: (traza) => registrarTraza(opciones.salida, traza),
  log: console.log,
});

console.log(`\nTerminado: ${ejecutadas}/${total} ejecuciones guardadas en ${opciones.salida}.`);
if (errores.length > 0) {
  console.log(`${errores.length} con error (no guardadas):`);
  for (const e of errores) console.log(`  ${e.preguntaId} ${e.sistema} rep ${e.repeticion}: ${e.mensaje}`);
  process.exitCode = 1;
}
