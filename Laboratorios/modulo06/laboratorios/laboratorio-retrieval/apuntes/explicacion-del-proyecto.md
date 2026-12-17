# Laboratorio de retrieval: explicación paso a paso

Apuntes del proyecto `laboratorio-retrieval`: un asistente RAG para una tienda de bicicletas inventada ("Ciclos Brisa") que compara cuatro estrategias de búsqueda y registra cada ejecución en Langfuse.

---

## 1. Qué problema resuelve

Un **RAG** (generación aumentada por recuperación) responde preguntas en dos fases:

1. **Recuperar:** buscar en una base de conocimiento los documentos más relevantes para la pregunta.
2. **Generar:** dárselos al modelo de lenguaje y pedirle que responda **solo** con ellos.

El modelo puede ser muy bueno, pero si la fase 1 trae los documentos equivocados, la respuesta será mala o incompleta. Este laboratorio no intenta mejorar el modelo: mide **cómo de bien recupera cada estrategia de búsqueda** y qué cuesta (tokens y tiempo).

Las cuatro estrategias son:

| Modo | Idea |
|---|---|
| `dense` | Buscar por **significado** (embeddings en pgvector). |
| `rewrite` | Buscar por significado y, si la pregunta es vaga o los resultados no encajan, **reescribirla** y buscar otra vez. |
| `multiquery` | Generar **varias variantes** de la pregunta, buscar con todas y fusionar los resultados. |
| `hybrid` | Combinar búsqueda por significado con búsqueda por **palabras clave**. |

---

## 2. Mapa del proyecto

```
laboratorio-retrieval/
├── src/
│   ├── corpus.ts       los 26 documentos inventados
│   ├── indexar.ts      mete los documentos en Postgres
│   ├── busqueda.ts     denseSearch, keywordSearch, hybridSearch
│   ├── rrf.ts          fusión de listas (Reciprocal Rank Fusion)
│   ├── llm.ts          juez, reescritura, variantes y respuesta
│   ├── rag.ts          answerQuestion: el pipeline con los 4 modos
│   ├── traza.ts        trazas en Langfuse (fases, tokens, latencia)
│   ├── openai.ts       cliente del modelo y de embeddings
│   ├── db.ts           pool de conexiones a Postgres
│   ├── tipos.ts        el contrato Hit
│   ├── preguntar.ts    CLI para una pregunta suelta
│   └── evaluar.ts      CLI de evaluación (10 preguntas × 4 modos)
├── tests/              rrf, keyword, rag (modos) y corpus
├── esquema.sql         tabla chunks + índices
├── preguntas.json      las 10 preguntas de prueba
├── resultados.md       salida de la evaluación
├── compose.yaml        Postgres + pgvector (puerto 5434)
├── langfuse/           Langfuse v3 en local (puerto 3001)
├── evidencias/         capturas
└── apuntes/            estos apuntes
```

Flujo completo de una pregunta:

```
pregunta ──► [modo] ──► candidatos (10) ──► top-3 ──► modelo ──► respuesta
                │                                          │
                └────────── cada paso se traza en Langfuse ┘
```

---

## 3. Paso 1: los datos

### 3.1 El corpus ([src/corpus.ts](../src/corpus.ts))

26 documentos con `id`, `titulo`, `fecha` y `texto`. **Un documento es un chunk**: son cortos y no hace falta trocearlos.

Es **inventado a propósito**: el modelo no sabe nada de "Ciclos Brisa", así que cualquier dato correcto en una respuesta viene de los documentos y no de su memoria.

Tiene tres rasgos buscados para que las estrategias se comporten distinto:

1. **Fichas de producto con códigos casi idénticos** (ids 1 a 10): BK-220 y BK-225 son la misma bici en talla M y L; SKU-LUZ310 y SKU-LUZ301 son dos faros; CS-45 y CS-54 son dos cascos. Solo el código los distingue. Aquí la búsqueda por palabras exactas debería ayudar.
2. **Políticas con vocabulario formal** (ids 11 a 17): "desistimiento", "falta de conformidad", "reembolso". La gente pregunta "¿puedo devolverlo?" o "me llegó roto". Aquí la búsqueda semántica y la reescritura deberían ayudar.
3. **Un tema repartido en varios documentos**: "el producto llega roto" toca envíos (14), daños en el transporte (15), defecto de origen (16), reembolsos (17) y atención al cliente (18). Responder bien exige combinar varios.

### 3.2 Las preguntas de prueba ([preguntas.json](../preguntas.json))

10 preguntas, cada una con `docs_esperados` (los ids que deberían recuperarse):

| Tipo | Cuántas | Ejemplo |
|---|---|---|
| `vaga` | 3 | "lo del reembolso, ¿cuánto tardan en devolverme el dinero?" |
| `codigo` | 3 | "precio y stock de la BK-225" |
| `repartida` | 2 | La EB-500 con el cuadro roto: plazo, qué pedir y cuánto devuelven |
| `bien_formulada` | 2 | "¿Cuántos años de garantía comercial tiene la batería de una bicicleta eléctrica?" |

---

## 4. Paso 2: la infraestructura

### 4.1 Postgres con pgvector ([compose.yaml](../compose.yaml))

Una base `rag` en el **puerto 5434**. No usé el 5433 porque el laboratorio de pgvector del módulo 5 ya lo ocupa y tiene una tabla `chunks` con otro esquema; compartirla habría roto sus datos.

### 4.2 El esquema ([esquema.sql](../esquema.sql))

```sql
CREATE TABLE IF NOT EXISTS chunks (
  id         integer PRIMARY KEY,
  titulo     text NOT NULL,
  fecha      text NOT NULL,
  texto      text NOT NULL,
  embedding  vector(1024) NOT NULL,
  tsv        tsvector GENERATED ALWAYS AS (to_tsvector('spanish', titulo || ' ' || texto)) STORED
);
CREATE INDEX IF NOT EXISTS chunks_embedding_hnsw ON chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS chunks_tsv_gin ON chunks USING gin (tsv);
```

- **`embedding vector(1024)`:** el significado del documento como una lista de 1024 números. El índice **HNSW** acelera la búsqueda de vecinos cercanos con distancia coseno.
- **`tsv tsvector`:** columna **generada**. Postgres la recalcula solo al insertar o actualizar. La configuración `'spanish'` pasa a minúsculas, quita signos y reduce cada palabra a su raíz, así que "devoluciones" y "devolución" cuentan como la misma palabra. El índice **GIN** acelera las búsquedas por palabras.
- **`IF NOT EXISTS`:** el script se puede ejecutar varias veces sin error.

### 4.3 Langfuse en local ([langfuse/docker-compose.yml](../langfuse/docker-compose.yml))

Langfuse es la herramienta de observabilidad: guarda cada ejecución como una **traza** que se puede inspeccionar. Se levanta con Docker en http://localhost:3001 y se inicializa solo (organización, proyecto, usuario y claves salen de `langfuse/.env`).

Dos detalles que conviene recordar:

- Usé la **v3** del servidor porque el SDK `langfuse` que instalamos es el antiguo y el servidor v4 lo rechaza.
- Este SDK **no lee `LANGFUSE_HOST`**: hay que pasar la URL como `baseUrl` al construir el cliente (está hecho en `traza.ts`). Sin eso apunta a cloud.langfuse.com y da error 401.

### 4.4 Secretos

Los `.env` reales no se suben al repositorio. Las plantillas `.env.example` y `langfuse/.env.example` explican cómo crearlos. Las claves `LANGFUSE_PUBLIC_KEY` y `LANGFUSE_SECRET_KEY` deben ser **iguales** en ambos, porque Langfuse crea el proyecto con las que figuran en `langfuse/.env`.

---

## 5. Paso 3: indexar ([src/indexar.ts](../src/indexar.ts))

`npm run indexar`:

1. Ejecuta `esquema.sql`.
2. Convierte los 26 textos (título + texto) en vectores con el modelo de embeddings, en **una sola llamada**.
3. Comprueba que cada vector tenga **1024 dimensiones** antes de insertar. Si no coincide con la columna, falla con un mensaje claro en vez de un error de Postgres.
4. Inserta con `INSERT ... ON CONFLICT (id) DO UPDATE` (un *upsert*): ejecutarlo dos veces no duplica filas.

Detalle importante en [src/openai.ts](../src/openai.ts): al pedir embeddings hay que pasar `encoding_format: "float"`. Con el formato por defecto, el servicio del curso devuelve vectores que no sirven.

---

## 6. Paso 4: el contrato y los buscadores

### 6.1 El contrato ([src/tipos.ts](../src/tipos.ts))

```ts
export interface Hit { id: number; titulo: string; texto: string; score: number }
```

Todos los buscadores devuelven una lista de `Hit` **ordenada de mejor a peor**. Así el resto del código no sabe qué buscador se usó y los modos se pueden intercambiar. El `score` solo tiene sentido dentro de un mismo buscador: el coseno y el `ts_rank` no están en la misma escala.

### 6.2 Búsqueda densa (`denseSearch`)

1. Convierte la pregunta en un vector.
2. Ordena los chunks por distancia coseno con el operador `<=>` (0 = idénticos). La similitud es `1 - distancia`.

```sql
SELECT id, titulo, texto, 1 - (embedding <=> $1::vector) AS score
FROM chunks ORDER BY embedding <=> $1::vector LIMIT $2
```

- **Fuerte:** entiende el significado y los sinónimos ("me llegó roto" ≈ "daños en el transporte").
- **Débil:** puede confundir códigos casi iguales, porque para el modelo BK-220 y BK-225 son muy parecidos.

### 6.3 Búsqueda por palabras clave (`keywordSearch`)

Usa el índice GIN sobre `tsv`:

```sql
WHERE tsv @@ to_tsquery('spanish', replace(plainto_tsquery('spanish', $1)::text, '&', '|'))
ORDER BY ts_rank(tsv, consulta) DESC
```

- `plainto_tsquery` convierte la pregunta en palabras unidas con **AND** (`devolver & pedido & urgente`). Una pregunta larga casi nunca cumple todas, así que cambio `&` por `|` (OR): basta con que coincida alguna.
- `ts_rank` puntúa según las palabras que coinciden. No es BM25 exacto, pero es la misma idea: cuenta palabras, no entiende significado.
- **Fuerte:** los códigos exactos ("BK-225"). **Débil:** los sinónimos y las preguntas coloquiales; además, con OR entra mucho ruido.

### 6.4 Fusión RRF ([src/rrf.ts](../src/rrf.ts))

**Reciprocal Rank Fusion** combina varias listas en una sola, sin duplicados:

```
score(documento) = Σ  1 / (60 + posición)     (posición empieza en 1)
```

Cada lista aporta al documento según la posición que ocupa; los que aparecen en varias listas y arriba suben. Se fusiona por **posición y no por score** precisamente porque los scores de cada buscador no son comparables.

Ejemplo con dos listas `[1, 2, 3]` y `[3, 2, 4]`: el 3 suma `1/63 + 1/61` y el 2 suma `1/62 + 1/62`. Gana el 3 (por la convexidad de la función, estar muy arriba en una lista pesa más). Orden final: 3, 2, 1, 4.

### 6.5 Búsqueda híbrida (`hybridSearch`)

Lanza la densa y la de palabras clave en paralelo y las fusiona con RRF. La idea es que cada una cubra el punto débil de la otra.

---

## 7. Paso 5: las llamadas al modelo ([src/llm.ts](../src/llm.ts))

Todas pasan por `completar()` de `openai.ts`, que usa temperatura 0 para respuestas deterministas.

- **`judgeRewrite(pregunta, hits)`:** el **juez**. Recibe la pregunta y los 5 mejores resultados de la búsqueda densa y devuelve `{ rewrite: boolean, reason: string }`. Usa **salida estructurada**: se envía un esquema JSON estricto (`response_format: json_schema`, `strict: true`) y el modelo está obligado a cumplirlo; después se valida el resultado. Dice `true` si la pregunta es vaga o coloquial, o si los resultados no la responden.
- **`rewriteQuery(pregunta)`:** reescribe la pregunta con vocabulario formal ("desistimiento", "reembolso", "defecto de origen") y conserva los códigos tal cual. Solo se llama cuando el juez dijo `true`.
- **`expandQuery(pregunta, n)`:** genera `n` variantes (3) desde ángulos distintos, también como JSON con esquema.
- **`generarRespuesta(pregunta, hits)`:** responde usando **solo** el contexto. Si no está la información, debe decirlo; y debe citar los fragmentos entre corchetes.

---

## 8. Paso 6: el pipeline ([src/rag.ts](../src/rag.ts))

`answerQuestion(pregunta, modo)`:

1. Abre una traza en Langfuse con un `session_id`.
2. Comprueba que hay documentos indexados (fase `documentos-indexados`); si no, avisa de ejecutar `npm run indexar`.
3. **Recupera 10 candidatos** según el modo:

| Modo | Pasos |
|---|---|
| `dense` | `denseSearch(pregunta)`. |
| `rewrite` | `denseSearch` → juez. Si `rewrite: false`, se queda con esos resultados. Si es `true`: `rewriteQuery` → `denseSearch(reescrita)`. |
| `multiquery` | `expandQuery` (3 variantes) → 4 búsquedas densas (original + variantes) → `rrf`. |
| `hybrid` | `hybridSearch(pregunta)`. |

4. Se queda con el **top-3** y llama a `generarRespuesta`.
5. Devuelve la respuesta, el top-3, los **tokens totales** (embeddings + modelo), la **latencia** y el detalle (qué decidió el juez, la pregunta reescrita o las variantes).

Constantes: 10 candidatos por búsqueda, 3 chunks de contexto, 3 variantes.

---

## 9. Paso 7: las trazas ([src/traza.ts](../src/traza.ts))

Cada paso se ejecuta dentro de `fase(nombre, input, fn)`, que lo registra en Langfuse:

- Un **span** para pasos normales (búsquedas, fusión, juez...), con input, output y duración.
- Una **generation** para llamadas a un modelo, con el modelo y los tokens (entrada, salida y total).
- Las fases se **anidan**: una búsqueda densa contiene su fase de embedding.

Una traza de `rewrite` tiene este aspecto:

```
rag-rewrite
├── documentos-indexados
├── busqueda-densa
│   └── embedding
├── juez
│   └── juez-reescritura        (generation, con tokens)
├── reescritura
│   └── reescritura             (generation)
├── busqueda-densa              (con la pregunta reescrita)
│   └── embedding
└── generacion                  (generation)
```

Otros detalles:

- El **contador de tokens** se comparte entre todas las fases: de ahí sale el total que usa la evaluación.
- En las trazas se guardan solo id, título y score de los resultados, no los textos completos, para no llenarlas de ruido.
- Sin claves de Langfuse el código funciona igual, pero sin enviar trazas.
- Las trazas se envían en segundo plano: antes de salir hay que vaciar la cola (`volcarTrazas()`), por eso los scripts lo llaman al terminar.
- El `session_id` agrupa trazas: cada `preguntar` tiene el suyo y toda una evaluación comparte uno.

---

## 10. Paso 8: usarlo

### 10.1 Una pregunta suelta ([src/preguntar.ts](../src/preguntar.ts))

```bash
npm run preguntar -- "precio y stock de la BK-225" hybrid
```

Imprime la respuesta, el top-3, los tokens, la latencia y el `session_id`. Sin modo usa `hybrid`.

### 10.2 La evaluación ([src/evaluar.ts](../src/evaluar.ts))

```bash
npm run evaluar
```

Pasa las 10 preguntas por los 4 modos (40 ejecuciones, en serie para medir bien la latencia). Para cada una marca **acierto** si **algún** documento esperado está en el top-3. Si una ejecución falla, la registra como fallo y continúa. Escribe [resultados.md](../resultados.md) con:

- Un **resumen por modo**: aciertos, % de acierto, tokens medios y latencia media.
- El **detalle** de las 40 filas: pregunta, tipo, esperados, modo, top-3, acierto, tokens y latencia.

---

## 11. Resultados y qué significan

| Modo | Aciertos | Tokens medios | Latencia media |
|---|---|---|---|
| dense | 10/10 | 744 | 1,4 s |
| rewrite | 10/10 | 1.701 | 3,0 s |
| multiquery | 10/10 | 1.271 | 3,0 s |
| hybrid | 8/10 | 738 | 1,4 s |

Lecturas:

1. **Con 26 documentos, `dense` ya acierta todo** con el criterio del laboratorio. Es el más barato y rápido.
2. **`rewrite` y `multiquery` cuestan el doble** (tokens y latencia) porque añaden llamadas al modelo: el juez y la reescritura, o la expansión y 3 búsquedas más.
3. **`hybrid` empeora** en dos preguntas. La consulta OR de palabras clave añade ruido con preguntas coloquiales o largas, y RRF lo sube al top-3.
4. El criterio "algún documento esperado" **es generoso** con las preguntas repartidas. Con un criterio estricto (todos los esperados en el top-3), `dense` falla en las preguntas 7 y 8.

---

## 12. El diagnóstico de los fallos

Para cada fallo se mira en qué **pilar** falla:

1. ¿El **dato existe** en el índice?
2. ¿La **pregunta está bien formulada**?
3. ¿El **chunk recuperado sirve**?
4. ¿La **respuesta es adecuada**?

| Pregunta | Qué pasa | Qué la arregla |
|---|---|---|
| **7** (EB-500 con el cuadro roto) | Falla el pilar 3: el documento 16 (defecto de origen) queda en el puesto 4 y se cuela el 13 (garantía). La respuesta (pilar 4) dice "reembolso completo" sin explicar que antes se elige entre reparar o sustituir. | `multiquery`: una variante con vocabulario de política acerca el documento 16. `rewrite` no (el juez la da por buena) y `hybrid` empeora. |
| **8** (devolver una bici pagada a plazos) | Falla el pilar 3: falta el documento 11 (desistimiento), en el puesto 7. La pregunta no nombra el desistimiento (pilar 2, parcial). La respuesta omite el plazo de devolución. | `rewrite`: el juez detecta que es coloquial y la reescritura con vocabulario formal recupera el 11. `multiquery` y `hybrid` no. |

En ambas, el dato **sí existe** en el índice (pilar 1 no falla): el problema es de recuperación, no de contenido.

Conclusión: ninguna estrategia gana siempre. Compensan los modos caros solo cuando la respuesta está repartida en varios documentos o la pregunta usa un vocabulario distinto al de los documentos.

---

## 13. Los tests (`npm test`)

| Archivo | Qué comprueba |
|---|---|
| `tests/rrf.test.ts` | Fórmula `1/(60+posición)`, sin duplicados, orden descendente, constante `k`, lista vacía. |
| `tests/keyword.test.ts` | Búsqueda por palabras contra una base aparte `rag_test`: raíz de palabra, OR, códigos casi idénticos y lista vacía. Se salta si no hay Postgres. |
| `tests/rag.test.ts` | Con *mocks*, que cada modo orquesta bien las búsquedas: el juez en `false` no reescribe, en `true` busca con la reescrita, `multiquery` hace 4 búsquedas, `hybrid` delega. |
| `tests/corpus.test.ts` | Entre 20 y 30 documentos, ids únicos, fechas válidas, códigos clave presentes y `preguntas.json` coherente. |

Ningún test llama al modelo ni escribe en Langfuse: la base de pruebas es otra y el módulo de trazas se sustituye en los tests del pipeline.

---

## 14. Decisiones de diseño y trampas conocidas

- **Un contrato único (`Hit`)** para que los modos sean intercambiables.
- **RRF por posición**, no por score, porque las escalas no son comparables.
- **El juez usa salida estructurada** para que `rewrite` sea un booleano fiable y no texto que haya que interpretar.
- **El `tsv` es una columna generada**: no hay que mantenerla a mano.
- **OR en vez de AND** en las palabras clave, o las preguntas largas no encuentran nada.
- **`encoding_format: "float"`** obligatorio en los embeddings del servicio del curso.
- **SDK de Langfuse antiguo:** `baseUrl` explícito y servidor v3.
- **Puerto 5434** para no pisar la base del módulo 5.
- **Coste:** cada `npm run evaluar` son unas 40 respuestas más el juez y las variantes. Conviene indexar una vez y probar con pocas preguntas antes de lanzar las 10.

---

## 15. Cómo repetirlo desde cero

```bash
cp .env.example .env && cp langfuse/.env.example langfuse/.env   # y rellenar los valores
npm install
docker compose up -d --wait                  # Postgres + pgvector
(cd langfuse && docker compose up -d)        # Langfuse
npm run indexar
npm run preguntar -- "me llegó la caja abollada" rewrite
npm run evaluar
npm test

# al terminar
docker compose down
(cd langfuse && docker compose down)
```

---

## 16. Glosario

- **Chunk:** fragmento de texto que se indexa y se recupera. Aquí, un documento entero.
- **Embedding:** vector numérico que representa el significado de un texto.
- **Distancia coseno:** mide el ángulo entre dos vectores; cuanto menor, más parecidos.
- **HNSW:** índice para encontrar vecinos cercanos de forma aproximada y rápida.
- **tsvector / tsquery:** tipos de Postgres para búsqueda de texto completo.
- **GIN:** índice que acelera la búsqueda por palabras.
- **RRF:** fusión de varias listas ordenadas por posición.
- **Top-k:** los k mejores resultados de una búsqueda.
- **Salida estructurada:** forzar al modelo a devolver JSON que cumple un esquema.
- **Traza / span / generation:** una ejecución completa / uno de sus pasos / un paso que es una llamada a un modelo.
- **Sesión (`session_id`):** agrupa varias trazas en Langfuse.
