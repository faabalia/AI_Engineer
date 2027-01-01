import { describe, expect, it } from "vitest";
import { type PipelineDeps, runPipeline } from "./pipeline.js";
import type { CanonicalDocument, Connector, RawDocument, Source, SourceType } from "./types.js";

const source = (id: string, type: SourceType = "pdf"): Source => ({
  id,
  type,
  path: `fuentes/${id}`,
  allowedGroups: ["empleados"],
});

/** Conector simulado. `fail` indica en qué fase debe fallar para cada id. */
function fakeConnector(type: SourceType, calls: string[], fail: Record<string, "extract" | "transform"> = {}): Connector {
  return {
    async extract(s) {
      calls.push(`extract:${s.id}`);
      if (fail[s.id] === "extract") throw new Error(`no se pudo leer ${s.id}`);
      return { source: s, data: Buffer.from(s.id), readAt: new Date(), modifiedAt: new Date() };
    },
    async transform(raw: RawDocument): Promise<CanonicalDocument> {
      calls.push(`transform:${raw.source.id}`);
      if (fail[raw.source.id] === "transform") throw new Error(`contenido inválido en ${raw.source.id}`);
      return {
        id: raw.source.id,
        source: raw.source.path,
        title: `Título ${raw.source.id}`,
        text: "x",
        updatedAt: new Date(),
        allowedGroups: raw.source.allowedGroups,
      };
    },
  };
}

function setup(fail: Record<string, "extract" | "transform"> = {}, overrides: Partial<PipelineDeps> = {}) {
  const calls: string[] = [];
  const store = new Map<string, CanonicalDocument>();
  const deps: PipelineDeps = {
    connectors: {
      pdf: fakeConnector("pdf", calls, fail),
      web: fakeConnector("web", calls, fail),
      ticket: fakeConnector("ticket", calls, fail),
    },
    writeBronze: async (raw) => {
      calls.push(`bronze:${raw.source.id}`);
      return `bronze/${raw.source.id}`;
    },
    load: async (doc) => {
      calls.push(`load:${doc.id}`);
      store.set(doc.id, doc);
    },
    ...overrides,
  };
  return { calls, store, deps };
}

describe("runPipeline", () => {
  it("procesa todas las fuentes y las lista en el informe, en orden", async () => {
    const { deps } = setup();
    const report = await runPipeline([source("a"), source("b", "web"), source("c", "ticket")], deps);
    expect(report.errors).toEqual([]);
    expect(report.loaded).toEqual([
      { id: "a", source: "fuentes/a", title: "Título a" },
      { id: "b", source: "fuentes/b", title: "Título b" },
      { id: "c", source: "fuentes/c", title: "Título c" },
    ]);
  });

  it("hace extract, bronce, transform y load, en ese orden", async () => {
    const { calls, deps } = setup();
    await runPipeline([source("a")], deps);
    expect(calls).toEqual(["extract:a", "bronze:a", "transform:a", "load:a"]);
  });

  it("con una lista vacía devuelve un informe vacío", async () => {
    const { deps } = setup();
    expect(await runPipeline([], deps)).toEqual({ loaded: [], errors: [] });
  });

  it("usa el conector que corresponde al tipo de cada fuente", async () => {
    const { deps } = setup();
    const report = await runPipeline([source("a", "ticket")], deps);
    expect(report.loaded[0]?.source).toBe("fuentes/a");
  });

  describe("errores", () => {
    it("un fallo en extract se registra con id, fase y mensaje", async () => {
      const { deps } = setup({ b: "extract" });
      const report = await runPipeline([source("b")], deps);
      expect(report.errors).toEqual([{ sourceId: "b", phase: "extract", message: "no se pudo leer b" }]);
    });

    it("un fallo en transform se registra como transform", async () => {
      const { deps } = setup({ b: "transform" });
      const report = await runPipeline([source("b")], deps);
      expect(report.errors).toEqual([{ sourceId: "b", phase: "transform", message: "contenido inválido en b" }]);
    });

    it("un fallo en load se registra como load", async () => {
      const { deps } = setup({}, {
        load: async () => {
          throw new Error("base de datos caída");
        },
      });
      const report = await runPipeline([source("a")], deps);
      expect(report.errors).toEqual([{ sourceId: "a", phase: "load", message: "base de datos caída" }]);
      expect(report.loaded).toEqual([]);
    });

    it("un fallo no detiene las demás fuentes", async () => {
      const { deps, store } = setup({ b: "transform" });
      const report = await runPipeline([source("a"), source("b"), source("c")], deps);
      expect(report.loaded.map((d) => d.id)).toEqual(["a", "c"]);
      expect(report.errors).toHaveLength(1);
      expect([...store.keys()]).toEqual(["a", "c"]);
    });

    it("varios fallos de fases distintas se registran todos", async () => {
      const { deps } = setup({ a: "extract", b: "transform" });
      const report = await runPipeline([source("a"), source("b"), source("c")], deps);
      expect(report.errors.map((e) => [e.sourceId, e.phase])).toEqual([
        ["a", "extract"],
        ["b", "transform"],
      ]);
      expect(report.loaded.map((d) => d.id)).toEqual(["c"]);
    });

    it("si transform falla, la copia en bruto ya está guardada en bronce y no se llama a load", async () => {
      const { calls, deps } = setup({ b: "transform" });
      await runPipeline([source("b")], deps);
      expect(calls).toEqual(["extract:b", "bronze:b", "transform:b"]);
    });

    it("si extract falla no se guarda nada en bronce ni se transforma", async () => {
      const { calls, deps } = setup({ b: "extract" });
      await runPipeline([source("b")], deps);
      expect(calls).toEqual(["extract:b"]);
    });

    it("si falla bronce se registra como extract, no se transforma y se explica el motivo", async () => {
      const { calls, deps } = setup({}, {
        writeBronze: async () => {
          throw new Error("disco lleno");
        },
      });
      const report = await runPipeline([source("a")], deps);
      expect(report.errors).toEqual([
        { sourceId: "a", phase: "extract", message: "no se pudo guardar la copia en bronce: disco lleno" },
      ]);
      expect(calls).toEqual(["extract:a"]);
    });

    it("si no hay conector para el tipo, lo registra como error de extract", async () => {
      const { deps } = setup();
      const report = await runPipeline([source("a", "email" as SourceType)], deps);
      expect(report.errors).toEqual([{ sourceId: "a", phase: "extract", message: 'No hay conector para el tipo "email"' }]);
    });

    it("también captura errores que no son instancias de Error", async () => {
      const { deps } = setup({}, {
        load: async () => {
          throw "texto suelto";
        },
      });
      const report = await runPipeline([source("a")], deps);
      expect(report.errors[0]).toEqual({ sourceId: "a", phase: "load", message: "texto suelto" });
    });
  });

  describe("idempotencia", () => {
    it("ejecutarlo dos veces deja los mismos documentos que ejecutarlo una", async () => {
      const { deps, store } = setup();
      const sources = [source("a"), source("b", "web"), source("c", "ticket")];
      await runPipeline(sources, deps);
      const afterFirst = [...store.keys()];
      await runPipeline(sources, deps);
      expect([...store.keys()]).toEqual(afterFirst);
      expect(store.size).toBe(3);
    });

    it("reintentar tras corregir una fuente fallida completa el conjunto sin duplicar", async () => {
      const failing = setup({ b: "transform" });
      const sources = [source("a"), source("b"), source("c")];
      await runPipeline(sources, failing.deps);
      expect(failing.store.size).toBe(2);

      const fixed = setup({}, { load: failing.deps.load });
      await runPipeline(sources, fixed.deps);
      expect(failing.store.size).toBe(3);
    });
  });
});
