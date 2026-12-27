import { createHash } from "node:crypto";
import { normalizeText } from "./normalize.js";

// La huella depende SOLO del contenido, no del origen: la misma política en
// la wiki y en Drive debe dar el mismo hash para detectarla como duplicada.
export function fingerprint(text: string): string {
  return createHash("sha256").update(normalizeText(text)).digest("hex");
}
