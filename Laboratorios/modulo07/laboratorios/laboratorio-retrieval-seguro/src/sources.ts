import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { assertValidGroups } from "./groups.js";
import { normalizeText } from "./normalize.js";
import { maskPersonalData } from "./pii.js";
import type { CanonicalDocument } from "./types.js";

export type Source = {
  id: string;
  path: string;
  source: string;
  allowedGroups: string[];
  updatedAt?: string; // los tickets traen la suya
  ticketId?: string;
};

type Ticket = { id: string; updatedAt: string; messages: { author: string; text: string }[] };

// `bronze` es la copia en bruto YA enmascarada: ningún dato personal llega a disco.
export type ReadSource = {
  document: CanonicalDocument;
  bronze: { fileName: string; content: string };
};

export function validateSources(sources: Source[]): Source[] {
  const ids = new Set<string>();
  for (const { id, allowedGroups } of sources) {
    // El id se usa como nombre de fichero en bronze/.
    if (!/^[\w-]+$/.test(id)) throw new Error(`Id no válido: "${id}"`);
    if (ids.has(id)) throw new Error(`Id repetido: "${id}"`);
    ids.add(id);
    assertValidGroups(allowedGroups, id);
  }
  return sources;
}

export async function readSource(source: Source, baseDir = "."): Promise<ReadSource> {
  const raw = await readFile(join(baseDir, source.path), "utf8");
  return source.ticketId ? readTicket(source, raw) : readMarkdown(source, raw);
}

function readMarkdown(source: Source, raw: string): ReadSource {
  const content = maskPersonalData(raw);
  const text = normalizeText(content);
  const title = /^#[ \t]+(.+)$/m.exec(text)?.[1];
  if (!title || !source.updatedAt) throw new Error(`"${source.id}" necesita un título # y updatedAt`);
  return {
    document: toDocument(source, title, text, source.updatedAt),
    bronze: { fileName: `${source.id}.md`, content },
  };
}

function readTicket(source: Source, raw: string): ReadSource {
  const ticket = (JSON.parse(raw) as Ticket[]).find((item) => item.id === source.ticketId);
  if (!ticket) throw new Error(`No existe el ticket ${source.ticketId}`);
  // Se enmascara cada campo ya parseado, no el JSON en bruto (ver pii.ts).
  const messages = ticket.messages.map((message) => ({
    author: maskPersonalData(message.author),
    text: maskPersonalData(message.text),
  }));
  const text = normalizeText(messages.map((m) => `${m.author}: ${m.text}`).join("\n\n"));
  return {
    document: toDocument(source, `Ticket ${ticket.id}`, text, ticket.updatedAt),
    bronze: { fileName: `${source.id}.json`, content: JSON.stringify({ ...ticket, messages }, null, 2) },
  };
}

function toDocument(source: Source, title: string, text: string, updatedAt: string): CanonicalDocument {
  const { id, allowedGroups } = source;
  return { id, source: source.source, title, text, updatedAt, allowedGroups };
}
