import "dotenv/config";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { crearEmbeddings } from "../almacen.js";
import { buscarAproximada, buscarExacta, buscarMmr, K, CANDIDATOS_MMR, type Resultado } from "../busquedas.js";
import { leerConfig } from "../config.js";
import { CONSULTAS } from "../consultas.js";
import {
  CONFIG_HNSW_POR_DEFECTO, DIVERSIDADES, FULL_SCAN_THRESHOLD_KB, GRID_HNSW, GRID_HNSW_EF,
  HNSW_EF_POR_DEFECTO, INDEXING_THRESHOLD_KB, REPETICIONES,
} from "../experimento.js";
import { embedirPorLotes, OPCIONES_POR_DEFECTO } from "../lotes.js";
import { cosenoEntre, latenciaMediaMs, media, recall, similitudMediaEntrePares } from "../metricas.js";
import { ajustarIndice, crearCliente, nombreColeccionHnsw, prepararColeccionHnsw, prepararColeccionSinAjustar } from "../qdrant.js";

const config = leerConfig(process.env);
const cliente = crearCliente(config.qdrantUrl);
const base = config.coleccion;
console.log("Ajustando índice HNSW de la colección principal...");
await ajustarIndice(cliente, base, CONFIG_HNSW_POR_DEFECTO);
const infoBase = await cliente.getCollection(base);
const dimensiones = (infoBase.config.params.vectors as { size: number }).size;

console.log(`Embebiendo ${CONSULTAS.length} consultas con "${config.modeloEmbedding}"...`);
const embeddings = crearEmbeddings(config);
const vectores = await embedirPorLotes(CONSULTAS, (l) => embeddings.embedDocuments(l), OPCIONES_POR_DEFECTO);

/** Latencia media (ms) de una búsqueda sobre todas las consultas, tras un calentamiento. */
async function latenciaMedia(buscar: (v: number[]) => Promise<unknown>): Promise<number> {
  await buscar(vectores[0] ?? []); // calentamiento
  const porConsulta: number[] = [];
  for (const v of vectores) porConsulta.push(await latenciaMediaMs(() => buscar(v), REPETICIONES));
  return media(porConsulta);
}

const fmt = (n: number, d = 2) => n.toFixed(d);
const secciones: string[] = [];

// 1. Verdad de referencia: KNN exacto
console.log("1/4 Búsqueda exacta (KNN)...");
const exactos = new Map<number, Resultado[]>();
for (const [i, v] of vectores.entries()) exactos.set(i, await buscarExacta(cliente, base, v));
const latExacta = await latenciaMedia((v) => buscarExacta(cliente, base, v));
const diversidadExacta = media([...exactos.values()].map((r) => similitudMediaEntrePares(r.map((x) => x.vector))));
const relevanciaExacta = media(vectores.map((v, i) => media((exactos.get(i) ?? []).map((r) => cosenoEntre(v, r.vector)))));

// 2 y 3. HNSW: umbrales por defecto frente a ajustados, y rejilla m / ef_construct / hnsw_ef
console.log("2/4 HNSW con umbrales por defecto (sin índice)...");
const filasHnsw: string[] = [];
async function evaluarHnsw(coleccion: string, etiqueta: string, indexados: number, hnswEf: number): Promise<void> {
  const recalls: number[] = [];
  for (const [i, v] of vectores.entries()) {
    const aprox = await buscarAproximada(cliente, coleccion, v, hnswEf);
    recalls.push(recall((exactos.get(i) ?? []).map((r) => r.id), aprox.map((r) => r.id)));
  }
  const lat = await latenciaMedia((v) => buscarAproximada(cliente, coleccion, v, hnswEf));
  filasHnsw.push(`| ${etiqueta} | ${hnswEf} | ${indexados} | ${fmt(lat, 2)} | ${fmt(media(recalls), 3)} |`);
  console.log(`   ${etiqueta} ef=${hnswEf}: ${fmt(lat)} ms, recall@${K}=${fmt(media(recalls), 3)}`);
}
const sinAjustar = `${base}-sin-ajustar`;
const indexadosSinAjustar = await prepararColeccionSinAjustar(cliente, base, sinAjustar, dimensiones);
await evaluarHnsw(sinAjustar, "umbrales por defecto (indexing_threshold=10000)", indexadosSinAjustar, HNSW_EF_POR_DEFECTO);
await evaluarHnsw(base, `colección principal ajustada (m=${CONFIG_HNSW_POR_DEFECTO.m}, ef_construct=${CONFIG_HNSW_POR_DEFECTO.efConstruct})`,
  infoBase.indexed_vectors_count ?? 0, HNSW_EF_POR_DEFECTO);

console.log("3/4 HNSW ajustado: rejilla m × ef_construct × hnsw_ef...");
for (const cfg of GRID_HNSW) {
  const nombre = nombreColeccionHnsw(base, cfg);
  const t0 = performance.now();
  const indexados = await prepararColeccionHnsw(cliente, base, nombre, dimensiones, cfg);
  console.log(`   ${nombre}: ${indexados} vectores indexados (${fmt((performance.now() - t0) / 1000, 1)} s)`);
  for (const ef of GRID_HNSW_EF) {
    await evaluarHnsw(nombre, `m=${cfg.m}, ef_construct=${cfg.efConstruct}`, indexados, ef);
  }
}

// 4. MMR
console.log("4/4 MMR...");
const filasMmr: string[] = [
  `| KNN exacto (sin MMR) | – | ${fmt(latExacta)} | ${fmt(relevanciaExacta, 3)} | ${fmt(diversidadExacta, 3)} |`,
];
for (const diversity of DIVERSIDADES) {
  const resultados = new Map<number, Resultado[]>();
  for (const [i, v] of vectores.entries()) resultados.set(i, await buscarMmr(cliente, base, v, diversity));
  const lat = await latenciaMedia((v) => buscarMmr(cliente, base, v, diversity));
  const div = media([...resultados.values()].map((r) => similitudMediaEntrePares(r.map((x) => x.vector))));
  const rel = media(vectores.map((v, i) => media((resultados.get(i) ?? []).map((r) => cosenoEntre(v, r.vector)))));
  filasMmr.push(`| MMR (${CANDIDATOS_MMR} candidatos) | ${diversity} | ${fmt(lat)} | ${fmt(rel, 3)} | ${fmt(div, 3)} |`);
}

const md = `# Comparativa de búsquedas (laboratorio 8)

- Corpus: ${infoBase.points_count} titulares · modelo \`${config.modeloEmbedding}\` · ${dimensiones} dimensiones · distancia Cosine
- Consultas: ${CONSULTAS.length} · k = ${K} · latencia = media de ${REPETICIONES} repeticiones por consulta (cliente → Qdrant local, tras calentamiento)
- Umbrales ajustados para HNSW: \`indexing_threshold=${INDEXING_THRESHOLD_KB}\` KB, \`full_scan_threshold=${FULL_SCAN_THRESHOLD_KB}\` KB
- Configuración HNSW de referencia: m=${CONFIG_HNSW_POR_DEFECTO.m}, ef_construct=${CONFIG_HNSW_POR_DEFECTO.efConstruct}, hnsw_ef=${HNSW_EF_POR_DEFECTO}

## Exacta frente a aproximada (HNSW)

Latencia KNN exacto: **${fmt(latExacta)} ms**. Recall@${K} = proporción de los ${K} resultados exactos que HNSW también devuelve.

| Configuración | hnsw_ef | Vectores indexados | Latencia media (ms) | Recall@${K} |
|---|---|---|---|---|
${filasHnsw.join("\n")}

## MMR y diversidad

Relevancia = coseno medio con la consulta · Similitud media entre resultados = coseno medio entre los ${K} documentos (más baja = más diversos).

| Búsqueda | diversity | Latencia media (ms) | Relevancia media | Similitud media entre resultados |
|---|---|---|---|---|
${filasMmr.join("\n")}
`;
const carpeta = join(import.meta.dirname, "../../evidencias");
await mkdir(carpeta, { recursive: true });
const archivo = join(carpeta, `comparativa-${new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19)}.md`);
await writeFile(archivo, md, "utf-8");
console.log(`\n${md}\nGuardado en ${archivo}`);
