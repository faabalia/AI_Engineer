# Evaluación del router

Sesión de Langfuse: `evaluacion-router-2026-12-19T15:44:46.547Z-08d4b283`

## Acierto del router

**15/15 (100 %)** de las preguntas van a la ruta esperada.

## Matriz de confusión

Filas: ruta esperada. Columnas: ruta elegida. `·` = 0.

| esperada \ elegida | factual | lookup | comparative | vague | conversational | out_of_domain | error |
|---|---|---|---|---|---|---|---|
| **factual** | 3 | · | · | · | · | · | · |
| **lookup** | · | 3 | · | · | · | · | · |
| **comparative** | · | · | 2 | · | · | · | · |
| **vague** | · | · | · | 3 | · | · | · |
| **conversational** | · | · | · | · | 2 | · | · |
| **out_of_domain** | · | · | · | · | · | 2 | · |

## Coste por ruta (con router)

Agrupado por la ruta que se ejecutó. Los tokens medios incluyen el clasificador; los de re-ranking se muestran aparte.

| Ruta elegida | Preguntas | Tokens medios (total) | de ellos, re-ranking | Latencia media (ms) |
|---|---|---|---|---|
| factual | 3 | 1769 | 0 | 2147 |
| lookup | 3 | 1779 | 0 | 2265 |
| comparative | 2 | 5530 | 3610 | 3974 |
| vague | 3 | 2101 | 0 | 3425 |
| conversational | 2 | 1326 | 0 | 1793 |
| out_of_domain | 2 | 1076 | 0 | 920 |

## Coste de no usar router

Las 15 preguntas por la ruta más cara (`comparative`: densa top-20 → re-ranking → top-3), medido ejecutándolas de verdad y sin clasificador.

| | Tokens totales | de ellos, re-ranking | Latencia total (s) |
|---|---|---|---|
| Con router | 32808 | 7220 | 36.9 |
| Sin router (todo `comparative`) | 65260 | 54512 | 39.4 |

Ahorro de tokens del router: **49.7 %**. Ahorro de latencia: **6.4 %**.

## Detalle por pregunta

| # | Frontera | Pregunta | Esperada | Elegida | ¿Acierta? | Tokens | Razón del clasificador |
|---|---|---|---|---|---|---|---|
| 1 |  | ¿Cuál es el plazo para ejercer el derecho de desistimiento? | factual | factual | ✅ | 1769 | La pregunta es clara y pide un dato concreto sobre política de la tienda (derecho de desistimiento/devoluciones) que está documentado en la base de conocimiento. |
| 2 |  | ¿Cuánto cuesta el servicio de montaje y puesta a punto en taller? | factual | factual | ✅ | 1726 | La pregunta es clara y pide un dato concreto sobre una política de la tienda (servicio de montaje y puesta a punto), que debe estar documentado en la base de conocimiento de políticas. |
| 3 |  | ¿Qué horario tiene la atención al cliente por teléfono? | factual | factual | ✅ | 1811 | La pregunta es clara y pide un dato concreto sobre las políticas de la tienda (horario de atención), que debe estar documentado en la base de conocimiento. |
| 4 |  | ¿Cuánto cuesta y cuántas unidades quedan del casco CS-45? | lookup | lookup | ✅ | 1702 | La pregunta es clara y pide datos concretos (precio y stock) de un código de producto específico (CS-45). Es una consulta directa a la base de datos de productos. |
| 5 |  | ¿Cuántos lúmenes tiene el SKU-LUZ301 y sigue disponible? | lookup | lookup | ✅ | 1770 | La pregunta es clara y pide datos concretos (lúmenes y disponibilidad) de un código de producto específico (SKU-LUZ301), que están en la ficha de producto. |
| 6 |  | Mi pedido #48213, hecho el 10 de mayo de 2026, todavía no ha llegado: ¿cuándo debería recibirlo? | lookup | lookup | ✅ | 1866 | La pregunta es clara y pide un dato concreto sobre un número de pedido específico (#48213) y una fecha (10 de mayo de 2026). Requiere consultar el estado del pedido en la base de conocimiento de la tienda. |
| 7 | sí | ¿Qué diferencias hay entre la BK-220 y la BK-225 en talla, precio y disponibilidad? | comparative | comparative | ✅ | 5491 | La pregunta compara dos productos específicos (BK-220 y BK-225) solicitando información de múltiples atributos (talla, precio y disponibilidad) que requiere reunir datos de varios documentos de producto. |
| 8 |  | ¿En qué se diferencia la garantía legal de la garantía comercial, y qué plazo tiene cada una para el cuadro y para la batería? | comparative | comparative | ✅ | 5569 | La pregunta compara dos tipos de garantía y solicita información específica sobre plazos para diferentes componentes, requiriendo reunir información de múltiples documentos de políticas de la tienda. |
| 9 |  | lo del reembolso, ¿cuánto tardan en devolverme el dinero? | vague | vague | ✅ | 2069 | La pregunta es coloquial e incompleta. Aunque trata sobre reembolsos (tema de la tienda), no especifica si se refiere a un pedido concreto, una devolución de producto, o un plazo general. Requiere interpretación antes de buscar en los documentos de política de reembolsos. |
| 10 |  | me llegó la caja toda abollada y no sé qué hacer | vague | vague | ✅ | 2218 | La pregunta es coloquial e incompleta. El cliente describe un problema (caja abollada) pero no especifica claramente qué quiere saber: si puede devolver, reclamar, si el producto está dañado, etc. Requiere interpretación antes de buscar en la base de conocimiento. |
| 11 | sí | oye, lo de la BK-225, ¿eso sigue sin haber o qué? | vague | vague | ✅ | 2015 | La pregunta es coloquial e incompleta. Aunque menciona un código de producto (BK-225), no está claro si pregunta por disponibilidad, si quiere saber cuándo llegará stock, o si busca una alternativa. Requiere interpretación antes de buscar en la base de conocimiento. |
| 12 |  | Hola, buenas tardes | conversational | conversational | ✅ | 1287 | Es un saludo inicial del cliente, no requiere consultar documentos de la tienda. |
| 13 | sí | ¿Para qué sirve el cambio de marchas de una bicicleta? | conversational | conversational | ✅ | 1364 | Es una pregunta general sobre cómo funcionan las bicicletas que no requiere consultar documentos de la tienda. Se contesta con conocimiento general sobre ciclismo. |
| 14 |  | ¿Me recomiendas una receta de paella para cuatro personas? | out_of_domain | out_of_domain | ✅ | 1078 | La pregunta sobre recetas de cocina no tiene relación con bicicletas ni con la tienda Ciclos Brisa. |
| 15 |  | ¿Quién ganó el último Mundial de fútbol? | out_of_domain | out_of_domain | ✅ | 1073 | La pregunta no tiene relación con bicicletas, ciclismo ni con la tienda Ciclos Brisa. |
