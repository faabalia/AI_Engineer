import { readFile } from "node:fs/promises";
import { Document } from "@langchain/core/documents";

export interface Titular {
  id: number;
  texto: string;
  categoria: string;
}

/** Convierte los titulares en documentos: el texto es el contenido y el resto, metadatos. */
export function titularesADocumentos(titulares: Titular[]): Document[] {
  return titulares
    .filter((t) => t.texto.trim() !== "")
    .map((t) => new Document({ pageContent: t.texto, metadata: { id: t.id, categoria: t.categoria } }));
}

export async function cargarTitulares(ruta: string): Promise<Document[]> {
  const bruto = JSON.parse(await readFile(ruta, "utf-8")) as Titular[];
  return titularesADocumentos(bruto);
}
