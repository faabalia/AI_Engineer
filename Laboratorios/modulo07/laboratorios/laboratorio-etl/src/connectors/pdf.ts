import { extractText, getDocumentProxy } from "unpdf";
import type { CanonicalDocument, Connector, RawDocument, Source } from "../types.js";
import { readFileSource } from "./read-file.js";

/** Cabecera con la que empieza todo PDF verdadero (magic bytes). */
const PDF_MAGIC = "%PDF-";

/** Falla si el contenido no es un PDF, sea cual sea la extensión del fichero. */
export function assertIsPdf(data: Buffer): void {
  if (data.subarray(0, PDF_MAGIC.length).toString("latin1") !== PDF_MAGIC) {
    // Solo se enseña el principio, sin saltos de línea ni caracteres raros, para no volcar un binario.
    const start = data.subarray(0, 12).toString("latin1").replace(/[^\x20-\x7e]/g, "?");
    throw new Error(`El fichero no es un PDF válido: no empieza por "${PDF_MAGIC}" (empieza por "${start}")`);
  }
}

// Un PDF guarda posiciones, no estructura: el texto extraído no distingue títulos de párrafos.
// Lo reconstruimos con reglas simples, suficientes para documentos con secciones numeradas.
const HEADING = /^\d+(?:\.\d+)*\.?\s+\S/;
const BULLET = /^[•·▪‣◦\-–]\s+/;
const SENTENCE_END = /[.:;!?]$/;

type Block = { kind: "heading" | "bullet" | "paragraph"; text: string };

/** Une la línea siguiente a un texto que venía cortado por el ancho de página. */
function joinLines(current: string, next: string): string {
  // "bate-" + "ría" -> "batería" (palabra cortada con guion), solo si sigue en minúscula.
  if (/\p{L}-$/u.test(current) && /^\p{Ll}/u.test(next)) return current.slice(0, -1) + next;
  return `${current} ${next}`;
}

/** Convierte el texto plano de un PDF en Markdown: título, secciones, viñetas y párrafos. */
export function pdfTextToMarkdown(rawText: string): string {
  const lines = rawText
    .split("\n")
    .map((line) => line.replace(/\s+/g, " ").trim())
    .filter((line) => line !== "");
  if (lines.length === 0) return "";

  // El título son las líneas anteriores al primer encabezado numerado (un título largo puede ocupar varias).
  let firstHeading = lines.findIndex((line) => HEADING.test(line));
  if (firstHeading === -1) firstHeading = 1;
  const title = lines.slice(0, firstHeading).reduce((acc, line) => (acc === "" ? line : joinLines(acc, line)), "");

  const blocks: Block[] = [];
  for (const line of lines.slice(firstHeading)) {
    const last = blocks.at(-1);
    if (HEADING.test(line)) {
      blocks.push({ kind: "heading", text: line });
    } else if (BULLET.test(line)) {
      blocks.push({ kind: "bullet", text: line.replace(BULLET, "") });
    } else if (last && last.kind !== "heading" && !SENTENCE_END.test(last.text)) {
      // La línea anterior acabó a mitad de frase: es la misma frase partida por el ancho de página.
      last.text = joinLines(last.text, line);
    } else {
      blocks.push({ kind: "paragraph", text: line });
    }
  }

  const parts: string[] = [`# ${title}`];
  let previous: Block["kind"] | undefined;
  for (const block of blocks) {
    if (block.kind === "heading") parts.push(`## ${block.text}`);
    else if (block.kind === "bullet") {
      // Las viñetas seguidas forman una lista: van pegadas, sin línea en blanco.
      if (previous === "bullet") parts[parts.length - 1] += `\n- ${block.text}`;
      else parts.push(`- ${block.text}`);
    } else parts.push(block.text);
    previous = block.kind;
  }
  return parts.join("\n\n");
}

/** Conector de PDFs. Se crea con la carpeta base para poder testearlo con ficheros temporales. */
export function createPdfConnector(baseDir: string = process.cwd()): Connector {
  return {
    extract(source: Source): Promise<RawDocument> {
      return readFileSource(source, baseDir);
    },

    async transform(raw: RawDocument): Promise<CanonicalDocument> {
      // La validación va antes del parser: así un .txt disfrazado falla con un mensaje claro.
      assertIsPdf(raw.data);

      // new Uint8Array(...) copia los bytes: pdf.js se quedaría con el buffer original del raw.
      const pdf = await getDocumentProxy(new Uint8Array(raw.data));
      const { text } = await extractText(pdf, { mergePages: true });

      const markdown = pdfTextToMarkdown(text);
      if (markdown === "") {
        throw new Error("El PDF no contiene texto extraíble (¿está escaneado? haría falta OCR)");
      }
      const title = /^# (.+)$/m.exec(markdown)?.[1] ?? raw.source.id;

      return {
        id: raw.source.id,
        source: raw.source.type,
        title,
        text: markdown,
        updatedAt: raw.modifiedAt,
        allowedGroups: [...raw.source.allowedGroups],
      };
    },
  };
}

/** Instancia lista para usar, leyendo rutas desde la raíz del proyecto. */
export const pdfConnector: Connector = createPdfConnector();
