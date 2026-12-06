import type { Resultado } from "./buscador.js";

export function formatearResultados(consulta: string, resultados: Resultado[], categoria?: string): string {
  const filtro = categoria ? ` [categoría: ${categoria}]` : "";
  const lineas = [`Consulta: "${consulta}"${filtro}`];
  if (resultados.length === 0) {
    lineas.push("  (sin resultados)");
  }
  resultados.forEach((r, i) => {
    const resumen = r.texto.length > 90 ? `${r.texto.slice(0, 90)}…` : r.texto;
    lineas.push(`  ${i + 1}. ${r.score.toFixed(4)}  ${r.titulo} (${r.categoria})`, `     ${resumen}`);
  });
  return lineas.join("\n");
}
