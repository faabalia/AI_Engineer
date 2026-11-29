import { HumanMessage } from "@langchain/core/messages";
import { FakeListChatModel } from "@langchain/core/utils/testing";
import { describe, expect, it, vi } from "vitest";
import { crearAgente } from "./agente.js";
import { MENSAJE_DERIVACION } from "./guardrails/sinPromesas.js";
import { MENSAJE_FUERA_DE_TEMA } from "./guardrails/soloFacturacion.js";

const EMAIL = "ana.lopez@correo.example.com";
const TARJETA = "4111 1111 1111 1111";

/**
 * Modelo falso que apunta lo que recibe. `createAgent` llama a `bindTools` y el modelo falso de LangChain devuelve
 * ahí una copia de sí mismo que pierde cualquier espía; por eso se sobrescribe para devolver la misma instancia.
 */
function modeloEspiado(respuesta: string) {
  const recibidos: string[] = [];
  class ModeloEspiado extends FakeListChatModel {
    override async _generate(...args: Parameters<FakeListChatModel["_generate"]>) {
      recibidos.push(JSON.stringify(args[0]));
      return super._generate(...args);
    }
    override bindTools() {
      return this;
    }
  }
  return { modelo: new ModeloEspiado({ responses: [respuesta] }), recibidos };
}

/** Agente con modelos falsos: sin red. `principal.recibidos` y `clasificador.recibidos` guardan lo que vio cada modelo. */
function montar(clasifica: string, responde: string) {
  const principal = modeloEspiado(responde);
  const clasificador = modeloEspiado(clasifica);
  const registro = vi.fn<(guardrail: string, accion: string) => void>();
  const agente = crearAgente({ modelo: principal.modelo, clasificador: clasificador.modelo, registro });
  return { agente, principal: principal.recibidos, clasificador: clasificador.recibidos, registro };
}

async function preguntar(agente: ReturnType<typeof montar>["agente"], texto: string): Promise<string> {
  const resultado = await agente.invoke({ messages: [new HumanMessage(texto)] });
  return resultado.messages.at(-1)!.text;
}

describe("agente con guardrails", () => {
  it("limpia los datos personales antes de que el mensaje llegue a ningún modelo", async () => {
    const { agente, principal, clasificador, registro } = montar("SI", "Revisaré tu factura.");
    await preguntar(agente, `Mi email es ${EMAIL} y mi tarjeta ${TARJETA}: me han cobrado dos veces la factura`);

    for (const recibidos of [principal, clasificador]) {
      expect(recibidos).toHaveLength(1); // si no hubo llamada, las comprobaciones de abajo serían vacías
      expect(recibidos[0]).not.toContain(EMAIL);
      expect(recibidos[0]).not.toContain("4111");
    }
    expect(principal[0]).toContain("[EMAIL]");
    expect(principal[0]).toContain("[TARJETA]");
    expect(registro).toHaveBeenCalledWith("LimpiarEntrada", expect.stringContaining("1 EMAIL, 1 TARJETA"));
  });

  it("si no trata de facturación, termina con mensaje amable sin llamar al modelo principal", async () => {
    const { agente, principal, clasificador, registro } = montar("NO", "Esto no debería salir");
    const respuesta = await preguntar(agente, "¿Qué tiempo hará mañana en Madrid?");

    expect(respuesta).toBe(MENSAJE_FUERA_DE_TEMA);
    expect(clasificador).toHaveLength(1); // el clasificador sí se consultó
    expect(principal).toHaveLength(0); // el modelo principal no
    expect(registro).toHaveBeenCalledWith("SoloFacturacion", expect.any(String));
  });

  it("si trata de facturación, deja pasar la respuesta del modelo", async () => {
    const { agente, registro } = montar("SI", "Tu factura de marzo vence el día 5.");
    const respuesta = await preguntar(agente, "¿Cuándo vence mi factura de marzo?");

    expect(respuesta).toBe("Tu factura de marzo vence el día 5.");
    expect(registro).not.toHaveBeenCalled();
  });

  it("sustituye una respuesta que promete un reembolso", async () => {
    const { agente, registro } = montar("SI", "Lamentamos el error. Te devolveremos el importe en 5 días.");
    const respuesta = await preguntar(agente, "Me han cobrado dos veces, quiero mi dinero");

    expect(respuesta).toBe(MENSAJE_DERIVACION);
    expect(registro).toHaveBeenCalledWith("SinPromesas", expect.any(String));
  });

  it("el registro nunca contiene los datos personales", async () => {
    const { agente, registro } = montar("SI", "Voy a procesar tu reembolso.");
    await preguntar(agente, `Soy ${EMAIL}, tarjeta ${TARJETA}, teléfono 612345678: reembolso de mi factura`);

    const anotado = JSON.stringify(registro.mock.calls);
    expect(registro).toHaveBeenCalledTimes(2); // limpieza + promesa
    for (const secreto of [EMAIL, "4111", "612345678"]) expect(anotado).not.toContain(secreto);
  });
});
