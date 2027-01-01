import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RawDocument, Source } from "../types.js";
import { createWebConnector, webConnector } from "./web.js";

const source: Source = {
  id: "web-prueba",
  type: "web",
  path: "pagina.html",
  allowedGroups: ["empleados", "clientes"],
};

function rawFrom(html: string): RawDocument {
  return {
    source,
    data: Buffer.from(html, "utf-8"),
    readAt: new Date("2026-12-26T10:00:00Z"),
    modifiedAt: new Date("2026-12-01T08:00:00Z"),
  };
}

describe("webConnector.transform", () => {
  it("convierte h1, h2, párrafos y listas a Markdown", async () => {
    const doc = await webConnector.transform(
      rawFrom(`<main>
        <h1>Mi título</h1>
        <p>Un párrafo.</p>
        <h2>Pasos</h2>
        <ul><li>Uno</li><li>Dos</li></ul>
        <ol><li>Primero</li><li>Segundo</li></ol>
      </main>`),
    );
    expect(doc.text).toBe(
      ["# Mi título", "", "Un párrafo.", "", "## Pasos", "", "- Uno", "- Dos", "", "1. Primero", "2. Segundo"].join("\n"),
    );
  });

  it("saca el título del h1 y rellena el resto de campos", async () => {
    const doc = await webConnector.transform(rawFrom("<h1>  Título   con\n espacios </h1><p>x</p>"));
    expect(doc).toMatchObject({
      id: "web-prueba",
      source: "pagina.html",
      title: "Título con espacios",
      updatedAt: new Date("2026-12-01T08:00:00Z"),
      allowedGroups: ["empleados", "clientes"],
    });
  });

  it("descarta navegación, pie y scripts", async () => {
    const doc = await webConnector.transform(
      rawFrom(`<body><nav>Menú</nav><script>alert(1)</script>
        <main><h1>T</h1><p>Contenido</p></main><footer>Copyright</footer></body>`),
    );
    expect(doc.text).toContain("Contenido");
    expect(doc.text).not.toMatch(/Menú|alert|Copyright/);
  });

  it("usa el body si no hay main", async () => {
    const doc = await webConnector.transform(rawFrom("<body><h1>T</h1><p>Hola</p></body>"));
    expect(doc.text).toBe("# T\n\nHola");
  });

  it("mantiene negritas y acentos", async () => {
    const doc = await webConnector.transform(rawFrom("<h1>T</h1><p>El <strong>microchip</strong> es útil.</p>"));
    expect(doc.text).toContain("El **microchip** es útil.");
  });

  it("falla si no hay h1", async () => {
    await expect(webConnector.transform(rawFrom("<h2>Solo subtítulo</h2><p>x</p>"))).rejects.toThrow("<h1>");
  });

  it("no comparte el array allowedGroups con la fuente", async () => {
    const doc = await webConnector.transform(rawFrom("<h1>T</h1>"));
    doc.allowedGroups.push("intruso");
    expect(source.allowedGroups).toEqual(["empleados", "clientes"]);
  });
});

describe("webConnector.extract", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "etl-web-"));
    await writeFile(join(dir, "pagina.html"), "<h1>Desde disco</h1>");
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("devuelve los bytes sin interpretar y la fecha de modificación del fichero", async () => {
    const raw = await createWebConnector(dir).extract(source);
    expect(raw.data.toString("utf-8")).toBe("<h1>Desde disco</h1>");
    expect(raw.source).toBe(source);
    expect(raw.modifiedAt).toBeInstanceOf(Date);
    expect(raw.readAt.getTime()).toBeGreaterThan(Date.now() - 5000);
  });

  it("falla si el fichero no existe", async () => {
    await expect(createWebConnector(dir).extract({ ...source, path: "no-existe.html" })).rejects.toThrow();
  });

  it("extract + transform funcionan sobre un HTML real del laboratorio", async () => {
    const real = { ...source, id: "web-vacunacion-cachorros", path: "fuentes/web/vacunacion-cachorros.html" };
    const doc = await webConnector.transform(await webConnector.extract(real));
    expect(doc.title).toBe("Vacunación de cachorros");
    expect(doc.text).toContain("## Calendario básico");
    expect(doc.text).toContain("- 16 semanas: vacuna de la rabia");
    expect(doc.text).toContain("1. Hinchazón en la zona del pinchazo.");
    expect(doc.text).not.toContain("Todos los derechos reservados");
  });
});
