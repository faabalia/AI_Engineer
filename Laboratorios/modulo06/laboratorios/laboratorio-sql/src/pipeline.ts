import { answerFromRows } from "./answer.js";
import { MAX_REPAIRS } from "./config.js";
import { draftSql } from "./draft.js";
import { repairSql } from "./repair.js";
import { describeTables } from "./schema.js";
import { runSandboxed, type SandboxResult } from "./sandbox.js";
import { validatePlan } from "./validate-plan.js";
import { validateShape } from "./validate-shape.js";

export type Layer = "forma" | "plan" | "sandbox";

export interface Rejection {
  layer: Layer;
  sql: string;
  error: string;
}

export interface PipelineResult {
  /** "sql": respondida con datos · "documents": derivada al RAG · "failed": no se pudo contestar */
  outcome: "sql" | "documents" | "failed";
  answer: string;
  /** SQL final (el último que se probó). Vacío si la pregunta fue a documentos. */
  sql: string;
  /** Cuántas versiones del SQL se probaron (1 = pasó a la primera). */
  attempts: number;
  /** Un elemento por cada rechazo, con la capa en la que ocurrió. */
  rejections: Rejection[];
}

// Funciones que usan el LLM. Se pueden sustituir en las pruebas para no hacer llamadas reales.
export interface LlmDeps {
  draftSql: typeof draftSql;
  repairSql: typeof repairSql;
  answerFromRows: typeof answerFromRows;
}

const realDeps: LlmDeps = { draftSql, repairSql, answerFromRows };

/**
 * Pasa el SQL por las tres capas en orden y se detiene en la primera que lo rechace.
 * Devuelve el resultado de la ejecución si todo va bien, o la capa y el motivo del rechazo.
 */
export async function checkAndRun(
  sql: string,
): Promise<{ ok: true; result: SandboxResult } | { ok: false; rejection: Rejection }> {
  const shapeError = validateShape(sql);
  if (shapeError) return { ok: false, rejection: { layer: "forma", sql, error: shapeError } };

  const planError = await validatePlan(sql);
  if (planError) return { ok: false, rejection: { layer: "plan", sql, error: planError } };

  try {
    return { ok: true, result: await runSandboxed(sql) };
  } catch (error) {
    return { ok: false, rejection: { layer: "sandbox", sql, error: (error as Error).message } };
  }
}

export async function answerQuestion(
  pregunta: string,
  deps: LlmDeps = realDeps,
): Promise<PipelineResult> {
  const esquema = await describeTables();
  const draft = await deps.draftSql(pregunta, esquema);

  // Pregunta sobre políticas, normas...: no es para esta base de datos. No hacemos nada más.
  if (draft.route === "documents") {
    return {
      outcome: "documents",
      answer: `Esta pregunta no se responde con la base de datos: va al RAG de documentos. (${draft.reason})`,
      sql: "",
      attempts: 0,
      rejections: [],
    };
  }

  const rejections: Rejection[] = [];
  let sql = draft.sql;
  let attempts = 0;

  while (true) {
    attempts++;
    const check = await checkAndRun(sql);

    if (check.ok) {
      const answer = await deps.answerFromRows(pregunta, sql, check.result.rows, check.result.truncated);
      return { outcome: "sql", answer, sql, attempts, rejections };
    }

    rejections.push(check.rejection);

    // Reparaciones hechas = intentos - 1. Si ya agotamos MAX_REPAIRS, nos rendimos.
    if (attempts - 1 >= MAX_REPAIRS) {
      return {
        outcome: "failed",
        answer: `No he podido contestar la pregunta: tras ${attempts} intentos el SQL fue rechazado (último motivo: ${check.rejection.error}).`,
        sql,
        attempts,
        rejections,
      };
    }

    sql = await deps.repairSql(pregunta, sql, check.rejection.error, esquema);
  }
}
