# MEMORY.md — ComunApp v1

> Memoria inter-sprint. Actualizar al cerrar cada sprint o cambio relevante.
> **Última actualización:** 2026-12-07 · Sprint R-38/R-35 cerrado: historial de pagos aprobados de jornadas cerradas en `/jornadas/bombonas/historial` y congelación de revisiones al cerrar (`409 JORNADA_CERRADA`); antes en el día, totales agregados, PDF de aprobados y `calle` persistida (R-39).

---

## Identidad

ComunApp v1: plataforma de gestión comunitaria (comunidades, calles, viviendas, habitantes) para Venezuela.
Stack: Node.js ESM + Express 4 + Mongoose 8 + Zod 3; React 18 + Vite 6 + Tailwind 3 + TanStack Query v5 + Zustand 5 + RHF/Zod. **pnpm obligatorio.**
Backend: `Route -> authenticate/authorize -> validate(Zod) -> Controller -> Service (singleton) -> Model -> JSON`. Sin capa repository ni container DI.

## Roles y alcance

| Rol | Alcance |
|---|---|
| `admin` | Global |
| `JEFE_COMUNIDAD` | Su comunidad; lectura de habitantes; gestiona `LIDER_CALLE` |
| `LIDER_CALLE` | Su comunidad + su calle; CRUD de habitantes de su calle |

## Estado actual (2026-12-07)

- **Auth:** login por email/cédula, refresh con rotación atómica y `jti`, logout con blacklist, `/me`, cookies `httpOnly` + access token en body, rate limiting. El refresh solo viaja por cookie; el frontend mantiene el access en memoria (R-03 resuelto).
- **Usuarios:** CRUD con scoping para `JEFE_COMUNIDAD` (solo `LIDER_CALLE` de su comunidad), soft delete, cédula inmutable.
- **Comunidades:** CRUD admin, soft delete, resumen, validación de duplicados; lectura con scoping para `JEFE_COMUNIDAD` (R-01 resuelto).
- **Habitantes:** CRUD con scoping por comunidad/calle, unicidad de cédula por comunidad, carga masiva admin (máx. 500; 207 parcial), vistas casas/listado y export PDF.
- **Bombonas (backend):** jornadas por comunidad, una activa por comunidad, casas agrupadas por calle, precios en céntimos, registro idempotente y revisión. Comprobantes JPG/PNG a Cloudinary `authenticated`; Mongo guarda URL/metadatos, no bytes. Requiere Mongo replica set/sharded. Desde 2026-11-10 `GET /pagos` acepta filtro exacto `calle` y `GET /pagos/calles?jornadaId=` devuelve las calles de la jornada con scoping.
- **Dashboard:** métricas por rol. **Auditoría:** logs de escritura (solo admin). **Perfil:** datos propios y cambio de contraseña.
- **Frontend:** temas por variables CSS (`default`, `emerald`, `matrix`), layout responsive, TanStack Query, RHF+Zod, toasts y export PDF. Auth sin persistencia; la ruta pública Bombonas evita bootstrap de sesión, usa cliente sin Authorization, consume jornada real, agrupa calle/casa, optimiza JPG/PNG y envía con idempotencia.
- **Jornadas/Bombonas admin:** nueva ruta `/jornadas/bombonas` protegida por `RoleRoute` (`admin`, `JEFE_COMUNIDAD`). Sidebar con grupo expandible; admin elige comunidad y jefe queda fijo a la suya. Crear/cerrar jornada en modales reutilizables, tarjeta de jornada con enlace público copiable, filtros server-side estado/calle/búsqueda, tabla paginada y detalle de pago con comprobante visible en modal ampliado y revisión. Desde 2026-12-07 muestra total recaudado y cantidad de aprobados con `totales` del backend (agregación, nunca recalculado en cliente), exporta el listado de aprobados a PDF bajo demanda (`jspdf` ya instalado), filtra por calle con opciones reales y corrige el detalle (calle, solo tipos solicitados, cierre automático del modal). Precios solo lectura. El historial de jornadas cerradas vive en `/jornadas/bombonas/historial`: solo pagos aprobados, totales del backend, filas paginadas (`estado=verificado`), PDF bajo demanda con `incluirPagos=true` y detalle en solo lectura que detecta el comprobante purgado antes de firmar una URL.
- **Pruebas:** backend 61/61 (`pnpm test`, 8 suites); frontend 51/51 (`pnpm test` con Vite SSR, 12 suites) y `pnpm build` correcto. El usuario confirmó la subida real a Cloudinary; falta el flujo administrativo completo contra Mongo/backend (exportación PDF real y decisión sobre el backfill de `calle`). El build conserva warnings preexistentes de Browserslist/chunk.

## Decisiones vigentes

- `req.user` solo contiene `{ id, role }`; los servicios releen la BD para `comunidad`, `calle` y `estado`.
- `comunidad`, `calle` y `registradoPor` nunca se confían del body (excepto `admin` al crear habitantes con `comunidad`/`calle`).
- `User` y `Comunidad` usan soft delete; `Habitante` usa borrado físico (contrato actual).
- Cédula de usuario inmutable; cédula de habitante opcional y única por comunidad (validación de servicio).
- Listas: `{ <colección>, pagination }`; mutaciones: `{ message, <entidad> }`; errores: `{ success: false, message, code? }`.
- Auditoría global en `POST/PUT/PATCH/DELETE`; body saneado; fire-and-forget.
- Rotación de refresh con `jti` único y consumo atómico en `TokenBlacklist`; el TTL fijo de 8 h exige que `JWT_REFRESH_EXPIRES` no sea mayor.
- El refresh solo viaja por cookie `HttpOnly`; el frontend no persiste tokens. En iOS cross-site sin cookie se exige login al expirar el access token (decisión aprobada del usuario).
- R-03 backend/frontend debe desplegarse en una sola ventana; el backend cookie-only no es compatible con el frontend anterior.
- Jornadas/Bombonas admin: `admin` elige comunidad en la UI; `JEFE_COMUNIDAD` queda fijo a la suya y el payload de creación omite `comunidad` (el backend la deriva). Los precios se muestran en solo lectura; editar precios sigue como deuda (R-34), mientras historial de jornadas cerradas y constancia de aprobados quedaron implementados (R-35/R-38). Cerrar congela los aprobados: `reviewPago` rechaza cualquier revisión con `409 JORNADA_CERRADA` antes de la idempotencia y no hay colección de snapshot (la constancia es una consulta sobre los datos existentes).
- Los totales de aprobados (`cantidad`, `totalCentavos`, `bombonas`) los calcula el backend por agregación; el cliente solo los pinta. La exportación pide filas con `incluirPagos=true` bajo acción del usuario y está capada a 2000 filas, sin afectar los totales.
- Comprobante de Bombonas: la URL firmada se muestra inline en un modal ampliado; no se abre pestaña nueva ni se fuerza descarga. La firma omite `attachment` y conserva TTL de 5 minutos y scoping (R-30).
- Las rutas nuevas usan `RoleRoute`; las guardas antiguas con toast en render no se refactorizaron en este sprint (R-07/R-36).
- `backend_api_guide.md` y `README.md` fueron reescritos y sincronizados el 2026-11-04; la verdad sigue siendo el código.

## Riesgos y deudas conocidas

> Registro completo con impacto, remediación y plan por fases: [`documentacion/riesgos_pendientes.md`](./documentacion/riesgos_pendientes.md).

- **R-01 (P0, seguridad):** resuelto el 2026-11-04. `JEFE_COMUNIDAD` solo lista/lee su comunidad; acceso cruzado → `403`; resumen valida antes de contar.
- **R-02 (P0, seguridad):** resuelto el 2026-11-04. El refresh presentado se consume atómicamente y se rechaza su reuso/concurrencia; cada refresh lleva `jti` único.
- **R-03 (P0, seguridad):** resuelto el 2026-11-04. Refresh solo por cookie `HttpOnly`, access en memoria, `localStorage` heredado eliminado y fallback iOS validado por prueba automatizada de ausencia de cookie.
- **R-04 (P1, seguridad):** `$regex` construido con entrada del usuario en comunidades/habitantes.
- **R-05 (P1, integridad):** cédula de habitante sin índice único compuesto; riesgo de carrera.
- **R-06 (P1, seguridad):** CSRF con cookies `sameSite: 'none'` y fallback de cookie.
- **R-07 (P1, parcial):** `RoleRoute` ya existe y cubre `/jornadas/*`; las páginas antiguas conservan guardas locales con `toast.error` en render hasta migrarlas (R-36).
- **R-08 (P1, parcial):** backend 61/61 (8 suites) y frontend 51/51 (12 suites) con `node --test`; faltan lint y pruebas HTTP/integración.
- **R-09 (P2, rendimiento):** `HabitantesPage` usa `limit=9999` y pagina en cliente.
- **R-10 (P2, contrato):** `/auth/login` devuelve `id`; `/auth/me` y los CRUD devuelven `_id`.
- **R-11 a R-20:** contrato de auditoría, límites de paginación, modelo implícito, código muerto, configuración, idempotencia, errores de campo, sanitización anidada, revocación al cambiar contraseña y duplicados de comunidad. Ver registro.
- **R-21 (documentación):** resuelto el 2026-11-04.
- **R-22 (P1, parcial):** límites por IP/comunidad, honeypot, validación y claves idempotentes ya aplicados; store es local por proceso y falta antibot/CAPTCHA adaptativo.
- **R-23 (P1):** resuelto el 2026-11-05; backend calcula el total y guarda snapshot en céntimos con pruebas.
- **R-24 (P1, parcial):** comprobantes JPG/PNG en Cloudinary `authenticated`, firma/tamaño validados y cleanup a 60 días preparado; no hay antivirus. Evaluar Cloudinary Perception Point (plan/coste) y falta smoke en cuenta real.
- **R-25 (P2, parcial):** se publican casas agrupadas por calle y datos Pago Móvil (titular, teléfono, documento); confirmar consentimiento/minimización.
- **R-26:** resuelto el 2026-11-09: `/publico/*` no espera bootstrap ni dispara chequeos de auth.
- **R-27 (P1):** confirmar MongoDB replica set/sharded para transacciones; índices críticos se crean antes de `listen`.
- **R-28 (P2, parcial):** comprobantes ya no se persisten en Mongo, pero el buffer de hasta 5 MiB vive temporalmente en RAM; evaluar streaming si aumenta concurrencia.
- **R-29:** resuelto: API pública agrupa casas por calle y exige `calle + numeroCasa`.
- **R-30 (P2, residual):** URL Cloudinary firmada puede compartirse durante 5 minutos; el plan Free consume créditos por almacenamiento/bandwidth.
- **R-31 (P2):** compensación de upload es best-effort; un fallo simultáneo de Mongo y Cloudinary puede dejar un asset huérfano que el cleanup por pagos no encontrará.
- **R-32:** resuelto el 2026-11-09: el formulario público consume la API, selecciona calle/casa, envía JPG/PNG comprimido y usa `Idempotency-Key`.
- **R-33 (P2):** cleanup 60 días preparado en dry-run, pero falta programar scheduler de despliegue; sin él no se borran automáticamente assets vencidos.
- **R-34 (P2, producto):** edición de precios de una jornada activa no soportada; la UI solo informa. Requiere endpoint, auditoría y validación de jornada activa.
- **R-35 (P2, producto):** resuelto el 2026-12-07. Ruta `/jornadas/bombonas/historial` con selector de jornadas cerradas (`activa=false`, `limit 50`) y constancia de pagos aprobados.
- **R-36 (P3, UX/seguridad):** migrar las guardas antiguas de rol a `RoleRoute`; solo `/jornadas/*` la usa por ahora. Es la remediación pendiente de R-07.
- **R-37 (P3, consistencia):** `loginSchema.password` exige mínimo 6 y `User`/creación exigen 8; no es vulnerabilidad, pero confunde y consume un `bcrypt.compare` inútil. Alinear requiere aprobación.
- **R-38 (P2, producto):** resuelto el 2026-12-07. Cerrar congela los aprobados (`409 JORNADA_CERRADA` en revisión) y la constancia es una consulta sin snapshot en `/jornadas/bombonas/historial`.
- **R-39 (P2, integridad):** resuelto el 2026-12-07. `PagoBombona` no declaraba `calle` y Mongoose la descartaba por `strict`, rompiendo filtro, búsqueda y detalle; ahora es opcional con índice, y los 9 pagos históricos sin calle se recuperaron con el backfill aplicado el 2026-12-07 (0 ambiguos).

## Próximos pasos recomendados

1. Desplegar backend+frontend de R-03 en la misma ventana; no desplegar el backend cookie-only con el frontend anterior.
2. Remediar P1 de backend: **R-04**, **R-05** y **R-06**. En frontend, la migración de guardas de **R-07/R-36**; **R-08** queda como ampliación de lint y pruebas HTTP.
3. Ampliar la suite de pruebas y añadir lint; paginación server-side (**R-09**, **R-12**).
4. Resolver P2/P3 restantes según [`documentacion/riesgos_pendientes.md`](./documentacion/riesgos_pendientes.md).
5. Configurar credenciales Cloudinary en backend y, cuando corresponda, scheduler para el cleanup (R-33). Antes de producción atender R-22, R-24, R-27, R-30/R-31 y confirmar consentimiento de Pago Móvil.
6. Probar manualmente el flujo Jornadas/Bombonas con backend y Mongo reales: crear jornada, copiar enlace público, registrar pago, verificar/rechazar, comprobar total recaudado y exportar el PDF de aprobados; revisar el historial de una jornada cerrada y su detalle en solo lectura; decidir si se ejecuta `pnpm bombonas:backfill-calle --apply`. Abordar R-34 cuando producto lo priorice.

## Referencias

[`AGENTS.md`](./AGENTS.md) · [`.agents/rules/`](./.agents/rules/) · [`PROJECT_CONTEXT.md`](./PROJECT_CONTEXT.md) · [`conocimiento_back.md`](./conocimiento_back.md) · [`conocimiento_front.md`](./conocimiento_front.md) · [`backend_api_guide.md`](./backend_api_guide.md) · [`documentacion/riesgos_pendientes.md`](./documentacion/riesgos_pendientes.md) · [`documentacion/implementado_backend.md`](./documentacion/implementado_backend.md) · [`documentacion/implementado_frontend.md`](./documentacion/implementado_frontend.md) · `documentacion/local/` (no versionado).
