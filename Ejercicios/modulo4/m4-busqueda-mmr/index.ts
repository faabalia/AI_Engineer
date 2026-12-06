// mod-4/example-5/index.ts — 4.5 Búsqueda MMR (Maximal Marginal Relevance) con Qdrant y LangChain
//
// ¿Qué es MMR?
//   Una búsqueda normal devuelve los `k` chunks más cercanos a la pregunta, aunque
//   digan casi lo mismo. MMR trae `fetchK` candidatos y elige `k` uno a uno,
//   premiando los que se parecen a la pregunta PERO se diferencian de los ya elegidos.
//
// Parámetros:
//   - fetchK: candidatos iniciales que trae Qdrant (los más cercanos)
//   - k: resultados finales que se quedan
//   - lambda (0 a 1): peso de la relevancia
//       * 1.0 -> solo relevancia (igual que la búsqueda normal)
//       * 0.5 -> equilibrio
//       * 0.0 -> solo diversidad
//

import "dotenv/config";
import fs from "node:fs";
import path from "node:path";
import { Document } from "@langchain/core/documents";
import { ChatOpenAI, OpenAIEmbeddings } from "@langchain/openai";
import { QdrantVectorStore } from "@langchain/qdrant";
import { RecursiveCharacterTextSplitter } from "@langchain/textsplitters";

const url = "http://localhost:6333";
const collectionName = "company_abc_tienda";

// ---------------------------------------------------------------------------
// 1. CARGAR LOS .TXT DE LA TIENDA EN QDRANT
// ---------------------------------------------------------------------------
// Cada párrafo de los .txt es un chunk: primera línea = tema, segunda = texto.
const fuentes = ["web.txt", "faq.txt", "emails.txt", "chat.txt"];

// chunkSize pequeño y sin solape: cada párrafo queda en su propio chunk
const splitter = new RecursiveCharacterTextSplitter({
  chunkSize: 200,
  chunkOverlap: 0,
});

const docs: Document[] = [];

for (const fuente of fuentes) {
  const contenido = fs
    .readFileSync(path.join(import.meta.dirname, "tienda", fuente), "utf-8")
    .replace(/\r\n/g, "\n");

  const chunks = await splitter.createDocuments([contenido], [{ fuente }]);

  for (const chunk of chunks) {
    chunk.metadata.tema = chunk.pageContent.split("\n")[0];
  }

  docs.push(...chunks);
}

// distance: "Euclid" -> menor distancia = más parecido (0 = idéntico)
const embeddings = new OpenAIEmbeddings({ model: "embed" });

const tienda = new QdrantVectorStore(embeddings, {
  url,
  collectionName,
  collectionConfig: {
    vectors: { size: 1024, distance: "Euclid" },
  },
});

// Reinicia la colección para no duplicar chunks al ejecutar varias veces
await tienda.client.deleteCollection(collectionName).catch(() => {});
await tienda.addDocuments(docs);
console.log(`✅ ${docs.length} chunks guardados desde ${fuentes.length} fuentes (${fuentes.join(", ")})`);

// ---------------------------------------------------------------------------
// 2. FUNCIONES DE APOYO
// ---------------------------------------------------------------------------

// @langchain/qdrant envía `lambda` a Qdrant como `diversity`, que funciona al revés
// (0 = relevancia, 1 = diversidad), por eso se pasa invertido.
function buscarConMMR(
  consulta: string,
  { lambda, k, fetchK }: { lambda: number; k: number; fetchK: number },
) {
  return tienda.maxMarginalRelevanceSearch(consulta, {
    k,
    fetchK,
    lambda: 1 - lambda,
  });
}

// El LLM responde usando SOLO el contexto recuperado
async function responderConContexto(pregunta: string, contexto: Document[]) {
  const modelo = new ChatOpenAI({ model: "smart" });

  const respuesta = await modelo.invoke(
    `Eres el asistente de una tienda online. Responde en un máximo de 4 frases cortas
usando SOLO la información del contexto. Si alguna parte de la pregunta no está en el
contexto, dilo claramente con "No tengo información sobre ...".

Contexto:
${contexto.map((doc) => `- ${doc.pageContent.replace(/\n/g, ": ")}`).join("\n")}

Pregunta: ${pregunta}`,
  );

  return respuesta.content;
}

// Dibuja una tabla con bordes en la consola (`pie`: filas de resumen al final)
function imprimirTabla(cabeceras: string[], filas: string[][], pie: string[][] = []) {
  const anchos = cabeceras.map((cabecera, i) =>
    Math.max(cabecera.length, ...[...filas, ...pie].map((fila) => fila[i].length)),
  );
  const linea = (izq: string, medio: string, der: string) =>
    izq + anchos.map((ancho) => "─".repeat(ancho + 2)).join(medio) + der;
  const fila = (celdas: string[]) =>
    "│" + celdas.map((celda, i) => ` ${celda.padEnd(anchos[i])} `).join("│") + "│";

  console.log(linea("┌", "┬", "┐"));
  console.log(fila(cabeceras));
  console.log(linea("├", "┼", "┤"));
  for (const celdas of filas) console.log(fila(celdas));
  if (pie.length > 0) {
    console.log(linea("├", "┼", "┤"));
    for (const celdas of pie) console.log(fila(celdas));
  }
  console.log(linea("└", "┴", "┘"));
}

// ---------------------------------------------------------------------------
// 3. EJEMPLO: BÚSQUEDA NORMAL VS MMR EN UN RAG
// ---------------------------------------------------------------------------
// Situación real: la política de devoluciones está copiada en 4 sitios
// (mod-4/example-5/tienda/: web.txt, faq.txt, emails.txt, chat.txt), mientras que
// envíos, garantía y pagos aparecen una sola vez.
//
// El cliente hace una pregunta con 4 partes. Con solo `k` = 4 huecos de contexto:
//   - Búsqueda normal: gasta 2 huecos en la MISMA política de devoluciones
//     y no le queda hueco para envíos -> el LLM no sabe responder esa parte.
//   - MMR: descarta la devolución repetida y usa ese hueco para envíos
//     -> el LLM responde las 4 partes.
async function exampleSearchMMR({ lambda = 0.5, k = 5, fetchK = 8 } = {}) {
  const pregunta =
    "Antes de comprar un portátil, ¿qué pasa si no me gusta, cuándo llega, cómo pago y qué garantía tiene?";

  const temasNecesarios = ["DEVOLUCIONES", "ENVÍOS", "PAGOS", "GARANTÍA"];

  console.log(`\n=== MMR · búsqueda normal vs MMR ===`);
  console.log(`❓ "${pregunta}"`);
  console.log(`   Temas que necesita la respuesta: ${temasNecesarios.join(", ")}`);
  console.log(`   fetchK=${fetchK} · k=${k} · λ=${lambda}\n`);

  const normal = await tienda.similaritySearch(pregunta, k);
  const mmr = await buscarConMMR(pregunta, { lambda, k, fetchK });

  const resumen = (resultados: Document[]) => {
    const faltan = temasNecesarios.filter(
      (tema) => !resultados.some((doc) => doc.metadata.tema === tema),
    );
    const cubiertos = temasNecesarios.length - faltan.length;
    return `${cubiertos}/${temasNecesarios.length} temas` +
      (faltan.length > 0 ? ` (falta ${faltan.join(", ")})` : " (completo)");
  };

  // Marca los chunks que repiten un tema ya recuperado (huecos desperdiciados)
  const celdas = (resultados: Document[]) =>
    resultados.map((doc, i) => {
      const repetido = resultados
        .slice(0, i)
        .some((anterior) => anterior.metadata.tema === doc.metadata.tema);
      return `${doc.metadata.tema} · ${doc.metadata.fuente}${repetido ? "  ← repetido" : ""}`;
    });

  const celdasNormal = celdas(normal);
  const celdasMMR = celdas(mmr);

  console.log("Contexto que recibiría el LLM:");
  imprimirTabla(
    ["#", "Búsqueda normal", `Búsqueda MMR (λ=${lambda})`],
    celdasNormal.map((celda, i) => [String(i + 1), celda, celdasMMR[i] ?? ""]),
    [["", resumen(normal), resumen(mmr)]],
  );

  // Lo que de verdad importa: la respuesta final que recibe el cliente
  console.log("\n🤖 Respuesta del LLM con la búsqueda NORMAL:");
  console.log(await responderConContexto(pregunta, normal));

  console.log(`\n🤖 Respuesta del LLM con MMR (λ=${lambda}):`);
  console.log(await responderConContexto(pregunta, mmr));
  console.log();
}

// ---------------------------------------------------------------------------
// EJECUCIÓN: comenta o descomenta las variantes que quieras probar
// ---------------------------------------------------------------------------

// MMR: contexto sin repeticiones -> el LLM responde todas las partes
await exampleSearchMMR();
// await exampleSearchMMR({ lambda: 1 });     // solo relevancia = igual que la búsqueda normal
// await exampleSearchMMR({ lambda: 0.7 });   // poca diversidad: vuelve la devolución repetida
// await exampleSearchMMR({ k: 4 });          // con 4 huecos MMR no llega a envíos: falta ENVÍOS
// await exampleSearchMMR({ fetchK: 4 });     // fetchK = k: MMR solo reordena, no tiene de dónde elegir
