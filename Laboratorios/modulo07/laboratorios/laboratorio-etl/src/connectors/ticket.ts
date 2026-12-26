import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { maskPersonalData } from "../pii.js";
import type { CanonicalDocument, Connector, RawDocument, Source } from "../types.js";

type TicketMessage = { author: string; text: string };
type Ticket = {
  id: string;
  product: string;
  status: string;
  updatedAt: string;
  messages: TicketMessage[];
};

/** Autores que son personal de la clínica: su nombre no se enmascara ni se trata como cliente. */
const DEFAULT_STAFF_AUTHORS = ["Soporte"];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/** Comprueba la forma de un ticket leído de JSON. Lanza un error con el campo que falla. */
function parseTicket(value: unknown): Ticket {
  if (!isRecord(value)) throw new Error("El ticket debe ser un objeto");
  for (const field of ["id", "product", "status", "updatedAt"] as const) {
    if (typeof value[field] !== "string" || value[field].trim() === "") {
      throw new Error(`El ticket no tiene el campo "${field}"`);
    }
  }
  if (Number.isNaN(new Date(value.updatedAt as string).getTime())) {
    throw new Error(`El ticket tiene una fecha updatedAt no válida: ${String(value.updatedAt)}`);
  }
  const messages = value.messages;
  if (!Array.isArray(messages) || messages.length === 0) {
    throw new Error("El ticket no tiene mensajes");
  }
  for (const message of messages) {
    if (!isRecord(message) || typeof message.author !== "string" || typeof message.text !== "string") {
      throw new Error("Cada mensaje del ticket necesita author y text");
    }
  }
  return value as Ticket;
}

/**
 * Conector de tickets. Un ticket completo, con todos sus mensajes, es un único documento
 * canónico: un mensaje suelto como "Lo veo bien" no significa nada sin la conversación.
 */
export function createTicketConnector(
  baseDir: string = process.cwd(),
  staffAuthors: string[] = DEFAULT_STAFF_AUTHORS,
): Connector {
  const staff = new Set(staffAuthors.map((name) => name.toLowerCase()));

  return {
    /** Lee tickets.json y se queda con el ticket que indica `source.ticketId`. */
    async extract(source: Source): Promise<RawDocument> {
      if (!source.ticketId) {
        throw new Error(`La fuente ${source.id} es de tipo ticket pero no tiene ticketId`);
      }
      const text = await readFile(resolve(baseDir, source.path), "utf-8");
      let tickets: unknown;
      try {
        tickets = JSON.parse(text);
      } catch {
        throw new Error(`${source.path} no es un JSON válido`);
      }
      if (!Array.isArray(tickets)) {
        throw new Error(`${source.path} debe contener una lista de tickets`);
      }
      const ticket = tickets.find((t) => isRecord(t) && t.id === source.ticketId);
      if (!ticket) {
        throw new Error(`No existe el ticket ${source.ticketId} en ${source.path}`);
      }
      const modifiedAt = new Date(String((ticket as Record<string, unknown>).updatedAt));
      // En bronce se guarda solo este ticket, tal cual vino, no todo el fichero.
      return {
        source,
        data: Buffer.from(JSON.stringify(ticket, null, 2), "utf-8"),
        readAt: new Date(),
        modifiedAt,
      };
    },

    async transform(raw: RawDocument): Promise<CanonicalDocument> {
      let parsed: unknown;
      try {
        parsed = JSON.parse(raw.data.toString("utf-8"));
      } catch {
        throw new Error("El ticket en bruto no es un JSON válido");
      }
      const ticket = parseTicket(parsed);

      // Los nombres de los clientes están en author: no hace falta un modelo para encontrarlos.
      const customerNames = [
        ...new Set(ticket.messages.map((m) => m.author).filter((author) => !staff.has(author.toLowerCase()))),
      ];
      const mask = (text: string) => maskPersonalData(text, customerNames);

      const conversation = ticket.messages.map((message) => {
        const label = staff.has(message.author.toLowerCase()) ? message.author : "Cliente";
        return `**${label}:** ${mask(message.text)}`;
      });

      const text = [
        `# Ticket ${ticket.id}`,
        "",
        `- Producto: ${ticket.product}`,
        `- Estado: ${ticket.status}`,
        `- Cliente: [cliente]`,
        `- Fecha: ${ticket.updatedAt.slice(0, 10)}`,
        "",
        "## Conversación",
        "",
        conversation.join("\n\n"),
      ].join("\n");

      return {
        id: raw.source.id,
        source: raw.source.type,
        title: `Ticket ${ticket.id} - ${ticket.product}`,
        text,
        updatedAt: new Date(ticket.updatedAt),
        allowedGroups: [...raw.source.allowedGroups],
      };
    },
  };
}

/** Instancia lista para usar, leyendo rutas desde la raíz del proyecto. */
export const ticketConnector: Connector = createTicketConnector();
