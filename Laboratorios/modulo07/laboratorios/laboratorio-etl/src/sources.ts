import { readFile } from "node:fs/promises";
import type { Source, SourceType } from "./types.js";

const SOURCE_TYPES: readonly SourceType[] = ["pdf", "web", "ticket"];

/**
 * Valida datos ya parseados de fuentes.json y los devuelve tipados.
 * Es una función pura (no toca el disco), por eso se testea fácil.
 * Si hay problemas lanza UN solo error con todos a la vez, para corregir el fichero de una pasada.
 */
export function parseSources(data: unknown): Source[] {
  if (!Array.isArray(data)) {
    throw new Error("fuentes.json debe ser una lista de fuentes");
  }

  const problems: string[] = [];
  const seenIds = new Set<string>();
  const sources: Source[] = [];

  data.forEach((entry: unknown, index) => {
    const where = `fuente #${index + 1}`;
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) {
      problems.push(`${where}: debe ser un objeto`);
      return;
    }
    const e = entry as Record<string, unknown>;
    const before = problems.length;

    if (typeof e.id !== "string" || e.id.trim() === "") {
      problems.push(`${where}: falta el id`);
    } else if (seenIds.has(e.id)) {
      problems.push(`${where}: el id "${e.id}" está repetido`);
    } else {
      seenIds.add(e.id);
    }

    if (!SOURCE_TYPES.includes(e.type as SourceType)) {
      problems.push(`${where}: type debe ser ${SOURCE_TYPES.join(", ")}`);
    }
    if (typeof e.path !== "string" || e.path.trim() === "") {
      problems.push(`${where}: falta la ruta (path)`);
    }
    if (
      !Array.isArray(e.allowedGroups) ||
      e.allowedGroups.length === 0 ||
      !e.allowedGroups.every((g) => typeof g === "string" && g.trim() !== "")
    ) {
      // Sin grupos, nadie podría ver el documento: es casi seguro un olvido.
      problems.push(`${where}: allowedGroups debe ser una lista no vacía de textos`);
    }
    if (e.type === "ticket" && (typeof e.ticketId !== "string" || e.ticketId.trim() === "")) {
      problems.push(`${where}: las fuentes de tipo ticket necesitan ticketId`);
    }

    if (problems.length === before) {
      sources.push({
        id: e.id as string,
        type: e.type as SourceType,
        path: e.path as string,
        allowedGroups: e.allowedGroups as string[],
        ...(typeof e.ticketId === "string" ? { ticketId: e.ticketId } : {}),
      });
    }
  });

  if (problems.length > 0) {
    throw new Error(`fuentes.json no es válido:\n- ${problems.join("\n- ")}`);
  }
  return sources;
}

/** Lee y valida el inventario de fuentes. */
export async function loadSources(filePath: string): Promise<Source[]> {
  const text = await readFile(filePath, "utf-8");
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error(`${filePath} no es un JSON válido`);
  }
  return parseSources(data);
}
