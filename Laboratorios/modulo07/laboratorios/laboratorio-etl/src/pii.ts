// Enmascarado de datos personales. Funciones puras, sin modelo de IA:
// los nombres ya los conocemos (campo author del mensaje) y los teléfonos tienen un patrón claro.

export const NAME_PLACEHOLDER = "[cliente]";
export const PHONE_PLACEHOLDER = "[teléfono]";

/** Partículas que forman parte de un nombre pero no lo identifican por sí solas ("Ana de la Cruz"). */
const NAME_PARTICLES = new Set(["de", "del", "la", "las", "los", "el", "y", "e", "van", "von", "da", "di"]);

/** Letra o número Unicode: sirve para saber dónde empieza y acaba una palabra con acentos o ñ. */
const WORD_CHAR = "\\p{L}\\p{N}";

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Teléfonos: entre 9 y 14 dígitos, con un único espacio, punto o guion opcional entre ellos
 * y un "+" inicial opcional. Cubre "612 345 678", "698-765-432" y "+34 655 11 22 33".
 * Las fechas ISO (8 dígitos) y las horas ("10:00") no llegan a 9 dígitos, así que no se tocan.
 */
const PHONE_PATTERN = new RegExp(`(?<![${WORD_CHAR}])\\+?\\d(?:[\\s.\\-]?\\d){8,13}(?![${WORD_CHAR}])`, "gu");

export function maskPhones(text: string): string {
  return text.replace(PHONE_PATTERN, PHONE_PLACEHOLDER);
}

/**
 * Devuelve las formas que hay que enmascarar de un nombre: el nombre completo y cada una de
 * sus palabras, salvo las partículas. Se ordenan de más larga a más corta para que
 * "Marta Ibáñez" se sustituya entero antes de mirar "Marta" e "Ibáñez" por separado.
 */
export function nameVariants(fullName: string): string[] {
  const clean = fullName.replace(/\s+/g, " ").trim();
  if (clean === "") return [];
  const parts = clean.split(" ").filter((part) => !NAME_PARTICLES.has(part.toLowerCase()));
  return [...new Set([clean, ...parts])].sort((a, b) => b.length - a.length);
}

/** Sustituye cada nombre (completo o por partes) por [cliente]. Ignora mayúsculas y respeta palabras enteras. */
export function maskNames(text: string, names: string[]): string {
  const variants = [...new Set(names.flatMap(nameVariants))].sort((a, b) => b.length - a.length);
  if (variants.length === 0) return text;
  const pattern = new RegExp(
    `(?<![${WORD_CHAR}])(?:${variants.map(escapeRegExp).join("|")})(?![${WORD_CHAR}])`,
    "giu",
  );
  return text.replace(pattern, NAME_PLACEHOLDER);
}

/** Aplica todo el enmascarado. Primero los teléfonos, porque un nombre nunca contiene 9 dígitos. */
export function maskPersonalData(text: string, names: string[]): string {
  return maskNames(maskPhones(text), names);
}
