# Historial de pagos aprobados al cerrar la jornada (R-38)

Módulo: `bombonas`. Capas: backend (T1, T2) y frontend (T3, T4, T5), en ese orden.
Rama: `feat/bombonas-historial-aprobados`.

## Specs

**S1 — Constancia de aprobados.** "al cerrar la jornada debe quedar un historial de pagos, solo pagos aprobados, que queden como constancia nada mas, pero para otro sprint". Aprobado = `estado === "verificado"`. La constancia muestra **solo** pagos aprobados de una jornada cerrada; no incluye pendientes ni rechazados.

**S2 — El comprobante puede desaparecer.** "la imagen no importa que se borre, ya luego de ese tiempo no es necesaria". La constancia es el registro del pago (pagador, referencia, montos, cantidades, fecha), no la imagen. Que el asset de Cloudinary se elimine a los 60 días no invalida la constancia.

## Decisiones

**D1 — La constancia se congela al cerrar.** `reviewPago` hoy solo impide cambiar un pago que ya salió de `pendiente` (`PAGO_YA_REVISADO`). Un pago **pendiente** de una jornada cerrada todavía se puede aprobar después del cierre, y eso cambiaría el conjunto de aprobados. Se rechaza con `409 JORNADA_CERRADA` cuando la jornada del pago no está activa. El chequeo va **antes** de la lógica de idempotencia: sobre una jornada cerrada no se acepta ninguna revisión, tampoco un reintento.

**D2 — No se duplica el dato.** Los pagos `verificado` ya son inmutables y la jornada cerrada conserva sus pagos. Con D1 el conjunto de aprobados queda fijo: la constancia es una **consulta**, no una colección nueva ni una copia. Crear un snapshot obligaría a mantener dos verdades y a una sincronización que hoy no aporta nada.

**D3 — La UI vive en una ruta propia.** `/jornadas/bombonas/historial`, bajo la misma guarda `RoleRoute` (`admin`, `JEFE_COMUNIDAD`). Selector de jornada cerrada alimentado por `GET /bombonas/jornadas?activa=false` (ya existe, con scoping). Reutiliza la exportación PDF de aprobados que ya funciona para cualquier jornada.

**D4 — Sin acciones de revisión sobre una jornada cerrada.** El detalle de pago oculta verificar/rechazar cuando la jornada está cerrada; el backend además lo rechaza (D1). Si el comprobante ya fue purgado, el detalle lo dice sin intentar firmar una URL.

## Contrato

`PATCH /api/bombonas/pagos/:id/revision` sobre un pago de una jornada con `activa: false` responde `409 { success: false, message, code: "JORNADA_CERRADA" }`. Sin otros cambios de contrato: la consulta usa endpoints existentes (`GET /bombonas/jornadas?activa=false`, `GET /bombonas/pagos/aprobados?jornadaId=&incluirPagos=true`).

## Tasks

| ID | Spec | Ruta | Capa | Estado |
|---|---|---|---|---|
| T1 | S1, D1 | Rechazar la revisión de pagos de una jornada cerrada (`409 JORNADA_CERRADA`) | backend | Hecho (2026-12-07) |
| T2 | S1, D1 | Pruebas de la congelación y de la regresión sobre jornada activa | backend | Hecho (2026-12-07) |
| T3 | S1, D3 | Ruta `/jornadas/bombonas/historial`, enlace en el sidebar y selector de jornada cerrada | frontend | Hecho (2026-12-07) |
| T4 | S1, D3 | Tabla de aprobados con totales y exportación PDF reutilizada | frontend | Hecho (2026-12-07) |
| T5 | D4 | Detalle de pago en solo lectura para jornada cerrada y comprobante purgado | frontend | Hecho (2026-12-07) |
| T6 | — | Documentación y cierre de R-38/R-35 | docs | Hecho (2026-12-07) |

## Log

**L1 (2026-12-07, pedido original, verbatim).**
"luego de terminar este sprint debemos implementar una nueva funcionalidad. al cerrar la jornada debe quedar un historial de pagos, solo pagos aprobados, que queden como constancia nada mas, pero para otro sprint."

**L2 (2026-12-07, decisión sobre el comprobante, verbatim).**
"la imagen no importa que se borre, ya luego de ese tiempo no es necesaria. Arma el sprint para r-38"

**L3 (2026-12-07, hallazgo que fundamenta D1).**
`reviewPago` (`backend/src/modules/bombonas/bombona.service.js:685-731`) solo bloquea cambios cuando `payment.estado !== "pendiente"` (`PAGO_YA_REVISADO`). No consulta `jornada.activa`, así que un pago pendiente de una jornada cerrada puede aprobarse después del cierre y alterar la constancia.

**L4 (2026-12-07, implementación y cierre).**
- Backend: `reviewPago` carga la jornada del pago tras el scoping de comunidad y, antes de la rama de idempotencia, rechaza cualquier revisión sobre jornada cerrada con `409 JORNADA_CERRADA` («La jornada está cerrada y sus pagos ya no se pueden revisar.»); la jornada inexistente sigue en `404 JORNADA_NOT_FOUND` y la jornada activa no cambia. Sin colección de snapshot (D2): la constancia es una consulta sobre `PagoBombona`. Pruebas en `backend/test/bombona.service.test.js`.
- Frontend: ruta `/jornadas/bombonas/historial` bajo `RoleRoute` (`admin`, `JEFE_COMUNIDAD`), hijo "Historial" en el grupo Jornadas del sidebar, `JornadasHistorialPage.jsx` y `JornadaCerradaCard.jsx`; hook `useJornadasCerradas` (`activa=false`, `limit: 50`, preselección de la más reciente); totales desde `GET /bombonas/pagos/aprobados?jornadaId=` y filas desde `GET /bombonas/pagos?jornadaId=&estado=verificado`; PDF reutilizado bajo demanda con `incluirPagos=true`; `PagoDetalleModal` con `soloLectura` y detección de comprobante purgado antes de firmar URL; helpers `buildJornadaCerradaLabel`, `buildJornadasCerradasParams`, `isComprobanteDisponible`; `JORNADA_CERRADA` mapeado en `bombonaErrors.js`; PDF con «· Cerrada el <fecha>» cuando hay `fechaCierre`; `PagosTable` con `emptyTitle`/`emptyMessage` opcionales y defaults previos.
- Evidencia: backend 61/61 en 8 suites; frontend 51/51 en 12 suites; `pnpm build` correcto.
- Cierre: R-38 y R-35 marcados como resueltos en `documentacion/riesgos_pendientes.md`; documentación sincronizada (`backend_api_guide.md`, `PROJECT_CONTEXT.md`, `MEMORY.md`, `conocimiento_back.md`, `conocimiento_front.md`, `documentacion/implementado_backend.md`, `documentacion/implementado_frontend.md`, este archivo).
