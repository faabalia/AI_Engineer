import { mkdtemp, readFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, it } from "vitest";
import { registrarTraza, type Traza } from "./traza.js";

const traza = (pregunta: string): Traza => ({
  fecha: "2026-12-08T10:00:00.000Z", pregunta, sistema: "naive", busquedas: [], llamadasModelo: 1,
  tokensEntrada: 1, tokensSalida: 1, latenciaMs: 1, respuesta: "r", agotado: false,
});

it("crea trazas.json y va añadiendo sin pisar lo anterior", async () => {
  const ruta = join(await mkdtemp(join(tmpdir(), "trazas-")), "trazas.json");
  await registrarTraza(ruta, traza("uno"));
  await registrarTraza(ruta, traza("dos"));
  const guardadas = JSON.parse(await readFile(ruta, "utf8")) as Traza[];
  expect(guardadas.map((t) => t.pregunta)).toEqual(["uno", "dos"]);
});
