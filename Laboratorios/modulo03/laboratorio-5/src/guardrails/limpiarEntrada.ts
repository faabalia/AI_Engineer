import { HumanMessage } from "@langchain/core/messages";
import { createMiddleware } from "langchain";
import { registrar, type Registro } from "../registro.js";

/** Tipos de dato personal que se buscan, con la marca que los sustituye. */
export const MARCAS = { EMAIL: "[EMAIL]", TELEFONO: "[TELEFONO]", TARJETA: "[TARJETA]" } as const;
export type TipoDato = keyof typeof MARCAS;

/**
 * Expresiones regulares, en este orden a propósito:
 * 1. EMAIL: usuario@dominio.ext
 * 2. TARJETA: de 13 a 19 dígitos, con espacios o guiones opcionales entre ellos.
 *    Va antes que el teléfono para que un número de 16 dígitos no se trocee como si fueran teléfonos.
 * 3. TELEFONO: 9 dígitos (612 345 678 o 612 34 56 78), con prefijo internacional opcional.
 */
const REGLAS: ReadonlyArray<readonly [TipoDato, RegExp]> = [
  ["EMAIL", /[\w.+-]+@[\w-]+(?:\.[\w-]+)+/g],
  ["TARJETA", /\b\d(?:[ -]?\d){12,18}\b/g],
  ["TELEFONO", /(?:\+\d{1,3}[ .-]?)?\b(?:\d{3}[ .-]?\d{3}[ .-]?\d{3}|\d{3}[ .-]?\d{2}[ .-]?\d{2}[ .-]?\d{2})\b/g],
];

export type Sustituciones = Partial<Record<TipoDato, number>>;

/** Función pura y determinista: cambia los datos personales por su marca y cuenta cuántos de cada tipo. */
export function limpiarTexto(texto: string): { texto: string; sustituciones: Sustituciones } {
  const sustituciones: Sustituciones = {};
  let limpio = texto;
  for (const [tipo, regla] of REGLAS) {
    limpio = limpio.replace(regla, () => {
      sustituciones[tipo] = (sustituciones[tipo] ?? 0) + 1;
      return MARCAS[tipo];
    });
  }
  return { texto: limpio, sustituciones };
}

/** Texto para el registro: solo tipos y cantidades, por ejemplo "1 EMAIL, 2 TARJETA". Nunca los valores. */
export function describir(sustituciones: Sustituciones): string {
  return Object.entries(sustituciones)
    .map(([tipo, n]) => `${n} ${tipo}`)
    .join(", ");
}

/**
 * Guardrail 1 (antes del modelo): limpia los mensajes del usuario antes de que salgan hacia el proveedor.
 * Devuelve el mensaje con el MISMO id, así LangChain lo reemplaza en el estado en vez de añadir uno nuevo.
 * Los mensajes que ya están limpios no se tocan ni se registran.
 */
export function limpiarEntradaMiddleware(registro: Registro = registrar) {
  return createMiddleware({
    name: "LimpiarEntrada",
    beforeModel: (state) => {
      const cambiados: HumanMessage[] = [];
      const total: Sustituciones = {};

      for (const mensaje of state.messages) {
        if (!HumanMessage.isInstance(mensaje) || typeof mensaje.content !== "string") continue;
        const { texto, sustituciones } = limpiarTexto(mensaje.content);
        if (texto === mensaje.content) continue;
        cambiados.push(new HumanMessage({ content: texto, id: mensaje.id }));
        for (const [tipo, n] of Object.entries(sustituciones)) {
          total[tipo as TipoDato] = (total[tipo as TipoDato] ?? 0) + n;
        }
      }

      if (cambiados.length === 0) return;
      registro("LimpiarEntrada", `datos personales sustituidos antes de llamar al modelo: ${describir(total)}`);
      return { messages: cambiados };
    },
  });
}
