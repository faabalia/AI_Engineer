import "dotenv/config";
import { answerQuestion } from "./rag.js";
import { createSearch } from "./search.js";

// Diagnóstico del retrieval con los tres escenarios de los apuntes
// ("Diagnóstico y Trazabilidad"): respuesta directa, implícita y sin respuesta.
// Para cada pregunta se inspeccionan los chunks devueltos y sus similitudes.
// Uso: npm run diagnostico

interface Caso {
  escenario: string;
  que: string; // qué verifica este escenario
  pregunta: string;
  esperado?: number; // id del documento que debería aparecer (si lo hay)
}

const CASOS: Caso[] = [
  {
    escenario: "1. DIRECTA",
    que: "el retrieval funciona cuando la respuesta está escrita tal cual",
    pregunta: "¿A qué hora abre el gimnasio los sábados?",
    esperado: 4, // Horarios de apertura
  },
  {
    escenario: "2. IMPLÍCITA",
    que: "la similitud semántica funciona con paráfrasis (coloquial vs formal)",
    pregunta: "¿Me devolvéis el dinero si me arrepiento a los pocos días de apuntarme?",
    esperado: 3, // Procedimiento de desistimiento y reintegro (no usa "devolver" ni "dinero")
  },
  {
    escenario: "3. SIN RESPUESTA",
    que: "el sistema no inventa cuando el corpus no contiene la información",
    pregunta: "¿Tenéis piscina con sauna?",
  },
];

const K = 3;
const search = await createSearch();
const resumen: string[] = [];

for (const caso of CASOS) {
  const { respuesta, resultados } = await answerQuestion(search, caso.pregunta, K);

  console.log(`\n${"=".repeat(88)}`);
  console.log(`${caso.escenario}: ${caso.que}`);
  console.log(`Pregunta: ${caso.pregunta}`);
  console.log(`Esperado: ${caso.esperado ? `documento ${caso.esperado}` : "ninguno (no hay respuesta en el corpus)"}\n`);

  console.log("  pos  id  similitud  fecha       título");
  resultados.forEach((r, i) => {
    const marca = r.id === caso.esperado ? "  ◄ esperado" : "";
    console.log(
      `  ${String(i + 1).padStart(3)}  ${String(r.id).padStart(2)}  ${r.similitud.toFixed(4).padStart(9)}  ${r.fecha}  ${r.titulo}${marca}`,
    );
  });

  // Veredicto según la guía de diagnóstico de los apuntes.
  let veredicto: string;
  if (caso.esperado) {
    const pos = resultados.findIndex((r) => r.id === caso.esperado);
    veredicto =
      pos === 0
        ? "OK: el documento esperado es el primero."
        : pos > 0
          ? `OK, pero mejorable: el documento esperado aparece en la posición ${pos + 1}.`
          : "FALLO: el documento esperado no aparece → problema de indexación o de modelo de embedding.";
  } else {
    const inventa = !/no tengo esa información|no dispongo|no (se )?menciona|no contiene/i.test(respuesta);
    veredicto = inventa
      ? "REVISAR: la respuesta no admite que falta la información (posible invención)."
      : `OK: no inventa. Mejor similitud = ${resultados[0].similitud.toFixed(4)} (compárala con la de los escenarios 1 y 2: la escala depende del modelo de embeddings).`;
  }

  console.log(`\n  Respuesta: ${respuesta.replace(/\s+/g, " ").slice(0, 220)}${respuesta.length > 220 ? "…" : ""}`);
  console.log(`  Veredicto: ${veredicto}`);
  resumen.push(`${caso.escenario.padEnd(18)} ${veredicto}`);
}

console.log(`\n${"=".repeat(88)}\nRESUMEN`);
for (const linea of resumen) console.log(`  ${linea}`);
console.log();
