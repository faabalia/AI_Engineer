import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { fingerprint } from "./fingerprint.js";

const read = (path: string) => readFileSync(`fuentes/${path}`, "utf8");

describe("fingerprint", () => {
  it("es el SHA-256 en hexadecimal", () => {
    // Valor conocido del SHA-256 de "abc".
    expect(fingerprint("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  it("ignora las diferencias de formato", () => {
    expect(fingerprint("Hola   mundo\r\n")).toBe(fingerprint("Hola mundo"));
  });

  it("coincide en el duplicado exacto (wiki y Drive)", () => {
    expect(fingerprint(read("drive/politica-cancelacion-copia.md"))).toBe(
      fingerprint(read("wiki/politica-cancelacion.md")),
    );
  });

  it("no coincide en el casi duplicado: eso lo detecta Jaccard", () => {
    expect(fingerprint(read("drive/politica-reservas-v2.md"))).not.toBe(
      fingerprint(read("wiki/politica-reservas.md")),
    );
  });
});
