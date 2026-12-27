// El orden importa: primero se unifican los saltos de línea y se quitan los
// invisibles, porque si no las reglas siguientes no ven los "-\n" ni los
// espacios que quedan separados por un carácter que no se ve.
export function normalizeText(text: string): string {
  return text
    .normalize("NFC") // una "á" puede venir como un carácter o como "a" + tilde
    .replace(/\r\n?/g, "\n") // saltos de Windows y Mac antiguo
    .replace(/\u00AD\n?/g, "") // guion invisible, con su corte de línea si lo tiene
    .replace(/[\u200B-\u200D\u2060\uFEFF]/g, "") // otros caracteres de ancho cero
    .replace(/(\p{L})-\n(\p{Ll})/gu, "$1$2") // palabra cortada: "desinfec-\ntan"
    .replace(/[\t\u00A0]/g, " ") // tabuladores y espacios de no separación
    .replace(/ {2,}/g, " ")
    .replace(/ +$/gm, "") // espacios al final de línea
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}
