import { readFile } from "node:fs/promises";
import { describe, expect, it } from "vitest";
import { loadSources } from "../sources.js";
import type { RawDocument, Source } from "../types.js";
import { ticketConnector } from "./ticket.js";

const source: Source = {
  id: "ticket-TK-9",
  type: "ticket",
  path: "fuentes/tickets.json",
  ticketId: "TK-1001",
  allowedGroups: ["empleados"],
};

function rawTicket(ticket: unknown): RawDocument {
  return {
    source,
    data: Buffer.from(JSON.stringify(ticket), "utf-8"),
    readAt: new Date("2026-12-26T10:00:00Z"),
    modifiedAt: new Date("2026-11-03T10:15:00Z"),
  };
}

const ticket = {
  id: "TK-9",
  product: "Vacunación",
  status: "open",
  updatedAt: "2026-11-03T10:15:00Z",
  messages: [
    { author: "Marta Ibáñez", text: "Hola, soy Marta Ibáñez. Mi teléfono es 612 345 678." },
    { author: "Soporte", text: "Hola Marta, gracias por escribir." },
  ],
};

describe("ticketConnector.transform", () => {
  it("convierte el ticket entero en un único documento con todos los mensajes", async () => {
    const doc = await ticketConnector.transform(rawTicket(ticket));
    expect(doc.id).toBe("ticket-TK-9");
    expect(doc.source).toBe(source.path);
    expect(doc.title).toBe("Ticket TK-9 - Vacunación");
    expect(doc.updatedAt).toEqual(new Date("2026-11-03T10:15:00Z"));
    expect(doc.allowedGroups).toEqual(["empleados"]);
    expect(doc.text).toContain("# Ticket TK-9");
    expect(doc.text).toContain("- Producto: Vacunación");
    expect(doc.text).toContain("- Fecha: 2026-11-03");
    expect(doc.text).toContain("**Cliente:** Hola, soy [cliente]. Mi teléfono es [teléfono].");
    expect(doc.text).toContain("**Soporte:** Hola [cliente], gracias por escribir.");
  });

  it("mantiene el orden de los mensajes", async () => {
    const doc = await ticketConnector.transform(rawTicket(ticket));
    expect(doc.text.indexOf("**Cliente:**")).toBeLessThan(doc.text.indexOf("**Soporte:**"));
  });

  it("no deja ni el nombre ni el teléfono en ninguna parte del documento", async () => {
    const doc = await ticketConnector.transform(rawTicket(ticket));
    expect(doc.text).not.toMatch(/Marta|Ibáñez|612/);
  });

  it("no trata a Soporte como cliente", async () => {
    const doc = await ticketConnector.transform(
      rawTicket({ ...ticket, messages: [{ author: "Soporte", text: "Atendemos de 9:00 a 20:00." }] }),
    );
    expect(doc.text).toContain("**Soporte:** Atendemos de 9:00 a 20:00.");
    expect(doc.text).not.toContain("**Cliente:** Atendemos");
  });

  it("falla si falta un campo obligatorio", async () => {
    const { product: _omit, ...withoutProduct } = ticket;
    await expect(ticketConnector.transform(rawTicket(withoutProduct))).rejects.toThrow('"product"');
  });

  it("falla si no hay mensajes", async () => {
    await expect(ticketConnector.transform(rawTicket({ ...ticket, messages: [] }))).rejects.toThrow("no tiene mensajes");
  });

  it("falla si un mensaje no tiene author o text", async () => {
    await expect(
      ticketConnector.transform(rawTicket({ ...ticket, messages: [{ author: "Marta" }] })),
    ).rejects.toThrow("author y text");
  });

  it("falla si updatedAt no es una fecha", async () => {
    await expect(ticketConnector.transform(rawTicket({ ...ticket, updatedAt: "ayer" }))).rejects.toThrow("updatedAt");
  });

  it("falla si el dato en bruto no es JSON", async () => {
    const raw = { ...rawTicket(ticket), data: Buffer.from("esto no es json") };
    await expect(ticketConnector.transform(raw)).rejects.toThrow("no es un JSON válido");
  });
});

describe("ticketConnector.extract", () => {
  it("extrae solo el ticket indicado por ticketId", async () => {
    const raw = await ticketConnector.extract(source);
    const extracted = JSON.parse(raw.data.toString("utf-8"));
    expect(extracted.id).toBe("TK-1001");
    expect(raw.modifiedAt).toEqual(new Date("2026-11-03T10:15:00Z"));
  });

  it("falla si la fuente no tiene ticketId", async () => {
    const { ticketId: _omit, ...withoutId } = source;
    await expect(ticketConnector.extract(withoutId)).rejects.toThrow("ticketId");
  });

  it("falla si el ticket no existe en el fichero", async () => {
    await expect(ticketConnector.extract({ ...source, ticketId: "TK-0000" })).rejects.toThrow("No existe el ticket TK-0000");
  });

  it("falla si el fichero no existe", async () => {
    await expect(ticketConnector.extract({ ...source, path: "no-existe.json" })).rejects.toThrow();
  });
});

describe("tickets reales del laboratorio", () => {
  it("ningún documento canónico contiene nombres ni teléfonos de los clientes", async () => {
    const tickets: { messages: { author: string }[] }[] = JSON.parse(await readFile("fuentes/tickets.json", "utf-8"));
    const names = tickets
      .flatMap((t) => t.messages.map((m) => m.author))
      .filter((author) => author !== "Soporte")
      .flatMap((author) => author.split(" "));
    expect(names.length).toBeGreaterThan(0);

    const sources = (await loadSources("fuentes.json")).filter((s) => s.type === "ticket");
    expect(sources).toHaveLength(5);

    for (const s of sources) {
      const doc = await ticketConnector.transform(await ticketConnector.extract(s));
      for (const name of names) {
        expect(doc.text, `${s.id} contiene "${name}"`).not.toContain(name);
      }
      // Sin separadores, no queda ninguna secuencia de 9 dígitos seguidos.
      expect(doc.text.replace(/[\s.\-+]/g, ""), `${s.id} contiene un teléfono`).not.toMatch(/\d{9}/);
      expect(doc.text).toContain("[cliente]");
      expect(doc.text).toContain("[teléfono]");
    }
  });
});
