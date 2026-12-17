# Evaluación de retrieval

Sesión de Langfuse: `evaluacion-2026-12-16T17:52:12.327Z-3c662e74`

## Resumen por modo

| Modo | Aciertos | % acierto | Tokens medios | Latencia media (ms) |
|---|---|---|---|---|
| dense | 10/10 | 100 % | 744 | 1397 |
| rewrite | 10/10 | 100 % | 1701 | 3044 |
| multiquery | 10/10 | 100 % | 1271 | 2967 |
| hybrid | 8/10 | 80 % | 738 | 1368 |

## Detalle

| # | Tipo | Pregunta | Esperados | Modo | Top-3 | Acierta | Tokens | Latencia (ms) |
|---|---|---|---|---|---|---|---|---|
| 1 | vaga | lo del reembolso, ¿cuánto tardan en devolverme el dinero? | 17 | dense | 17, 11, 23 | ✅ | 721 | 1639 |
| 1 | vaga | lo del reembolso, ¿cuánto tardan en devolverme el dinero? | 17 | rewrite | 17, 11, 23 | ✅ | 1548 | 2257 |
| 1 | vaga | lo del reembolso, ¿cuánto tardan en devolverme el dinero? | 17 | multiquery | 17, 11, 23 | ✅ | 1228 | 3078 |
| 1 | vaga | lo del reembolso, ¿cuánto tardan en devolverme el dinero? | 17 | hybrid | 17, 11, 23 | ✅ | 721 | 1097 |
| 2 | vaga | me llegó la caja toda abollada y no sé qué hacer | 15 | dense | 15, 16, 11 | ✅ | 900 | 1885 |
| 2 | vaga | me llegó la caja toda abollada y no sé qué hacer | 15 | rewrite | 15, 16, 11 | ✅ | 1729 | 3216 |
| 2 | vaga | me llegó la caja toda abollada y no sé qué hacer | 15 | multiquery | 15, 16, 11 | ✅ | 1415 | 3935 |
| 2 | vaga | me llegó la caja toda abollada y no sé qué hacer | 15 | hybrid | 14, 15, 16 | ✅ | 934 | 2018 |
| 3 | vaga | si compro algo y luego no me convence, ¿puedo devolverlo? | 11 | dense | 11, 19, 12 | ✅ | 788 | 1850 |
| 3 | vaga | si compro algo y luego no me convence, ¿puedo devolverlo? | 11 | rewrite | 11, 19, 12 | ✅ | 1588 | 2760 |
| 3 | vaga | si compro algo y luego no me convence, ¿puedo devolverlo? | 11 | multiquery | 11, 16, 19 | ✅ | 1294 | 3383 |
| 3 | vaga | si compro algo y luego no me convence, ¿puedo devolverlo? | 11 | hybrid | 16, 19, 17 | ❌ | 818 | 1820 |
| 4 | codigo | precio y stock de la BK-225 | 2 | dense | 2, 3, 1 | ✅ | 692 | 1534 |
| 4 | codigo | precio y stock de la BK-225 | 2 | rewrite | 2, 3, 1 | ✅ | 1612 | 3071 |
| 4 | codigo | precio y stock de la BK-225 | 2 | multiquery | 2, 3, 1 | ✅ | 1154 | 2738 |
| 4 | codigo | precio y stock de la BK-225 | 2 | hybrid | 2, 3, 1 | ✅ | 692 | 1191 |
| 5 | codigo | ¿cuántos lúmenes tiene el SKU-LUZ301 y cuánto cuesta? | 6 | dense | 6, 5, 3 | ✅ | 647 | 1138 |
| 5 | codigo | ¿cuántos lúmenes tiene el SKU-LUZ301 y cuánto cuesta? | 6 | rewrite | 6, 5, 3 | ✅ | 1856 | 2960 |
| 5 | codigo | ¿cuántos lúmenes tiene el SKU-LUZ301 y cuánto cuesta? | 6 | multiquery | 6, 5, 3 | ✅ | 1156 | 2623 |
| 5 | codigo | ¿cuántos lúmenes tiene el SKU-LUZ301 y cuánto cuesta? | 6 | hybrid | 6, 5, 25 | ✅ | 625 | 1172 |
| 6 | codigo | ¿quedan cascos CS-54 en talla L? | 8 | dense | 8, 7, 2 | ✅ | 597 | 920 |
| 6 | codigo | ¿quedan cascos CS-54 en talla L? | 8 | rewrite | 8, 7, 2 | ✅ | 1751 | 3465 |
| 6 | codigo | ¿quedan cascos CS-54 en talla L? | 8 | multiquery | 8, 7, 2 | ✅ | 1046 | 2242 |
| 6 | codigo | ¿quedan cascos CS-54 en talla L? | 8 | hybrid | 8, 7, 2 | ✅ | 597 | 1235 |
| 7 | repartida | Me ha llegado la bici eléctrica EB-500 con el cuadro roto: ¿cuánto tiempo tengo para avisar, qué puedo pedir y cuánto me devolverían? | 15, 16, 17 | dense | 17, 15, 13 | ✅ | 908 | 1680 |
| 7 | repartida | Me ha llegado la bici eléctrica EB-500 con el cuadro roto: ¿cuánto tiempo tengo para avisar, qué puedo pedir y cuánto me devolverían? | 15, 16, 17 | rewrite | 17, 15, 13 | ✅ | 1806 | 3358 |
| 7 | repartida | Me ha llegado la bici eléctrica EB-500 con el cuadro roto: ¿cuánto tiempo tengo para avisar, qué puedo pedir y cuánto me devolverían? | 15, 16, 17 | multiquery | 17, 15, 16 | ✅ | 1583 | 3687 |
| 7 | repartida | Me ha llegado la bici eléctrica EB-500 con el cuadro roto: ¿cuánto tiempo tengo para avisar, qué puedo pedir y cuánto me devolverían? | 15, 16, 17 | hybrid | 4, 13, 19 | ❌ | 771 | 1378 |
| 8 | repartida | Si devuelvo una bici que pagué a plazos dentro del plazo legal, ¿qué pasa con la financiación y cuándo me devuelven el dinero? | 11, 17, 24 | dense | 17, 24, 23 | ✅ | 730 | 1088 |
| 8 | repartida | Si devuelvo una bici que pagué a plazos dentro del plazo legal, ¿qué pasa con la financiación y cuándo me devuelven el dinero? | 11, 17, 24 | rewrite | 11, 24, 17 | ✅ | 1955 | 3987 |
| 8 | repartida | Si devuelvo una bici que pagué a plazos dentro del plazo legal, ¿qué pasa con la financiación y cuándo me devuelven el dinero? | 11, 17, 24 | multiquery | 17, 24, 23 | ✅ | 1340 | 2779 |
| 8 | repartida | Si devuelvo una bici que pagué a plazos dentro del plazo legal, ¿qué pasa con la financiación y cuándo me devuelven el dinero? | 11, 17, 24 | hybrid | 17, 24, 19 | ✅ | 791 | 1519 |
| 9 | bien_formulada | ¿Cuál es el plazo para ejercer el derecho de desistimiento y quién asume los costes de devolución? | 11 | dense | 11, 12, 17 | ✅ | 776 | 1192 |
| 9 | bien_formulada | ¿Cuál es el plazo para ejercer el derecho de desistimiento y quién asume los costes de devolución? | 11 | rewrite | 11, 12, 17 | ✅ | 1621 | 3108 |
| 9 | bien_formulada | ¿Cuál es el plazo para ejercer el derecho de desistimiento y quién asume los costes de devolución? | 11 | multiquery | 11, 17, 23 | ✅ | 1298 | 2938 |
| 9 | bien_formulada | ¿Cuál es el plazo para ejercer el derecho de desistimiento y quién asume los costes de devolución? | 11 | hybrid | 11, 12, 17 | ✅ | 776 | 1242 |
| 10 | bien_formulada | ¿Cuántos años de garantía comercial tiene la batería de una bicicleta eléctrica? | 13 | dense | 13, 21, 17 | ✅ | 681 | 1042 |
| 10 | bien_formulada | ¿Cuántos años de garantía comercial tiene la batería de una bicicleta eléctrica? | 13 | rewrite | 13, 21, 17 | ✅ | 1544 | 2259 |
| 10 | bien_formulada | ¿Cuántos años de garantía comercial tiene la batería de una bicicleta eléctrica? | 13 | multiquery | 13, 21, 17 | ✅ | 1200 | 2262 |
| 10 | bien_formulada | ¿Cuántos años de garantía comercial tiene la batería de una bicicleta eléctrica? | 13 | hybrid | 13, 21, 4 | ✅ | 655 | 1008 |
