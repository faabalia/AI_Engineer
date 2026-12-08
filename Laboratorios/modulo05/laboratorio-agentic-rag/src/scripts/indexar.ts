import "dotenv/config";
import { corpus } from "../corpus.js";
import { leerEntorno } from "../entorno.js";
import { cargarOConstruirIndice } from "../indice.js";
import { crearClienteOpenAI, crearEmbedder } from "../openai.js";

const entorno = leerEntorno(process.env);
const embed = crearEmbedder(crearClienteOpenAI(entorno), entorno.modeloEmbedding);

const { indice, reconstruido } = await cargarOConstruirIndice({
  ruta: "indice.json",
  corpus,
  embed,
  modelo: entorno.modeloEmbedding,
});
const dimension = indice.documentos[0]?.vector.length ?? 0;
console.log(
  reconstruido ? "Índice calculado y guardado" : "El índice ya estaba al día",
  `en indice.json (${indice.documentos.length} documentos, ${dimension} dimensiones).`,
);
