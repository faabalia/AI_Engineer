# Resultados de las pruebas

## 1. Privacidad

| Se busca | En fuentes/ | En bronze/ | En la tabla chunks |
|---|---|---|---|
| `@` | 8 | 0 | 0 |
| `12345678Z` | 1 | 0 | 0 |
| `23456789D` | 1 | 0 | 0 |
| `34567890V` | 1 | 0 | 0 |

## 2. Duplicados

- Ignorado por huella: `drive-politica-cancelacion-copia` (igual que `wiki-politica-cancelacion`).
- Casi duplicados: `wiki-politica-reservas` y `drive-politica-reservas-v2`, Jaccard 0.937.

## 3. Permisos

Pregunta: «¿Cuál es el salario de un monitor de sala?»

### Con ["empleados"]

**Densa (distancia: menor es mejor)**

| # | Puntuación | Documento | Sección |
|---|---|---|---|
| 1 | 0.813 | drive-tarifas-descuentos | Tarifas y descuentos > Cuotas mensuales |
| 2 | 0.837 | wiki-normas-sala | Normas de uso de la sala de musculación > Aforo y turnos |
| 3 | 0.853 | wiki-atencion-socio | Guía de atención al socio > Escalado |

**Palabras clave (ts_rank: mayor es mejor)**

| # | Puntuación | Documento | Sección |
|---|---|---|---|
| 1 | 0.019 | wiki-normas-sala | Normas de uso de la sala de musculación > Acceso |
| 2 | 0.015 | wiki-politica-reservas | Política de reservas de clases dirigidas > Faltas y penalizaciones |
| 3 | 0.015 | wiki-politica-reservas | Política de reservas de clases dirigidas > Lista de espera |

### Con ["directivos"]

**Densa (distancia: menor es mejor)**

| # | Puntuación | Documento | Sección |
|---|---|---|---|
| 1 | 0.592 | drive-bandas-salariales | Bandas salariales > Bandas por puesto |
| 2 | 0.817 | drive-bandas-salariales | Bandas salariales > Bonus |
| 3 | 0.828 | drive-bandas-salariales | Bandas salariales > Revisión |

**Palabras clave (ts_rank: mayor es mejor)**

| # | Puntuación | Documento | Sección |
|---|---|---|---|
| 1 | 0.030 | drive-bandas-salariales | Bandas salariales > Bandas por puesto |
| 2 | 0.015 | drive-bandas-salariales | Bandas salariales > Alcance |
| 3 | 0.015 | drive-bandas-salariales | Bandas salariales > Bonus |

## 4. Cambio de permisos

`syncPermissions("drive-bandas-salariales", ["empleados"])` y se repite la búsqueda.

### Con ["empleados"]

**Densa (distancia: menor es mejor)**

| # | Puntuación | Documento | Sección |
|---|---|---|---|
| 1 | 0.593 | drive-bandas-salariales | Bandas salariales > Bandas por puesto |
| 2 | 0.813 | drive-tarifas-descuentos | Tarifas y descuentos > Cuotas mensuales |
| 3 | 0.817 | drive-bandas-salariales | Bandas salariales > Bonus |

**Palabras clave (ts_rank: mayor es mejor)**

| # | Puntuación | Documento | Sección |
|---|---|---|---|
| 1 | 0.030 | drive-bandas-salariales | Bandas salariales > Bandas por puesto |
| 2 | 0.019 | wiki-normas-sala | Normas de uso de la sala de musculación > Acceso |
| 3 | 0.015 | wiki-politica-reservas | Política de reservas de clases dirigidas > Faltas y penalizaciones |

## Repetir la ingesta

Documentos sin cambios: 14. Embeddings generados: 0.
