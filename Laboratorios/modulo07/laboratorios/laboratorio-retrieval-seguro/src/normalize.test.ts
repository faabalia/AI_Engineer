import { describe, expect, it } from "vitest";
import { normalizeText } from "./normalize.js";

describe("normalizeText", () => {
  it.each([
    ["caracteres invisibles", "desinfec\u00ADtante\u200B ya\uFEFF", "desinfectante ya"],
    ["guion invisible al final de línea", "desinfec\u00AD\ntante", "desinfectante"],
    ["guion de corte de línea", "se desinfec-\ntan", "se desinfectan"],
    ["saltos de Windows", "desinfec-\r\ntan\r\nhoy", "desinfectan\nhoy"],
    ["tabuladores y espacios múltiples", "uno\t\tdos    tres\u00A0cuatro", "uno dos tres cuatro"],
    ["espacios al final de línea", "uno   \ndos", "uno\ndos"],
    ["saltos excesivos", "uno\n\n \n\n\ndos", "uno\n\ndos"],
    ["tildes descompuestas", "ma\u0301quina", "máquina"],
  ])("%s", (_name, input, expected) => expect(normalizeText(input)).toBe(expected));

  it("conserva la estructura Markdown", () => {
    const markdown = "# Título\n\n## Sección\n- uno\n- dos";
    expect(normalizeText(markdown)).toBe(markdown);
  });

  it("no une un guion que no corta una palabra", () => {
    expect(normalizeText("Horario 9-\n14")).toBe("Horario 9-\n14");
    expect(normalizeText("opciones -\nninguna")).toBe("opciones -\nninguna");
  });

  it("aplicarla dos veces no cambia nada más", () => {
    const once = normalizeText("  a-\nb\t c \n\n\n\nd ");
    expect(normalizeText(once)).toBe(once);
  });
});
