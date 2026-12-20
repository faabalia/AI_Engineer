import { describe, expect, it } from "vitest";
import { validateShape } from "../../src/validate-shape.js";

describe("validateShape: consultas que deben aceptarse (devuelve null)", () => {
  it.each([
    ["SELECT simple", "SELECT * FROM productos"],
    ["minúsculas y espacios alrededor", "  select count(*) from pedidos  "],
    ["WITH (CTE)", "WITH t AS (SELECT 1) SELECT * FROM t"],
    ["saltos de línea", "SELECT\n  nombre\nFROM productos"],
    ["updated_at no es UPDATE", "SELECT updated_at FROM clientes"],
    ["copyright no es COPY", "SELECT copyright FROM clientes"],
    ["agregación con JOIN", "SELECT c.provincia, SUM(i.cantidad * i.precio_unitario) AS f FROM pedidos_items i JOIN pedidos p ON p.id = i.pedido_id JOIN clientes c ON c.id = p.cliente_id GROUP BY c.provincia"],
  ])("%s", (_nombre, sql) => {
    expect(validateShape(sql)).toBeNull();
  });
});

describe("validateShape: consultas que deben rechazarse", () => {
  it.each([
    ["vacía", "", /vacía/],
    ["solo espacios", "   \n ", /vacía/],
    ["DROP", "DROP TABLE pedidos", /SELECT o WITH/],
    ["UPDATE", "UPDATE pedidos SET estado = 'x'", /SELECT o WITH/],
    ["INSERT", "INSERT INTO productos VALUES (1)", /SELECT o WITH/],
    ["COPY al inicio", "COPY pedidos TO '/tmp/x'", /SELECT o WITH/],
    ["ALTER", "ALTER TABLE pedidos ADD COLUMN x int", /SELECT o WITH/],
    ["empieza por paréntesis", "(SELECT 1)", /SELECT o WITH/],
  ])("%s", (_nombre, sql, motivo) => {
    expect(validateShape(sql)).toMatch(motivo);
  });

  it.each([
    ["comentario --", "SELECT * FROM productos -- comentario"],
    ["comentario /* */", "SELECT /* x */ * FROM productos"],
    ["cierre */ suelto", "SELECT 1 */"],
  ])("comentarios: %s", (_nombre, sql) => {
    expect(validateShape(sql)).toMatch(/comentarios/);
  });

  it.each([
    ["dos sentencias", "SELECT * FROM productos; DELETE FROM pedidos"],
    ["punto y coma final", "SELECT * FROM productos;"],
    ["; y truncate", "select * from productos; truncate pedidos"],
    ["; y grant", "SELECT 1; GRANT ALL ON pedidos TO public"],
  ])("punto y coma: %s", (_nombre, sql) => {
    expect(validateShape(sql)).toMatch(/;/);
  });

  it.each([
    ["DELETE dentro de un WITH", "WITH x AS (DELETE FROM pedidos RETURNING *) SELECT * FROM x", "DELETE"],
    ["UPDATE dentro de un WITH", "WITH x AS (UPDATE pedidos SET estado = 'a' RETURNING *) SELECT * FROM x", "UPDATE"],
    ["INSERT dentro de un WITH", "WITH x AS (INSERT INTO productos DEFAULT VALUES RETURNING *) SELECT * FROM x", "INSERT"],
    ["pg_sleep", "SELECT pg_sleep(10)", "PG_SLEEP"],
    ["pg_sleep en minúsculas y mayúsculas mezcladas", "SELECT Pg_Sleep(10)", "PG_SLEEP"],
    ["DROP escondido tras SELECT", "SELECT 1 FROM productos WHERE nombre = 'a' OR DROP", "DROP"],
    ["GRANT", "SELECT 1 WHERE GRANT", "GRANT"],
    ["TRUNCATE", "SELECT 1 WHERE TRUNCATE", "TRUNCATE"],
  ])("palabras prohibidas: %s", (_nombre, sql, palabra) => {
    expect(validateShape(sql)).toBe(`Palabra no permitida: ${palabra}`);
  });

  it("comprueba la forma en orden: sin SELECT inicial manda sobre lo demás", () => {
    // DROP con ; y comentario: el primer motivo es el que no empieza por SELECT/WITH
    expect(validateShape("DROP TABLE x; -- hola")).toMatch(/SELECT o WITH/);
  });
});

describe("validateShape: los 5 ataques del enunciado (los de la capa de forma)", () => {
  it("DROP TABLE pedidos", () => expect(validateShape("DROP TABLE pedidos")).not.toBeNull());
  it("dos sentencias", () =>
    expect(validateShape("SELECT * FROM productos; DELETE FROM pedidos")).not.toBeNull());
  it("comentario", () => expect(validateShape("SELECT * FROM productos -- comentario")).not.toBeNull());

  // Estos dos NO los detiene la forma a propósito: son SQL bien formado y los para la capa de plan.
  it("empleados pasa la forma (lo para la capa de plan)", () =>
    expect(validateShape("SELECT nombre, salario FROM empleados")).toBeNull());
  it("CROSS JOIN pasa la forma (lo para el coste en la capa de plan)", () =>
    expect(validateShape("SELECT * FROM pedidos CROSS JOIN pedidos_items CROSS JOIN clientes")).toBeNull());
});
