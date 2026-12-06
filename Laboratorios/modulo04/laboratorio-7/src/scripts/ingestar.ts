import "dotenv/config";
import { join } from "node:path";
import { crearEmbeddings, dimensionesDe, guardarVectores } from "../almacen.js";
import { leerConfig } from "../config.js";
import { cargarCorpus } from "../corpus.js";

const config = leerConfig(process.env);
const documentos = await cargarCorpus(join(import.meta.dirname, "../../datos"));
console.log(`Textos cargados: ${documentos.length}`);

const embeddings = crearEmbeddings(config);
const vectores = await embeddings.embedDocuments(documentos.map((d) => d.pageContent));
console.log(`Modelo: ${config.modeloEmbedding}`);
console.log(`Vectores generados: ${vectores.length}`);
console.log(`Dimensiones: ${dimensionesDe(vectores)}`);

await guardarVectores(config, embeddings, documentos, vectores);
console.log(`Guardados en Qdrant (${config.qdrantUrl}), colección "${config.coleccion}", distancia Cosine.`);
