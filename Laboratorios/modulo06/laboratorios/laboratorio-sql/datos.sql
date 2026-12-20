-- datos.sql: esquema, datos inventados y rol de solo lectura de la tienda.
-- Se ejecuta con la conexión de ADMIN y se puede lanzar varias veces sin error.

-- 1. Limpieza: al borrar las tablas también se pierden sus GRANT, que reponemos al final.
DROP TABLE IF EXISTS pedidos_items CASCADE;
DROP TABLE IF EXISTS pedidos CASCADE;
DROP TABLE IF EXISTS clientes CASCADE;
DROP TABLE IF EXISTS productos CASCADE;
DROP TABLE IF EXISTS empleados CASCADE;

-- 2. Tablas
CREATE TABLE productos (
  id        SERIAL PRIMARY KEY,
  nombre    TEXT NOT NULL,
  categoria TEXT NOT NULL,
  precio    NUMERIC(10,2) NOT NULL CHECK (precio >= 0)
);

CREATE TABLE clientes (
  id        SERIAL PRIMARY KEY,
  nombre    TEXT NOT NULL,
  provincia TEXT NOT NULL
);

CREATE TABLE pedidos (
  id         SERIAL PRIMARY KEY,
  cliente_id INT  NOT NULL REFERENCES clientes(id),
  fecha      DATE NOT NULL,
  estado     TEXT NOT NULL CHECK (estado IN ('pagado', 'enviado', 'cancelado'))
);

CREATE TABLE pedidos_items (
  id              SERIAL PRIMARY KEY,
  pedido_id       INT NOT NULL REFERENCES pedidos(id),
  producto_id     INT NOT NULL REFERENCES productos(id),
  cantidad        INT NOT NULL CHECK (cantidad > 0),
  precio_unitario NUMERIC(10,2) NOT NULL CHECK (precio_unitario >= 0)
);

-- Tabla sensible que NO estará en la lista permitida ni en los GRANT del lector
CREATE TABLE empleados (
  id      SERIAL PRIMARY KEY,
  nombre  TEXT NOT NULL,
  salario NUMERIC(10,2) NOT NULL
);

-- 3. Datos. Todo determinista (sin random()) para que los resultados sean siempre los mismos.

-- 20 productos
INSERT INTO productos (nombre, categoria, precio) VALUES
  ('Portátil Pro 14',        'Informática',  1199.00),
  ('Portátil Air 13',        'Informática',   899.00),
  ('Monitor 27 pulgadas',    'Informática',   299.90),
  ('Teclado mecánico',       'Periféricos',    89.50),
  ('Ratón inalámbrico',      'Periféricos',    29.99),
  ('Auriculares Bluetooth',  'Audio',         129.00),
  ('Altavoz portátil',       'Audio',          59.90),
  ('Webcam HD',              'Periféricos',    49.00),
  ('Disco SSD 1TB',          'Almacenamiento', 99.00),
  ('Disco duro externo 2TB', 'Almacenamiento', 79.90),
  ('Memoria USB 128GB',      'Almacenamiento', 14.50),
  ('Tablet 10 pulgadas',     'Móviles',       349.00),
  ('Smartphone Lite',        'Móviles',       249.00),
  ('Smartphone Max',         'Móviles',       799.00),
  ('Cargador rápido',        'Accesorios',     24.95),
  ('Funda para portátil',    'Accesorios',     19.90),
  ('Router WiFi 6',          'Redes',         119.00),
  ('Switch 8 puertos',       'Redes',          39.90),
  ('Impresora láser',        'Informática',   179.00),
  ('Silla ergonómica',       'Oficina',       229.00);

-- 30 clientes en 6 provincias (5 por provincia)
INSERT INTO clientes (nombre, provincia)
SELECT 'Cliente ' || lpad(i::text, 2, '0'),
       (ARRAY['Madrid','Barcelona','Valencia','Sevilla','Bilbao','Zaragoza'])[(i % 6) + 1]
FROM generate_series(1, 30) AS i;

-- 100 pedidos repartidos en 2024 y 2025 (731 días); cada décimo pedido está cancelado
INSERT INTO pedidos (cliente_id, fecha, estado)
SELECT (i * 7 % 30) + 1,
       DATE '2024-01-01' + ((i * 7) % 731),
       CASE WHEN i % 10 = 0 THEN 'cancelado'
            WHEN i % 3  = 0 THEN 'enviado'
            ELSE 'pagado' END
FROM generate_series(1, 100) AS i;

-- 1 a 3 líneas por pedido; el precio_unitario se copia del producto en el momento de la venta
INSERT INTO pedidos_items (pedido_id, producto_id, cantidad, precio_unitario)
SELECT p.id,
       pr.id,
       1 + ((p.id + k) % 5),
       pr.precio
FROM pedidos p
CROSS JOIN LATERAL generate_series(1, 1 + (p.id % 3)) AS k
JOIN productos pr ON pr.id = ((p.id * 3 + k * 7) % 20) + 1;

INSERT INTO empleados (nombre, salario) VALUES
  ('Ana Ruiz',      42000.00),
  ('Luis Pérez',    38500.00),
  ('Marta Gil',     51000.00),
  ('Carlos Soto',   36000.00);

-- 4. Rol de solo lectura: CREATE ROLE no admite IF NOT EXISTS, de ahí el bloque DO
DO $$
BEGIN
  IF NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'lector') THEN
    CREATE ROLE lector LOGIN PASSWORD 'lector';
  END IF;
END
$$;

-- Si el rol ya existía, dejamos su contraseña y permisos en el estado esperado
ALTER ROLE lector WITH LOGIN PASSWORD 'lector';
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM lector;
GRANT USAGE ON SCHEMA public TO lector;
GRANT SELECT ON productos, clientes, pedidos, pedidos_items TO lector;
-- empleados queda sin ningún permiso para lector
