import pg from "pg";
import { embeber } from "./openai.js";
import type { Resultado, Search } from "./tipos.js";

// Fila tal como la devuelve Postgres.
interface Fila {
  id: number;
  contenido: string;
  metadatos: { titulo: string; fuente: string; fecha: string };
  similitud: number;
}

// Convierte una fila de Postgres en el contrato Resultado.
// Aquí es donde se "esconde" el almacén: fuera de este archivo nadie sabe
// que existe una tabla, jsonb ni nada parecido.
function aResultado(f: Fila): Resultado {
  return {
    id: f.id,
    titulo: f.metadatos.titulo,
    fuente: f.metadatos.fuente,
    fecha: f.metadatos.fecha,
    texto: f.contenido,
    similitud: f.similitud,
  };
}

// Búsqueda con filtro opcional por fecha. Es la misma que Search, más un
// tercer parámetro opcional: por eso sigue siendo asignable a Search.
export type SearchFiltrado = (
  pregunta: string,
  k: number,
  fechaMinima?: string, // AAAA-MM-DD: solo documentos con fecha >= esta
) => Promise<Resultado[]>;

// Consulta compartida por las dos variantes.
async function buscar(
  pool: pg.Pool,
  pregunta: string,
  k: number,
  fechaMinima?: string,
): Promise<Resultado[]> {
  const [vectorPregunta] = await embeber([pregunta]);

  // <=> es la DISTANCIA coseno (0 = idénticos, 2 = opuestos). Ordenar por
  // distancia ascendente equivale a ordenar por similitud descendente, y es
  // lo que permite al índice HNSW acelerar la consulta.
  // La similitud coseno es 1 - distancia.
  //
  // Filtro: metadatos->>'fecha' extrae la fecha como texto. Con el formato
  // AAAA-MM-DD, comparar textos equivale a comparar fechas.
  // Si $3 es NULL (sin filtro), la condición se cumple siempre.
  const { rows } = await pool.query<Fila>(
    `SELECT id, contenido, metadatos,
            1 - (embedding <=> $1::vector) AS similitud
     FROM chunks
     WHERE ($3::text IS NULL OR metadatos->>'fecha' >= $3::text)
     ORDER BY embedding <=> $1::vector
     LIMIT $2`,
    [JSON.stringify(vectorPregunta), k, fechaMinima ?? null],
  );

  return rows.map(aResultado);
}

// Pool = conjunto de conexiones reutilizables. allowExitOnIdle deja que el
// proceso termine cuando no hay consultas pendientes.
function crearPool(databaseUrl: string): pg.Pool {
  return new pg.Pool({ connectionString: databaseUrl, allowExitOnIdle: true });
}

// Buscador sobre pgvector. Cumple el mismo contrato Search que el de memoria.
export function createPgSearch(databaseUrl: string): Search {
  const pool = crearPool(databaseUrl);
  return (pregunta, k) => buscar(pool, pregunta, k);
}

// Variante que además acepta una fecha mínima.
export function createPgSearchFiltrado(databaseUrl: string): SearchFiltrado {
  const pool = crearPool(databaseUrl);
  return (pregunta, k, fechaMinima) => buscar(pool, pregunta, k, fechaMinima);
}
