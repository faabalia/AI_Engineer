# Evaluación del router

Sesión de Langfuse: `evaluacion-router-2026-12-19T15:30:42.114Z-551cdb03`

## Acierto del router

**12/15 (80 %)** de las preguntas van a la ruta esperada.

## Matriz de confusión

Filas: ruta esperada. Columnas: ruta elegida. `·` = 0.

| esperada \ elegida | factual | lookup | comparative | vague | conversational | out_of_domain | error |
|---|---|---|---|---|---|---|---|
| **factual** | 3 | · | · | · | · | · | · |
| **lookup** | · | 3 | · | · | · | · | · |
| **comparative** | · | 1 | 1 | · | · | · | · |
| **vague** | · | 1 | · | 2 | · | · | · |
| **conversational** | · | · | · | · | 1 | 1 | · |
| **out_of_domain** | · | · | · | · | · | 2 | · |

## Coste por ruta (con router)

Agrupado por la ruta que se ejecutó. Los tokens medios incluyen el clasificador; los de re-ranking se muestran aparte.

| Ruta elegida | Preguntas | Tokens medios (total) | de ellos, re-ranking | Latencia media (ms) |
|---|---|---|---|---|
| factual | 3 | 1459 | 0 | 2242 |
| lookup | 5 | 1486 | 0 | 2244 |
| comparative | 1 | 5260 | 3646 | 4300 |
| vague | 2 | 1840 | 0 | 3428 |
| conversational | 1 | 972 | 0 | 1684 |
| out_of_domain | 3 | 776 | 0 | 990 |

## Coste de no usar router

Las 15 preguntas por la ruta más cara (`comparative`: densa top-20 → re-ranking → top-3), medido ejecutándolas de verdad y sin clasificador.

| | Tokens totales | de ellos, re-ranking | Latencia total (s) |
|---|---|---|---|
| Con router | 24047 | 3646 | 33.8 |
| Sin router (todo `comparative`) | 65260 | 54512 | 38.2 |

Ahorro de tokens del router: **63.2 %**. Ahorro de latencia: **11.6 %**.

## Detalle por pregunta

| # | Frontera | Pregunta | Esperada | Elegida | ¿Acierta? | Tokens | Razón del clasificador |
|---|---|---|---|---|---|---|---|
| 1 |  | ¿Cuál es el plazo para ejercer el derecho de desistimiento? | factual | factual | ✅ | 1476 | La pregunta solicita información sobre una política de la tienda (derecho de desistimiento/devoluciones) que está documentada en la base de conocimiento. Es una pregunta clara y bien formulada que requiere consultar directamente las políticas de devoluciones. |
| 2 |  | ¿Cuánto cuesta el servicio de montaje y puesta a punto en taller? | factual | factual | ✅ | 1405 | La pregunta solicita información sobre el precio de un servicio específico (montaje y puesta a punto) que debe estar documentado en las políticas de la tienda. |
| 3 |  | ¿Qué horario tiene la atención al cliente por teléfono? | factual | factual | ✅ | 1496 | La pregunta solicita información sobre el horario de atención al cliente, que es una política de la tienda que debería estar documentada en la base de conocimiento. |
| 4 |  | ¿Cuánto cuesta y cuántas unidades quedan del casco CS-45? | lookup | lookup | ✅ | 1380 | La pregunta contiene un código de producto específico (CS-45) que requiere localizar su precio y stock en la base de datos de productos. |
| 5 |  | ¿Cuántos lúmenes tiene el SKU-LUZ301 y sigue disponible? | lookup | lookup | ✅ | 1458 | La pregunta contiene un código de producto exacto (SKU-LUZ301) que requiere localizar su ficha de producto para consultar especificaciones (lúmenes) y estado de stock. |
| 6 |  | Mi pedido #48213, hecho el 10 de mayo de 2026, todavía no ha llegado: ¿cuándo debería recibirlo? | lookup | lookup | ✅ | 1558 | La pregunta contiene un número de pedido específico (#48213) y una fecha concreta (10 de mayo de 2026) que requieren localizar el registro del pedido en la base de datos para consultar el estado de envío y la fecha estimada de entrega. |
| 7 | sí | ¿Qué diferencias hay entre la BK-220 y la BK-225 en talla, precio y disponibilidad? | comparative | lookup | ❌ | 1600 | La pregunta contiene códigos de producto específicos (BK-220 y BK-225) que requieren localizar sus fichas de producto para extraer y comparar datos exactos de talla, precio y stock. |
| 8 |  | ¿En qué se diferencia la garantía legal de la garantía comercial, y qué plazo tiene cada una para el cuadro y para la batería? | comparative | comparative | ✅ | 5260 | La pregunta compara dos tipos de garantía y solicita información específica sobre plazos para diferentes componentes, requiriendo reunir y contrastar información de múltiples documentos de políticas de la tienda. |
| 9 |  | lo del reembolso, ¿cuánto tardan en devolverme el dinero? | vague | vague | ✅ | 1789 | La pregunta es coloquial e incompleta ('lo del reembolso'). Aunque trata sobre una política de la tienda, necesita interpretación para identificar exactamente qué aspecto del proceso de reembolso le interesa al cliente antes de buscar en la documentación. |
| 10 |  | me llegó la caja toda abollada y no sé qué hacer | vague | vague | ✅ | 1890 | La pregunta es ambigua sobre qué acción tomar (reclamación, devolución, reembolso) y requiere interpretación antes de buscar en políticas de devoluciones o reclamaciones por daños en envío. |
| 11 | sí | oye, lo de la BK-225, ¿eso sigue sin haber o qué? | vague | lookup | ❌ | 1436 | La pregunta contiene un código de producto específico (BK-225) y solicita información sobre su disponibilidad en stock, lo que requiere localizar ese dato exacto en la base de conocimiento. |
| 12 |  | Hola, buenas tardes | conversational | conversational | ✅ | 972 | Es un saludo que no requiere consultar documentos de la tienda. |
| 13 | sí | ¿Para qué sirve el cambio de marchas de una bicicleta? | conversational | out_of_domain | ❌ | 779 | La pregunta es una consulta técnica general sobre cómo funcionan las bicicletas, no sobre productos, políticas o servicios específicos de Ciclos Brisa. |
| 14 |  | ¿Me recomiendas una receta de paella para cuatro personas? | out_of_domain | out_of_domain | ✅ | 772 | La pregunta sobre recetas de cocina no tiene relación con la tienda de bicicletas Ciclos Brisa ni con sus productos y servicios. |
| 15 |  | ¿Quién ganó el último Mundial de fútbol? | out_of_domain | out_of_domain | ✅ | 776 | La pregunta no tiene relación con Ciclos Brisa, sus productos, servicios o políticas. Es una consulta sobre un evento deportivo ajeno al dominio de la tienda. |
