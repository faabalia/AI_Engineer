# Búsqueda MMR (Maximal Marginal Relevance)

Cuando la misma información está repetida en varias fuentes, la búsqueda normal llena los resultados de repeticiones. **MMR** devuelve resultados relevantes **y** distintos entre sí.

## Qué aprenderás

- MMR trae `fetchK` candidatos y elige `k` que sean relevantes y diversos, según `lambda`: `1` = solo relevancia, `0` = solo diversidad.
- Un caso RAG real: la política de devoluciones está copiada en 4 fuentes (`web`, `faq`, `emails`, `chat`) y el cliente pregunta por **devoluciones, envíos, pagos y garantía**.
- Con búsqueda normal, el LLM acaba respondiendo "No tengo información sobre cuándo llega". Con MMR responde las 4 partes.
- **Detalle importante:** `@langchain/qdrant` envía `lambda` a Qdrant como `diversity`, que funciona al revés. `buscarConMMR` lo corrige pasando `1 - lambda`.

## Archivos

| Archivo | Qué es |
|---------|--------|
| [`index.ts`](index.ts) | `exampleSearchMMR({ lambda, k, fetchK })`, comparación normal vs MMR |
| [`tienda/`](tienda) | `web.txt`, `faq.txt`, `emails.txt`, `chat.txt`: mismo contenido repetido |

## Requisitos

- `OPENAI_API_KEY` en `.env`.
- Qdrant escuchando en `http://localhost:6333`.
- Qdrant en local:

```bash
docker run -d --name qdrant-demo -p 6333:6333 qdrant/qdrant
```

## Instalación

Necesitas Node.js 22 o superior.

```bash
npm install
cp .env.example .env   # y rellena las variables
```

## Ejecutar

```bash
npm start
```

## Pruébalo tú

1. Prueba `lambda: 1` y `lambda: 0`: ¿qué cambia en las fuentes devueltas?
2. Sube `fetchK`: más candidatos dan más margen a MMR para diversificar.
