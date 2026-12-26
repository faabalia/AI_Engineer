import { describe, expect, it } from "vitest";
import { maskNames, maskPersonalData, maskPhones, nameVariants } from "./pii.js";

describe("maskPhones", () => {
  it.each([
    ["612 345 678", "con espacios"],
    ["698-765-432", "con guiones"],
    ["+34 655 11 22 33", "con prefijo internacional y grupos irregulares"],
    ["677889900", "todo junto"],
    ["644.555.321", "con puntos"],
  ])("enmascara %s (%s)", (phone) => {
    expect(maskPhones(`Llámame al ${phone} por favor`)).toBe("Llámame al [teléfono] por favor");
  });

  it("no se come el punto final de la frase", () => {
    expect(maskPhones("Mi teléfono es 612 345 678.")).toBe("Mi teléfono es [teléfono].");
  });

  it("enmascara varios teléfonos en el mismo texto", () => {
    expect(maskPhones("612345678 o 698765432")).toBe("[teléfono] o [teléfono]");
  });

  it.each(["a las 10:00", "el 2026-11-03", "cita de 24 horas", "recargo de 10 euros", "huella 12345"])(
    "no toca números que no son teléfonos: %s",
    (text) => {
      expect(maskPhones(text)).toBe(text);
    },
  );
});

describe("nameVariants", () => {
  it("incluye el nombre completo y cada palabra, de más larga a más corta", () => {
    expect(nameVariants("Marta Ibáñez")).toEqual(["Marta Ibáñez", "Ibáñez", "Marta"]);
  });

  it("descarta las partículas", () => {
    expect(nameVariants("Ana de la Cruz")).toEqual(["Ana de la Cruz", "Cruz", "Ana"]);
  });

  it("devuelve vacío con un nombre vacío", () => {
    expect(nameVariants("   ")).toEqual([]);
  });
});

describe("maskNames", () => {
  it("enmascara el nombre completo como una sola palabra", () => {
    expect(maskNames("Soy Marta Ibáñez.", ["Marta Ibáñez"])).toBe("Soy [cliente].");
  });

  it("enmascara el nombre de pila suelto", () => {
    expect(maskNames("Hola Marta, gracias", ["Marta Ibáñez"])).toBe("Hola [cliente], gracias");
  });

  it("ignora mayúsculas", () => {
    expect(maskNames("hola MARTA", ["Marta Ibáñez"])).toBe("hola [cliente]");
  });

  it("respeta palabras enteras: Ana no se enmascara dentro de 'banana'", () => {
    expect(maskNames("una banana para Ana", ["Ana Ruiz"])).toBe("una banana para [cliente]");
  });

  it("funciona con acentos y ñ en los bordes", () => {
    expect(maskNames("Gracias, Ibáñez.", ["Marta Ibáñez"])).toBe("Gracias, [cliente].");
  });

  it("no rompe con caracteres especiales de regex en el nombre", () => {
    expect(maskNames("Hola Dr. (X)", ["Dr. (X)"])).toBe("Hola [cliente]");
  });

  it("deja el texto igual si no hay nombres", () => {
    expect(maskNames("Hola mundo", [])).toBe("Hola mundo");
  });

  it("no enmascara palabras comunes por culpa de las partículas", () => {
    expect(maskNames("la cita de la tarde", ["Ana de la Cruz"])).toBe("la cita de la tarde");
  });
});

describe("maskPersonalData", () => {
  it("aplica nombres y teléfonos juntos", () => {
    expect(maskPersonalData("Soy Lucía Ferrer, llámenme al 698-765-432. Gracias, Lucía.", ["Lucía Ferrer"])).toBe(
      "Soy [cliente], llámenme al [teléfono]. Gracias, [cliente].",
    );
  });
});
