import type {
  BronzeWriter,
  CanonicalDocument,
  Connector,
  Loader,
  Phase,
  PipelineError,
  PipelineReport,
  Source,
  SourceType,
} from "./types.js";

export type PipelineDeps = {
  /** Conector de cada tipo de fuente. El pipeline solo ve la interfaz Connector. */
  connectors: Record<SourceType, Connector>;
  /** Guarda la copia en bruto (bronce) antes de transformar. */
  writeBronze: BronzeWriter;
  /** Guarda el documento canónico (plata). */
  load: Loader;
};

/** Error de una fase, ya etiquetado con la fase en la que ocurrió. */
class PhaseError extends Error {
  constructor(
    readonly phase: Phase,
    message: string,
  ) {
    super(message);
  }
}

function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

/** Ejecuta una fase; si falla, el error sale etiquetado con la fase. */
async function inPhase<T>(phase: Phase, work: () => Promise<T>): Promise<T> {
  try {
    return await work();
  } catch (error) {
    throw new PhaseError(phase, messageOf(error));
  }
}

/** Procesa una fuente de principio a fin. Lanza PhaseError si falla. */
async function processSource(source: Source, deps: PipelineDeps): Promise<CanonicalDocument> {
  const connector = deps.connectors[source.type];
  if (!connector) {
    throw new PhaseError("extract", `No hay conector para el tipo "${source.type}"`);
  }

  // Extract + bronce. Guardar la copia en bruto forma parte de leer la fuente.
  // Se hace ANTES de transformar: si transform falla, el dato original queda guardado igualmente.
  const raw = await inPhase("extract", async () => {
    const extracted = await connector.extract(source);
    try {
      await deps.writeBronze(extracted);
    } catch (error) {
      throw new Error(`no se pudo guardar la copia en bronce: ${messageOf(error)}`);
    }
    return extracted;
  });

  const doc = await inPhase("transform", () => connector.transform(raw));
  await inPhase("load", () => deps.load(doc));
  return doc;
}

/**
 * Ejecuta el pipeline ETL sobre cada fuente. Un fallo en una fuente se registra en el informe
 * con su fase y no detiene a las demás. No sabe qué tipo de fuente es cada una:
 * delega en el conector correspondiente.
 */
export async function runPipeline(sources: Source[], deps: PipelineDeps): Promise<PipelineReport> {
  const report: PipelineReport = { loaded: [], errors: [] };

  for (const source of sources) {
    try {
      const doc = await processSource(source, deps);
      report.loaded.push({ id: doc.id, source: doc.source, title: doc.title });
    } catch (error) {
      const failure: PipelineError =
        error instanceof PhaseError
          ? { sourceId: source.id, phase: error.phase, message: error.message }
          : { sourceId: source.id, phase: "extract", message: messageOf(error) };
      report.errors.push(failure);
    }
  }

  return report;
}
