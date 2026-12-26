import type { Connector, SourceType } from "../types.js";
import { createPdfConnector } from "./pdf.js";
import { createTicketConnector } from "./ticket.js";
import { createWebConnector } from "./web.js";

/** Un conector por tipo de fuente. Es el único sitio que sabe qué conector corresponde a cada tipo. */
export function createConnectors(baseDir: string = process.cwd()): Record<SourceType, Connector> {
  return {
    pdf: createPdfConnector(baseDir),
    web: createWebConnector(baseDir),
    ticket: createTicketConnector(baseDir),
  };
}
