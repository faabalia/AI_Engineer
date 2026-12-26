import * as cheerio from "cheerio";
import TurndownService from "turndown";
import type { CanonicalDocument, Connector, RawDocument, Source } from "../types.js";
import { readFileSource } from "./read-file.js";

/** Convierte HTML en Markdown con la sintaxis habitual: `#` para títulos y `- ` / `1. ` para listas. */
function createMarkdownConverter(): TurndownService {
  const converter = new TurndownService({ headingStyle: "atx", bulletListMarker: "-" });
  // Por defecto turndown escribe "-   texto" (tres espacios). Lo dejamos en "- texto".
  converter.addRule("tidyListItem", {
    filter: "li",
    replacement(content, node) {
      const item = content.replace(/^\n+/, "").replace(/\n+$/, "").replace(/\n/g, "\n  ");
      const parent = node.parentNode as HTMLElement | null;
      const marker =
        parent?.nodeName === "OL"
          ? `${Array.from(parent.children).indexOf(node as HTMLElement) + 1}. `
          : "- ";
      return `${marker}${item}\n`;
    },
  });
  return converter;
}

/** Elementos que no son contenido del artículo: navegación, pie, scripts... */
const NOISE = "script, style, nav, header, footer, aside, noscript";

/** Conector de páginas HTML. Se crea con la carpeta base para poder testearlo con ficheros temporales. */
export function createWebConnector(baseDir: string = process.cwd()): Connector {
  const markdown = createMarkdownConverter();

  return {
    extract(source: Source): Promise<RawDocument> {
      return readFileSource(source, baseDir);
    },

    async transform(raw: RawDocument): Promise<CanonicalDocument> {
      const $ = cheerio.load(raw.data.toString("utf-8"));
      $(NOISE).remove();

      const title = $("h1").first().text().replace(/\s+/g, " ").trim();
      if (title === "") {
        throw new Error("La página no tiene un <h1> con el título");
      }

      // Si hay <main> nos quedamos con él; si no, con todo el <body>.
      const content = $("main").length > 0 ? $("main").first() : $("body");
      const text = markdown.turndown(content.html() ?? "").trim();

      return {
        id: raw.source.id,
        source: raw.source.type,
        title,
        text,
        updatedAt: raw.modifiedAt,
        allowedGroups: [...raw.source.allowedGroups],
      };
    },
  };
}

/** Instancia lista para usar, leyendo rutas desde la raíz del proyecto. */
export const webConnector: Connector = createWebConnector();
