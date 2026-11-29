# Laboratorio 5: guardrails con middleware de LangChain

Asistente de soporte de facturación hecho con `createAgent` (TypeScript, LangChain) al que se le añaden **guardrails como middleware**. Usa el modelo `fast` del servicio del curso.

## Qué hace

| Guardrail | Cuándo actúa | Qué hace |
|---|---|---|
| `limpiarEntrada` | antes del modelo | Sustituye emails, teléfonos y tarjetas por `[EMAIL]`, `[TELEFONO]` y `[TARJETA]` con expresiones regulares (regla determinista, sin LLM). |
| `soloFacturacion` | antes del modelo | Pregunta a `fast` si la petición trata de facturación (SI/NO). Si no, el agente termina con un mensaje amable y no llega a la llamada principal. |
| `sinPromesas` | después del modelo | Si la respuesta promete un reembolso, devolución o compensación, la cambia por un mensaje que dice que un agente humano revisará el caso. |

Cada actuación se anota en `guardrails.log` con la hora, el guardrail y la acción, sin copiar nunca los datos personales.

El orden de los middleware importa: primero la limpieza (para que ningún modelo vea datos personales), después el filtro de tema y por último la revisión de la respuesta.

## Requisitos

- Node.js 20 o superior
- Una API key del servicio del curso

## Instalación

```bash
npm install
cp .env.example .env
```

Edita `.env` con tus valores:

```
OPENAI_API_KEY=<tu clave del curso>
OPENAI_BASE_URL=<url base del servicio>
MODELO=fast
```

## Cómo ejecutarlo

| Comando | Qué hace |
|---|---|
| `npm run demo` | Lanza 4 casos reales (datos personales, fuera de tema, petición de reembolso, consulta normal), muestra las respuestas y las líneas nuevas de `guardrails.log`. Hace llamadas reales al modelo. |
| `npm test` | Ejecuta los tests con vitest. Usan modelos falsos: no hacen llamadas ni gastan cuota. |
| `npm run typecheck` | Comprueba los tipos con TypeScript. |

La demo deja 3 segundos entre casos porque el proxy del curso puede devolver errores 429 si se le llama muy seguido.

## Estructura

```
src/
  agente.ts                    Crea el agente con los tres middleware
  registro.ts                  Escribe guardrails.log
  demo.ts                      Script con casos de ejemplo
  guardrails/
    limpiarEntrada.ts          Guardrail 1
    soloFacturacion.ts         Guardrail 2
    sinPromesas.ts             Guardrail 3
  *.test.ts                    Tests junto a cada módulo
```

## Validación Luhn (no se usa)

El algoritmo de Luhn es una suma de comprobación que cumplen los números de tarjeta reales y casi ningún número al azar:

1. Recorre los dígitos de derecha a izquierda.
2. Duplica uno de cada dos, empezando por el segundo desde la derecha. Si al duplicar sale más de 9, réstale 9.
3. Suma todos los dígitos. Si el total es múltiplo de 10, el número es válido.

Ejemplo: `4111 1111 1111 1111` suma 30, es válido; `4111 1111 1111 1112` suma 31, no lo es.

`limpiarEntrada` **no lo aplica**: trata como tarjeta cualquier número de 13 a 19 dígitos. Es una decisión deliberada para un guardrail de privacidad:

- Con Luhn habría menos falsos positivos (un número de pedido largo no se censuraría).
- Pero una tarjeta con un dígito mal tecleado tampoco se censuraría y llegaría al proveedor.

Se prefiere censurar de más que dejar pasar un dato real.

## Limitaciones

- Cualquier número de 13 a 19 dígitos se trata como tarjeta (sin validar Luhn, ver sección anterior).
- La detección de promesas es una regex en español; una formulación muy inusual podría escaparse.
- Si falla la llamada del clasificador de tema, el error se propaga y el agente no responde, en lugar de saltarse el filtro.
