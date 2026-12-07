# Jornadas/Bombonas admin: totales, exportación PDF y correcciones de detalle

Módulo: `bombonas`. Capas: backend (T1, T2, T7) y frontend (T3-T6), en ese orden.
Rama: `feat/bombonas-admin-totales`.

## Specs

**S1 — Total recaudado.** "en la vista administrativa de bombonas deberia mostrar un total recaudado segun la cantidad de pagos aprobados". Aprobado = `estado === "verificado"`. El monto se calcula en el backend sumando `totalCentavos` de los pagos aprobados de la jornada; el frontend nunca recalcula.

**S2 — Exportación del listado de aprobados.** "debe permitir exportar el listado de pagos aprobados en un excel, con una columna de enumeracion, luego numero de casa y calle, Nombre del pagador, referencia, fecha de pago, una columa de bombonas que tenga 3 sub columnas segun tipo de bombona y en la columna que corresponda colocar la cantidad por tipo, luego el total. al final del listado si colocar la sumatoria de todos los pagos. el listado exclusivamente de los pagos aprobados."
Decisión posterior del usuario sobre el formato: "genera el listado exportado en pdf, no instalemos nada nuevo por ahora" y "usa jspdf que ya esta instalado, no te preocupes por excel por ahora". El PDF conserva todas las columnas, sub-columnas por tipo, enumeración y la fila final de sumatoria.

**S3 — Calle en el detalle.** "en el detalle de pago aparece como undefined el numero de la calle al lado del numero de la casa". Causa raíz verificada: `pagoBombonaSchema` no declara `calle`, por lo que Mongoose descarta el valor que sí escribe `bombona.service.js:455`. Se corrige en el modelo, no en la vista.

**S4 — Solo tipos solicitados.** "en el mismo detalle tambien tiene una seccion con 3 cuadros que muestran la cantidad de bombonas, seria bueno que solo muestre la cantidad y tipo de bombona que se solicito, para no tener cuadros marcando 0 innecesariamente".

**S5 — Cierre del modal.** "al aprobar o rechazar el pago queda abierto el modal, deberia cerrarse automaticamente".

**S6 — Filtro de calle.** "y tiene un filtro de calle pero no tiene opciones, supono que es porque en las comunas ninguna muestra nro de calle, y el que dice calle/casa solo dice el nro de la casa". Misma causa raíz que S3: `PagoBombona.distinct("calle")` devuelve vacío porque el campo no existe en el esquema.

**S7 — NO IMPLEMENTAR EN ESTE SPRINT.** "al cerrar la jornada debe quedar un historial de pagos, solo pagos aprobados, que queden como constancia nada mas, pero para otro sprint." Solo se registra como deuda en `documentacion/riesgos_pendientes.md` y en `## Log`.

## Contrato acordado

`GET /api/bombonas/pagos/aprobados?jornadaId=<ObjectId>` — solo `admin` y `JEFE_COMUNIDAD`; el jefe solo su comunidad (`403 FORBIDDEN` en acceso cruzado); `404 JORNADA_NOT_FOUND`.

```json
{
  "pagos": [ /* mismo shape que serializePayment, orden createdAt ASC, máx. 2000 */ ],
  "totales": {
    "cantidad": 12,
    "totalCentavos": 123456,
    "total": 1234.56,
    "moneda": "VES",
    "bombonas": { "grande": 3, "mediana": 5, "pequena": 2 }
  },
  "truncado": false
}
```

- `totales` se calcula con agregación sobre **todos** los aprobados, independiente del tope de filas.
- `truncado: true` cuando hay más de 2000 aprobados; en ese caso `pagos` trae los 2000 más antiguos y `totales` sigue siendo completo.
- Solo `estado: "verificado"`.
- Refinamiento de implementación (L5): la query admite `incluirPagos` (`"true"`/`"false"`, por defecto `false`) y el schema es `strict`; sin él la respuesta devuelve `pagos: []` y solo los totales.

## Tasks

| ID | Spec | Ruta | Capa | Commit | Estado |
|---|---|---|---|---|---|
| T1 | S3, S6 | Persistir `calle` en `PagoBombona` (campo opcional + índice `{jornada, calle}`) | backend | `fix(bombonas): persistir la calle del pago` | ✅ Hecho |
| T2 | S1, S2 | Endpoint `GET /bombonas/pagos/aprobados` con totales agregados | backend | `feat(bombonas): endpoint de aprobados con totales` | ✅ Hecho |
| T7 | S3, S6 | Script de backfill de `calle` histórica, dry-run por defecto | backend | incluido en T1 | ✅ Hecho (ejecutado: 9 actualizados) |
| T3 | S1 | Mostrar total recaudado y cantidad de aprobados en la vista admin | frontend | `feat(jornadas): mostrar total recaudado` | ✅ Hecho |
| T4 | S2 | Exportación PDF de aprobados con sub-columnas y sumatoria | frontend | `feat(jornadas): exportar aprobados a PDF` | ✅ Hecho |
| T5 | S3, S4, S5 | Detalle: calle correcta, solo tipos solicitados, cierre del modal | frontend | `fix(jornadas): corregir detalle de pago` | ✅ Hecho |
| T6 | S6 | Filtro de calle con opciones y etiqueta calle/casa en la tabla | frontend | `fix(jornadas): filtro de calle y etiqueta de ubicacion` | ✅ Hecho |

## Log

**L1 (2026-12-07, pedido original del usuario, verbatim).**
"siempre haz commit cuando consideres haber terminado, si hay que corrigir algo te digo, asi que haz el commit de una vez por favor. deja registrado los hallazgos, en este momento quiero atacar unos hallazgos de lo ya visible. en la vista administrativa de bombonas deberia mostrar un total recaudado segun la cantidad de pagos aprobados, tambien, debe permitir exportar el listado de pagos aprobados en un excel, con una columna de enumeracion, luego numero de casa y calle, Nombre del pagador, referencia, fecha de pago, una columa de bombonas que tenga 3 sub columnas segun tipo de bombona y en la columna que corresponda colocar la cantidad por tipo, luego el total. al final del listado si colocar la sumatoria de todos los pagos. el listado exclusivamente de los pagos aprobados. otro detalle que encontre es que en el detalle de pago aparece como undefined el numero de la calle al lado del numero de la casa, en el mismo detalle tambien tiene una seccion con 3 cuadros que muestran la cantidad de bombonas, seria bueno que solo muestre la cantidad y tipo de bombona que se solicito, para no tener cuadros marcando 0 innecesariamente. al aprobar o rechazar el pago queda abierto el modal, deberia cerrarse automaticamente. y tiene un filtro de calle pero no tiene opciones, supongo que es porque en las comunas ninguna muestra nro de calle, y el que dice calle/casa solo dice el nro de la casa. realiza tu plan de implementacion y procede con la correccion"

**L2 (2026-12-07, cambio de formato de exportación).**
"genera el listado exportado en pdf, no instalemos nada nuevo por ahora" · "usa jspdf que ya esta instalado, no te preocupes por excel por ahora".
Decisión: S2 se implementa en PDF con `jspdf` + `jspdf-autotable`. Prohibido añadir dependencias nuevas.

**L3 (2026-12-07, alcance diferido).**
"luego de terminar este sprint debemos implementar una nueva funcionalidad. al cerrar la jornada debe quedar un historial de pagos, solo pagos aprobados, que queden como constancia nada mas, pero para otro sprint."
Decisión: S7 queda fuera de alcance; se registra como deuda con su propio spec para el próximo sprint.

**L4 (2026-12-07, causa raíz verificada).**
`pagoBombonaSchema` (`backend/src/modules/bombonas/pagoBombona.model.js:34-81`) no declara `calle`; `bombona.service.js:455` lo escribe y Mongoose lo descarta por `strict`. `serializePayment` (`:44`) lee `payment.calle` → `undefined`. `getCallesPorJornada` (`:586`) hace `distinct("calle")` → `[]`. Una sola causa explica S3 y S6, y también que el filtro `calle` y la búsqueda nunca coincidan. Consecuencia: los pagos históricos **no** tienen la calle almacenada; el backfill de T7 es best-effort y debe correr en dry-run antes de cualquier `--apply`.

**L5 (2026-12-07, cierre del sprint: implementación T1-T7).**

- **Backend (T1, T2, T7).** `PagoBombona.calle` declarado como string opcional (`trim`, `maxlength 120`, `default null`) con índice `{ jornada: 1, calle: 1 }`, y `GET /bombonas/pagos/aprobados` implementado con `listPagosAprobados` + `PAGOS_APROBADOS_MAX = 2000`, ruta registrada antes de `/pagos/:id` (con prueba que fija ese orden). Scoping: `admin` global, `JEFE_COMUNIDAD` solo su comunidad (`403 FORBIDDEN` en acceso cruzado), jornada inexistente `404 JORNADA_NOT_FOUND`. `totales` proviene de una agregación sobre todos los `verificado`, así que el tope de filas no altera sumatorias.
- **Refinamiento `incluirPagos`.** El contrato acordado asumía que la respuesta siempre traía las filas; al implementar se añadió `incluirPagos` (`"true"`/`"false"`, opcional, por defecto `false`, schema `strict`) para que el panel de totales no descargue hasta 2000 pagos en cada carga. Fue necesario por el mismo motivo que R-09/R-12: sin el flag, la vista administrativa pagaba el costo de listar filas que solo se usan al exportar. Con `incluirPagos=false` la respuesta devuelve `pagos: []` y los `totales` completos; la exportación pide las filas bajo demanda con `incluirPagos=true`.
- **Backfill (T7).** `pnpm bombonas:backfill-calle` (`backend/scripts/backfill-pago-calle.js`) creado en dry-run por defecto, `--apply` para escribir, resolución desde `Habitante` por `comunidad` + `numeroCasa`, reporte de ambiguos y sin coincidencia, tope de 10000 evaluados por ejecución. **Ejecutado el 2026-12-07 con autorización explícita del usuario:** dry-run `evaluados=9, resolubles=9, ambiguos=0, sin coincidencia=0`; `--apply` actualizó 9 documentos; dry-run posterior `evaluados=0`.
- **Frontend (T3-T6).** `usePagosAprobados` como consulta ligera de estadísticas; total recaudado y cantidad de aprobados pintados desde los `totales` del backend, nunca recalculados. Exportación PDF con `jspdf` + `jspdf-autotable` (A4 horizontal, sin dependencias nuevas): `#`, `Casa / Calle`, `Pagador`, `Referencia`, `Fecha de pago`, `Bombonas` (`Grande`/`Mediana`/`Pequeña`), `Total` y fila final `TOTAL`, solo aprobados. Detalle con `formatUbicacion` (“calle no registrada”), solo tipos con cantidad mayor que cero y cierre automático tras verificar o rechazar. El filtro de calle se puebla desde `GET /bombonas/pagos/calles`, ya funcional al persistirse el campo.
- **Evidencia.** Backend `cd backend && pnpm test` → 57/57 OK en 7 suites. Frontend `cd frontend && pnpm test` → 43/43 OK en 10 suites; `cd frontend && pnpm build` → OK, 521 módulos, solo los warnings preexistentes de Browserslist/chunk >500 kB. No se ejecutó smoke HTTP contra Mongo real ni se probó el PDF con datos reales.
- **Deuda registrada.** R-39 resuelto (calle persistida) con la salvedad de los pagos históricos; R-38 registra S7 como deuda de producto para otro sprint. Documentación sincronizada: `backend_api_guide.md`, `PROJECT_CONTEXT.md`, `MEMORY.md`, `conocimiento_back.md`, `conocimiento_front.md`, `documentacion/implementado_*.md`, `documentacion/riesgos_pendientes.md` y `.agents/rules/regla_documentacion.md`.
