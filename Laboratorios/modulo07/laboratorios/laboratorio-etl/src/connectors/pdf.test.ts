import { mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { RawDocument, Source } from "../types.js";
import { assertIsPdf, createPdfConnector, pdfConnector, pdfTextToMarkdown } from "./pdf.js";

const source = (path: string, id = "pdf-prueba"): Source => ({ id, type: "pdf", path, allowedGroups: ["empleados"] });

describe("assertIsPdf", () => {
  it("acepta un contenido que empieza por %PDF-", () => {
    expect(() => assertIsPdf(Buffer.from("%PDF-1.7\n..."))).not.toThrow();
  });

  it("rechaza texto plano y dice por dónde empieza", () => {
    expect(() => assertIsPdf(Buffer.from("Calendario de vacunación"))).toThrow('empieza por "Calendario d"');
  });

  it("rechaza un fichero vacío", () => {
    expect(() => assertIsPdf(Buffer.alloc(0))).toThrow("no es un PDF válido");
  });

  it("no vuelca bytes binarios en el mensaje", () => {
    expect(() => assertIsPdf(Buffer.from([0x00, 0x01, 0xff, 0x0a]))).toThrow('empieza por "????"');
  });

  it("distingue mayúsculas: %pdf- no vale", () => {
    expect(() => assertIsPdf(Buffer.from("%pdf-1.4"))).toThrow();
  });
});

describe("pdfTextToMarkdown", () => {
  it("el título pasa a # y las secciones numeradas a ##", () => {
    const md = pdfTextToMarkdown("Mi manual\n1. Objeto\nTexto uno.\n2. Alcance\nTexto dos.");
    expect(md).toBe("# Mi manual\n\n## 1. Objeto\n\nTexto uno.\n\n## 2. Alcance\n\nTexto dos.");
  });

  it("las viñetas pasan a '- ' y quedan juntas como una lista", () => {
    const md = pdfTextToMarkdown("Doc\n1. Lista\nIncluye:\n• Uno.\n• Dos.\n• Tres.");
    expect(md).toContain("Incluye:\n\n- Uno.\n- Dos.\n- Tres.");
  });

  it("une las líneas de un párrafo partido por el ancho de página", () => {
    const md = pdfTextToMarkdown("Doc\n1. Texto\nEsto es una frase muy larga que se parte\nen dos líneas.");
    expect(md).toContain("Esto es una frase muy larga que se parte en dos líneas.");
  });

  it("une también las viñetas que ocupan dos líneas", () => {
    const md = pdfTextToMarkdown("Doc\n1. Lista\n• Una viñeta que se parte\nen dos líneas.\n• Otra.");
    expect(md).toContain("- Una viñeta que se parte en dos líneas.\n- Otra.");
  });

  it("separa párrafos cuando la línea anterior termina la frase", () => {
    const md = pdfTextToMarkdown("Doc\n1. Texto\nPrimera frase.\nSegunda frase.");
    expect(md).toContain("Primera frase.\n\nSegunda frase.");
  });

  it("une palabras cortadas con guion cuando sigue minúscula", () => {
    const md = pdfTextToMarkdown("Doc\n1. Texto\nCargue la bate-\nría despacio.");
    expect(md).toContain("Cargue la batería despacio.");
  });

  it("no une el guion si la línea siguiente empieza en mayúscula", () => {
    const md = pdfTextToMarkdown("Doc\n1. Texto\nGuía rápida de pre-\nMadrid y más.");
    expect(md).toContain("pre- Madrid");
  });

  it("un título largo partido en varias líneas se une", () => {
    const md = pdfTextToMarkdown("Política de privacidad y\nprotección de datos\n1. Objeto\nTexto.");
    expect(md.startsWith("# Política de privacidad y protección de datos\n\n## 1. Objeto")).toBe(true);
  });

  it("sin secciones numeradas, la primera línea es el título", () => {
    expect(pdfTextToMarkdown("Título\nUn texto sin secciones.")).toBe("# Título\n\nUn texto sin secciones.");
  });

  it("ignora líneas vacías y espacios repetidos", () => {
    expect(pdfTextToMarkdown("\n  Doc  \n\n1.   Uno\n  Texto   con   espacios.\n")).toBe(
      "# Doc\n\n## 1. Uno\n\nTexto con espacios.",
    );
  });

  it("devuelve vacío si no hay texto", () => {
    expect(pdfTextToMarkdown("  \n \n")).toBe("");
  });
});

describe("pdfConnector.transform", () => {
  const raw = (data: Buffer): RawDocument => ({
    source: source("x.pdf"),
    data,
    readAt: new Date(),
    modifiedAt: new Date("2026-12-01T08:00:00Z"),
  });

  it("un .txt disfrazado de pdf falla en transform con un mensaje claro", async () => {
    await expect(pdfConnector.transform(raw(Buffer.from("Calendario de vacunación\n")))).rejects.toThrow(
      'no empieza por "%PDF-"',
    );
  });

  it("un PDF corrupto con cabecera correcta falla en el parser, no se queda a medias", async () => {
    await expect(pdfConnector.transform(raw(Buffer.from("%PDF-1.4\nbasura")))).rejects.toThrow();
  });
});

describe("pdfConnector.extract", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "etl-pdf-"));
    await writeFile(join(dir, "falso.pdf"), "texto plano");
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("extract no valida el formato: devuelve los bytes del fichero tal cual", async () => {
    const result = await createPdfConnector(dir).extract(source("falso.pdf"));
    expect(result.data.toString()).toBe("texto plano");
  });

  it("falla si el fichero no existe", async () => {
    await expect(createPdfConnector(dir).extract(source("no-existe.pdf"))).rejects.toThrow();
  });
});

// Como en los apuntes (check_known_facts): hechos que SABEMOS que tienen que salir en el Markdown.
// Si el parser pierde una página o mezcla columnas, estos tests lo detectan.
describe("PDFs reales del laboratorio: hechos conocidos", () => {
  const convert = async (file: string, id: string) =>
    pdfConnector.transform(await pdfConnector.extract({ ...source(`fuentes/pdf/${file}`, id), allowedGroups: ["directivos"] }));

  it("politica-privacidad.pdf", async () => {
    const doc = await convert("politica-privacidad.pdf", "pdf-politica-privacidad");
    expect(doc.title).toBe("Política de privacidad y protección de datos");
    expect(doc.id).toBe("pdf-politica-privacidad");
    expect(doc.source).toBe("fuentes/pdf/politica-privacidad.pdf");
    expect(doc.allowedGroups).toEqual(["directivos"]);
    expect(doc.text.startsWith("# Política de privacidad y protección de datos\n\n## 1. Objeto")).toBe(true);
    expect(doc.text).toContain("trata los datos personales de sus clientes y los datos clínicos de sus pacientes.");
    expect(doc.text).toContain("- Nombre, teléfono y correo del titular de la mascota.\n- Número de microchip");
    expect(doc.text).toContain("## 4. Derechos del titular");
    expect(doc.text).toContain("privacidad@huellas.example");
  });

  it("manual-urgencias.pdf", async () => {
    const doc = await convert("manual-urgencias.pdf", "pdf-manual-urgencias");
    expect(doc.title).toBe("Manual de urgencias veterinarias");
    expect(doc.text).toContain("asigna un nivel de urgencia.");
    expect(doc.text).toContain("- Nivel rojo: atención inmediata (atropello, convulsiones, dificultad respiratoria).");
    expect(doc.text).toContain("## 3. Golpe de calor\n\nSe traslada al animal");
    expect(doc.text).toContain("baje de 39,5 grados.");
  });

  it("politica-retribucion-guardias.pdf", async () => {
    const doc = await convert("politica-retribucion-guardias.pdf", "pdf-retribucion-guardias");
    expect(doc.title).toBe("Política de retribución de guardias");
    expect(doc.text).toContain("- Guardia de sábado o domingo: 140 euros brutos.");
    expect(doc.text).toContain("fin de semana del equipo veterinario.");
  });

  it("el fichero trampa real falla en transform y no en extract", async () => {
    const trap = source("fuentes/pdf/calendario-vacunacion.pdf", "pdf-calendario-vacunacion");
    const rawTrap = await pdfConnector.extract(trap);
    await expect(pdfConnector.transform(rawTrap)).rejects.toThrow('no empieza por "%PDF-"');
  });
});
