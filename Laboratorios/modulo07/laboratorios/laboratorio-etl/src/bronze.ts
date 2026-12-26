import { mkdir, writeFile } from "node:fs/promises";
import { extname, join } from "node:path";
import type { BronzeWriter, RawDocument } from "./types.js";

/** Fecha apta para nombre de fichero: sin ":" ni "." (2026-12-26T10:30:00.123Z -> 2026-12-26T10-30-00-123Z). */
function fileStamp(date: Date): string {
  return date.toISOString().replace(/[:.]/g, "-");
}

/**
 * Capa bronce: guarda el dato exactamente como se leyó, sin transformar, en
 * <bronzeDir>/<id de la fuente>/<fecha de lectura><extensión>.
 * Cada ejecución añade un fichero nuevo: bronce es un histórico de lo que se leyó y cuándo,
 * por eso no hay idempotencia aquí (esa propiedad la tiene la capa plata).
 */
export function createBronzeWriter(bronzeDir: string): BronzeWriter {
  return async (raw: RawDocument): Promise<string> => {
    // El id viene de un fichero editable a mano: no dejamos que "../" saque la copia de bronze/.
    // Un id formado solo por puntos ("." o "..") sería una ruta relativa válida: también se neutraliza.
    const safeId = raw.source.id.replace(/[^\w.-]/g, "_").replace(/^\.+$/, "_");
    const folder = join(bronzeDir, safeId);
    await mkdir(folder, { recursive: true });
    const file = join(folder, `${fileStamp(raw.readAt)}${extname(raw.source.path)}`);
    await writeFile(file, raw.data);
    return file;
  };
}
