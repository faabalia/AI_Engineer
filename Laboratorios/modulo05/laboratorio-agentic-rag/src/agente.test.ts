import { describe, expect, it, vi } from "vitest";
import { AVISO_AGOTADO, CHUNKS_POR_BUSQUEDA, MAX_ITERACIONES, PROMPTS_AGENTE, SYSTEM_AGENTE, SYSTEM_AGENTE_V1, SYSTEM_AGENTE_V2, runAgent } from "./agente.js";
import type { Resultado, Search } from "./buscador.js";
import type { Chat, LlamadaHerramienta, Mensaje, RespuestaChat } from "./chat.js";

const chunk = (id: string): Resultado => ({
  id, titulo: `T ${id}`, fuente: `${id}.md`, fecha: "2026-01-01", texto: `texto ${id}`, similitud: 0.5,
});
const search: Search = async (consulta, k) =>
  [chunk(`${consulta}-1`), chunk(`${consulta}-2`), chunk(`${consulta}-3`)].slice(0, k);
const llamada = (id: string, consulta: string): LlamadaHerramienta => ({
  id, nombre: "buscar_documentacion", argumentos: JSON.stringify({ consulta }),
});
const turno = (llamadas: LlamadaHerramienta[], contenido: string | null = null): RespuestaChat => ({
  contenido, llamadas, tokensEntrada: 100, tokensSalida: 10,
});

/** Modelo falso: devuelve los turnos en orden (repite el último) y guarda los mensajes de la última llamada. */
function modeloFalso(turnos: RespuestaChat[]) {
  const estado = { ultimos: [] as Mensaje[], llamadas: 0 };
  const chat: Chat = async ({ mensajes }) => {
    estado.ultimos = [...mensajes];
    return turnos[Math.min(estado.llamadas++, turnos.length - 1)]!;
  };
  return { chat, estado };
}
const soloTool = (ms: Mensaje[]) => ms.filter((m) => m.role === "tool");

describe("runAgent", () => {
  it("responde sin buscar cuando el modelo no pide herramientas (p. ej. un saludo)", async () => {
    const { chat } = modeloFalso([turno([], "¡Hola!")]);
    const r = await runAgent(search, "hola", chat);
    expect(r.respuesta).toBe("¡Hola!");
    expect(r.traza).toMatchObject({ sistema: "agentic", busquedas: [], llamadasModelo: 1, agotado: false });
    expect(new Date(r.traza.fecha).toISOString()).toBe(r.traza.fecha); // ISO 8601 válido
  });

  it("busca con 2 chunks, vuelve a llamar al modelo con el resultado y responde", async () => {
    const { chat } = modeloFalso([turno([llamada("t1", "garantia")]), turno([], "36 meses")]);
    const r = await runAgent(search, "¿garantía?", chat);
    expect(r.respuesta).toBe("36 meses");
    expect(r.traza.busquedas).toEqual([{ consulta: "garantia", ids: ["garantia-1", "garantia-2"] }]);
    expect(r.traza.busquedas[0]!.ids).toHaveLength(CHUNKS_POR_BUSQUEDA);
    expect(r.traza.llamadasModelo).toBe(2);
  });

  it("suma los tokens de todas las llamadas al modelo", async () => {
    const { chat } = modeloFalso([turno([llamada("t1", "a")]), turno([], "ok")]);
    const { traza } = await runAgent(search, "q", chat);
    expect(traza.tokensEntrada).toBe(200);
    expect(traza.tokensSalida).toBe(20);
  });

  it("responde a CADA tool_call de un mismo mensaje con su tool_call_id", async () => {
    const { chat, estado } = modeloFalso([turno([llamada("a", "uno"), llamada("b", "dos")]), turno([], "fin")]);
    const r = await runAgent(search, "q", chat);
    const tools = soloTool(estado.ultimos) as { tool_call_id: string }[];
    expect(tools.map((m) => m.tool_call_id)).toEqual(["a", "b"]);
    const asistente = estado.ultimos.find((m) => m.role === "assistant");
    expect(asistente && "tool_calls" in asistente ? asistente.tool_calls : []).toHaveLength(2);
    expect(r.traza.busquedas.map((b) => b.consulta)).toEqual(["uno", "dos"]);
  });

  it("al agotar las iteraciones devuelve un aviso claro y no inventa respuesta", async () => {
    const { chat } = modeloFalso([turno([llamada("t", "x")], "creo que...")]); // siempre pide buscar
    const r = await runAgent(search, "q", chat);
    expect(r.respuesta).toBe(AVISO_AGOTADO);
    expect(r.traza.respuesta).toBe(AVISO_AGOTADO);
    expect(r.traza.agotado).toBe(true);
    expect(r.traza.llamadasModelo).toBe(MAX_ITERACIONES);
    expect(r.traza.busquedas).toHaveLength(MAX_ITERACIONES - 1); // la última no se ejecuta
  });

  it("puede responder justo en la última iteración", async () => {
    const turnos = Array.from({ length: MAX_ITERACIONES - 1 }, (_, i) => turno([llamada(`t${i}`, `q${i}`)]));
    const { chat } = modeloFalso([...turnos, turno([], "a tiempo")]);
    const r = await runAgent(search, "q", chat);
    expect(r.respuesta).toBe("a tiempo");
    expect(r.traza.agotado).toBe(false);
    expect(r.traza.llamadasModelo).toBe(MAX_ITERACIONES);
  });

  it("no se rompe con argumentos mal formados, parámetro vacío o herramienta inexistente", async () => {
    const malas: LlamadaHerramienta[] = [
      { id: "1", nombre: "buscar_documentacion", argumentos: "{no es json" },
      { id: "2", nombre: "buscar_documentacion", argumentos: '{"consulta":"  "}' },
      { id: "3", nombre: "inventada", argumentos: "{}" },
    ];
    const { chat, estado } = modeloFalso([turno(malas), turno([], "me adapto")]);
    const r = await runAgent(search, "q", chat);
    const tools = soloTool(estado.ultimos) as { content: string }[];
    expect(tools).toHaveLength(3);
    expect(tools.every((m) => m.content.startsWith("Error"))).toBe(true);
    expect(r.traza.busquedas).toEqual([]);
    expect(r.respuesta).toBe("me adapto");
  });

  it("devuelve 'Sin resultados.' si la búsqueda no encuentra nada", async () => {
    const vacio: Search = async () => [];
    const { chat, estado } = modeloFalso([turno([llamada("t", "x")]), turno([], "no sé")]);
    await runAgent(vacio, "q", chat);
    expect((soloTool(estado.ultimos)[0] as { content: string }).content).toBe("Sin resultados.");
  });

  it("usa v1 por defecto y acepta otro system prompt", async () => {
    const primero = async (prompt?: string) => {
      let sistema = "";
      const chat: Chat = async ({ mensajes }) => {
        const m = mensajes[0];
        sistema = m && typeof m.content === "string" ? m.content : "";
        return turno([], "ok");
      };
      await (prompt === undefined ? runAgent(search, "q", chat) : runAgent(search, "q", chat, prompt));
      return sistema;
    };
    expect(await primero()).toBe(SYSTEM_AGENTE_V1);
    expect(await primero(SYSTEM_AGENTE_V2)).toBe(SYSTEM_AGENTE_V2);
    expect(SYSTEM_AGENTE).toBe(SYSTEM_AGENTE_V1);
  });

  it("v2 conserva las reglas de v1 y añade la prohibición de responder preguntas ajenas", () => {
    for (const bloque of ["CUÁNDO BUSCAR", "CUÁNDO NO BUSCAR", "CÓMO BUSCAR", "CÓMO RESPONDER"]) {
      expect(PROMPTS_AGENTE.v2).toContain(bloque);
    }
    expect(PROMPTS_AGENTE.v2).toContain("NO las respondas");
    expect(PROMPTS_AGENTE.v1).not.toContain("NO las respondas");
  });

  it("el system prompt dice cuándo buscar y cuándo no", () => {
    expect(SYSTEM_AGENTE).toContain("CUÁNDO BUSCAR");
    expect(SYSTEM_AGENTE).toContain("CUÁNDO NO BUSCAR");
  });
});
