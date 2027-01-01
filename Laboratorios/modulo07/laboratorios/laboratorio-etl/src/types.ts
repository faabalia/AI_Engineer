// Tipos y contratos del pipeline. Aquí no hay lógica: solo las formas de los datos
// que se pasan entre fases, para que todos los módulos hablen el mismo idioma.

/** Tipos de fuente que sabe leer el pipeline. */
export type SourceType = "pdf" | "web" | "ticket";

/**
 * Una entrada de fuentes.json: el inventario de fuentes.
 * El `id` sale de aquí y es estable: no depende del nombre del fichero ni del contenido.
 */
export type Source = {
  id: string;
  type: SourceType;
  /** Ruta del fichero, relativa a la raíz del proyecto. Puede cambiar sin que cambie el id. */
  path: string;
  allowedGroups: string[];
  /** Solo para tickets: cuál de los tickets de tickets.json es esta fuente. */
  ticketId?: string;
};

/**
 * Salida de extract(): la fuente tal como se leyó, sin interpretar.
 * Es lo que se guarda en la capa bronce, por eso lleva bytes y no texto.
 */
export type RawDocument = {
  source: Source;
  data: Buffer;
  /** Momento en que se leyó la fuente (para el nombre del fichero de bronce). */
  readAt: Date;
  /** Última modificación del origen: fichero en disco o, en tickets, updatedAt del ticket. */
  modifiedAt: Date;
};

/** El formato único (capa plata) que consume el resto del sistema, venga de donde venga. */
export type CanonicalDocument = {
  id: string;
  /** Ruta de la fuente de origen: sirve para trazar de dónde salió el documento. Cambia si el fichero se renombra. */
  source: string;
  title: string;
  /** Markdown limpio. */
  text: string;
  updatedAt: Date;
  allowedGroups: string[];
};

/**
 * Contrato común de los conectores. El pipeline solo conoce esta interfaz:
 * no sabe si detrás hay un PDF, una web o un ticket.
 */
export interface Connector {
  /** Lee la fuente y devuelve el dato en bruto. No lo interpreta. */
  extract(source: Source): Promise<RawDocument>;
  /** Convierte el dato en bruto en un documento canónico. Puede lanzar si el contenido no es válido. */
  transform(raw: RawDocument): Promise<CanonicalDocument>;
}

/** Fases en las que puede fallar una fuente. */
export type Phase = "extract" | "transform" | "load";

/** Un fallo de una fuente concreta. El pipeline lo registra y sigue con las demás. */
export type PipelineError = {
  sourceId: string;
  phase: Phase;
  message: string;
};

/** Resumen de un documento cargado (el informe no repite todo el texto). */
export type LoadedDocument = {
  id: string;
  source: string;
  title: string;
};

/** Resultado de una ejecución de runPipeline. Se exporta a informe.json. */
export type PipelineReport = {
  loaded: LoadedDocument[];
  errors: PipelineError[];
};

/** Guarda la copia en bruto (capa bronce) y devuelve dónde la dejó. */
export type BronzeWriter = (raw: RawDocument) => Promise<string>;

/** Guarda un documento canónico (capa plata). Debe ser idempotente: cargar dos veces = cargar una. */
export type Loader = (doc: CanonicalDocument) => Promise<void>;
