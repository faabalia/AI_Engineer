import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { maskPersonalData } from "./pii.js";

describe("maskPersonalData: correos", () => {
  it.each([
    ["escribe a bajas@gimnasiopulso.example.", "escribe a [EMAIL]."],
    ["(ramon.ibarra+rrhh@correo.example)", "([EMAIL])"],
    ["sofía.marín@correo.example", "[EMAIL]"],
  ])("%s", (input, expected) => expect(maskPersonalData(input)).toBe(expected));
});

describe("maskPersonalData: DNI", () => {
  it.each(["12345678Z", "12345678z", "12345678-Z", "12345678 Z", "12.345.678-Z"])("%s", (dni) => {
    expect(maskPersonalData(`DNI ${dni}, gracias`)).toBe("DNI [DNI], gracias");
  });
});

describe("maskPersonalData: teléfonos", () => {
  it.each([
    "612345678",
    "910 234 567",
    "+34 612 345 678",
    "+34655443322",
    "0034 612 345 678",
    "900-123-456",
    "611 222 333",
    "622 98 76 54",
    "612.345.678",
  ])("%s", (phone) => {
    expect(maskPersonalData(`Llama al ${phone}.`)).toBe("Llama al [TELEFONO].");
  });
});

describe("maskPersonalData: lo que no es un dato personal", () => {
  it.each([
    "llama al 112",
    "de 18.000 a 21.000 euros",
    "de 7:00 a 15:00, cuesta 29 euros",
    "2026-11-03T10:15:00Z",
    "ticket T-1001, cinta número 4",
    "quedan 12345678 y sobran dos",
    "referencia 6123456789012",
  ])("%s", (text) => expect(maskPersonalData(text)).toBe(text));
});

// Red de seguridad sobre las fuentes reales. Usa detectores más amplios que
// los de pii.ts: si se compararan las mismas regex, el test no probaría nada.
describe("maskPersonalData sobre las fuentes", () => {
  const markdown = ["fuentes/wiki", "fuentes/drive"].flatMap((dir) =>
    readdirSync(dir).map((file) => readFileSync(`${dir}/${file}`, "utf8")),
  );
  const tickets: { messages: { text: string }[] }[] = JSON.parse(readFileSync("fuentes/tickets.json", "utf8"));
  const texts = [...markdown, ...tickets.flatMap((t) => t.messages.map((m) => m.text))];

  it("no queda ningún correo, teléfono ni DNI", () => {
    const masked = texts.map(maskPersonalData).join("\n");
    expect(masked).not.toContain("@");
    expect(masked).not.toMatch(/\d{8}\s?-?[A-Z]\b/);
    expect(masked.replace(/[ -]/g, "")).not.toMatch(/\d{9}/);
  });
});
