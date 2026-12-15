# Implementado — Backend

> Registro cronológico de implementaciones, refactorizaciones y auditorías del backend.
> La verdad es el código; este archivo resume la evidencia. Para decisiones durables, ver [`conocimiento_back.md`](../conocimiento_back.md).

---

## 2026-12-07 — Bombonas: constancia de aprobados y congelación de revisiones al cerrar (R-38)

- **Objetivo:** garantizar que el conjunto de pagos aprobados de una jornada quede fijo al cerrarla (S1/D1 del sprint R-38), para que la constancia de aprobados sea una consulta sobre datos existentes y no pueda alterarse después del cierre.
- **Archivos:** `backend/src/modules/bombonas/bombona.service.js`; `backend/test/bombona.service.test.js`; `backend_api_guide.md`; `PROJECT_CONTEXT.md`; `conocimiento_back.md`; `MEMORY.md`; `documentacion/riesgos_pendientes.md`; `documentacion/implementado_backend.md`; `odd/tasks/bombonas-historial-constancia.md`.
- **Cambios:**
  - `reviewPago` carga la jornada del pago después del scoping de comunidad y, **antes** de la lógica de idempotencia, rechaza toda revisión sobre una jornada cerrada con `409 JORNADA_CERRADA` («La jornada está cerrada y sus pagos ya no se pueden revisar.»). Antes solo se bloqueaba cambiar un pago que ya había salido de `pendiente` (`409 PAGO_YA_REVISADO`), así que un pago pendiente de una jornada cerrada podía aprobarse después del cierre.
  - El chequeo va antes de la rama idempotente: sobre una jornada cerrada tampoco se acepta un reintento del mismo estado final. Una jornada inexistente conserva `404 JORNADA_NOT_FOUND`.
  - Las revisiones sobre una jornada activa no cambian: actualización, devolución idempotente del mismo estado y `409 PAGO_YA_REVISADO` para el estado opuesto.
  - **Decisión registrada (D2):** no se crea colección ni snapshot de constancia. Los pagos `verificado` ya son inmutables y, con D1, el conjunto de aprobados queda congelado al cerrar, así que la constancia es una consulta sobre los datos existentes.
- **Verificación:** `node --check` en los archivos tocados; `cd backend && pnpm test` → 61/61 OK en 8 suites, con casos nuevos de rechazo sobre jornada cerrada (incluido el reintento idempotente) y de regresión sobre jornada activa. No se ejecutó smoke HTTP contra Mongo real.
- **Riesgos / deudas:** R-38 y R-35 quedan resueltos con este sprint. No hay copia histórica separada: si en el futuro se necesitara una constancia inmutable frente a cambios del modelo, habría que introducir un snapshot explícito. La revisión de pagos de una jornada cerrada queda deshabilitada para siempre por diseño.

---

## 2026-12-07 — Bombonas: `calle` persistida, aprobados con totales y backfill

- **Objetivo:** corregir la pérdida de la calle en los pagos de bombonas y exponer los totales de pagos aprobados que consume la vista administrativa, sin cambiar los contratos existentes de jornadas ni de revisión.
- **Archivos:** `backend/src/modules/bombonas/pagoBombona.model.js`; `bombona.service.js`; `bombona.controller.js`; `bombona.routes.js`; `bombona.validation.js`; `backend/scripts/backfill-pago-calle.js` (nuevo); `backend/package.json`; `backend/test/bombona.service.test.js`; `backend_api_guide.md`; `PROJECT_CONTEXT.md`; `conocimiento_back.md`; `MEMORY.md`; `documentacion/riesgos_pendientes.md`; `documentacion/implementado_backend.md`.
- **Cambios:**
  - **Causa raíz (R-39):** `pagoBombonaSchema` no declaraba `calle`, así que Mongoose descartaba en silencio el valor que `bombona.service.js` ya escribía al registrar el pago. Consecuencias: el filtro `calle` de `GET /pagos` nunca coincidía, `GET /pagos/calles` devolvía `[]` porque `distinct("calle")` no encontraba el campo, y el detalle pintaba `undefined` junto al número de casa.
  - `PagoBombona.calle` pasa a ser un string opcional (`trim`, `maxlength 120`, `default null`) y se añade el índice `{ jornada: 1, calle: 1 }` que sirve al filtro y a los totales por jornada. No se rellena nada retroactivamente: los pagos anteriores **no** tienen la calle guardada y la UI los muestra como “calle no registrada”.
  - Nuevo `GET /bombonas/pagos/aprobados` (solo `admin` y `JEFE_COMUNIDAD` con scoping): query `jornadaId` obligatorio e `incluirPagos` opcional con `"true"`/`"false"` (schema `strict`, por defecto `false`). Responde `{ pagos, totales, truncado }`; `totales` sale de una agregación sobre **todos** los pagos `verificado`, así que no depende del tope de filas `PAGOS_APROBADOS_MAX` (2000). `pagos` solo se llena con `incluirPagos=true`, ordenado por `createdAt` ASC y capado a 2000; `truncado` es `true` si la cantidad agregada supera el tope.
  - La ruta `/pagos/aprobados` se registra antes de `/pagos/:id` para que `aprobados` no se parsee como ObjectId; hay una prueba que fija ese orden.
  - Nuevo script `pnpm bombonas:backfill-calle` (`scripts/backfill-pago-calle.js`): dry-run por defecto, `--apply` escribe, resuelve la calle desde `Habitante` por la misma `comunidad` + `numeroCasa` y solo actualiza cuando hay una única calle distinta (el resto se reporta como ambiguo o sin coincidencia). **Ejecutado el 2026-12-07:** dry-run `evaluados=9, resolubles=9, ambiguos=0, sin coincidencia=0`; `--apply` actualizó 9 documentos; dry-run posterior `evaluados=0`.
- **Verificación:** `node --check` en los archivos tocados; `cd backend && pnpm test` → 57/57 OK en 7 suites, incluyendo los casos nuevos de totales, `truncado`, jornada sin aprobados, `403` de acceso cruzado y orden de rutas. No se ejecutó smoke HTTP contra Mongo real.
- **Riesgos / deudas:** el backfill de `calle` se aplicó el 2026-12-07 sobre 9 pagos históricos (todos resolubles, 0 ambiguos) y no quedaron pendientes; aun así los casos ambiguos de futuras tandas quedarían sin calle por diseño; el listado de 2000 filas es un tope duro si una jornada supera ese volumen (los totales siguen completos); el historial de pagos aprobados al cerrar la jornada queda como R-38 para otro sprint.

---

## 2026-11-16 — Bombonas: visualización inline del comprobante

- **Objetivo:** permitir que el comprobante firmado se muestre dentro del modal administrativo, sin abrir una pestaña nueva ni forzar su descarga.
- **Archivos:** `backend/src/modules/bombonas/cloudinary.service.js`; `backend/test/bombona.cloudinary.test.js`; `backend_api_guide.md`; `PROJECT_CONTEXT.md`; `conocimiento_back.md`; `documentacion/implementado_backend.md`.
- **Cambios:**
  - `generatePrivateDownloadUrl` dejó de enviar `attachment: true` a `private_download_url`; la URL sigue siendo `authenticated`, firmada y con TTL de 5 minutos.
  - La respuesta de `GET /bombonas/pagos/:id/comprobante` no cambia (`{ url, expiraEn }`); solo cambia la semántica de entrega para que el frontend pueda usarla como `src` de una imagen.
  - La prueba de Cloudinary ahora verifica la ausencia de `attachment` y conserva las aserciones de `type`, `resource_type` y `expires_at`.
- **Verificación:** `node --check` en el servicio y la prueba; `pnpm test` en `backend/` → 47/47 OK.
- **Riesgos / pendientes:** la URL firmada sigue siendo compartible durante 5 minutos (R-30). No se modifican scoping, autenticación, retención ni el contrato de la respuesta.

---

## 2026-11-10 — Bombonas: filtro por calle y catálogo de calles de la jornada

- **Objetivo:** habilitar el filtro server-side por calle en la futura pantalla administrativa de Jornadas/Bombonas, sin cambiar los contratos existentes de jornadas ni de revisión.
- **Archivos:** `backend/src/modules/bombonas/bombona.validation.js`; `bombona.service.js`; `bombona.controller.js`; `bombona.routes.js`; `backend/test/bombona.service.test.js`; `backend_api_guide.md`; `conocimiento_back.md`.
- **Cambios:**
  - `GET /bombonas/pagos` acepta `calle` opcional (1–120 caracteres) y aplica coincidencia exacta después del scoping por rol.
  - Nuevo `GET /bombonas/pagos/calles?jornadaId=<id>`: valida ObjectId, carga la jornada, aplica scoping (`admin` global; jefe solo su comunidad), consulta `distinct('calle')` de los pagos de esa jornada y devuelve `{ calles }` normalizadas, deduplicadas y ordenadas con `localeCompare('es')`.
  - La ruta `/pagos/calles` se registró antes de `/pagos/:id` para evitar colisión de parámetros.
  - Se mantienen las formas de respuesta, los códigos `JORNADA_NOT_FOUND`/`FORBIDDEN` y la auditoría existente (los GET no auditan).
- **Verificación:** `node --check` en los cuatro archivos de módulo y en la prueba; `pnpm test` en `backend/` → 47/47 OK (3 pruebas nuevas: filtro exacto, calles únicas/ordenadas y rechazo de jornada ajena sin consultar pagos).
- **Riesgos / pendientes:** el filtro por calle es exacto y depende de que la UI use el catálogo devuelto por el nuevo endpoint. Siguen fuera de alcance la edición de precios y el historial de jornadas.

---

## 2026-11-05 — Módulo Bombonas: jornadas y pagos públicos

- **Objetivo:** administrar jornadas por comunidad, aceptar pagos públicos con comprobante e idempotencia, y permitir su verificación/rechazo con scoping.
- **Archivos:** `backend/src/modules/bombonas/` (modelos, validaciones, upload, service, controller y rutas); `backend/src/server.js`; `backend/src/shared/middleware/{validate,audit.middleware,security.middleware,errorHandler}.js`; `backend/test/bombona.*.test.js`; `backend/package.json`; `backend/pnpm-lock.yaml`.
- **Cambios:**
  - Rutas privadas para jornadas y revisión de pagos; públicas para consulta de jornada/casas y alta multipart de pagos.
  - Roles `admin` global y `JEFE_COMUNIDAD` restringido a su comunidad; líderes sin acceso.
  - Precios y totales almacenados en céntimos; validación de casa, referencias únicas, jornadas activas e idempotencia UUID v4 basada en hashes.
  - Alta de pago y actualización atómica de jornada dentro de una transacción MongoDB. Índices únicos se crean al arrancar el servidor.
  - Comprobante único JPG/PNG de hasta 5 MiB, con MIME/extensión y firma binaria validados; entrega privada (posteriormente ajustada a visualización inline el 2026-11-16).
  - Limitadores específicos públicos, honeypot, CORS para `PATCH`/`Idempotency-Key`, búsqueda escapada y redacción de PII en auditoría/logs.
  - Las escrituras privadas de Bombonas exigen `Authorization: Bearer` como mitigación CSRF para este módulo.
- **Verificación:** `backend/pnpm test` → 38/38 OK; `node --check` para todos los archivos tocados; `git diff --check` OK. No se ejecutó smoke HTTP porque requiere base Mongo configurada; no se leyó `.env`.
- **Riesgos / operación en esa entrega:** R-23 resuelto; R-22/R-24/R-25 parcialmente mitigados; R-26 frontend sigue abierto; R-27/R-28/R-29 abiertos. La entrada siguiente registra la evolución de almacenamiento y resuelve R-29.

---

## 2026-11-06 — Bombonas: almacenamiento privado en Cloudinary y viviendas por calle

- **Objetivo:** sacar los bytes de comprobantes de MongoDB, preservar descarga privada y eliminar la ambigüedad de números de casa repetidos entre calles.
- **Archivos:** `backend/src/modules/bombonas/`; `backend/scripts/cleanup-bombona-comprobantes.js`; `backend/.env.example`; `backend/package.json`; `backend/test/bombona.*.test.js`; `backend/test/bombona.cloudinary.test.js`; `backend_api_guide.md`; `PROJECT_CONTEXT.md`; `conocimiento_back.md`; `README.md`; `MEMORY.md`; `documentacion/riesgos_pendientes.md`.
- **Cambios:**
  - SDK oficial Cloudinary con subida firmada, recurso `authenticated`, `backup=false`, `noindex`, IDs aleatorios segmentados por entorno/comunidad/jornada y sin nombres de archivo.
  - MongoDB guarda `secureUrl`, `publicId`, `assetId`, formato/tamaño/hash y vencimiento; no hay campo binario. Reintentos idempotentes evitan otra subida; abortos Mongo disparan borrado compensatorio best-effort.
  - La visualización autorizada devuelve JSON con URL firmada de cinco minutos, `no-store` y sin incluir URL/publicId en listados; la URL se usa para render inline sin descarga forzada.
  - Solo JPG/JPEG/PNG son aceptados. El backend valida extensión, MIME, firma y tamaño; la compresión queda para el sprint frontend independiente.
  - La jornada devuelve casas agrupadas por calle; el alta exige calle+número y valida la combinación dentro de la comunidad.
  - Limpieza de vencidos a 60 días, simulación por defecto y `--apply` explícito; conserva el pago y marca el comprobante eliminado.
- **Verificación:** `backend/pnpm test` → 44/44 OK; `node --check` en `backend/src`, scripts y pruebas; pendiente smoke HTTP y subida real porque las credenciales Cloudinary aún no se han configurado.
- **Riesgos / operación:** R-29 resuelto; R-24/R-28 parcialmente mitigados. Sin antimalware, scheduler ni store de rate limit compartido; enlace firmado compartible 5 min; compensación Cloudinary es best-effort y puede dejar huérfano si fallan ambos servicios. Configurar `.env` de backend sin compartirlo.
- **Pendiente de integración:** no se modificó frontend; su vista mock todavía no envía calle ni Idempotency-Key y valida PDF. Ver R-32 para el sprint frontend posterior.

---

## 2026-11-04 — R-03 backend: contrato cookie-only

- **Objetivo:** eliminar el refresh token de las respuestas JSON y del canal body; dejar la cookie `HttpOnly` como único transporte.
- **Archivos:** `auth.controller.js`, `jwt.utils.js`, `backend/test/auth.controller.test.js`.
- **Cambios:**
  - Login devuelve `{ message, user, accessToken }`; el refresh solo se escribe en cookie.
  - Refresh y logout leen exclusivamente `req.cookies.refreshToken`; ignoran el body.
  - Se elimina la cookie legible `sessionExpiry`.
  - Se mantiene `SameSite=None; Secure` en producción por despliegue cross-site y fallback de iOS.
- **Verificación:** `node --check`; `pnpm test` → 21/21 pruebas OK (5 nuevas de contrato).
- **Riesgo / bloqueo:** no desplegar este backend con el frontend anterior. El frontend se completó el mismo día; el despliegue debe seguir siendo coordinado.

---

## 2026-11-04 — R-02: rotación atómica del refresh token

- **Objetivo:** invalidar el refresh presentado al rotarlo y detectar reuso o concurrencia.
- **Archivos:** `auth.service.js`, `jwt.utils.js`, `backend/test/auth.service.test.js`.
- **Cambios:**
  - Cada refresh se firma con un `jti` aleatorio.
  - El hash SHA-256 del token presentado se inserta en `TokenBlacklist` antes de emitir el nuevo par.
  - La restricción única de `tokenHash` convierte el consumo en una operación atómica; un duplicado responde `401 REVOKED_REFRESH_TOKEN`.
  - Logout conserva su comportamiento idempotente.
- **Verificación:** `node --check`; `pnpm test` → 16/16 pruebas OK (6 nuevas de auth).
- **Riesgo operativo documentado:** el TTL fijo de la blacklist es 8 h; no configurar un refresh más longevo sin ajustar el índice.
- **Riesgos:** R-02 resuelto. R-03 sigue abierto.

---

## 2026-11-04 — R-01: scoping de Comunidades

- **Objetivo:** impedir que `JEFE_COMUNIDAD` liste, lea o consulte conteos de comunidades ajenas.
- **Archivos:** `comunidad.service.js`, `comunidad.controller.js`, `backend/test/comunidad.service.test.js`, `backend/package.json`.
- **Cambios:**
  - El servicio relee `role`, `comunidad` y `estado` desde la BD.
  - `getAll` aplica el mismo filtro a `find` y `countDocuments`.
  - `getById` y `getSummary` responden `403 FORBIDDEN` ante acceso cruzado; el resumen valida propiedad antes de contar.
  - Jefe sin comunidad → `403`; usuario inactivo → `401 USER_NOT_FOUND`.
- **Verificación:** `node --check` en servicio y controlador; `pnpm test` → 10/10 pruebas OK.
- **Riesgos:** R-01 resuelto. R-02 y R-03 siguen abiertos.

---

## 2026-11-04 — Línea base documental (sin cambios de código)

- **Objetivo:** documentar el estado real del backend y establecer la gobernanza del proyecto.
- **Módulos verificados:** `auth`, `users`, `comunidades`, `habitantes`, `dashboard`, `auditoria`, `profile`.
- **Archivos revisados:** rutas, controladores, servicios, modelos, validaciones, middlewares compartidos, `server.js`, `jwt.utils.js` y `seed.js`.
- **Cambios:** ninguno en código de aplicación. Se crearon `AGENTS.md`, `MEMORY.md`, `PROJECT_CONTEXT.md`, `conocimiento_back.md`, `conocimiento_front.md` y las reglas en `.agents/rules/`.
- **Verificación:** `node --check` ejecutado sobre 41 archivos JS de `backend/src` y `backend/scripts`: **41/41 OK**. No se ejecutó el servidor ni smoke test HTTP.
- **Riesgos / deudas:** scoping incompleto de comunidades, rotación de refresh token, regex sin escapar, unicidad de cédula sin índice compuesto, ausencia de tests y guía de API desactualizada (resuelta en la entrada siguiente). Ver [`MEMORY.md`](../MEMORY.md).

---

## 2026-11-04 — Consolidación documental (sin cambios de código)

- **Objetivo:** cerrar la deuda documental y dejar un registro accionable de los riesgos detectados.
- **Archivos:** [`backend_api_guide.md`](../backend_api_guide.md) reescrito con todos los módulos y contratos reales; [`documentacion/riesgos_pendientes.md`](./riesgos_pendientes.md) creado con R-01 a R-21; [`MEMORY.md`](../MEMORY.md), [`PROJECT_CONTEXT.md`](../PROJECT_CONTEXT.md), [`AGENTS.md`](../AGENTS.md), [`conocimiento_back.md`](../conocimiento_back.md) y [`.agents/rules/`](../.agents/rules/) sincronizados.
- **Cambios:** documentación únicamente. No se modificó código de aplicación.
- **Verificación:** `node --check` sobre 41/41 archivos JS del backend: OK. Enlaces relativos de Markdown: OK.
- **Riesgos / deudas:** R-21 resuelto. El resto queda abierto en el registro, priorizado por fases.
