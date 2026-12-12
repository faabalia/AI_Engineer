import { readFileSync } from "node:fs";
import pg from "pg";
import { inject } from "vitest";

// URL de la base de pruebas, o null si no hay Postgres (los tests se saltan).
export const urlBdTest: string | null = inject("dbTestUrl");

export const esquemaSql = readFileSync(new URL("../esquema.sql", import.meta.url), "utf8");

// Abre un cliente contra la base de pruebas. Se niega a conectar con cualquier
// base que no termine en "_test": así un error de configuración no puede
// vaciar la base de verdad.
export async function conectarBdTest(): Promise<pg.Client> {
  if (!urlBdTest) throw new Error("No hay base de datos de pruebas");
  const nombre = new URL(urlBdTest).pathname.slice(1);
  if (!nombre.endsWith("_test")) {
    throw new Error(`Por seguridad, los tests solo usan bases "*_test" (esta es "${nombre}")`);
  }
  const cliente = new pg.Client({ connectionString: urlBdTest });
  await cliente.connect();
  return cliente;
}

// Deja la base de pruebas con el esquema creado y la tabla vacía.
export async function prepararBd(cliente: pg.Client): Promise<void> {
  await cliente.query(esquemaSql);
  await cliente.query("TRUNCATE chunks");
}
