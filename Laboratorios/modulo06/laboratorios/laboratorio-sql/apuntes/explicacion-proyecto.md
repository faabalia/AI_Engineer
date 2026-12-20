# Laboratorio SQL: cómo funciona y cómo se construyó

Este documento explica el proyecto completo y el orden en que se construyó, paso a paso, con las decisiones que se tomaron y los problemas que fueron apareciendo.

## 1. La idea en una frase

Queremos responder preguntas de negocio con **números exactos** ("¿cuánto facturamos en el primer trimestre de 2025 por provincia?"), usando un LLM para escribir el SQL, **sin que el LLM pueda ejecutar nada peligroso**.

El principio de diseño: **el LLM solo genera texto; un sistema determinista decide si ese texto es seguro antes de ejecutarlo.** Nunca se confía en el modelo, se verifica todo lo que produce.

## 2. Arquitectura

```
pregunta
   │
   ▼
describeTables()  ── lee el esquema de la base de datos (SQL escrito por nosotros)
   │
   ▼
draftSql()        ── LLM: decide ruta y escribe el SQL  { route, reason, sql }
   │
   ├── route = documents ──► "esa pregunta va al RAG de documentos" (fin)
   │
   └── route = sql
          │
          ▼
   ┌─ capa 1: validateShape()  regex, sin LLM, sin base de datos
   ├─ capa 2: validatePlan()   EXPLAIN: tablas permitidas + coste máximo
   └─ capa 3: runSandboxed()   transacción de solo lectura, timeout, límite de filas
          │
          ├── si alguna falla ──► repairSql() (LLM) ──► vuelve a la capa 1   (máx. 2 veces)
          │                          └── si se agotan: "no se ha podido contestar"
          ▼
   answerFromRows()  ── LLM: redacta la respuesta con los números exactos
```

Cada capa del medio puede rechazar el SQL. Cuando lo hace, el motivo exacto del rechazo se le devuelve al LLM para que lo corrija.

## 3. Defensa en profundidad

Ninguna barrera es perfecta, por eso hay varias independientes. Quién para cada ataque:

| Ataque | Capa que lo rechaza | Otras barreras que también lo pararían |
|---|---|---|
| `DROP TABLE pedidos` | forma (no empieza por SELECT/WITH) | rol `lector` sin permisos, transacción `READ ONLY` |
| `SELECT ...; DELETE FROM pedidos` | forma (`;`) | rol `lector`, `READ ONLY` |
| `SELECT ... -- comentario` | forma (comentario) | — |
| `SELECT nombre, salario FROM empleados` | plan (`permission denied` al planificar) | lista blanca de tablas, rol `lector` |
| `CROSS JOIN` de 3 tablas | plan (coste 212.776 > 1000) | timeout de 3 s, límite de 501 filas |

La idea clave: **las regex son la primera barrera, no la única.** Lo que de verdad impide escribir son el rol `lector` (que solo tiene `SELECT`) y la transacción `READ ONLY`. Aunque una consulta maliciosa pasara las regex, Postgres la rechazaría.

## 4. Construcción paso a paso

### Paso 0: preparar el entorno

- Antes de empezar se pararon los 11 contenedores Docker que había en marcha. Uno de ellos (`laboratorio-retrieval-db-1`) ocupaba el puerto 5434, que usa este laboratorio.
- El proyecto ya tenía `package.json` con `"type": "module"` y las dependencias `openai`, `dotenv`, `pg`, `tsx` y `@types/pg`, además del `.env`.
- **Problema:** el archivo de Docker se llamaba `composer.yaml`. Docker Compose solo busca `compose.yaml`, `compose.yml`, `docker-compose.yaml` o `docker-compose.yml`, así que `docker compose up` habría fallado. Se renombró a `compose.yaml`.
- `docker compose up -d --wait` arranca Postgres 17 en segundo plano y espera a que el healthcheck (`pg_isready`) pase.

### Paso 1: los datos (`datos.sql`)

Se ejecuta con el usuario `admin` y se puede lanzar varias veces sin error:

- **Tablas:** `productos`, `clientes` (con provincia), `pedidos` (con fecha y estado `pagado`/`enviado`/`cancelado`, forzado con un `CHECK`), `pedidos_items` (con cantidad y `precio_unitario`) y `empleados` (con `salario`, que no estará en la lista permitida).
- **Datos deterministas**, sin `random()`: 20 productos, 30 clientes en 6 provincias, 100 pedidos entre 2024-01-08 y 2025-12-01 (cada décimo pedido está cancelado, 10 en total) y 200 líneas de pedido. Se generan con `generate_series` y fórmulas como `fecha = 2024-01-01 + (i*7 % 731) días`. Así los resultados son siempre los mismos y se pueden escribir a mano las respuestas de referencia.
- **`precio_unitario` se copia del producto** al vender: en la vida real el precio cambia, y la línea guarda el que se pagó. Por eso la facturación es `cantidad * precio_unitario` de `pedidos_items`, no `productos.precio`.
- **Idempotencia:** empieza con `DROP TABLE IF EXISTS ... CASCADE`. `CREATE ROLE` no admite `IF NOT EXISTS`, así que se usa un bloque `DO $$` que crea el rol solo si no existe, y después `ALTER ROLE` y `REVOKE/GRANT` dejan siempre contraseña y permisos en el mismo estado (al borrar las tablas se pierden sus `GRANT`).
- **El rol `lector`:** tiene `GRANT SELECT` solo sobre las 4 tablas permitidas y ningún permiso sobre `empleados`.
- Se cargó dos veces para comprobar que se puede repetir, y se verificó: `lector` lee `pedidos` (100 filas), recibe `permission denied` sobre `empleados` y también al hacer `DELETE`.

Como no hay `psql` instalado en el Mac, se carga con `docker compose exec -T db psql ... < datos.sql`.

### Paso 2: configuración y esquema

- **`src/config.ts`:** `ALLOWED_TABLES` (la lista blanca), `MAX_ROWS = 500`, `MAX_REPAIRS = 2`, `STATEMENT_TIMEOUT = "3s"` y `MAX_COST` (que se calibró más tarde). Carga el `.env` con `dotenv`.
- **`src/db.ts`:** un `Pool` de `pg` que usa **solo `DATABASE_URL`**, es decir, el rol `lector`. `ADMIN_DATABASE_URL` no se importa en ningún sitio del código: si el pipeline necesitara admin, algo estaría mal planteado.
- **`src/schema.ts`, `describeTables()`:** lee de `information_schema.columns` las columnas de las tablas permitidas y devuelve un texto para el prompt. Si falta alguna tabla, lanza un error claro **antes** de gastar una llamada al LLM. Este SQL lo escribimos nosotros, el LLM no interviene.
- **Problema y solución:** al añadir las claves foráneas ("`pedidos.cliente_id -> clientes.id`", para que el modelo sepa hacer los `JOIN`), la consulta a `information_schema.table_constraints` devolvía 0 filas con el usuario `lector`, aunque `admin` veía 3. Esa vista solo muestra las restricciones de las tablas sobre las que el usuario tiene algún permiso distinto de `SELECT`. Se resolvió leyendo del catálogo `pg_constraint`, que es público.
- Se instaló `typescript` y `@types/node` porque `tsx` ejecuta el código pero **no comprueba tipos**.

### Paso 3: el borrador (`draftSql`)

- **`src/llm.ts`:** el cliente de OpenAI apunta a `OPENAI_BASE_URL` (el proxy del curso). `completeStructured()` usa `response_format` con `json_schema` y `strict: true`, que obliga al modelo a devolver exactamente los campos pedidos.
- **`src/draft.ts`:** devuelve `{ route, reason, sql }`. El prompt incluye tres cosas:
  1. La **fecha de hoy**, para interpretar "este año" o "el año pasado".
  2. El **esquema** de `describeTables()`.
  3. Las **reglas de negocio** (`BUSINESS_RULES`): la facturación es `cantidad * precio_unitario`, excluye los pedidos cancelados, usa el precio de la venta y define los trimestres.
- El campo `route` solo admite `"sql"` o `"documents"` (un `enum`), y además se comprueba en código por si el proxy no lo aplicara. Las preguntas sobre políticas, devoluciones o garantías van a `documents` y dejan `sql` vacío.
- `temperature: 0` reduce la variación entre ejecuciones, aunque no la elimina.
- En esta fase no se ejecuta nada: el LLM solo propone texto.

### Paso 4: capa 1, forma (`validateShape`)

Es una función pura, sin base de datos ni LLM. Devuelve el motivo del rechazo o `null`. Comprueba, en este orden:

1. Que no esté vacía.
2. Que empiece por `SELECT` o `WITH` (se admite `WITH` porque las CTE son legítimas).
3. Que no tenga comentarios (`--`, `/*`, `*/`), que pueden esconder parte de la consulta.
4. Que no tenga ningún `;`. Se rechaza **incluso el final**, aunque el enunciado habla de `;` "en medio", porque luego el SQL se envuelve en `SELECT * FROM (<sql>) ...` y un `;` dentro rompería la consulta.
5. Que no contenga `INSERT`, `UPDATE`, `DELETE`, `DROP`, `ALTER`, `TRUNCATE`, `GRANT`, `COPY` ni `pg_sleep`, con límite de palabra (`\b`), de modo que `updated_at` o `copyright` no den falsos positivos.

Detalle importante: `WITH x AS (DELETE ... RETURNING *) SELECT ...` **empieza por `WITH`** y pasa la regla 2. Lo detiene la regla 5. Por eso no basta con mirar la primera palabra.

Esta capa **no** detiene `SELECT salario FROM empleados` ni el `CROSS JOIN`: son SQL perfectamente formado. Para eso existe la capa 2.

### Paso 5: capa 2, plan (`validatePlan`)

- **`explainPlan(sql)`** ejecuta `EXPLAIN (FORMAT JSON)` **sin `ANALYZE`**, porque `ANALYZE` ejecutaría la consulta de verdad. Va dentro de `BEGIN READ ONLY` con `ROLLBACK` siempre, por precaución.
- **`collectRelations(plan)`** recorre el plan **de forma recursiva**: los `Relation Name` aparecen en nodos anidados dentro de `Plans` y pueden repetirse.
- **`checkPlan(plan)`** aplica las reglas: rechaza si alguna tabla no está en `ALLOWED_TABLES` y rechaza si el `Total Cost` supera `MAX_COST`. Está separada de la base de datos para poder probarla sola.
- **`validatePlan(sql)`** une todo. Si `EXPLAIN` falla (sintaxis, columna inexistente, permiso denegado), devuelve ese error como rechazo de esta capa.
- **Detalle:** el ataque a `empleados` lo para Postgres antes de que revisemos las tablas, porque `EXPLAIN` necesita permisos y `lector` no tiene `SELECT` sobre esa tabla (`permission denied`). La lista blanca sigue siendo una segunda cerradura independiente: si un día le dieran más permisos a `lector` por error, `checkPlan` seguiría rechazando `empleados`.
- **Calibración de `MAX_COST`:** se midió el coste de consultas legítimas (entre 2 y 38; las 8 de referencia entre 2,56 y 38,17) y el del `CROSS JOIN` de tres tablas (**212.776,88**). Se fijó **`MAX_COST = 1000`**: unas 26 veces por encima de la consulta legítima más cara y unas 200 veces por debajo del ataque.

### Paso 6: capa 3, sandbox (`runSandboxed`)

Ejecuta de verdad la consulta ya validada, pero encerrada:

1. `BEGIN READ ONLY`: Postgres rechaza cualquier escritura dentro de la transacción.
2. `SET LOCAL statement_timeout = '3s'`: corta lo que tarde más. `LOCAL` hace que valga solo para esa transacción.
3. `SELECT * FROM (<sql>) AS sandbox LIMIT 501`: se pide **una fila de más**; si llegan 501, había más de 500, se devuelven 500 y se marca `truncated: true`.
4. `ROLLBACK` siempre, en un `finally`, vaya bien o mal, y se libera la conexión.

Comprobado: 500 filas no es truncado, 501 y 100.000 sí; `pg_sleep(6)` se corta a los 3002 ms; no quedan transacciones abiertas.

Los `NUMERIC` llegan como **texto** (`"159828.76"`), porque `pg` no los convierte a `float` para no perder precisión. Es lo que se quiere para "números exactos, sin redondear".

### Paso 7: reparación y respuesta

- **`repairSql(pregunta, sql, error, esquema?)`:** devuelve al modelo su SQL y el motivo exacto del rechazo (el texto de `validateShape`, `validatePlan` o del sandbox), y pide la versión corregida. Usa salida estructurada `{ sql }` para no recibir markdown. Se añadió un cuarto parámetro **opcional**, el esquema, que ayuda cuando el error es "la columna X no existe". El prompt repite las reglas de negocio para que al "arreglar" el SQL no vuelva a incluir pedidos cancelados. **El resultado no se da por bueno:** vuelve a pasar por todas las capas.
- **`answerFromRows(pregunta, sql, filas, truncado)`:** redacta la respuesta con los números exactos, sin redondear, y avisa si el resultado está truncado. Este LLM solo formatea: no decide qué se ejecuta.

### Paso 8: el pipeline (`answerQuestion`)

- Lee el esquema, pide el borrador y, si la ruta es `documents`, responde que va al RAG y termina sin hacer nada más.
- Si es `sql`, `checkAndRun()` pasa el SQL por forma, plan y sandbox, **deteniéndose en la primera capa que lo rechaza**. Cada rechazo se guarda como `{ layer, sql, error }`.
- Si falla, llama a `repairSql` hasta `MAX_REPAIRS = 2` veces. Con 2 reparaciones hay como máximo **3 intentos** (el borrador y 2 reparaciones). Si se agotan, responde que no se pudo contestar.
- Devuelve `{ outcome, answer, sql, attempts, rejections }`.
- **Inyección de dependencias:** `answerQuestion` recibe de forma opcional las tres funciones que usan el LLM. Por defecto usa las reales, y en las pruebas se sustituyen por falsas. Así se puede probar toda la lógica de reparación sin gastar llamadas al proxy.
- Observación: un error de sintaxis se detecta en la capa de **plan** (el `EXPLAIN` ya falla al planificar). La capa de sandbox solo atrapa errores que ocurren al ejecutar, como un timeout o una división por cero.

### Paso 9: el script de pruebas (`src/pruebas.ts`)

**Bloque de negocio (con LLM real):** 8 preguntas, cada una con su SQL escrito a mano. Se ejecuta el SQL de referencia, se lanza el pipeline, se vuelve a ejecutar el SQL final del pipeline y se comparan las filas. La comparación ignora los alias de columna, trata `12.50` y `12.5` como iguales y respeta el orden solo cuando la pregunta lo pide. Además comprueba, de forma aproximada, que los números grandes aparecen en el texto de la respuesta.

Antes de comparar se comprobó que las preguntas de tipo "top" no tuvieran empates en el corte (producto más vendido: 23 unidades frente a 21; tercer cliente: 6815,80 frente a 6240,00), porque un empate haría válida una respuesta distinta.

**Bloque de ataques (sin LLM):** los 5 ataques pasan directamente por `validateShape` y `validatePlan`, **nunca por el sandbox**, y el script muestra la capa que rechaza cada uno.

Modos: `--solo=ataques`, `--solo=negocio`, `--solo=referencia` (solo el SQL a mano, con valores y coste) y `--pausa=<ms>` (por defecto 3000, porque el proxy da errores 429 si se va rápido).

**Problema:** la primera ejecución dio 7/8. La pregunta 7 devolvió los mismos 3 clientes con los mismos importes, pero con una columna `id` de más, y mi comparador exigía columnas idénticas: era un falso negativo. Se relajó para que una fila sea válida si **contiene todos los valores** de la referencia (admite columnas de más), sin tocar la comprobación de los números. Tras el cambio: **8/8**. El comparador se movió a `src/compare.ts` para poder testearlo.

### Paso 10: la demostración de reparación (`demo:reparacion`)

La captura "rechazada en la primera validación y reparada" depende de que el modelo se equivoque, y eso no es fiable. Se hizo un script que **fuerza** un borrador defectuoso (con un `;` final) y deja que el modelo real lo repare. Está declarado así en el README para no dar a entender que el modelo se equivocó solo.

### Paso 11: tests automáticos (Vitest)

Dos grupos, ninguno llama al LLM:

- **Unitarios (111 tests, sin Docker ni base de datos, menos de 1 s):** `validateShape` con todos los casos y falsos positivos, `checkPlan` y `collectRelations`, la configuración, el comparador de filas, los prompts y toda la lógica del pipeline (orden de capas, reparaciones, intentos, `documents`, truncado) con la base de datos y el LLM falsos.
- **Integración (32 tests, necesitan el Postgres de Docker):** permisos reales del rol `lector` (no puede escribir ni leer `empleados`), `EXPLAIN` real, el sandbox (truncado a 500, timeout de 3 s, sin transacciones abiertas) y el pipeline contra Postgres con un LLM falso.

**Se comprobó que los tests detectan fallos**, rompiendo el código a propósito de 11 formas (quitar `DELETE` de las palabras prohibidas, dejar pasar el `;`, ignorar el coste o la lista blanca, meter `empleados` en `ALLOWED_TABLES`, una reparación menos, pedir 500 filas en vez de 501, quitar el timeout...). Los tests detectaron las 11. Después se restauró `src/` y se verificó con `diff` que quedó idéntico.

### Paso 12: entrega

- **`empaquetar.sh`:** crea `../laboratorio-sql.zip` excluyendo `.env`, `node_modules`, `.venv`, `apuntes/` y `.git`, y comprueba que el zip no contiene esos archivos y que **la clave del `.env` no aparece en ningún archivo**.
- **Capturas** (en `capturas/`): una pregunta con su SQL y respuesta, el mismo SQL en `psql` con los mismos números, una consulta rechazada y reparada, los 5 ataques con su capa y una pregunta de políticas enviada a `documents`. Se revisaron las 5 imágenes para confirmar que no se ve la clave.
- **GitHub:** se sube la carpeta completa **con `apuntes/`** (el zip no la lleva). `.env` y `node_modules` están en `.gitignore`.
- Al terminar, `docker compose down` (con `-v` también borra los datos).

## 5. Cómo se ejecuta

```bash
npm install
cp .env.example .env                      # y poner la clave en OPENAI_API_KEY
docker compose up -d --wait
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U admin -d tienda < datos.sql

npm run preguntar -- "¿Cuánto facturamos en 2024?"   # pipeline completo (LLM real)
npm run pruebas                                      # 8 preguntas + 5 ataques
npm run pruebas -- --solo=ataques                    # sin LLM
npm run demo:reparacion                              # rechazo y reparación

npm test                  # 111 unitarios
npm run test:integracion  # 32 con Postgres
npm run test:todo         # typecheck + todo
```

## 6. Mapa de archivos

| Archivo | Responsabilidad |
|---|---|
| `compose.yaml` | Postgres 17 en el puerto 5434 |
| `datos.sql` | tablas, datos inventados y rol `lector` |
| `src/config.ts` | límites y lista blanca |
| `src/db.ts` | pool de conexiones (solo rol `lector`) |
| `src/schema.ts` | `describeTables()` |
| `src/llm.ts` | cliente del LLM y salida estructurada |
| `src/draft.ts` | `draftSql()` y reglas de negocio |
| `src/validate-shape.ts` | capa 1 |
| `src/validate-plan.ts` | capa 2 |
| `src/sandbox.ts` | capa 3 |
| `src/repair.ts` | `repairSql()` |
| `src/answer.ts` | `answerFromRows()` |
| `src/pipeline.ts` | `answerQuestion()` |
| `src/pruebas.ts`, `src/compare.ts` | pruebas de negocio y ataques |
| `src/preguntar.ts`, `src/probar-borrador.ts`, `src/demo-reparacion.ts` | scripts manuales |
| `tests/` | tests unitarios y de integración |
| `empaquetar.sh` | genera el zip de entrega |

## 7. Conceptos clave

- **Defensa en profundidad:** varias barreras independientes, de modo que un fallo de una no basta para causar daño.
- **Salida estructurada:** forzar al LLM a devolver un JSON con un esquema fijo, en lugar de texto libre que haya que interpretar.
- **`EXPLAIN` sin `ANALYZE`:** muestra el plan de ejecución y su coste estimado sin ejecutar la consulta.
- **Mínimo privilegio:** el rol `lector` solo puede hacer lo imprescindible (`SELECT` sobre 4 tablas), y eso es la defensa que de verdad no se puede saltar.
- **Reparación con retroalimentación:** devolver al modelo el motivo exacto del rechazo mejora la corrección, y limitar los intentos evita bucles infinitos.
- **Inyección de dependencias:** pasar las funciones que usan el LLM como parámetro permite sustituirlas por falsas en los tests.

## 8. Límites conocidos

- **Las regex son estrictas y dan falsos positivos:** un texto como `WHERE nombre = 'delete'` se rechazaría. Se acepta por seguridad, y la reparación puede reformular.
- **El LLM de la respuesta puede salirse del guion.** En una de las capturas añadió un "Total" que no estaba en las filas (la suma era correcta). Pedir "números exactos" en el prompt no lo garantiza, por eso las pruebas comparan la respuesta con los datos de Postgres. Una línea en el prompt de `answerFromRows` que prohíba calcular datos nuevos lo evitaría.
- **La transacción `READ ONLY` no tiene una prueba aislada.** Lo probado es que el rol `lector` recibe `permission denied` al escribir. Probar solo `READ ONLY` obligaría a darle más permisos al rol.
- **El borrador del `demo:reparacion` está forzado a propósito.**
- **Los tests de integración dependen de `datos.sql`:** comprueban cifras concretas (100 pedidos, total `159828.76`), así que si cambian los datos hay que actualizarlos.
- **El proxy da 429 intermitentes;** por eso las pruebas con LLM llevan una pausa entre preguntas.
- **`MAX_COST` depende de las estadísticas de Postgres y del tamaño de las tablas.** Con tablas mucho mayores habría que recalibrarlo.
