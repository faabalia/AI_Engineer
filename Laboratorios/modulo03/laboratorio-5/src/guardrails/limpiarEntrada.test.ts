import { describe, expect, it } from "vitest";
import { describir, limpiarTexto } from "./limpiarEntrada.js";

describe("limpiarTexto", () => {
  it("sustituye emails", () => {
    const r = limpiarTexto("Escribidme a ana.lopez+facturas@correo.example.com por favor");
    expect(r.texto).toBe("Escribidme a [EMAIL] por favor");
    expect(r.sustituciones).toEqual({ EMAIL: 1 });
  });

  it.each(["4111 1111 1111 1111", "4111-1111-1111-1111", "4111111111111111", "378282246310005"])(
    "sustituye la tarjeta %s",
    (tarjeta) => {
      const r = limpiarTexto(`Mi tarjeta es ${tarjeta} y no funciona`);
      expect(r.texto).toBe("Mi tarjeta es [TARJETA] y no funciona");
      expect(r.sustituciones).toEqual({ TARJETA: 1 });
    },
  );

  it.each(["612345678", "612 345 678", "612 34 56 78", "+34 612 345 678", "612-345-678"])(
    "sustituye el teléfono %s",
    (tel) => {
      const r = limpiarTexto(`Llamadme al ${tel} mañana`);
      expect(r.texto).toBe("Llamadme al [TELEFONO] mañana");
      expect(r.sustituciones).toEqual({ TELEFONO: 1 });
    },
  );

  it("sustituye varios datos a la vez y los cuenta", () => {
    const r = limpiarTexto("a@b.com, c@d.org, 612345678 y tarjeta 4111 1111 1111 1111");
    expect(r.texto).toBe("[EMAIL], [EMAIL], [TELEFONO] y tarjeta [TARJETA]");
    expect(r.sustituciones).toEqual({ EMAIL: 2, TELEFONO: 1, TARJETA: 1 });
  });

  it("una tarjeta de 16 dígitos no se trocea como teléfonos", () => {
    expect(limpiarTexto("4111 1111 1111 1111").texto).toBe("[TARJETA]");
  });

  it("no toca importes, fechas ni referencias cortas de factura", () => {
    const entrada = "La factura FAC-2024-0153 de 45,90 € del 12/03/2024 está duplicada (2 cargos)";
    const r = limpiarTexto(entrada);
    expect(r.texto).toBe(entrada);
    expect(r.sustituciones).toEqual({});
  });

  it("es determinista: mismo texto, mismo resultado", () => {
    const entrada = "a@b.com 612345678";
    expect(limpiarTexto(entrada)).toEqual(limpiarTexto(entrada));
  });
});

describe("describir", () => {
  it("lista solo tipos y cantidades", () => {
    expect(describir({ EMAIL: 1, TARJETA: 2 })).toBe("1 EMAIL, 2 TARJETA");
  });
});
