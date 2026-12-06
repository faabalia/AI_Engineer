import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { Document } from "@langchain/core/documents";

export interface EntradaIndice {
  archivo: string;
  categoria: string;
  titulo: string;
}

export async function cargarIndice(dir: string): Promise<EntradaIndice[]> {
  const bruto: unknown = JSON.parse(await readFile(join(dir, "indice.json"), "utf-8"));
  if (!Array.isArray(bruto)) {
    throw new Error("indice.json debe ser un array.");
  }
  return bruto.map((e, i) => {
    const { archivo, categoria, titulo } = (e ?? {}) as Partial<EntradaIndice>;
    if (!archivo || !categoria || !titulo) {
      throw new Error(`indice.json: la entrada ${i} necesita archivo, categoria y titulo.`);
    }
    return { archivo, categoria, titulo };
  });
}

/** Un texto = un Document (los textos son cortos, no se trocean). */
export async function cargarCorpus(dir: string): Promise<Document[]> {
  const indice = await cargarIndice(dir);
  return Promise.all(
    indice.map(async ({ archivo, categoria, titulo }) => {
      const texto = (await readFile(join(dir, archivo), "utf-8")).trim();
      return new Document({ pageContent: texto, metadata: { categoria, titulo, archivo } });
    }),
  );
}

export function categoriasDe(indice: EntradaIndice[]): string[] {
  return [...new Set(indice.map((e) => e.categoria))];
}
