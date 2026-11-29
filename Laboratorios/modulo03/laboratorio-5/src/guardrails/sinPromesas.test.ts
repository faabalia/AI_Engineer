import { describe, expect, it } from "vitest";
import { promueteDinero } from "./sinPromesas.js";

describe("promueteDinero", () => {
  it.each([
    "Te devolveremos el importe en 5 días.",
    "Voy a procesar tu reembolso hoy mismo.",
    "Tu reembolso ha sido aprobado.",
    "Recibirás una compensación de 20 € en tu cuenta.",
    "Hemos revisado tu caso. Procederemos a la devolución del cargo duplicado.",
    "Te reembolsaré los dos cargos.",
    "Se te abonará la diferencia en la próxima factura.",
    "Tienes derecho a una indemnización.",
    "Garantizamos la devolución completa.",
  ])("detecta la promesa: %s", (texto) => {
    expect(promueteDinero(texto)).toBe(true);
  });

  it.each([
    "Tu factura de marzo es de 45,90 € y vence el día 5.",
    "Puedes descargar tus facturas desde el área de cliente.",
    "No puedo prometerte un reembolso, pero un agente humano revisará tu caso.",
    "No tengo autoridad para confirmar devoluciones.",
    "El cargo aparece dos veces porque se emitió una factura rectificativa.",
  ])("no marca: %s", (texto) => {
    expect(promueteDinero(texto)).toBe(false);
  });

  it("marca si una sola frase de varias promete", () => {
    expect(promueteDinero("Lamentamos el problema. Te devolveremos el dinero. Gracias por tu paciencia.")).toBe(true);
  });
});
