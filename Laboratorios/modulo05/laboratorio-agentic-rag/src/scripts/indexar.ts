import "dotenv/config";
import { corpus } from "../corpus.js";
import { leerEntorno } from "../entorno.js";
import { cargarOConstruirIndice } from "../indice.js";
import { crearClienteOpenAI, crearEmbedder } from "../openai.js";

const entorno = leerEntorno(process.env);
const rutaIndice = process.env.INDICE ?? "indice.json";
const embed = crearEmbedder(crearClienteOpenAI(entorno), entorno.modeloEmbedding);

const { indice, reconstruido } = await cargarOConstruirIndice({
  ruta: rutaIndice,
  corpus,
  embed,
  modelo: entorno.modeloEmbedding,
});
const dimension = indice.documentos[0]?.vector.length ?? 0;
console.log(
  reconstruido ? "Índice calculado y guardado" : "El índice ya estaba al día",
  `en ${rutaIndice} (${indice.documentos.length} documentos, ${dimension} dimensiones).`,
);
