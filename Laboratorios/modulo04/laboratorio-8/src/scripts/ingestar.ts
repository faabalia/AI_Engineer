import "dotenv/config";
import { join } from "node:path";
import { crearEmbeddings, dimensionesDe, guardarVectores } from "../almacen.js";
import { leerConfig } from "../config.js";
import { cargarTitulares } from "../corpus.js";
import { CONFIG_HNSW_POR_DEFECTO } from "../experimento.js";
import { ajustarIndice } from "../qdrant.js";
import { embedirPorLotes, OPCIONES_POR_DEFECTO } from "../lotes.js";

const config = leerConfig(process.env);
const documentos = await cargarTitulares(join(import.meta.dirname, "../../documentos.json"));
console.log(`Titulares cargados: ${documentos.length}`);

const embeddings = crearEmbeddings(config);
const vectores = await embedirPorLotes(
  documentos.map((d) => d.pageContent),
  (lote) => embeddings.embedDocuments(lote),
  { ...OPCIONES_POR_DEFECTO, alProgreso: (hechos, total) => console.log(`  embeddings ${hechos}/${total}`) },
);
console.log(`Modelo: ${config.modeloEmbedding}`);
console.log(`Vectores generados: ${vectores.length}`);
console.log(`Dimensiones: ${dimensionesDe(vectores)}`);

const almacen = await guardarVectores(config, embeddings, documentos, vectores);
const indexados = await ajustarIndice(almacen.client, config.coleccion, CONFIG_HNSW_POR_DEFECTO);
const info = await almacen.client.getCollection(config.coleccion);
console.log(`Guardados en Qdrant (${config.qdrantUrl}), colección "${config.coleccion}".`);
console.log(`Índice HNSW construido: ${indexados} vectores indexados (m=${CONFIG_HNSW_POR_DEFECTO.m}, ef_construct=${CONFIG_HNSW_POR_DEFECTO.efConstruct}).`);
console.log(`Puntos: ${info.points_count} · distancia: ${JSON.stringify(info.config.params.vectors)}`);
