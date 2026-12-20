# Laboratorio SQL: preguntas de negocio con un LLM sin que ejecute nada peligroso

El LLM solo **escribe texto** (un SQL). Un sistema determinista decide si ese texto es seguro antes de ejecutarlo.

```
pregunta → esquema → borrador (LLM) ─ route: documents → "va al RAG de documentos"
                          │ route: sql
                          ▼
              capa 1 forma → capa 2 plan → capa 3 sandbox → respuesta (LLM)
                   └──────── si falla: reparación (LLM), máx. 2 intentos ────────┘
```

| Capa | Archivo | Qué comprueba |
|---|---|---|
| Forma | `src/validate-shape.ts` | Regex, sin LLM: solo `SELECT`/`WITH`, sin `;`, sin comentarios, sin palabras peligrosas |
| Plan | `src/validate-plan.ts` | `EXPLAIN (FORMAT JSON)`: solo tablas permitidas y coste ≤ `MAX_COST` |
| Sandbox | `src/sandbox.ts` | Transacción `READ ONLY`, timeout 3 s, `LIMIT 501`, `ROLLBACK` siempre |

Además, la conexión usa el rol `lector`, que solo tiene `SELECT` sobre las 4 tablas permitidas. Es la defensa real aunque una consulta pasara las regex. La tabla `empleados` existe pero no está permitida.

## Requisitos

Node 22 o superior, Docker y una clave del curso.

## Puesta en marcha

```bash
npm install
cp .env.example .env        # y pon tu clave en OPENAI_API_KEY
docker compose up -d --wait # Postgres en el puerto 5434
```

Cargar los datos (se ejecuta con el usuario admin y se puede repetir sin error):

```bash
docker compose exec -T db psql -v ON_ERROR_STOP=1 -U admin -d tienda < datos.sql
```

## Ejecutar

```bash
npm run preguntar -- "¿Cuánto facturamos en el primer trimestre de 2025 por provincia, de mayor a menor?"
npm run pruebas                       # 8 preguntas de negocio + 5 ataques
npm run pruebas -- --solo=ataques     # solo los ataques (sin LLM)
npm run pruebas -- --solo=referencia  # solo el SQL escrito a mano, con valores y coste (sin LLM)
npm run demo:reparacion               # rechazo en la primera capa y reparación (ver nota)
npm run probar:borrador -- "pregunta" # solo el borrador del LLM, sin ejecutar nada
npm run typecheck
```

> **Nota sobre `demo:reparacion`:** el borrador inicial está **forzado** a llevar un `;` final para que la capa de
> forma lo rechace de forma reproducible. La reparación y la respuesta son llamadas reales al LLM.

El SQL ejecutado a mano en un cliente de Postgres (como el rol `lector`):

```bash
docker compose exec db psql postgresql://lector:lector@localhost:5432/tienda
```

## Tests

Después de cada cambio:

```bash
npm test                 # unitarios: sin Docker, sin base de datos y sin LLM (menos de 1 s)
npm run test:integracion # con el Postgres de Docker en marcha (≈ 7 s, tampoco llama al LLM)
npm run test:todo        # typecheck + unitarios + integración
```

- `tests/unit/`: `validateShape`, reglas del plan (`checkPlan`), configuración, comparador de filas, prompts y la lógica del pipeline (orden de capas, reparaciones, intentos) con base de datos y LLM falsos.
- `tests/integration/`: permisos reales del rol `lector`, `EXPLAIN`, sandbox (truncado a 500, timeout de 3 s, sin transacciones abiertas) y el pipeline contra Postgres con un LLM falso.

Los tests **no** validan la calidad de las respuestas del modelo: eso lo hace `npm run pruebas` (8 preguntas con el LLM real).

## Estructura

```
compose.yaml      Postgres 17 (puerto 5434)
datos.sql         tablas, datos inventados y rol lector
src/config.ts     ALLOWED_TABLES, MAX_ROWS=500, MAX_COST=1000, MAX_REPAIRS=2
src/schema.ts     describeTables()
src/draft.ts      draftSql() + reglas de negocio
src/repair.ts     repairSql()
src/answer.ts     answerFromRows()
src/pipeline.ts   answerQuestion()
src/pruebas.ts    8 preguntas de negocio y 5 ataques (LLM real)
src/compare.ts    comparador de filas de las pruebas de negocio
tests/            tests unitarios y de integración (Vitest)
```

`MAX_COST = 1000`: las consultas legítimas de las pruebas cuestan entre 2,5 y 38; un `CROSS JOIN` de tres tablas cuesta ≈ 212.000.

## Apagar

```bash
docker compose down      # conserva los datos
docker compose down -v   # borra también los datos
```
