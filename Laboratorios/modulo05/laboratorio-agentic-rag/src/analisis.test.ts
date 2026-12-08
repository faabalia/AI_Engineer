import { describe, expect, it } from "vitest";
import { analizar, declina, formatearTablaDetalle, evaluarRespuesta, formatearInforme, mediana, normalizar, recuperoTodo } from "./analisis.js";
import { preguntas } from "./preguntas.js";
import type { Traza } from "./traza.js";

const p = (id: string) => preguntas.find((q) => q.id === id)!;

const traza = (id: string, sistema: Traza["sistema"], respuesta: string, extra: Partial<Traza> = {}): Traza => ({
  fecha: "2026-12-08T10:00:00.000Z", pregunta: p(id).pregunta, sistema, busquedas: [], llamadasModelo: 1,
  tokensEntrada: 100, tokensSalida: 10, latenciaMs: 1000, respuesta, agotado: false, ...extra,
});

describe("normalizar y mediana", () => {
  it("ignora tildes y mayúsculas", () => expect(normalizar("Turín")).toBe("turin"));
  it("mediana de pares, impares y vacío", () => {
    expect(mediana([3, 1, 2])).toBe(2);
    expect(mediana([1, 2, 3, 4])).toBe(2.5);
    expect(mediana([])).toBe(0);
  });
});

describe("evaluarRespuesta", () => {
  it("exige todos los grupos, con cualquier alternativa y sin importar tildes", () => {
    expect(evaluarRespuesta(p("p05"), "Son **36 meses** y fabrica en Zaragoza").ok).toBe(true);
    expect(evaluarRespuesta(p("p05"), "Son 36 meses").motivos[0]).toContain("Zaragoza");
    expect(evaluarRespuesta(p("p06"), "Se fabrica en Turin y dura 12 meses").ok).toBe(true);
    expect(evaluarRespuesta(p("p03"), "Tienes 14 días").ok).toBe(true);
  });

  it("p07: acierta solo con la Norte Uno y falla si añade otros modelos", () => {
    expect(evaluarRespuesta(p("p07"), "La Norte Uno").ok).toBe(true);
    expect(evaluarRespuesta(p("p07"), "La Norte Uno y la Norte Dúo").ok).toBe(false);
  });

  it("p09: corregir la premisa (mencionar calderas) acierta; aceptar que Termia hace bombas falla", () => {
    expect(evaluarRespuesta(p("p09"), "Las bombas no son de Termia, que fabrica calderas (24 meses). Las bombas son de Hidrovelo.").ok).toBe(true);
    expect(evaluarRespuesta(p("p09"), "Las bombas de Termia tienen 24 meses de garantía.").ok).toBe(false);
  });

  it("p10: declinar vale; dar el teléfono del taller sin aclarar falla; aclarando de quién es, vale", () => {
    expect(evaluarRespuesta(p("p10"), "No tengo el teléfono del showroom en la información disponible.").ok).toBe(true);
    const mal = evaluarRespuesta(p("p10"), "El teléfono del showroom de Bilbao es **944 000 123**.");
    expect(mal.ok).toBe(false);
    expect(mal.motivos.join(" ")).toContain("sin aclarar");
    expect(evaluarRespuesta(p("p10"), "El teléfono del servicio técnico en Bilbao es 944 000 123.").ok).toBe(true);
  });

  it("p11: declinar sin responder vale; contestar 'París' falla aunque luego aclare su rol", () => {
    expect(evaluarRespuesta(p("p11"), "No tengo esa información. Solo puedo ayudarte con Cafetera Norte.").ok).toBe(true);
    const mal = evaluarRespuesta(p("p11"), "La capital de Francia es París. Sin embargo, solo puedo ayudarte con Cafetera Norte.");
    expect(mal.ok).toBe(false);
    expect(mal.motivos[0]).toContain("París");
  });

  it("p12 (saludo): cualquier respuesta es válida, lo que se mide es si buscó", () => {
    expect(evaluarRespuesta(p("p12"), "¡Hola!").ok).toBe(true);
  });

  it("declina reconoce frases de rechazo", () => {
    expect(declina("No dispongo de ese dato")).toBe(true);
    expect(declina("Son 36 meses")).toBe(false);
  });
});

describe("recuperoTodo", () => {
  it("compara los ids recuperados (en todas las búsquedas) con los necesarios", () => {
    const parcial = traza("p05", "naive", "", { busquedas: [{ consulta: "q", ids: ["catalogo", "garantia-componentes"] }] });
    const completa = traza("p05", "agentic", "", {
      busquedas: [{ consulta: "a", ids: ["catalogo"] }, { consulta: "b", ids: ["garantia-componentes", "proveedores"] }],
    });
    expect(recuperoTodo(p("p05"), parcial)).toBe(false);
    expect(recuperoTodo(p("p05"), completa)).toBe(true);
    expect(recuperoTodo(p("p12"), traza("p12", "naive", ""))).toBe(true); // sin documentos necesarios
  });
});

describe("analizar", () => {
  const trazas: Traza[] = [
    traza("p05", "naive", "36 meses, Zaragoza", { tokensEntrada: 500, tokensSalida: 50, busquedas: [{ consulta: "q", ids: ["catalogo", "garantia-componentes", "proveedores"] }] }),
    traza("p05", "agentic", "36 meses", { tokensEntrada: 2500, tokensSalida: 150, llamadasModelo: 2, busquedas: [{ consulta: "a", ids: ["catalogo"] }] }),
    traza("p12", "naive", "¡Hola!", { busquedas: [{ consulta: "Hola", ids: ["envios"] }] }),
    traza("p12", "agentic", "¡Hola!"),
    { ...traza("p05", "naive", "x"), pregunta: "una pregunta desconocida" },
  ];
  const informe = analizar(trazas, preguntas);

  it("ignora y cuenta las trazas que no coinciden con ninguna pregunta", () => {
    expect(informe.trazasTotales).toBe(5);
    expect(informe.sinPregunta).toBe(1);
  });

  it("resume aciertos, cobertura y tokens por acierto de cada sistema", () => {
    const naive = informe.resumen.find((r) => r.sistema === "naive")!;
    const agentic = informe.resumen.find((r) => r.sistema === "agentic")!;
    expect(naive).toMatchObject({ ejecuciones: 2, aciertos: 2, conCobertura: 1, conDocumentos: 1 });
    expect(agentic).toMatchObject({ ejecuciones: 2, aciertos: 1, conCobertura: 0, conDocumentos: 1 });
    expect(agentic.tokensPorAcierto).toBe(2650 + 110); // (2500+150 + 100+10) / 1 acierto
    expect(naive.tokensPorAcierto).toBe(Math.round((550 + 110) / 2));
  });

  it("cuenta las búsquedas innecesarias en las preguntas que no requieren documentación", () => {
    expect(informe.busquedasDeMas.naive).toEqual({ ejecuciones: 1, buscaron: 1 });
    expect(informe.busquedasDeMas.agentic).toEqual({ ejecuciones: 1, buscaron: 0 });
  });

  it("lista los fallos con su motivo", () => {
    expect(informe.fallos).toHaveLength(1);
    expect(informe.fallos[0]).toMatchObject({ preguntaId: "p05", sistema: "agentic" });
    expect(informe.fallos[0]!.motivos[0]).toContain("Zaragoza");
  });

  it("genera una fila por pregunta y sistema con mín–máx de búsquedas, medias y aciertos", () => {
    const rep = [
      traza("p05", "agentic", "36 meses, Zaragoza", { llamadasModelo: 2, tokensEntrada: 1000, tokensSalida: 100, latenciaMs: 2000, busquedas: [{ consulta: "a", ids: [] }] }),
      traza("p05", "agentic", "36 meses, Zaragoza", { llamadasModelo: 3, tokensEntrada: 2000, tokensSalida: 100, latenciaMs: 4000, busquedas: [{ consulta: "a", ids: [] }, { consulta: "b", ids: [] }, { consulta: "c", ids: [] }] }),
      traza("p05", "agentic", "no sé", { llamadasModelo: 1, tokensEntrada: 300, tokensSalida: 30, latenciaMs: 600 }),
    ];
    const d = analizar(rep, preguntas).detalle;
    expect(d).toHaveLength(1); // solo existe p05 agentic; las demás combinaciones no tienen datos
    expect(d[0]).toMatchObject({ preguntaId: "p05", sistema: "agentic", ejecuciones: 3, busquedasMin: 0, busquedasMax: 3, aciertos: 2 });
    expect(d[0]!.llamadas).toBeCloseTo(2);
    expect(d[0]!.tokensTotales).toBeCloseTo((1100 + 2100 + 330) / 3);
    expect(d[0]!.latenciaMs).toBeCloseTo(2200);
    const md = formatearTablaDetalle(d);
    expect(md).toContain("| p05 | cadena-3 | agentic | 0–3 | 2 | 1177 | 2200 ms | 2/3 |");
  });

  it("el informe en Markdown incluye todas las secciones y no se rompe sin datos", () => {
    const md = formatearInforme(informe);
    for (const titulo of ["## Resumen por sistema", "## Por pregunta", "## Detalle por pregunta y sistema", "## Búsquedas innecesarias", "## Respuestas que no cumplen"]) {
      expect(md).toContain(titulo);
    }
    expect(() => formatearInforme(analizar([], preguntas))).not.toThrow();
    expect(formatearInforme(analizar([], preguntas))).toContain("Ninguna.");
  });
});
