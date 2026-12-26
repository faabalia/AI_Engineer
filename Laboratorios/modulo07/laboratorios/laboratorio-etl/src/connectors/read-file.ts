import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import type { RawDocument, Source } from "../types.js";

/**
 * extract() común a las fuentes que son un fichero (PDF y web): lee los bytes tal cual,
 * sin interpretarlos. `baseDir` es la carpeta a la que se refiere `source.path`.
 */
export async function readFileSource(source: Source, baseDir: string): Promise<RawDocument> {
  const fullPath = resolve(baseDir, source.path);
  const [data, info] = await Promise.all([readFile(fullPath), stat(fullPath)]);
  return { source, data, readAt: new Date(), modifiedAt: info.mtime };
}
