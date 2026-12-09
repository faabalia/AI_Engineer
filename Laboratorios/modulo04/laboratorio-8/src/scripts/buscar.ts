import "dotenv/config";
import { buscarAproximada, buscarExacta, buscarMmr, type Resultado } from "../busquedas.js";
import { crearEmbeddings } from "../almacen.js";
import { leerConfig } from "../config.js";
import { crearCliente } from "../qdrant.js";
import { HNSW_EF_POR_DEFECTO } from "../experimento.js";

const consulta = process.argv.slice(2).join(" ").trim();
if (!consulta) {
  console.error('Uso: npm run buscar -- "tu consulta"');
  process.exit(1);
}

const config = leerConfig(process.env);
const cliente = crearCliente(config.qdrantUrl);

const vector = await crearEmbeddings(config).embedQuery(consulta);

function mostrar(titulo: string, resultados: Resultado[]): void {
  console.log(`\n${titulo}`);
  resultados.forEach((r, i) =>
    console.log(`  ${i + 1}. [${r.score.toFixed(3)}] (${r.categoria}) ${r.texto}`),
  );
}

console.log(`Consulta: "${consulta}"`);
mostrar("Exacta (KNN, exact=true)", await buscarExacta(cliente, config.coleccion, vector));
mostrar(`Aproximada (HNSW, hnsw_ef=${HNSW_EF_POR_DEFECTO})`, await buscarAproximada(cliente, config.coleccion, vector, HNSW_EF_POR_DEFECTO));
for (const diversity of [0, 0.5, 1]) {
  mostrar(`MMR (50 candidatos, diversity=${diversity})`, await buscarMmr(cliente, config.coleccion, vector, diversity));
}
