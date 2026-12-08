import type { ChatCompletionMessageParam, ChatCompletionTool } from "openai/resources/chat/completions";

/** Mensajes y herramientas en el formato de Chat Completions (solo tipos, sin dependencia en ejecución). */
export type Mensaje = ChatCompletionMessageParam;
export type Herramienta = ChatCompletionTool;

export interface LlamadaHerramienta {
  id: string;
  nombre: string;
  /** JSON en texto tal cual lo manda el modelo: puede venir mal formado. */
  argumentos: string;
}

export interface RespuestaChat {
  contenido: string | null;
  llamadas: LlamadaHerramienta[];
  tokensEntrada: number;
  tokensSalida: number;
}

/** Una llamada al modelo. Naive y agentic dependen solo de esto, así se prueban con un modelo falso. */
export type Chat = (peticion: { mensajes: Mensaje[]; herramientas?: Herramienta[] }) => Promise<RespuestaChat>;
