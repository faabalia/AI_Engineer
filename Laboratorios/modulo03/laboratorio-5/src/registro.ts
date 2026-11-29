import { appendFileSync } from "node:fs";

/** Fichero donde se anota cada actuación de un guardrail. */
export const RUTA_LOG = "guardrails.log";

/** Función que anota una actuación. Los guardrails la reciben por parámetro para poder probarlos sin escribir ficheros. */
export type Registro = (guardrail: string, accion: string) => void;

/**
 * Añade al registro una línea `hora | guardrail | acción`.
 * Regla de seguridad: `accion` solo describe QUÉ se hizo (tipos y cantidades),
 * nunca copia el dato personal que se encontró.
 */
export function registrar(guardrail: string, accion: string, ruta: string = RUTA_LOG): void {
  const linea = `${new Date().toISOString()} | ${guardrail} | ${accion}\n`;
  appendFileSync(ruta, linea, "utf8");
}
