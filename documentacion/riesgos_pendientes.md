# Registro de Riesgos Pendientes — ComunApp v1

> **Backlog de remediación.** Cada riesgo detectado en el escaneo del 2026-11-04 tiene un ID estable, prioridad, ubicación, impacto y remediación propuesta. Al resolverlo, actualizar su estado y registrar la evidencia en [`documentacion/implementado_backend.md`](./implementado_backend.md) o [`documentacion/implementado_frontend.md`](./implementado_frontend.md).
>
> **Estado:** 2026-12-07 · R-01, R-02, R-03, R-21, R-23, R-26, R-29, R-32 y R-39 resueltos; R-07, R-08, R-22, R-24, R-25 y R-28 parcialmente mitigados; otros abiertos. R-34/R-35/R-36/R-38 registran deudas del módulo Jornadas/Bombonas admin. El 2026-12-07 se corrigieron las descripciones desactualizadas de R-07, R-08 y R-11 contra el código real, se registró R-37 (asimetría del mínimo de contraseña), se resolvió R-39 (la calle del pago no se persistía) y se registró R-38 (historial de aprobados al cerrar la jornada).

## Escala

| Prioridad | Significado |
|---|---|
| **P0** | Crítico: exposición de datos o sesión; resolver antes de nuevas funcionalidades |
| **P1** | Alto: seguridad, integridad o calidad con impacto directo |
| **P2** | Medio: rendimiento, contrato o mantenibilidad relevante |
| **P3** | Bajo: limpieza, UX o deuda menor |

---

## Registro

| ID | Prioridad | Área | Riesgo y ubicación | Impacto | Remediación propuesta | Estado |
|---|---|---|---|---|---|---|
| **R-01** | P0 | Seguridad / scoping | `GET /comunidades`, `GET /comunidades/:id` y `/:id/resumen` no filtraban por la comunidad del `JEFE_COMUNIDAD` (`comunidad.service.js`, `comunidad.controller.js`). | Un jefe podía leer comunidades y conteos ajenos (exposición cruzada). | Servicio recibe el usuario autenticado, relee la BD, filtra `find` y `countDocuments`, responde `403` en acceso cruzado y valida antes de contar. | **Resuelto** (2026-11-04; 10 pruebas en `backend/test/comunidad.service.test.js`) |
| **R-02** | P0 | Seguridad / auth | `auth.service.refresh` emitía tokens nuevos sin invalidar el refresh presentado. | Un refresh robado seguía válido hasta 8 h; no había detección de reuso. | Hash del refresh en `TokenBlacklist` antes de emitir, índice único como consumo atómico, `jti` único por refresh y pruebas de reuso/concurrencia. | **Resuelto** (2026-11-04; 6 pruebas en `backend/test/auth.service.test.js`) |
| **R-03** | P0 | Seguridad / frontend | `authStore` persistía `accessToken` y `refreshToken` en `localStorage`; el login devolvía el refresh en el body. | Robo de sesión por XSS; exposición del refresh a JS. | Backend cookie-only, access token en memoria, limpieza de `auth-storage`, bootstrap con fallback iOS y pruebas de store/interceptor. | **Resuelto** (2026-11-04; 5 pruebas backend + 9 frontend) |
| **R-04** | P1 | Seguridad / backend | `ComunidadService.existsByName` y `HabitanteService.getAll({ search })` construyen `$regex` con entrada del usuario. | ReDoS, falsos matches y comportamiento inesperado. | Escapar caracteres regex (`escapeRegex`) o usar búsqueda normalizada/`$text`; limitar longitud; tests con caracteres especiales. | Abierto |
| **R-05** | P1 | Integridad / habitantes | La unicidad de cédula de habitante se valida solo en servicio; no hay índice único compuesto `{ comunidad, cedula }`. | Duplicados por condiciones de carrera. | Crear índice único parcial (`partialFilterExpression` para cédula string); manejar `11000`; test de concurrencia. | Abierto |
| **R-06** | P1 | Seguridad / auth | Cookies `sameSite: 'none'` en producción y fallback de cookie para escrituras; no hay CSRF token ni validación de `Origin`. | Posible CSRF en endpoints de escritura si se autentica por cookie. | Añadir CSRF token/double-submit o validar `Origin`/`Referer`; documentar el flujo; tests. | Abierto |
| **R-07** | P1 | Seguridad / UX | `ProtectedRoute` solo valida autenticación y las páginas antiguas duplican la guarda de rol en render, algunas con `toast.error` como efecto secundario (`AuditoriaPage.jsx:12`, `ComunidadesPage.jsx:17`, `ComunidadFormPage.jsx:56`, `HabitanteFormPage.jsx:69`, `HabitantesBulkPage.jsx:131`). | Una ruta nueva puede quedar sin protección; efectos secundarios en render (doble toast bajo StrictMode). | **La guarda central ya existe:** `RoleRoute` (`frontend/src/components/layout/RoleRoute.jsx`) redirige sin toast y cubre `/jornadas/*`. Falta migrar las páginas listadas; es el trabajo de R-36. | **Parcialmente mitigado** (2026-12-07; guarda central disponible, migración pendiente) |
| **R-08** | P1 | Calidad | No hay lint ni pruebas HTTP/integración. Sí existen suites acotadas con `node --test` (`backend/test/*.test.js` y `frontend/test/*.test.js`) y script `pnpm test` en ambas carpetas. | Regresiones fuera del alcance cubierto (auth/refresh, scoping, validación de bombonas, formatters) y estilo no verificado automáticamente. | Mantener y ampliar las suites existentes; añadir ESLint y pruebas HTTP (supertest) cuando se priorice. | **Parcialmente mitigado** (2026-12-07: backend 47/47 en 6 suites; frontend 32/32 en 8 suites; sin lint) |
| **R-09** | P2 | Rendimiento | `HabitantesPage` solicita `limit=9999` y pagina/agrupa en cliente. | Latencia, memoria y respuestas grandes con muchas comunidades. | Paginación server-side; endpoint de exportación por tramos o streaming. | Abierto |
| **R-10** | P2 | Contrato / API | `/auth/login` devuelve `user.id`; `/auth/me` y los CRUD devuelven `_id`. | Errores sutiles en el frontend al comparar/usar identificadores. | Estandarizar en `_id` o exponer `id` en todas las respuestas; actualizar frontend y guía. | Abierto |
| **R-11** | P2 | Auditoría | `POST /auth/login` y `POST /auth/logout` se registran como `CREAR` porque `METHOD_ACTION_MAP` mapea por método HTTP; `Auditoria.accion` solo admite `CREAR/ACTUALIZAR/ELIMINAR`. | Logs engañosos: filtrar por `accion` no separa inicio/cierre de sesión de una creación real. | Añadir `LOGIN`/`CERRAR_SESION` al enum y mapear esas rutas; exige migración de datos históricos y cambio de contrato, así que requiere aprobación. | Abierto (comportamiento ya documentado en `backend_api_guide.md` §8; falta decidir el enum) |
| **R-12** | P2 | Rendimiento / DoS | Los listados no imponen un `limit` máximo (salvo auditoría, 100). | Respuestas muy grandes y posible agotamiento de recursos. | Cap de `limit` (ej. 100) en controladores/servicios; documentar; tests. | Abierto |
| **R-13** | P2 | Mantenibilidad | `dashboard.service.js` usa `mongoose.model('Habitante')` en vez de importar el modelo. | Falla si cambia el orden de registro/importación de modelos. | Importar `Habitante` explícitamente; test de dashboard. | Abierto |
| **R-14** | P3 | Mantenibilidad | Stores deprecados (`userStore`, `comunidadStore`, `habitanteStore`, `auditoriaStore`) y `formatters.formatName` (usa `.capitalize()` inexistente). | Código muerto y confusión. | Verificar imports y eliminar; si se necesita `formatName`, implementarlo correctamente. | Abierto |
| **R-15** | P3 | Configuración | `seed.js` asigna `cargo` (campo inexistente); `.env.example` no documenta `JWT_ACCESS_EXPIRES`/`JWT_REFRESH_EXPIRES`. | Configuración engañosa; expiraciones no evidentes. | Quitar `cargo`; documentar todas las variables usadas. | Abierto |
| **R-16** | P3 | API / contrato | `DELETE /comunidades/:id` responde `404` si ya está inactiva, en vez de un comportamiento idempotente. | Cliente debe tratar 404 en reintentos. | Decidir contrato (200 idempotente o 409) e implementarlo/documentarlo; tests. | Abierto |
| **R-17** | P3 | UX / formularios | Los errores de servidor se muestran solo con toast; no se mapean `errors[].campo` a inputs. | Mala experiencia de corrección. | Usar `setError(campo, { message })` cuando el backend devuelva `errors`; probar formularios. | Abierto |
| **R-18** | P3 | Seguridad / auditoría | `sanitizeBody` solo sanea el nivel superior; un objeto anidado con `password`/tokens no se sanea. | Posible fuga de secretos en logs de auditoría. | Sanitización profunda de claves sensibles; tests. | Abierto |
| **R-19** | P2 | Seguridad / auth | `PUT /profile/password` no revoca los refresh tokens existentes. | Una sesión robada sigue activa hasta 8 h tras cambiar la contraseña. | Revocar refresh tokens del usuario o usar `tokenVersion`/`passwordChangedAt`; tests. | Abierto |
| **R-20** | P2 | Integridad / comunidades | La comprobación de duplicados de comunidad es servicio-only y no hay índice único normalizado. | Duplicados por concurrencia. | Índice único con collation case-insensitive sobre `nombre+municipio+estado` o transacción; manejar `11000`; tests. | Abierto |
| **R-21** | P3 | Documentación | `README.md` y `backend_api_guide.md` estaban desactualizados. | Onboarding y contratos incorrectos. | Reescritos y sincronizados el 2026-11-04. | **Resuelto** |
| **R-22** | P1 | Seguridad / flujo público | Rutas públicas en `backend/src/modules/bombonas/bombona.public.routes.js`; los rate limiters de `express-rate-limit` usan memoria por proceso y hay solo honeypot (sin CAPTCHA). | Un botnet o despliegue multi-instancia puede evadir límites; abuso distribuido o agotamiento del presupuesto por comunidad. | Antes de escalar, conectar store compartido (p. ej. Redis) y revisar cuotas; valorar CAPTCHA/antibot adaptativo. Se aplican 10 POST/h por IP, 100/h por comunidad+IP y validación/idempotencia server-side. | **Parcialmente mitigado** (2026-11-05; pendiente prueba HTTP de límites/store compartido) |
| **R-23** | P1 | Integridad / pagos | Total y precios del pago de Bombonas. | Un total cliente manipulado podía generar discrepancias contables. | El backend ignora campos desconocidos, calcula con la tarifa de la jornada y guarda snapshot en céntimos enteros; índices y transacción preservan unicidad/consistencia. | **Resuelto** (2026-11-05; pruebas de cálculo, rechazo de campos extras e idempotencia) |
| **R-24** | P1 | Seguridad / archivos | `backend/src/modules/bombonas/bombona.upload.js` valida MIME/extensión/firma y el SDK sube `authenticated` a Cloudinary; no hay análisis antimalware. | Imágenes polimórficas/maliciosas pueden contener contenido no detectado; comprobantes contienen PII financiera. | Mantener formatos limitados, `noindex`, visualización firmada breve y size cap; valorar el add-on Cloudinary Perception Point, confirmar coste/plan y ampliar pruebas HTTP. No se habilitó ni se afirma disponer de antivirus. | **Parcialmente mitigado** (2026-11-06; subida SDK y entrega autenticada) |
| **R-25** | P2 | Privacidad / scoping público | `GET /api/publico/bombonas/comunidades/:comunidadId/jornada-activa` devuelve casas numéricas, nombre y datos Pago Móvil configurados (teléfono, documento, titular). | Enumeración de casas y exposición pública deliberada de datos personales del beneficiario de Pago Móvil. | La respuesta no incluye habitantes/pagos y usa `no-store`; confirmar consentimiento del titular, publicar solo campos estrictamente necesarios y revisar si se puede ocultar documento/titular. | **Parcialmente mitigado** (2026-11-05; sigue pendiente confirmar minimización/consentimiento) |
| **R-26** | P2 | UX / arquitectura frontend | `App.jsx` bloqueaba inicialmente todo el árbol de rutas mientras `authStore.initializeAuth()` restauraba sesión, incluso para la ruta pública. | El formulario público dependía de la disponibilidad/latencia del servicio de autenticación. | `/publico/*` ahora omite bootstrap y chequeos de sesión; las rutas privadas conservan sus guardas. | **Resuelto** (2026-11-09; test de clasificación de rutas públicas) |
| **R-27** | P1 | Integridad / operación MongoDB | El alta de pagos usa transacción entre `JornadaBombona` y `PagoBombona`; MongoDB standalone no soporta transacciones multidocumento. | Los envíos públicos fallarán con error de infraestructura si el entorno no es replica set/sharded. | Confirmar topología replica set/sharded en todos los entornos antes de desplegar; mantener prueba de integración transaccional. Los índices críticos de Bombonas se crean explícitamente en startup. | Abierto (verificación operativa pendiente) |
| **R-28** | P2 | Disponibilidad / almacenamiento | `multer.memoryStorage()` mantiene hasta 5 MiB por solicitud solo durante validación y la subida a Cloudinary. | Cargas concurrentes podrían elevar el uso de RAM del proceso backend. | Mantener límites de tamaño y rate limit; medir heap/concurrencia y migrar a streaming desde multipart hacia Cloudinary si el tráfico lo requiere. | **Parcialmente mitigado** (2026-11-06; bytes ya no se guardan en MongoDB) |
| **R-29** | P1 | Integridad / vivienda | `Habitante` identifica vivienda con `{ calle, numeroCasa }`; las rutas públicas inicialmente usaban solo número. | Números repetidos entre calles podían asociar el pago a la vivienda incorrecta. | Respuesta agrupada `viviendas[{ calle, casas }]`; el POST requiere y valida `{ comunidad, calle, numeroCasa }`. | **Resuelto** (2026-11-06; pruebas de agrupación por calle y validación de casa) |
| **R-30** | P2 | Privacidad / enlaces firmados | `GET /bombonas/pagos/:id/comprobante` devuelve una URL Cloudinary `authenticated` firmada con vigencia de cinco minutos, usada para visualización inline en el modal. | Un usuario autorizado puede compartir la URL mientras siga vigente; Cloudinary advierte que las entregas privadas pueden aumentar el consumo de ancho de banda. | TTL breve, `no-store`, `Referrer-Policy: no-referrer`, no registrar la URL, omitir `attachment` y conservar comprobación de rol/comunidad antes de firmar. Revisar consumo de créditos Free. | Mitigado parcialmente (enlace no revocable hasta expirar) |
| **R-31** | P2 | Integridad / almacenamiento externo | Cloudinary y MongoDB no comparten transacción; la compensación elimina el asset si Mongo aborta, pero esa llamada también puede fallar o el commit puede quedar incierto. | Assets Cloudinary huérfanos o estado temporal no confirmado. | Compensación best-effort, mantener asset en resultado de commit incierto; diseñar reconciliación con tags/API Admin y alertas antes de subir tráfico. | Abierto |
| **R-32** | P2 | Contrato / frontend | La vista pública mock no consumía el API y aceptaba PDF sin calle. | La UI enviaba campos incompatibles con el contrato de Bombonas. | La página ahora carga jornada/viviendas reales, elige calle+casa, admite JPG/PNG y envía multipart con Idempotency-Key; compresión configurable en navegador. | **Resuelto** (2026-11-09; `pnpm test` 18/18, `pnpm build`) |
| **R-33** | P2 | Operación / retención | `backend/scripts/cleanup-bombona-comprobantes.js` no se ejecuta automáticamente; el límite de 60 días solo se cumple si el operador programa el comando `--apply`. | Si no se configura scheduler, los assets vencidos seguirán ocupando almacenamiento y créditos en Cloudinary. | Configurar una tarea programada diaria (por ejemplo Render Cron Job o GitHub Actions) con `MONGO_URI` y `CLOUDINARY_*`; monitorizar salida/código de fallo. El script queda dry-run por defecto y no debe activarse sin configurar secrets. | Abierto (decisión operativa diferida) |
| **R-34** | P2 | Producto / backend | No existe endpoint para editar los precios de una jornada activa; la tarjeta administrativa solo informa que llegará en una próxima versión. | Un jefe debe cerrar la jornada y crear otra para corregir precios, perdiendo continuidad operativa. | Futuro `PATCH /bombonas/jornadas/:id/precios`: solo jornada activa, `admin` o jefe de la comunidad, Zod con máximo dos decimales, auditoría y `409` si ya cerró. UI: botón "Editar precios" en la tarjeta. | Abierto (deuda aprobada, no implementar sin sprint) |
| **R-35** | P2 | Producto / frontend | La UI administrativa solo muestra la jornada activa; no hay historial de jornadas cerradas ni de sus pagos. | Imposible consultar cierres anteriores desde la interfaz. | Backend ya lista `activa=false`; futura ruta `/jornadas/bombonas/historial` con selector de jornada cerrada y tabla de pagos. | Abierto (fuera del sprint actual) |
| **R-36** | P3 | UX / seguridad | Solo `/jornadas/*` usa `RoleRoute`; las páginas antiguas mantienen guardas duplicadas y algunas ejecutan `toast.error` durante el render. | Riesgo de olvidar una guarda y efectos secundarios en render (R-07). | Migrar gradualmente las páginas existentes a `RoleRoute` o a un helper equivalente; probar acceso por rol. | Abierto (mejora futura; es la remediación pendiente de R-07) |
| **R-37** | P3 | Consistencia / validación | `loginSchema.password` exige mínimo 6 caracteres (`auth.validation.js`), mientras que `user.validation.js` y `User.password` exigen mínimo 8 (`minlength`). | Un login con contraseña de 6-7 caracteres pasa Zod y consume un `bcrypt.compare` que siempre fallará; la guía documenta 6 para login y 8 para creación, lo que invita a confundir ambas reglas. No es una vulnerabilidad: la comparación falla igual. | Alinear `loginSchema` con la regla de 8 o reducirlo a `min(1)` delegando el rechazo a bcrypt; documentar la decisión y añadir prueba de validación. Requiere aprobación por ser cambio de mensaje de error. | Abierto |
| **R-38** | P2 | Producto / backend | Al cerrar una jornada no queda un historial consultable que conserve los pagos aprobados como constancia (`PATCH /bombonas/jornadas/:id/cerrar` solo marca `activa=false` y `pagosRegistrados`). Pedido del usuario: «al cerrar la jornada debe quedar un historial de pagos, solo pagos aprobados, que queden como constancia nada mas, pero para otro sprint». | Una vez cerrada la jornada, el registro de aprobados no tiene una vista de consulta ni un respaldo explícito de cierre; la evidencia vive solo en los documentos de `PagoBombona`. | Diferido a un sprint separado con spec propia. El backend ya lista jornadas con `activa=false` (`GET /bombonas/jornadas?activa=false`) y `GET /bombonas/pagos/aprobados` entrega los totales y las filas de una jornada, incluida una cerrada; falta el snapshot/constancia de cierre y su UI. Relacionado con R-35. | Abierto (deuda aprobada para el próximo sprint) |
| **R-39** | P2 | Integridad de datos | `pagoBombonaSchema` (`pagoBombona.model.js`) no declaraba `calle`, aunque `bombona.service.js` sí la escribía al registrar el pago; Mongoose `strict` descartaba el valor en silencio. | El filtro de calle del listado (`GET /bombonas/pagos?calle=`), la búsqueda y el detalle de pago quedaban inservibles: `distinct("calle")` devolvía `[]` (filtro sin opciones) y el detalle mostraba `undefined` junto al número de casa. Los pagos anteriores al 2026-12-07 no tienen la calle almacenada. | Se declaró `calle` como string opcional (`trim`, `maxlength 120`, `default null`) y se añadió el índice `{ jornada: 1, calle: 1 }`. Los pagos históricos se muestran como “calle no registrada”; `pnpm bombonas:backfill-calle` (dry-run por defecto) recupera solo los casos inequívocos desde `Habitante` y se aplicó el 2026-12-07 sobre 9 pagos (todos resolubles, 0 ambiguos), sin pendientes en el dry-run posterior. | **Resuelto** (2026-12-07; pruebas de filtro, catálogo de calles y totales de aprobados en backend) |

---

## Plan de remediación sugerido

Agrupar por módulo al planificar; no mezclar módulos completos en un mismo sprint.

### Fase 1 — Seguridad crítica (P0)

1. **R-01** en `comunidades` (backend) — resuelto.
2. **R-02** en `auth` (backend) — resuelto.
3. **R-03** en `auth` (backend/frontend) — resuelto; desplegar coordinadamente.

### Fase 2 — Seguridad e integridad (P1)

4. **R-04** en `comunidades`/`habitantes` (backend).
5. **R-05** en `habitantes` (backend).
6. **R-06** en `auth` (backend).
7. **R-07** (migración de guardas a `RoleRoute`, detallada en R-36) en frontend y **R-08** (lint y pruebas HTTP/integración) en calidad.

### Fase 3 — Rendimiento, contrato y sesión (P2)

8. **R-09** y **R-12** (rendimiento).
9. **R-19** (sesión).
10. **R-20** (integridad).
11. **R-10**, **R-11** y **R-13** (contrato/mantenibilidad).

### Fase 4 — Limpieza y UX (P3)

12. **R-14**, **R-15**, **R-16**, **R-17** y **R-18**.

### Fase 5 — Producto Jornadas/Bombonas (P2/P3)

13. **R-34** (edición de precios), **R-35** (historial de jornadas), **R-38** (constancia de pagos aprobados al cerrar la jornada) y **R-36** (migración de guardas a `RoleRoute`), cada uno en sprint separado.
14. **R-39** resuelto el 2026-12-07 en el modelo y en la exportación; el backfill de `calle` se aplicó el mismo día (9 pagos, sin ambigüedad) y el dry-run posterior quedó en 0 pendientes.

---

## Definición de terminado de un riesgo

- [ ] El cambio se limitó al módulo correspondiente.
- [ ] Se añadió o actualizó una prueba automatizada.
- [ ] Se verificó el caso feliz y el caso de acceso/entrada inválida.
- [ ] Se actualizaron `backend_api_guide.md`, `PROJECT_CONTEXT.md` y la documentación del módulo.
- [ ] Se actualizó este registro (estado + evidencia).
- [ ] Se actualizó `MEMORY.md` si cambió el estado global.
- [ ] Se presentó la propuesta de commit en español.
