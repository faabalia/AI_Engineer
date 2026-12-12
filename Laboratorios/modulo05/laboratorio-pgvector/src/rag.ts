import { cliente, MODELO } from "./openai.js";
import type { Resultado, Search } from "./tipos.js";

const INSTRUCCIONES = `Eres el asistente de atención al socio del gimnasio Fibra Norte.
Responde a la pregunta usando SOLO la información del CONTEXTO.
Reglas:
- Si el contexto no contiene la respuesta, di exactamente que no tienes esa información. No te inventes nada ni uses conocimiento propio.
- Cada fragmento del contexto indica su fecha. Si dos fragmentos se contradicen, da prioridad al de fecha más reciente y menciona que existe una versión anterior distinta.
- Responde en español, de forma breve, y cita el número del fragmento entre corchetes, por ejemplo [2].`;

// Convierte los resultados de la búsqueda en el texto que verá el modelo.
// Se incluyen título, fuente y fecha: el modelo los necesita para decidir
// cuál de dos versiones de una política es la vigente.
export function montarContexto(resultados: Resultado[]): string {
  return resultados
    .map(
      (r, i) =>
        `[${i + 1}] ${r.titulo} (fuente: ${r.fuente}, fecha: ${r.fecha})\n${r.texto}`,
    )
    .join("\n\n");
}

export interface Respuesta {
  respuesta: string;
  resultados: Resultado[]; // los chunks usados, para poder inspeccionarlos
}

// El RAG recibe el buscador como parámetro: no sabe (ni le importa) si busca
// en memoria, en pgvector o en otro sitio. Solo depende del contrato Search.
export async function answerQuestion(
  search: Search,
  pregunta: string,
  k: number,
): Promise<Respuesta> {
  const resultados = await search(pregunta, k);
  const contexto = montarContexto(resultados);

  const completado = await cliente.chat.completions.create({
    model: MODELO,
    temperature: 0, // queremos respuestas fieles al contexto, no creativas
    messages: [
      { role: "system", content: INSTRUCCIONES },
      { role: "user", content: `CONTEXTO:\n${contexto}\n\nPREGUNTA: ${pregunta}` },
    ],
  });

  return {
    respuesta: completado.choices[0].message.content ?? "",
    resultados,
  };
}
