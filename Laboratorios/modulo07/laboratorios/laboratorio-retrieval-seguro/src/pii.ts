// Letras con tilde y ñ incluidas. El dominio exige al menos un punto,
// así el punto final de una frase se queda fuera del correo.
const EMAIL = /[\p{L}\p{N}._%+-]+@[\p{L}\p{N}-]+(?:\.[\p{L}\p{N}-]+)+/gu;

// 12345678Z, 12345678-z, 12.345.678-Z y "12345678 Z".
// Separada por un espacio solo vale la letra mayúscula, para no confundir
// "12345678 y" (un número seguido de la conjunción) con un DNI.
const DNI = /\b(?:\d{8}|\d{1,2}\.\d{3}\.\d{3})(?:-?[A-Za-z]| [A-Z])(?![\p{L}\p{N}])/gu;

// Teléfono español: 9 cifras que empiezan por 6, 7, 8 o 9, con prefijo
// opcional (+34 o 0034) y separadores opcionales entre cifras.
const PHONE = /(?<![\p{L}\p{N}+])(?:(?:\+|00)34[ .-]?)?[6-9](?:[ .-]?\d){8}(?![\p{L}\p{N}]|[.,]\d)/gu;

export function maskPersonalData(text: string): string {
  return text
    .replace(EMAIL, "[EMAIL]")
    .replace(DNI, "[DNI]")
    .replace(PHONE, "[TELEFONO]");
}
