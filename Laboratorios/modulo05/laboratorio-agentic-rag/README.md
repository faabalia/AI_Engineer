# Laboratorio: Agentic RAG frente a Naive RAG

Dos sistemas RAG sobre el mismo corpus inventado (la tienda de cafeteras **Cafetera Norte**), para compararlos con números:

- **Naive RAG** (`answerQuestion`): una búsqueda con k=3, una llamada al modelo, una respuesta.
- **Agentic RAG** (`runAgent`): el modelo decide cuándo buscar con la herramienta `buscar_documentacion`. Bucle escrito a mano, máximo 5 iteraciones.

Cada consulta deja una traza en `trazas.json` (fecha de ejecución, pregunta, sistema, búsquedas con sus ids, llamadas al modelo, tokens, latencia y respuesta).

## Requisitos

- Node.js 20 o superior
- Una API key y un endpoint compatible con OpenAI (el proxy del curso), **o bien** [Ollama](https://ollama.com) con modelos locales (ver [Ejecución con modelos locales](#ejecución-con-modelos-locales-ollama))

## Instalación

```bash
npm install
cp .env.example .env
```

Rellena `.env` con tus valores:

| Variable | Qué es |
|---|---|
| `OPENAI_API_KEY` | Clave del curso |
| `OPENAI_BASE_URL` | URL base del proxy |
| `MODELO` | Modelo de chat (el que responde y hace de agente; debe soportar tool calls) |
| `MODELO_EMBEDDING` | Modelo de embeddings |

`.env` está en `.gitignore`: no se sube al repositorio.

Variable opcional: `INDICE` (ruta del índice de embeddings; por defecto `indice.json`).

## Ejecución con modelos locales (Ollama)

Ollama expone una API compatible con OpenAI en `http://localhost:11434/v1`, así que no hace falta cambiar código: solo la configuración.

1. Descarga los modelos y comprueba que Ollama está en marcha:

   ```bash
   ollama pull qwen3-embedding:4b   # embeddings (2560 dimensiones)
   ollama pull qwen2.5:32b          # chat; debe soportar tool calling
   ollama list
   ```

2. Crea `.env.ollama` (ya viene incluido en el repositorio; no contiene secretos):

   ```
   OPENAI_API_KEY=ollama
   OPENAI_BASE_URL=http://localhost:11434/v1
   MODELO=qwen2.5:32b
   MODELO_EMBEDDING=qwen3-embedding:4b
   INDICE=indice-ollama.json
   ```

   `OPENAI_API_KEY` es obligatoria para el cliente, pero Ollama ignora su valor. `INDICE` evita pisar el `indice.json` del proxy: los vectores de cada modelo tienen dimensiones distintas y no se pueden mezclar.

3. Ejecuta cualquier script indicando el fichero de entorno con `DOTENV_CONFIG_PATH`:

   ```bash
   DOTENV_CONFIG_PATH=.env.ollama npm run indexar
   DOTENV_CONFIG_PATH=.env.ollama npm run preguntar -- "¿Cuánto cuesta el envío a Baleares?"
   DOTENV_CONFIG_PATH=.env.ollama npm run evaluar -- --salida trazas-ollama.json
   ```

   Sin el prefijo se usa `.env` (el proxy), como siempre.

Ten en cuenta:

- **Tool calling:** el agente lo necesita. `qwen2.5:32b` y `llama3.1` lo soportan; `qwen2.5-coder` o modelos personalizados pueden fallar.
- **Velocidad:** `qwen2.5:32b` tarda unos 6–14 s por llamada; para evaluar con más rapidez usa `MODELO=llama3.1:8b`.
- **Trazas:** `preguntar` y `evaluar` añaden entradas al fichero de salida (`trazas.json` por defecto). Usa otra ruta para no mezclar resultados locales con los del proxy.

## Ejecución

### 1. Calcular los embeddings (una sola vez)

```bash
npm run indexar
```

Crea `indice.json` con el vector de cada documento. Si ya existe y sigue al día, no vuelve a llamar al servicio. Se reconstruye automáticamente si cambias el corpus o `MODELO_EMBEDDING`.

### 2. Hacer una pregunta a los dos sistemas

```bash
npm run preguntar -- "¿Cuánta garantía tiene la bomba de la Norte Dúo y dónde fabrica su proveedor?"
```

Ejecuta el naive y el agentic con la misma pregunta, imprime las dos respuestas con su resumen y **añade las dos trazas a `trazas.json`**. Para probar preguntas sueltas sin tocar `trazas.json` (que es el archivo de la entrega), guarda en otro archivo:

```bash
npm run preguntar -- "¿Cuánto pesa la Norte Dúo?" --salida pruebas.json
```

El agente tiene dos versiones de system prompt: `v1` (por defecto, con la que se generaron las trazas entregadas) y `v2` (con una regla estricta que le prohíbe responder preguntas ajenas a la tienda). Se elige con `--prompt v2`, tanto en `preguntar` como en `evaluar`. Guarda siempre las pruebas con `v2` en otro archivo (`--salida`) para no mezclarlas con las de `v1`.

Salida de ejemplo:

```
=== NAIVE ===
La bomba de la Norte Dúo es de Hidrovelo y tiene una garantía de **36 meses**.
Hidrovelo fabrica en **Zaragoza**.
[1 llamadas, 585 tokens in / 47 out, 2189 ms]
  búsqueda "¿Cuánta garantía tiene ...?" -> garantia-componentes, proveedores, catalogo

=== AGENTIC ===
**Garantía de la bomba:** 36 meses. **Fabricante:** Hidrovelo, que fabrica en **Zaragoza**.
[2 llamadas, 2953 tokens in / 216 out, 3520 ms]
  búsqueda "garantía bomba Norte Dúo" -> garantia-componentes, catalogo
  búsqueda "proveedor bomba Norte Dúo fabricante" -> catalogo, proveedores
```

(Respuestas abreviadas; los números son de una ejecución real y varían entre ejecuciones.)

Preguntas para probar:

| Tipo | Pregunta |
|---|---|
| Cadena de tres documentos | ¿Cuánta garantía tiene la bomba de la Norte Dúo y dónde fabrica su proveedor? |
| Vocabulario coloquial | ¿Me devolvéis el dinero si no me gusta la cafetera? |
| Multi-salto | ¿Qué modelos llevan una pieza de un proveedor de Valencia? |
| Simple | ¿Cuánto cuesta el envío a Baleares? |
| Sin búsqueda | Hola, buenos días |
| Sin respuesta en el corpus | ¿Cuál es el teléfono del showroom de Bilbao? |

### 3. Lanzar el conjunto completo de evaluación

```bash
npm run evaluar
```

Lanza las 12 preguntas de `src/preguntas.ts` con los dos sistemas y 3 repeticiones (72 ejecuciones), con 4 s de pausa entre llamadas para esquivar los 429 del proxy (unos 10 minutos). Cada ejecución se añade a `trazas.json`; si una falla, se anota y el lote sigue, y al final se listan los errores.

| Opción | Por defecto | Para qué |
|---|---|---|
| `--repeticiones N` | 3 | Repeticiones por pregunta y sistema |
| `--pausa MS` | 4000 | Pausa entre ejecuciones |
| `--preguntas p05,p07` | todas | Solo algunas preguntas |
| `--salida ruta.json` | `trazas.json` | Dónde guardar las trazas |

Ejemplo de prueba rápida, sin tocar `trazas.json`:

```bash
npm run evaluar -- --preguntas p05,p07 --repeticiones 1 --pausa 2000 --salida prueba.json
```

### 4. Analizar las trazas

```bash
npm run analizar                      # lee trazas.json y escribe informe.md
npm run analizar -- otra.json out.md  # otra entrada y otra salida
```

Cruza cada traza con su pregunta de `src/preguntas.ts`, aplica el criterio de acierto y genera `informe.md` con: resumen por sistema (acierto, cobertura del retrieval, medianas de llamadas, tokens y latencia, tokens por acierto), tabla por pregunta, búsquedas innecesarias y la lista de respuestas que no cumplen el criterio. Las conclusiones de nuestra ejecución están en [`analisis.md`](analisis.md).

## Tests y comprobación de tipos

```bash
npm test               # tests, sin llamadas reales (usan modelos falsos)
npm run test:coverage  # con cobertura
npm run typecheck      # tsc --noEmit
```

## Estructura

```
src/
  corpus.ts       10 documentos inventados (id, titulo, fuente, fecha, texto)
  indice.ts       construir/cargar indice.json (embeddings calculados una vez)
  buscador.ts     search(consulta, k) en memoria, similitud coseno
  naive.ts        answerQuestion: búsqueda k=3 + una llamada al modelo
  agente.ts       runAgent: bucle con tool buscar_documentacion, máx. 5 iteraciones
  traza.ts        tipo Traza y registrarTraza -> trazas.json
  chat.ts         contrato de una llamada al modelo (permite probar con modelos falsos)
  openai.ts       adaptadores al SDK de OpenAI (chat y embeddings)
  entorno.ts      lectura y validación de variables de entorno
  similitud.ts    similitud coseno entre vectores
  preguntas.ts    12 preguntas de evaluación con su criterio de acierto
  lote.ts         ejecuta pregunta x sistema x repeticiones y registra las trazas
  opciones.ts     lectura y validación de las opciones de `npm run evaluar`
  analisis.ts     evalúa las respuestas, calcula métricas y da formato al informe
  scripts/        indexar, preguntar, evaluar y analizar (los comandos de arriba)
indice.json       generado por `npm run indexar`
trazas.json       generado por `npm run preguntar` y `npm run evaluar`
informe.md        generado por `npm run analizar`
analisis.md       conclusiones del laboratorio, escritas a mano
```

## Notas

- **Embeddings:** se piden con `encoding_format: "float"`; con el formato por defecto el servicio del curso devuelve vectores inservibles.
- **Límite del agente:** si agota las 5 iteraciones, no inventa una respuesta: devuelve un aviso y la traza lleva `agotado: true`.
- **Tokens en la traza:** suman todas las llamadas al modelo de chat; los embeddings de las consultas no se cuentan.
- **Errores 429 del proxy:** son intermitentes; si aparecen, espera unos segundos y repite.
