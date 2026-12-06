import type { VectorStore } from "@langchain/core/vectorstores";

export interface Resultado {
  titulo: string;
  categoria: string;
  texto: string;
  /** Similitud coseno devuelta por Qdrant: más alto = más parecido. */
  score: number;
}

export interface OpcionesBusqueda {
  categoria?: string;
  k?: number;
}

export const K_POR_DEFECTO = 3;

export class Buscador {
  constructor(
    private readonly almacen: VectorStore,
    private readonly categorias: readonly string[],
  ) {}

  async buscar(consulta: string, { categoria, k = K_POR_DEFECTO }: OpcionesBusqueda = {}): Promise<Resultado[]> {
    if (!consulta.trim()) {
      throw new Error("La consulta no puede estar vacía.");
    }
    if (categoria !== undefined && !this.categorias.includes(categoria)) {
      throw new Error(`Categoría desconocida "${categoria}". Disponibles: ${this.categorias.join(", ")}.`);
    }
    // Filtro nativo de Qdrant sobre el payload que guarda LangChain (metadata.categoria).
    const filtro = categoria ? { must: [{ key: "metadata.categoria", match: { value: categoria } }] } : undefined;
    const encontrados = await this.almacen.similaritySearchWithScore(consulta, k, filtro);
    return encontrados.map(([doc, score]) => ({
      titulo: String(doc.metadata.titulo),
      categoria: String(doc.metadata.categoria),
      texto: doc.pageContent,
      score,
    }));
  }
}
