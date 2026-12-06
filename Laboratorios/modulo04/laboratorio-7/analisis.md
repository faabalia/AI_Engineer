# Análisis – Laboratorio 7: buscador semántico

Datos de referencia: 30 textos en 6 categorías, modelo `embed` (1024 dimensiones), colección Qdrant con similitud coseno. Los resultados citados salen de `evidencias/evidencia-20261203-175126.txt`.

## 1. ¿Qué diferencia hay entre una búsqueda semántica y una búsqueda por palabras clave?

Una **búsqueda por palabras clave** compara las letras de la consulta con las del texto: un documento aparece si contiene los términos buscados (a veces con ayuda de raíces o sinónimos definidos a mano). No entiende lo que significan: «coche» no encuentra «automóvil», y una palabra que aparece en un contexto distinto da falsos positivos.

Una **búsqueda semántica** convierte la consulta y cada texto en un vector (aquí de 1024 números) que representa su significado. Los textos que hablan de lo mismo quedan cerca en ese espacio, y Qdrant devuelve los de menor distancia (mayor similitud coseno), aunque usen otras palabras.

| | Palabras clave | Semántica |
|---|---|---|
| Qué compara | Cadenas de texto | Vectores de significado |
| Encuentra sinónimos y paráfrasis | No, salvo reglas manuales | Sí |
| Resultado cuando nada coincide | Vacío | Siempre devuelve k resultados, con score bajo |
| Coste | Muy bajo | Requiere un modelo de embeddings y una base vectorial |
| Explicabilidad | Alta: se ve la palabra que coincide | Baja: solo hay un número |

**Qué mostraron los experimentos.** En las cuatro consultas de prueba el texto correcto salió primero:

| Consulta | Primer resultado | Score |
|---|---|---|
| descansar bien por la noche | Beneficios del buen sueño | 0.5145 |
| caminata hasta Galicia | El Camino de Santiago | 0.4259 |
| contenedores virtuales ligeros para desplegar software | Qué es Docker | 0.3749 |
| dinero guardado para imprevistos | Fondo de emergencia | 0.3332 |

**Una precisión sobre mis propias pruebas.** Estas consultas no son sinónimos puros: comparten alguna palabra exacta con el texto correcto (`noche`, `Galicia`, `contenedores`, `dinero` e `imprevistos`). Por tanto no demuestran por sí solas que la búsqueda semántica supere a la de palabras clave. Lo que sí muestran es que las palabras que faltan (`descansar` por «dormir», `caminata` por «peregrinación», `guardado` por «ahorro») no impiden que el texto correcto salga primero. No he ejecutado una búsqueda por palabras clave para comparar, así que la ventaja se apoya en el diseño del método y no en una medición directa. Una prueba más limpia usaría consultas sin ninguna palabra en común, como «dormir bien» frente a un texto que solo diga «descanso nocturno».

**El caso de «alimentación».** Con esta palabra suelta, el primer resultado es «Alimentación equilibrada» (0.4411), pero el segundo y el tercero son «Nutrición para deportistas» (0.2540) y «Especias básicas de la despensa» (0.2511). El segundo es muy razonable. El tercero es un tema vecino, no una coincidencia literal, lo que ilustra que la búsqueda semántica trabaja con cercanía y no con coincidencia exacta.

## 2. ¿Por qué debemos utilizar el mismo modelo para vectorizar los textos y las consultas?

Cada modelo de embeddings define su **propio espacio vectorial**: sus dimensiones, sus ejes y la forma de colocar los significados. Los números de un modelo no significan nada en el espacio de otro.

- **Dimensiones distintas.** Los vectores guardados tienen 1024 dimensiones. Un modelo con otro tamaño (los apuntes citan 1536 para `text-embedding-3-small`) daría vectores que Qdrant rechazaría, porque la colección está creada con tamaño 1024.
- **Mismo tamaño, espacios distintos.** Aunque dos modelos coincidieran en dimensiones, comparar un vector de uno con vectores del otro daría similitudes sin sentido: el coseno mediría el ángulo entre dos mapas distintos. Los resultados parecerían válidos pero serían ruido.
- **Consecuencia práctica.** Cambiar el modelo obliga a **reingestar todos los textos**. Por eso el código lee el modelo de una única variable de entorno (`MODELO`) que usan tanto `ingestar` como `buscar`.

**Un ejemplo real de qué pasa cuando el vector no es el esperado.** Durante el laboratorio la ingesta guardó vectores corruptos (valores del orden de 1e-38) porque el SDK decodificaba mal la respuesta del proxy. Qdrant los normalizó y todos los scores salieron a 0.0000, con resultados aleatorios. No fue un cambio de modelo, pero muestra que la búsqueda solo funciona si textos y consulta están en el mismo espacio y bien formados. Se corrigió pidiendo los vectores como `float`; tras reingestar, las dimensiones pasaron de 256 a 1024 y los scores volvieron a tener sentido.

## 3. ¿Cómo podemos evitar devolver resultados irrelevantes?

El problema es real en este laboratorio: la búsqueda **siempre devuelve k resultados**, tenga o no sentido. Las tres consultas sin relación lo muestran:

| Consulta sin relación | Mejor resultado | Score |
|---|---|---|
| cómo reparar una bicicleta | Nutrición para deportistas | 0.1662 |
| cómo funciona un agujero negro | Manejo del estrés | 0.1375 |
| receta de pizza napolitana | Tortilla de patatas | 0.1464 |

Ninguno tiene relación con la consulta, pero salen como si la tuvieran. Las medidas que ayudan, de más a menos importante:

1. **Umbral de similitud.** Descartar los resultados con score por debajo de un valor. En nuestros datos, los aciertos con primer resultado puntúan entre 0.33 y 0.51 y las consultas sin relación no pasan de 0.17, así que un umbral cercano a **0.25** separaría los dos grupos. Matices:
   - Es una muestra pequeña (4 consultas con acierto y 3 sin relación) y hay que calibrarlo con más casos.
   - Un umbral también recortaría resultados secundarios válidos: en las consultas con acierto, muchos segundos y terceros puestos puntúan entre 0.16 y 0.33.
   - El valor depende del modelo; con otro modelo habría que recalibrar.
   - Aún no está implementado en el código: ahora solo se muestran los scores.
2. **Filtrar por metadatos.** El filtro por categoría reduce el universo de búsqueda. Con `--categoria cocina`, «alimentación» devuelve solo textos de cocina y deja fuera los de salud. Limitación: el filtro no mejora la calidad de los resultados que quedan, solo los acota. Con `--categoria deporte` el tercer resultado puntúa 0.0179, es decir, casi nada, y aun así se devuelve.
3. **Ajustar k.** Pedir menos resultados reduce el ruido, a costa de perder respuestas válidas repartidas en varios textos. Con k=3 y textos que cubren un solo tema, el segundo y el tercero suelen ser relleno.
4. **Mejorar los datos.** Textos más específicos y bien separados por tema, con metadatos útiles (versión, fecha), dan menos ambigüedad. En nuestros datos, la pizza devolvió textos de cocina porque el modelo capta el tema general «cocina» aunque no haya nada sobre pizza.
5. **Reordenar (rerank).** Un segundo modelo evalúa pareja a pareja (consulta, texto) para quedarse con los mejores candidatos. El proxy de la academia expone un modelo `rerank`, pero no se ha usado en este laboratorio.
6. **Responder «no lo sé».** Si ningún resultado supera el umbral, el sistema debe decir que no tiene información en lugar de mostrar lo menos malo. Es la forma de evitar que un agente construya una respuesta sobre textos irrelevantes.

**Recomendación.** Empezar con el umbral (en torno a 0.25) combinado con el filtro por categoría cuando la consulta lo permita, y revisar los resultados reales durante un tiempo para ajustar el umbral y k con datos propios.
