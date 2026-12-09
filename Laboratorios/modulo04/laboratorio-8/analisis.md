# Análisis — Laboratorio 8

Datos de referencia: 1000 titulares de noticias, modelo `embed` (1024 dimensiones), Qdrant local con distancia coseno, 24 consultas, k = 5.
Tablas completas en `evidencias/tabla_comparativa.md`; salidas reales de búsqueda en `evidencias/0*_mmr_*.png`.

## 1. ¿Qué diferencias existen entre KNN y ANN?

**KNN exacto** (`exact: true`) compara la consulta con **todos** los vectores de la colección y devuelve los k más cercanos. Su resultado es el correcto por definición (recall 1.0), pero el coste crece de forma lineal, O(n), con el número de vectores.

**ANN** (en Qdrant, HNSW) navega un grafo de vecinos y solo evalúa una fracción de los vectores. Su coste crece de forma aproximadamente logarítmica, O(log n), a cambio de que **puede fallar**: puede no devolver alguno de los k vecinos verdaderos. Ese fallo se mide con Recall@k.

Lo que vimos en el laboratorio:

| | KNN exacto | HNSW (m=16, ef_construct=100, hnsw_ef=64) |
|---|---|---|
| Resultados | Los 5 más cercanos reales | Mismos 5 en las 24 consultas (recall 1.000) |
| Latencia media | 2.76 ms | 2.27 ms (diferencia dentro del ruido, ver abajo) |
| Cómo escala | Linealmente con n | Logarítmicamente con n |
| Requiere índice | No | Sí (hay que construirlo) |

- **Con 1000 vectores no se nota la ventaja de velocidad.** Las latencias son de 2-3 ms en todos los casos y casi todo es tiempo de red al Qdrant local. Las diferencias entre filas son ruido. La ventaja de HNSW aparece con cientos de miles o millones de vectores, donde la fuerza bruta deja de ser viable; con nuestros datos solo podemos medir el efecto en la precisión.
- **El índice no se crea solo.** Con los umbrales por defecto (`indexing_threshold = 10000` KB) Qdrant no construyó el índice: nuestros ~4000 KB no lo alcanzan, y `indexed_vectors_count` era 0. Esa fila de la tabla da recall 1.000 y 1.73 ms, pero **no es HNSW**: es fuerza bruta, y `hnsw_ef` no tiene efecto. Hubo que bajar `indexing_threshold` a 100 KB (y `full_scan_threshold` a 10 KB) para que el grafo se construya y se use.
- **`exact: true` convive con el índice.** En una colección con el índice construido, cada consulta decide: `exact: true` fuerza la fuerza bruta e ignora el grafo. Eso permite usar el KNN como verdad de referencia para calcular el recall de HNSW.

**Cuándo elegir cada uno:** KNN para colecciones pequeñas, cuando la precisión exacta es obligatoria o para evaluar un índice aproximado; ANN en cuanto el volumen o la concurrencia hacen inviable recorrer todo.

## 2. ¿Cómo afectan los parámetros de HNSW a velocidad, precisión y memoria?

| Parámetro | Cuándo actúa | Precisión | Velocidad | Memoria |
|---|---|---|---|---|
| `m` (conexiones por nodo) | Construcción | Más alto → grafo mejor conectado → más recall | Búsquedas algo más lentas al haber más vecinos que recorrer | **Más alto → más RAM** (enlaces por vector) |
| `ef_construct` (candidatos al construir) | Construcción | Más alto → vecinos mejor elegidos → más recall | Indexación más lenta; no afecta a cada búsqueda | Sin efecto relevante |
| `hnsw_ef` (candidatos al buscar) | Consulta | Más alto → más recall | Más alto → consulta más lenta | Sin efecto |

**Lo que muestran nuestros datos (Recall@5 / latencia en ms):**

| m / ef_construct | hnsw_ef=5 | hnsw_ef=16 | hnsw_ef=64 | hnsw_ef=256 |
|---|---|---|---|---|
| 4 / 8 | 0.708 / 2.29 | 0.867 / 2.58 | 0.975 / 2.70 | 1.000 / 2.18 |
| 8 / 32 | 0.917 / 2.36 | 0.983 / 1.92 | 1.000 / 2.14 | 1.000 / 2.18 |
| 16 / 100 | 0.908 / 2.39 | 0.975 / 2.30 | 1.000 / 2.27 | 1.000 / 2.50 |
| 32 / 200 | 0.942 / 1.71 | 1.000 / 2.26 | 1.000 / 2.74 | 1.000 / 2.86 |

- **Precisión:** `hnsw_ef` es lo que más la mueve. Con `hnsw_ef = 64` todas las configuraciones con `m ≥ 8` alcanzan 1.000. El grafo más pobre (m=4, ef_construct=8) cae a 0.708 con `hnsw_ef = 5` y necesita 256 para llegar a 1.000: un grafo pobre se puede compensar buscando más a fondo, a costa de tiempo en cada consulta.
- **`m` y `ef_construct` ayudan sobre todo con `hnsw_ef` bajo.** Con `hnsw_ef = 5`, el recall pasa de 0.708 (m=4) a 0.942 (m=32). Con `hnsw_ef` alto la diferencia desaparece.
- **Velocidad:** la tendencia esperada (más `hnsw_ef` y más `m` → más lento) se intuye en la fila m=32 (1.71 → 2.86 ms al subir `hnsw_ef` de 5 a 256), pero en el resto de filas las diferencias son del orden del ruido de medida. Con 1000 vectores no podemos afirmar con estos datos cuánto cuesta cada parámetro en latencia.
- **Memoria: no la medimos.** El experimento no registró el consumo de RAM, así que no hay cifras propias. Lo que se sabe de la teoría: cada vector guarda sus enlaces del grafo y su número crece con `m` (en la capa base, del orden de 2·m enlaces por vector). Una estimación de orden de magnitud: con m=16 son unos 32 enlaces × 4 bytes ≈ 128 bytes por vector, frente a los 4096 bytes del propio vector de 1024 floats; con m=32 el grafo ocuparía el doble. A esta escala es irrelevante; con millones de vectores y `m` alto, el grafo se vuelve una parte apreciable de la RAM. `ef_construct` y `hnsw_ef` no cambian el tamaño del índice.

**Conclusión práctica:** empezar con los valores por defecto de Qdrant (m=16, ef_construct=100), medir el recall contra el KNN exacto y ajustar primero `hnsw_ef`, que es gratis (no requiere reindexar). Subir `m` o `ef_construct` solo si con un `hnsw_ef` aceptable el recall no llega, porque obliga a reconstruir el índice y, en el caso de `m`, consume más memoria.

## 3. ¿Por qué los resultados más similares no siempre son los más útiles?

La similitud mide cuánto se parece cada documento **a la consulta**, no cuánto aporta cada documento **al conjunto**. Los k más cercanos suelen ser casi duplicados entre sí: dicen lo mismo con palabras parecidas. Con k = 5, hay cinco resultados pero poca información nueva.

Nuestros datos lo reflejan: los 5 resultados del KNN tienen una similitud media entre sí de **0.206**, y el MMR con `diversity = 1` la baja a **0.063**. Ejemplo con la consulta «energías renovables»: los cinco primeros son todos titulares sobre energía y sector eléctrico (Next Generation EU y autoconsumo, Repsol y bioetanol, Endesa, una granja solar...), sin ningún ángulo distinto.

Además:

- **El score absoluto es poco informativo.** El score del mejor resultado ronda 0.27 para «energías renovables» y 0.45 para «inflación». Con el modelo `embed` los cosenos son bajos incluso para resultados claramente relevantes, así que no sirve un umbral fijo universal.
- **Los empates y casi empates son arbitrarios.** En «energías renovables» los dos primeros empatan en 0.271 y su orden cambió entre ejecuciones. Que uno esté primero no significa que sea mejor.
- **Lo más cercano puede no responder a la pregunta.** El embedding captura el tema, no la intención. Un titular sobre inflación puede ser el más cercano a «¿cómo afecta la inflación a las tiendas de barrio?» sin contener esa respuesta.

Para un usuario o un LLM, cinco variaciones del mismo hecho gastan contexto sin mejorar la respuesta; una selección más variada cubre más aspectos de la pregunta.

## 4. ¿En qué situaciones utilizaría MMR en un sistema RAG?

MMR (Maximal Marginal Relevance) elige los resultados de uno en uno, equilibrando **relevancia** a la consulta y **novedad** respecto a lo ya elegido. En Qdrant se configura con `diversity` (0 = solo relevancia, 1 = solo diversidad) y `candidates_limit` (aquí 50 candidatos para quedarse con 5).

**Lo que costó en nuestros datos:**

| `diversity` | Relevancia media | Similitud entre resultados |
|---|---|---|
| sin MMR / 0 | 0.306 | 0.206 |
| 0.5 | 0.260 | 0.096 |
| 1 | 0.208 | 0.063 |

Con `diversity = 0` MMR devuelve exactamente lo mismo que el KNN. Con 0.5 la similitud entre resultados baja a menos de la mitad perdiendo unos 0.05 de relevancia. Con 1 se gana poca diversidad adicional y se pierde mucha relevancia: en «energías renovables» entran titulares sin relación (vitaminas de la papa, pensiones de invalidez, gasolina con plomo). **Un valor intermedio (alrededor de 0.5) es un buen punto de partida; 1 casi nunca es buena idea.**

**Lo usaría en RAG cuando:**

- **La pregunta es amplia o exploratoria** («qué se sabe de…», «resume las novedades de…»), donde conviene cubrir varios ángulos y no repetir el mismo.
- **El corpus tiene mucha redundancia:** noticias sobre el mismo suceso, múltiples versiones de una política, FAQs con preguntas parecidas, chunks solapados del mismo documento.
- **El contexto del LLM es limitado o caro:** con pocos chunks, cada uno debe aportar algo distinto.
- **Se quiere una respuesta que compare o sintetice varias fuentes,** y no que cite cinco veces la misma.

**No lo usaría (o con `diversity` baja) cuando:**

- **La pregunta es muy concreta** y tiene una respuesta puntual («¿cuántos días tengo para devolver una compra?»): interesa lo más cercano, y la diversidad añadiría ruido.
- **Hay que citar la fuente exacta** o trabajar con textos legales o contractuales, donde un fragmento menos relevante puede confundir.
- **El corpus es pequeño o ya muy variado,** donde los k más cercanos ya son distintos entre sí.

**Costes a tener en cuenta:** MMR necesita traer más candidatos (50 para devolver 5), así que su coste de búsqueda es algo mayor; en nuestras medidas la latencia fue similar (2.07-2.94 ms frente a 2.76 ms), pero con colecciones grandes conviene vigilarlo. Y no sustituye a los filtros por metadatos: si se sabe qué categoría o versión se busca, filtrar primero suele ser más eficaz que diversificar después.
