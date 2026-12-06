# Laboratorio 7 – Buscador semántico (LangChain + Qdrant)

Buscador semántico en TypeScript sobre 30 textos cortos de 6 temáticas. Dada una consulta devuelve los 3 textos más parecidos **por significado** (no por palabras), con su puntuación, y permite limitar la búsqueda a una categoría.

```
datos/*.txt ──► embeddings ──► Qdrant (Cosine) ──► búsqueda top 3 (+ filtro por categoría)
                (modelo embed)   vector + texto + categoría
```

## Requisitos

- Node.js 20 o superior.
- Docker con Qdrant en marcha en `http://localhost:6333` (dashboard: `http://localhost:6333/dashboard`).
- Una clave del proxy de la academia que dé acceso al modelo `embed`.

## Instalación

```bash
npm install
cp .env.example .env
```

Edita `.env` y rellena tus valores:

| Variable | Obligatoria | Por defecto | Descripción |
|---|---|---|---|
| `OPENAI_API_KEY` | Sí | – | Clave del proxy de la academia |
| `OPENAI_BASE_URL` | No | `https://ai.commitacademy.io/v1` | URL del proxy |
| `MODELO` | No | `embed` | Modelo de embeddings (también se acepta `EMBEDDING_MODEL`) |
| `QDRANT_URL` | No | `http://localhost:6333` | Dirección de Qdrant |
| `COLLECTION` | No | `textos-lab7` | Nombre de la colección |

El `.env` no se sube a git (está en `.gitignore`).

## Ejecución

Sigue este orden la primera vez.

### 1. Ingestar los textos

```bash
npm run ingestar
```

Lee `datos/`, genera un vector por texto, **borra y recrea** la colección con similitud coseno y guarda vector, texto original y metadatos (`categoria`, `titulo`, `archivo`). Se puede repetir sin duplicar datos. Salida esperada:

```
Textos cargados: 30
Modelo: embed
Vectores generados: 30
Dimensiones: 1024
Guardados en Qdrant (http://localhost:6333), colección "textos-lab7", distancia Cosine.
```

Gasta tokens del proxy, así que solo hace falta repetirlo si cambian los textos o el modelo.

### 2. Buscar

```bash
npm run buscar -- "contenedores virtuales"
npm run buscar -- "alimentación" --categoria cocina
```

Las comillas son opcionales. Devuelve los 3 más similares, con la posición, la puntuación, el título y la categoría:

```
Consulta: "contenedores virtuales"
  1. 0.3938  Qué es Docker (tecnologia)
  2. 0.2779  Computación en la nube (tecnologia)
  3. 0.1731  Control de versiones con Git (tecnologia)
```

Categorías: `tecnologia`, `salud`, `cocina`, `viajes`, `finanzas`, `deporte`. Una categoría que no existe da un error que lista las disponibles.

### 3. Experimentar

```bash
npm run experimentar
```

Lanza 11 consultas: sinónimos, consultas sin relación con los textos y la misma consulta con distintos filtros. Muestra los resultados y guarda una copia en `evidencias/evidencia-aaaammdd-hhmmss.txt`.

### Tests y tipos

```bash
npm test
npm run typecheck
```

Los tests no necesitan red ni Qdrant.

## Cómo leer los resultados

- **Score** = similitud coseno que calcula Qdrant: más alto, más parecido. Con el modelo `embed` los valores son bajos en términos absolutos: un acierto claro ronda 0.33–0.51 y una consulta sin relación no pasa de 0.17. Fíjate en la diferencia entre resultados más que en el valor suelto.
- **No existe un resultado vacío.** La búsqueda siempre devuelve 3 textos, aunque ninguno tenga que ver con la consulta; lo que delata la falta de relación es el score bajo.
- **Con filtro de categoría** también salen 3 resultados aunque la categoría no tenga buenos candidatos; los últimos pueden ser casi irrelevantes.

## Estructura

```
datos/            30 textos (.txt) + indice.json (archivo, categoría, título)
src/config.ts     lee las variables de entorno
src/corpus.ts     carga los textos y sus metadatos
src/almacen.ts    embeddings y Qdrant a través de LangChain
src/buscador.ts   búsqueda top k con filtro por categoría
src/scripts/      ingestar, buscar y experimentar
evidencias/       salidas guardadas de los experimentos
```

Los tests están junto al código (`src/*.test.ts`).

## Notas de diseño

- **Un texto = un punto.** Miden 485–595 caracteres, así que no se trocean: partirlos devolvería varios trozos del mismo texto entre los 3 resultados.
- **Dimensiones.** Se leen del primer vector (el modelo `embed` da 1024) y la colección se crea con ese tamaño; no se fijan a mano.
- **Formato de los vectores.** Se piden como `float` (`encodingFormat: "float"`). Con el valor por defecto del SDK (`base64`) el proxy devolvía vectores corruptos y todos los scores salían a 0.
- **Sin umbral.** Solo se muestran los scores; los experimentos sugieren que un umbral cercano a 0.25 separaría los aciertos de las consultas sin relación, pero habría que calibrarlo con más casos.

## Problemas frecuentes

| Síntoma | Causa y solución |
|---|---|
| `401 key not allowed to access model` | El modelo configurado no está permitido para tu clave. Usa `embed` (`MODELO=embed`) |
| `Falta OPENAI_API_KEY` | No existe `.env` o la variable está vacía |
| `fetch failed` / `ECONNREFUSED` | Qdrant no está levantado en `QDRANT_URL` |
| Todos los scores son `0.0000` | Los vectores guardados son inválidos. Vuelve a lanzar `npm run ingestar` |
| `Not found: Collection ... doesn't exist` al buscar | Falta ingestar: lanza `npm run ingestar` |
| `Client version 1.18.0 is incompatible with server version 1.20.3` | Es solo un aviso: el cliente de Qdrant va dos versiones por detrás del servidor. Todo funciona igual |
