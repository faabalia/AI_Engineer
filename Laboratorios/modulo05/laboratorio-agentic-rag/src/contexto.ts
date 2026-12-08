import type { Resultado } from "./buscador.js";

/** Convierte chunks en texto para el modelo, con el id visible para poder citarlo y trazarlo. */
export function formatearChunks(chunks: readonly Resultado[]): string {
  return chunks.map((c) => `[id: ${c.id}] ${c.titulo} (${c.fuente}, ${c.fecha})\n${c.texto}`).join("\n\n");
}
