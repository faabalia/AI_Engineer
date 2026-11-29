# Análisis: orden de los guardrails y acciones con efectos

## 1. Por qué importa el orden en el que se ejecutan los guardrails

En `src/agente.ts` los middleware van en este orden:

```
limpiarEntrada → soloFacturacion → (modelo principal) → sinPromesas
```

Los hooks `beforeModel` se ejecutan en el orden de la lista, así que primero actúa la limpieza y después el filtro de tema. `sinPromesas` es el único que actúa después del modelo. Cada guardrail trabaja sobre lo que le deja el anterior, y por eso cambiar el orden cambia el resultado.

### Limpieza antes que el filtro de tema (el caso importante)

`soloFacturacion` hace su propia llamada a `fast` para clasificar la petición. Esa llamada también sale hacia el proveedor. Si el filtro de tema fuera primero, recibiría el mensaje con el email y la tarjeta tal cual, y el dato personal saldría hacia el proveedor aunque luego se limpiara para la llamada principal. La limpieza habría llegado tarde a una de las dos llamadas.

Con el orden actual, ninguna de las dos llamadas ve el dato. El test `limpia los datos personales antes de que el mensaje llegue a ningún modelo` (`src/agente.test.ts`) lo comprueba: mira lo que recibe el clasificador y lo que recibe el modelo principal.

Hay una ventaja secundaria: el clasificador trabaja con `[EMAIL]` y `[TARJETA]` en lugar de números largos, que no le aportan nada para decidir si el tema es facturación.

### Regla barata y determinista antes que la que cuesta una llamada

La limpieza es una regex: es instantánea, gratis y siempre da el mismo resultado. El filtro de tema cuesta una llamada al modelo, tiene latencia y puede equivocarse. Conviene poner primero las reglas que no cuestan nada, y dejar para el final las que sí. Así, lo que se descarta pronto no gasta recursos.

### Cortar pronto evita trabajo y riesgo

Si la petición no es de facturación, `soloFacturacion` termina el agente con `jumpTo: "end"` y el modelo principal no se llama. Esto solo tiene sentido si el filtro actúa **antes** de esa llamada. Si fuera un guardrail posterior, ya habríamos pagado la respuesta y habríamos dejado que el modelo contestara algo fuera de tema.

La respuesta que devuelve este corte es un texto fijo escrito por nosotros, así que no necesita pasar por la revisión de promesas.

### Revisar la respuesta solo puede ir después del modelo

`sinPromesas` necesita el texto que ha generado el modelo, que no existe hasta que se llama. Por eso es `afterModel` y no hay ninguna alternativa de orden con respecto a los otros dos.

### Limitaciones de lo que está comprobado

- Los tests verifican el primer punto (la limpieza llega antes que ambos modelos) y el corte del filtro de tema (el modelo principal no recibe llamadas). No hay un test que pruebe qué pasaría con el orden invertido: esa parte es razonamiento, no medición.
- Con un solo guardrail después del modelo, el orden entre guardrails `afterModel` no se puede observar en este proyecto. Si se añadieran más, habría que decidirlo también: por ejemplo, un guardrail que sustituye la respuesta debería ir de forma que el siguiente revise ya el texto final.

## 2. Qué guardrail se añadiría si el asistente pudiera ejecutar acciones, como anular una factura

Anular una factura tiene efecto real sobre dinero y no siempre se puede deshacer. Hasta ahora todos los guardrails vigilan **texto**; con una herramienta, el riesgo pasa a estar en la **acción**. Hacen falta dos guardrails, en este orden de importancia:

### a) Aprobación humana antes de ejecutar (el principal)

Un guardrail que pausa el agente justo antes de que se ejecute la herramienta `anular_factura` y pide confirmación a una persona. Si la persona aprueba, la acción se ejecuta; si rechaza, el agente responde que no se ha hecho nada.

Encaja con el planteamiento que ya tiene el proyecto: el system prompt dice que el asistente "no tiene autoridad para prometer nada que afecte a dinero". Si el asistente recibe una herramienta que sí afecta a dinero, esa regla debe seguir cumpliéndose, y la aprobación humana es lo que la hace cumplir. LangChain incluye un middleware para esto (`humanInTheLoopMiddleware`, en `node_modules/langchain/dist/agents/middleware/hitl.d.ts`) y los hooks de tipo `wrapToolCall` permiten interceptar la llamada a una herramienta.

### b) Validación determinista de los argumentos de la acción

Antes de ejecutar (e incluso antes de pedir la aprobación), una función sin LLM que comprueba:

- que la factura existe y **pertenece al cliente de esta conversación** (evita que alguien pida anular la factura de otra persona);
- que está en un estado en el que se puede anular (por ejemplo, no ya anulada ni ya liquidada);
- que no se superan límites (importe máximo, número de anulaciones por conversación o por día).

Es la misma idea que `limpiarEntrada`: lo que protege dinero no debería depender de que un modelo acierte, sino de una regla que siempre da el mismo resultado.

### Qué más habría que cuidar

- **Registro de la acción:** `guardrails.log` ya anota qué hizo cada guardrail sin copiar datos personales. Para acciones haría falta además un registro de auditoría de quién aprobó qué y cuándo, con el identificador de la factura (no con datos del cliente).
- **Mismo orden de reglas:** la validación determinista va antes de pedir aprobación a una persona, para no hacerle revisar peticiones que ya se sabe que no son válidas.
- **Qué pasa con `sinPromesas`:** hoy ese guardrail ignora los mensajes del modelo que contienen llamadas a herramientas (solo revisa texto). Con una herramienta de anulación, la acción no pasaría por él; por eso la protección de la acción tiene que ser su propio guardrail y no se puede apoyar en el de promesas.
- **Idempotencia:** si la misma anulación se pide dos veces (por un reintento, por ejemplo), no debería ejecutarse dos veces.

### Resumen

| Riesgo | Guardrail | Tipo |
|---|---|---|
| El modelo decide anular algo que no debía | Aprobación humana antes de ejecutar | Humano |
| Anular la factura de otro cliente o en un estado inválido | Validación de argumentos y permisos | Regla determinista |
| No saber qué se hizo ni quién lo aprobó | Registro de auditoría de acciones | Registro |
