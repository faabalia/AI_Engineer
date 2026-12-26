import { mkdtemp, readFile, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createBronzeWriter } from "./bronze.js";
import type { RawDocument } from "./types.js";

function raw(overrides: Partial<RawDocument["source"]> = {}, readAt = new Date("2026-12-26T10:30:00.123Z")): RawDocument {
  return {
    source: { id: "pdf-a", type: "pdf", path: "fuentes/pdf/a.pdf", allowedGroups: ["empleados"], ...overrides },
    data: Buffer.from([0x25, 0x50, 0x44, 0x46, 0x2d, 0x00, 0xff]),
    readAt,
    modifiedAt: new Date("2026-12-01T00:00:00Z"),
  };
}

describe("createBronzeWriter", () => {
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), "etl-bronze-"));
  });
  afterAll(() => rm(dir, { recursive: true, force: true }));

  it("guarda los bytes exactos en bronze/<id>/<fecha de lectura>.<extensión>", async () => {
    const file = await createBronzeWriter(dir)(raw());
    expect(file).toBe(join(dir, "pdf-a", "2026-12-26T10-30-00-123Z.pdf"));
    expect(await readFile(file)).toEqual(raw().data);
  });

  it("conserva la extensión de la fuente (html, json...)", async () => {
    const file = await createBronzeWriter(dir)(raw({ id: "web-a", path: "fuentes/web/a.html" }));
    expect(file.endsWith(".html")).toBe(true);
  });

  it("cada lectura añade un fichero nuevo y no pisa el anterior", async () => {
    const write = createBronzeWriter(dir);
    await write(raw({ id: "pdf-hist" }, new Date("2026-12-26T10:00:00.000Z")));
    await write(raw({ id: "pdf-hist" }, new Date("2026-12-26T11:00:00.000Z")));
    expect(await readdir(join(dir, "pdf-hist"))).toHaveLength(2);
  });

  it.each(["../../escapada", "..", ".", "a/b", "/etc/passwd"])(
    "el id %j no puede escribir fuera de la carpeta bronce",
    async (id) => {
      const file = await createBronzeWriter(dir)(raw({ id }));
      // La copia queda siempre exactamente dos niveles por debajo: bronce/<carpeta de la fuente>/<fichero>.
      expect(dirname(dirname(file))).toBe(dir);
      expect(await readFile(file)).toEqual(raw().data);
    },
  );
});
