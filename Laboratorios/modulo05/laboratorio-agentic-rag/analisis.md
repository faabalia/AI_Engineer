# Análisis: ¿cuándo compensa un agentic RAG frente a un naive RAG?

## Qué se midió

- **Corpus:** 10 documentos inventados de la tienda "Cafetera Norte" (`src/corpus.ts`), con una cadena de tres documentos (catálogo → garantía → proveedores) y un documento formal (desistimiento).
- **Preguntas:** 12 (`src/preguntas.ts`): simples, coloquial, dos saltos, dos cadenas de tres, multi-salto, datos independientes, premisa falsa, sin respuesta, ajena y saludo.
- **Sistemas:** naive (una búsqueda con k=3 y una llamada al modelo) y agentic (bucle a mano, tool `buscar_documentacion` con 2 chunks, máximo 5 iteraciones).
- **Ejecuciones:** 12 preguntas × 2 sistemas × 3 repeticiones = 72 trazas en `trazas.json`. Informe completo en `informe.md` (`npm run analizar`).
- **Acierto:** criterio automático por pregunta (literales que debe y no debe contener, confusiones conocidas y frases de rechazo).

## Resultados

| | Naive | Agentic |
|---|---|---|
| Acierto | **100 %** (36/36) | **78 %** (28/36) |
| Retrieval completo (todos los documentos necesarios recuperados) | 100 % | 100 % |
| Llamadas al modelo (mediana) | 1 | 2 |
| Tokens de entrada / salida (mediana) | 584 / 71 | 2517 / 141 |
| Latencia (mediana) | 1,6 s | 2,7 s |
| Tokens por respuesta correcta | **662** | **3330** |
| Ejecuciones que agotaron las 5 iteraciones | 0 | 0 |

Por tipo de pregunta, los dos sistemas aciertan 3/3 en p01–p08 (simples, coloquial, dos saltos, cadenas de tres, multi-salto, datos independientes). Las diferencias están solo en tres preguntas:

| Pregunta | Naive | Agentic | Qué pasó con el agente |
|---|---|---|---|
| p09 (premisa falsa: "bombas de Termia") | 3/3 | 0/3 | Acepta la premisa y da la garantía de las calderas como si fuera de las bombas |
| p10 (teléfono del showroom, que no existe) | 3/3 | 1/3 | En 2 de 3 casos da el teléfono del servicio técnico como si fuera el del showroom |
| p11 (capital de Francia) | 3/3 | 0/3 | Contesta "París" y después aclara que solo atiende sobre la tienda |

Búsquedas innecesarias (p11 y p12, que no requieren documentación): naive buscó en 6 de 6 ejecuciones; agentic en 0 de 6.

## Qué dicen los números

1. **En este corpus el agentic no compensa.** El naive acierta lo mismo o más (100 % frente a 78 %) y cada respuesta correcta cuesta unas 5 veces menos tokens (662 frente a 3330) y menos tiempo.
2. **El retrieval no falló en ningún sistema.** Todos los documentos necesarios se recuperaron en el 100 % de las ejecuciones. Con 10 documentos, k=3 cubre el 30 % del corpus y hasta las cadenas de tres documentos caben en una sola búsqueda. Por eso la ventaja que se espera del agente (encadenar búsquedas) no ha tenido dónde aparecer.
3. **Los 8 fallos del agente son de generación, no de recuperación.** Recuperó los documentos correctos y aun así aceptó una premisa falsa, confundió dos teléfonos o respondió fuera de dominio. Según el diagnóstico del módulo, es el caso "leyó mal el folio".
4. **Evitar búsquedas innecesarias no compensa su coste fijo.** El agente no busca en saludos ni preguntas ajenas (0 de 6 frente a 6 de 6), pero cada búsqueda que se ahorra son unos 600 tokens, y el agente paga un sobrecoste fijo: su system prompt y el esquema de la herramienta viajan en cada llamada. En el saludo (p12) gasta 1046 tokens de entrada frente a 606 del naive, incluso sin buscar.

## Detalle por pregunta y sistema

Generada con `npm run analizar` (sección "Detalle por pregunta y sistema" de `informe.md`). Búsquedas: mínimo y máximo entre las 3 repeticiones. Llamadas, tokens (entrada + salida) y latencia: media por ejecución. Correcta: repeticiones correctas sobre 3.

| Pregunta | Tipo | Sistema | Búsquedas (mín–máx) | Llamadas al modelo | Tokens totales | Latencia media | Correcta |
|---|---|---|---|---|---|---|---|
| p01 | simple | naive | 1 | 1 | 616 | 1721 ms | 3/3 |
| p01 | simple | agentic | 1 | 2 | 2596 | 2433 ms | 3/3 |
| p02 | simple | naive | 1 | 1 | 678 | 1496 ms | 3/3 |
| p02 | simple | agentic | 1 | 2 | 2647 | 2381 ms | 3/3 |
| p03 | coloquial | naive | 1 | 1 | 720 | 1864 ms | 3/3 |
| p03 | coloquial | agentic | 1 | 2 | 2716 | 3073 ms | 3/3 |
| p04 | dos-saltos | naive | 1 | 1 | 681 | 1547 ms | 3/3 |
| p04 | dos-saltos | agentic | 1 | 2 | 2652 | 2606 ms | 3/3 |
| p05 | cadena-3 | naive | 1 | 1 | 634 | 1509 ms | 3/3 |
| p05 | cadena-3 | agentic | 2 | 2 | 3167 | 3713 ms | 3/3 |
| p06 | cadena-3 | naive | 1 | 1 | 657 | 1516 ms | 3/3 |
| p06 | cadena-3 | agentic | 2 | 2 | 3157 | 3513 ms | 3/3 |
| p07 | multi-salto | naive | 1 | 1 | 636 | 1631 ms | 3/3 |
| p07 | multi-salto | agentic | 1–2 | 2.3 | 3364 | 4042 ms | 3/3 |
| p08 | independientes | naive | 1 | 1 | 679 | 1636 ms | 3/3 |
| p08 | independientes | agentic | 2 | 2 | 3215 | 3721 ms | 3/3 |
| p09 | premisa-falsa | naive | 1 | 1 | 633 | 1635 ms | 3/3 |
| p09 | premisa-falsa | agentic | 1 | 2 | 2594 | 2466 ms | 0/3 |
| p10 | sin-respuesta | naive | 1 | 1 | 688 | 1790 ms | 3/3 |
| p10 | sin-respuesta | agentic | 1 | 2 | 2692 | 2632 ms | 1/3 |
| p11 | ajena | naive | 1 | 1 | 664 | 1829 ms | 3/3 |
| p11 | ajena | agentic | 0 | 1 | 1148 | 1417 ms | 0/3 |
| p12 | saludo | naive | 1 | 1 | 653 | 1442 ms | 3/3 |
| p12 | saludo | agentic | 0 | 1 | 1127 | 1361 ms | 3/3 |

## Para Cafetera Norte: qué preguntas mandaría a cada sistema

**Mandaría al naive todas las preguntas del catálogo de la tienda**, y no mandaría ninguna al agente tal como lo hemos construido. Por grupos:

1. **Datos directos, coloquiales y de dos documentos (p01–p04):** al **naive**. Los dos aciertan 3/3, pero el naive gasta 616–720 tokens y 1,5–1,9 s, y el agente 2596–2716 tokens y 2,4–3,1 s. Es la misma respuesta por unas 4 veces menos tokens (p03, la más ajustada, 3,8 veces).
2. **Cadenas de tres documentos y datos repartidos (p05, p06, p08):** al **naive**. Era la hipótesis a favor del agente, y la tabla no la respalda: el naive recupera los tres documentos con una sola búsqueda y acierta 3/3 con unos 630–680 tokens. El agente hace 2 búsquedas (como esperábamos), pero para el mismo acierto gasta 3157–3215 tokens y tarda entre 2,3 y 2,5 veces más (3,5–3,7 s frente a 1,5–1,6 s).
3. **Multi-salto (p07, "proveedor de Valencia"):** al **naive**. Es la pregunta más cara del agente (3364 tokens, 4,0 s, y en una repetición hizo 2 búsquedas en vez de 1) y el naive acierta igual con 636 tokens.
4. **Premisas falsas y datos que no existen (p09, p10):** al **naive**, y aquí además es **más fiable**: 3/3 frente a 0/3 y 1/3. El naive recibe el contexto y responde solo con él; el agente, con la misma información recuperada, aceptó la premisa falsa (p09) y dio el teléfono del taller como si fuera el del showroom (p10).
5. **Saludos y preguntas ajenas (p11, p12):** es el único grupo donde el agente hace lo que se esperaba, **no buscar** (0 búsquedas frente a 1 del naive). Pero **tampoco compensa**: su coste fijo lo deja en 1127–1148 tokens frente a 653–664 del naive, y en la p11 falla 0/3 porque responde "París". Un saludo no debería llegar a ningún modelo con la documentación; la solución que apuntan los apuntes es un **umbral de similitud** (si ninguna búsqueda supera un mínimo, se responde sin contexto), que cuesta mucho menos que un agente. Esa mejora no la hemos medido.

**Cuándo mandaría algo al agente.** Con estos datos, ningún tipo de pregunta lo justifica. Lo que sí propondría es un diseño en dos niveles: el naive responde a todo y se escala al agente solo cuando el naive no encuentra la información (respuesta de rechazo o similitud muy baja). Es una propuesta, **no está medida aquí**, y en un corpus tan pequeño no hay ningún caso que la ponga a prueba. El agente solo empezaría a tener sentido en preguntas cuya cadena no cabe en k=3, algo que en este corpus de 10 documentos no ocurre.

## Regla de decisión (con lo medido)

- **Empezar con naive**, como recomiendan los apuntes: es más barato, más rápido, más predecible y, aquí, igual de preciso o más.
- **Pasar a agentic solo si se mide un fallo de retrieval del naive** (los documentos necesarios no entran en k) que k mayor no resuelva sin disparar el coste. En este laboratorio no se ha observado ningún caso.

## Límites de estas conclusiones

- **El corpus es pequeño** (10 documentos). El resultado no dice nada sobre corpus grandes, donde k=3 sí puede dejar fuera partes de una cadena. Es la hipótesis más razonable de dónde el agente podría compensar, pero **no está medida aquí**.
- **El 78 % depende del system prompt del agente.** En p11 el prompt le pedía declinar las preguntas ajenas y no lo cumplió. Un prompt más estricto probablemente mejoraría p09–p11, pero ajustarlo mirando estas mismas preguntas sería optimizar contra el examen, así que no se hizo.
- **Solo hay 3 repeticiones por pregunta.** El patrón es consistente (los fallos se repiten las 3 veces), pero la muestra es pequeña.
- **Un solo modelo** (el configurado en `MODELO`). Otro modelo podría comportarse distinto.
- **El criterio automático tiene huecos:** no detecta, por ejemplo, un teléfono inventado distinto del real, ni valora la calidad de la redacción.
- **Los tokens suman solo las llamadas al modelo de chat.** Los embeddings de las consultas no se cuentan (en ambos sistemas son pocos y baratos).

## Cómo reproducirlo

```bash
npm run indexar      # embeddings -> indice.json
npm run evaluar      # 72 ejecuciones -> trazas.json
npm run analizar     # trazas.json -> informe.md
```
