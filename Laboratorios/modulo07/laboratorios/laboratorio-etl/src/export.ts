import type { CanonicalDocument } from "./types.js";

/**
 * Convierte un documento canónico en un fichero Markdown: una cabecera con los metadatos
 * (formato "front matter") y debajo el texto. Es como un ejemplo de lo que guarda la capa plata.
 */
export function renderCanonicalMarkdown(doc: CanonicalDocument): string {
  const header = [
    "---",
    `id: ${doc.id}`,
    `source: ${doc.source}`,
    `title: ${JSON.stringify(doc.title)}`, // JSON.stringify añade comillas y escapa los caracteres delicados
    `updatedAt: ${doc.updatedAt.toISOString()}`,
    `allowedGroups: ${JSON.stringify(doc.allowedGroups)}`,
    "---",
  ];
  return `${header.join("\n")}\n\n${doc.text}\n`;
}
