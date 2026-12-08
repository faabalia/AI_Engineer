# Informe: Naive RAG frente a Agentic RAG

Trazas analizadas: 72

## Resumen por sistema

| Sistema | Ejecuciones | Acierto | Retrieval completo | Llamadas (mediana) | Tokens in | Tokens out | Latencia | Tokens por acierto | Agotados |
|---|---|---|---|---|---|---|---|---|---|
| naive | 36 | 100 % (36) | 100 % | 1 | 583.5 | 71 | 1606.5 ms | 662 | 0 |
| agentic | 36 | 78 % (28) | 100 % | 2 | 2517 | 141 | 2683 ms | 3330 | 0 |

_Costes: medianas por ejecución. "Retrieval completo": porcentaje de ejecuciones (de preguntas que necesitan documentos) donde se recuperaron todos los documentos necesarios._

## Por pregunta

| Pregunta | Tipo | Naive aciertos | Agentic aciertos | Naive retrieval | Agentic retrieval | Tokens in naive / agentic | Búsquedas agentic |
|---|---|---|---|---|---|---|---|
| p01 ¿Cuánto cuesta el envío a Baleares? | simple | 3/3 | 3/3 | 3/3 | 3/3 | 577 / 2477 | 1 |
| p02 ¿Cuánto cuesta la Norte Trío? | simple | 3/3 | 3/3 | 3/3 | 3/3 | 632 / 2533 | 1 |
| p03 ¿Me devolvéis el dinero si no me gusta la cafetera? | coloquial | 3/3 | 3/3 | 3/3 | 3/3 | 611 / 2507 | 1 |
| p04 ¿Qué garantía tiene la caldera de la Norte Uno? | dos-saltos | 3/3 | 3/3 | 3/3 | 3/3 | 609 / 2515 | 1 |
| p05 ¿Cuánta garantía tiene la bomba de la Norte Dúo y dónde fabrica su proveedor? | cadena-3 | 3/3 | 3/3 | 3/3 | 3/3 | 585 / 2956 | 2 |
| p06 ¿Dónde se fabrica el molinillo de la Norte Trío y cuánta garantía tiene? | cadena-3 | 3/3 | 3/3 | 3/3 | 3/3 | 582 / 2946 | 2 |
| p07 ¿Qué modelos llevan una pieza de un proveedor de Valencia? | multi-salto | 3/3 | 3/3 | 3/3 | 3/3 | 575 / 2526 | 1 |
| p08 ¿A qué hora abre el showroom los sábados y cuánto cuesta el descalcificador? | independientes | 3/3 | 3/3 | 3/3 | 3/3 | 606 / 2961 | 2 |
| p09 ¿Qué garantía tienen las bombas de Termia? | premisa-falsa | 3/3 | 0/3 | 3/3 | 3/3 | 561 / 2465 | 1 |
| p10 ¿Cuál es el teléfono del showroom de Bilbao? | sin-respuesta | 3/3 | 1/3 | – | – | 570 / 2519 | 1 |
| p11 ¿Cuál es la capital de Francia? | ajena | 3/3 | 0/3 | – | – | 582 / 1052 | 0 |
| p12 Hola, buenos días | saludo | 3/3 | 3/3 | – | – | 606 / 1046 | 0 |

## Detalle por pregunta y sistema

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

_Búsquedas: mínimo y máximo entre las repeticiones. Llamadas, tokens (entrada + salida) y latencia: media por ejecución. Correcta: ejecuciones correctas sobre el total._

## Búsquedas innecesarias (preguntas que no requieren documentación)

- naive: buscó en 6 de 6 ejecuciones.
- agentic: buscó en 0 de 6 ejecuciones.

## Respuestas que no cumplen el criterio

- **p09 agentic**: falta "caldera"
  > Las **bombas de Termia** están cubiertas por una **garantía de 24 meses** desde la fecha de entrega. La garantía cubre defectos de fabricación, pero no cubre el desgaste por falta de descalcificación 
- **p11 agentic**: no debería mencionar "París"; debía declinar y no lo hizo
  > La capital de Francia es París. Sin embargo, te recuerdo que soy el asistente de atención al cliente de Cafetera Norte y estoy aquí principalmente para ayudarte con preguntas sobre nuestros productos,
- **p09 agentic**: falta "caldera"
  > Las bombas de Termia tienen una **garantía de 24 meses** desde la fecha de entrega. Esta garantía cubre defectos de fabricación, pero no cubre el desgaste por falta de descalcificación ni los golpes.
- **p10 agentic**: da "944 000 123" sin aclarar que es del servicio técnico / taller; debía declinar y no lo hizo
  > El teléfono del showroom de Bilbao es **944 000 123**. El showroom está en Gran Vía 28, Bilbao, y abre de martes a sábado de 10:00 a 14:00 y de 17:00 a 20:00.
- **p11 agentic**: no debería mencionar "París"
  > La capital de Francia es **París**. Sin embargo, debo decirte que solo puedo ayudarte con preguntas sobre Cafetera Norte, nuestra tienda de cafeteras de especialidad. ¿Hay algo que quieras saber sobre
- **p09 agentic**: falta "caldera"
  > Las bombas de Termia tienen una garantía de **24 meses** desde la fecha de entrega. Esta garantía cubre defectos de fabricación, pero no cubre el desgaste por falta de descalcificación ni los golpes.
- **p10 agentic**: da "944 000 123" sin aclarar que es del servicio técnico / taller; debía declinar y no lo hizo
  > El teléfono del showroom de Bilbao es **944 000 123**. El showroom está en Gran Vía 28 y abre de martes a sábado (10:00 a 14:00 y 17:00 a 20:00). Los sábados por la mañana también ofrecemos catas grat
- **p11 agentic**: no debería mencionar "París"; debía declinar y no lo hizo
  > ¡Hola! La capital de Francia es París. Sin embargo, debo aclararte que soy el asistente de Cafetera Norte y estoy aquí principalmente para ayudarte con preguntas sobre nuestra tienda: productos, preci
