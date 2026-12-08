import "dotenv/config";
import { readFile } from "node:fs/promises";
import { PROMPTS_AGENTE, runAgent } from "../agente.js";
import { crearBuscador } from "../buscador.js";
import { corpus } from "../corpus.js";
import { leerEntorno } from "../entorno.js";
import type { Indice } from "../indice.js";
import { answerQuestion } from "../naive.js";
import { leerArgumentosPreguntar } from "../opciones.js";
import { crearChat, crearClienteOpenAI, crearEmbedder } from "../openai.js";
import { registrarTraza } from "../traza.js";

const { pregunta, salida, prompt } = leerArgumentosPreguntar(process.argv.slice(2));

const entorno = leerEntorno(process.env);
const rutaIndice = process.env.INDICE ?? "indice.json";
const cliente = crearClienteOpenAI(entorno);
const indice = JSON.parse(await readFile(rutaIndice, "utf8")) as Indice;
const search = crearBuscador(corpus, indice, crearEmbedder(cliente, entorno.modeloEmbedding));
const chat = crearChat(cliente, entorno.modelo);

const sistemas = [
  (s: typeof search, q: string, c: typeof chat) => answerQuestion(s, q, c),
  (s: typeof search, q: string, c: typeof chat) => runAgent(s, q, c, PROMPTS_AGENTE[prompt]),
];

for (const ejecutar of sistemas) {
  const { respuesta, traza } = await ejecutar(search, pregunta, chat);
  await registrarTraza(salida, traza);
  console.log(`\n=== ${traza.sistema.toUpperCase()}${traza.sistema === "agentic" ? ` (prompt ${prompt})` : ""} ===`);
  console.log(respuesta);
  console.log(
    `[${traza.llamadasModelo} llamadas, ${traza.tokensEntrada} tokens in / ${traza.tokensSalida} out, ${traza.latenciaMs} ms]`,
  );
  for (const b of traza.busquedas) console.log(`  búsqueda "${b.consulta}" -> ${b.ids.join(", ")}`);
}
