# Implementado — Frontend

> Registro cronológico de implementaciones, refactorizaciones y auditorías del frontend.
> La verdad es el código; este archivo resume la evidencia. Para decisiones durables, ver [`conocimiento_front.md`](../conocimiento_front.md).

---

## 2026-12-07 — Jornadas/Bombonas: historial de jornadas cerradas con constancia de aprobados (R-38/R-35)

- **Objetivo:** dar una vista de solo consulta a los pagos aprobados de una jornada cerrada, como constancia del cierre (S1/D3/D4 del sprint R-38), reutilizando los endpoints existentes.
- **Archivos:** `frontend/src/App.jsx`; `frontend/src/components/layout/Sidebar.jsx`; `frontend/src/hooks/useBombonaAdminQueries.js`; `frontend/src/pages/Jornadas/JornadasHistorialPage.jsx` (nuevo); `frontend/src/pages/Jornadas/components/JornadaCerradaCard.jsx` (nuevo); `frontend/src/pages/Jornadas/components/PagoDetalleModal.jsx`; `frontend/src/pages/Jornadas/components/PagosTable.jsx`; `frontend/src/utils/bombonaAdmin.js`; `frontend/src/utils/bombonaAprobadosPdf.js`; `frontend/src/utils/bombonaErrors.js`; `frontend/test/bombonaAdmin.test.js`; `PROJECT_CONTEXT.md`; `conocimiento_front.md`; `MEMORY.md`; `documentacion/riesgos_pendientes.md`; `documentacion/implementado_frontend.md`; `odd/tasks/bombonas-historial-constancia.md`.
- **Cambios:**
  - Nueva ruta `/jornadas/bombonas/historial` bajo la misma guarda `RoleRoute` (`admin`, `JEFE_COMUNIDAD`) y nuevo hijo "Historial" en el grupo Jornadas del sidebar.
  - `JornadasHistorialPage` con selector de jornada cerrada alimentado por `GET /bombonas/jornadas?activa=false` mediante el nuevo hook `useJornadasCerradas` (`limit: 50`, orden del backend de la más reciente a la más antigua y preselección automática de la última). `JornadaCerradaCard` resume el cierre con `buildJornadaCerradaLabel`.
  - La vista muestra **solo** pagos aprobados: los totales y la cantidad salen de `GET /bombonas/pagos/aprobados?jornadaId=` (consulta de estadísticas, sin filas) y las filas de `GET /bombonas/pagos?jornadaId=&estado=verificado` (paginado en servidor). La exportación PDF se reutiliza bajo demanda con `incluirPagos=true`.
  - `PagoDetalleModal` acepta `soloLectura`: oculta verificar/rechazar y muestra una nota de que la jornada está cerrada. Si detecta el comprobante purgado (`comprobante.disponible` / `comprobante.eliminadoEn`, helper `isComprobanteDisponible`), lo indica **antes** de pedir una URL firmada.
  - Helpers nuevos en `utils/bombonaAdmin.js`: `buildJornadaCerradaLabel`, `buildJornadasCerradasParams` e `isComprobanteDisponible`. `JORNADA_CERRADA` se mapea a un mensaje en español en `bombonaErrors.js`.
  - El encabezado del PDF anexa "· Cerrada el <fecha>" cuando la jornada tiene `fechaCierre`, de modo que el documento funciona como constancia.
  - `PagosTable` acepta `emptyTitle`/`emptyMessage` opcionales; por defecto conserva los textos anteriores, así que la vista de jornada activa no cambia.
- **Verificación:** `cd frontend && pnpm test` → 51/51 OK en 12 suites (casos nuevos de etiqueta de jornada cerrada, parámetros del selector, detalle en solo lectura, comprobante purgado y mensaje de `JORNADA_CERRADA`); `cd frontend && pnpm build` correcto. Falta prueba manual del flujo con backend y Mongo reales.
- **Riesgos / deudas:** el historial es de solo consulta y no permite revisar pagos; el backend rechaza igualmente cualquier revisión con `409 JORNADA_CERRADA`. Los comprobantes purgados a los 60 días dejan de mostrarse pero el registro del pago permanece. R-35 y R-38 resueltos; R-34 (edición de precios) sigue abierto.

---

## 2026-12-07 — Pago público: la casa no se marca en error y el mensaje no acusa al usuario

- **Objetivo:** eliminar un error visible en el formulario público que aparecía bajo el selector de casa aun cuando el valor lo provee el sistema, y dejar de acusar al usuario por un dato que no escribe.
- **Archivos:** `frontend/src/validations/pagoBombonas.js`; `frontend/src/pages/Publico/PagoBombonasPage.jsx`; `frontend/test/bombonaPublica.test.js`.
- **Cambios:**
  - Al cambiar la calle se limpia `numeroCasa` con `shouldValidate: false`. Antes se validaba el placeholder vacío y eso disparaba `El número de casa debe contener solo dígitos` antes de que el usuario pudiera elegir.
  - `numeroCasa` agrega `.min(1, 'Seleccione el número de casa')` para el placeholder y cambia el mensaje del regex a `Seleccione una casa disponible en la lista`. El regex se conserva como defensa contra un payload alterado, pero el texto ya no sugiere que el usuario escribió mal.
- **Verificación:** `pnpm test` 44/44 (nuevo caso `no acusa al usuario por la casa cuando el valor lo provee la lista del sistema`); `pnpm build` correcto.
- **Riesgos / deudas:** el esquema del backend (`bombona.validation.js`) mantiene el mensaje técnico a propósito: solo puede verse con un payload manipulado, y las opciones del select ya vienen filtradas por `^\d{1,8}$`.

## 2026-12-07 — Jornadas/Bombonas admin: total recaudado, PDF de aprobados y detalle de pago

- **Objetivo:** mostrar el total recaudado de la jornada, exportar el listado de pagos aprobados y corregir el detalle de pago (calle, tipos solicitados y cierre del modal) y el filtro de calle.
- **Archivos:** `frontend/src/hooks/useBombonaAdminQueries.js`; `frontend/src/services/bombonaAdminService.js`; `frontend/src/pages/Jornadas/JornadasBombonasPage.jsx`; `frontend/src/pages/Jornadas/components/PagosTable.jsx`; `frontend/src/pages/Jornadas/components/PagoDetalleModal.jsx`; `frontend/src/utils/bombonaAdmin.js`; `frontend/src/utils/bombonaAprobadosPdf.js` (nuevo); `frontend/test/bombonaAdmin.test.js`; `PROJECT_CONTEXT.md`; `conocimiento_front.md`; `MEMORY.md`; `documentacion/implementado_frontend.md`.
- **Cambios:**
  - `usePagosAprobados` es la consulta ligera de estadísticas: llama a `GET /bombonas/pagos/aprobados` sin `incluirPagos`, así que no descarga filas. El total recaudado y la cantidad de aprobados se pintan tal cual vienen en `totales` del backend; el cliente no los recalcula (R-09/R-12).
  - La exportación pide las filas **a demanda** al pulsar la acción (`incluirPagos=true`), no en el render ni en el panel de totales. Con `truncado: true` el PDF avisa de que solo incluye las 2000 filas más antiguas.
  - El PDF se genera con lo ya instalado (`jspdf` + `jspdf-autotable`, A4 horizontal; no se añadieron dependencias) desde `utils/bombonaAprobadosPdf.js`: columnas `#`, `Casa / Calle`, `Pagador`, `Referencia`, `Fecha de pago`, `Bombonas` con sub-columnas `Grande`/`Mediana`/`Pequeña`, `Total`, y una fila final `TOTAL`. Solo exporta pagos aprobados.
  - Detalle de pago: la ubicación se renderiza con `formatUbicacion` y muestra “calle no registrada” en lugar de `undefined` para los pagos históricos; solo se muestran los tipos de bombona con cantidad mayor que cero; el modal se cierra automáticamente al confirmar la verificación o el rechazo.
  - El filtro de calle ahora tiene opciones reales porque consume `GET /bombonas/pagos/calles`, que funciona al persistirse `calle` en el modelo (R-39).
- **Verificación:** `cd frontend && pnpm test` → 43/43 OK en 10 suites; `cd frontend && pnpm build` → OK, 521 módulos, solo los warnings preexistentes de Browserslist y chunk.
- **Riesgos / deudas:** el PDF vive en memoria del navegador y una jornada con más de 2000 aprobados se exporta truncada (los totales del backend siguen completos); los pagos anteriores al 2026-12-07 siguen sin calle hasta que se ejecute el backfill; falta prueba manual del flujo con comprobantes y datos reales.

---

## 2026-11-16 — Bombonas: vista previa del comprobante en modal ampliado

- **Objetivo:** reemplazar la apertura del comprobante en pestaña nueva por una vista previa ampliada dentro de la pantalla administrativa, sin forzar descarga.
- **Archivos:** `frontend/src/pages/Jornadas/components/PagoDetalleModal.jsx`; `frontend/src/components/ui/Modal.jsx`; `conocimiento_front.md`; `documentacion/implementado_frontend.md`.
- **Cambios:**
  - El botón **“Ver comprobante”** conserva su texto y ahora usa el icono `visibility`; obtiene la URL firmada y la pasa a un segundo `Modal`.
  - La vista previa usa `size="xl"`, imagen `object-contain` con `max-h-[70vh]` y `referrerPolicy="no-referrer"`.
  - Se eliminaron `window.open`, el estado `enlaceBloqueado` y el enlace alternativo de pestaña nueva.
  - `Modal` acepta `closeOnEscape` (por defecto `true`) y el tamaño `xl`. El modal de detalle desactiva Escape mientras la vista previa está abierta, para que Escape cierre solo la imagen.
  - La respuesta tardía de la firma se ignora si el detalle se desmontó o cambió el `pagoId`, evitando abrir un comprobante obsoleto.
  - La nota del comprobante ahora indica que la imagen usa un enlace temporal de 5 minutos.
- **Verificación:** `frontend/pnpm test` → 32/32 OK; `frontend/pnpm build` → 520 módulos, 0 errores. Persisten los warnings preexistentes de Browserslist y chunk >500 kB. Falta prueba visual manual con un comprobante real.
- **Riesgos:** la URL firmada sigue siendo compartible durante 5 minutos (R-30); el navegador puede conservar la imagen en caché tras el vencimiento. No hay descarga forzada ni navegación a un origen externo.

---

## 2026-11-11 — Pago público de Bombonas: reordenamiento responsive

- **Objetivo:** en móvil, mover “Datos del pago” y el botón “Registrar solicitud” al final, después del resumen y Pago Móvil, sin alterar el layout de escritorio y sin duplicar JSX.
- **Archivos:** `frontend/src/pages/Publico/PagoBombonasPage.jsx`; `frontend/src/pages/Publico/components/ResumenPagoBombonas.jsx` (nuevo); `documentacion/implementado_frontend.md`.
- **Cambios:**
  - El contenido del `aside` se extrajo al componente `ResumenPagoBombonas` (resumen, Pago Móvil, copiado y nota informativa).
  - El componente se renderiza dos veces: dentro del `aside` de escritorio (`hidden lg:block lg:sticky lg:top-6`) y en un bloque móvil (`lg:hidden`) ubicado entre “Requerimiento de bombonas” y “Datos del pago”.
  - El `fieldset` se dividió en dos para insertar el bloque móvil sin que los botones de copiado queden deshabilitados. Ambos fieldsets conservan `disabled={isSubmitting || comprimiendo}`.
  - Orden móvil: vivienda → requerimiento → resumen → Pago Móvil → nota → datos del pago → botón. En `lg` se conserva el formulario a la izquierda y el resumen sticky a la derecha.
- **Verificación:** `frontend/pnpm test` → 32/32 OK; `frontend/pnpm build` → 520 módulos, 0 errores. Persisten los warnings preexistentes de Browserslist y chunk >500 kB. Falta prueba visual manual en móvil/desktop.
- **Riesgos:** el componente se renderiza dos veces en el DOM; la copia oculta usa `display:none`, no es accesible ni enfocable y no hay IDs duplicados. El copiado depende del permiso de portapapeles del navegador.

---

## 2026-11-11 — Pago público de Bombonas: cantidades, resumen y copiado

- **Objetivo:** corregir el cálculo de cantidades, mostrar en el resumen solo las bombonas agregadas, añadir el copiado completo de datos de Pago Móvil y dejar la página pública sin degradados.
- **Archivos:** `frontend/src/pages/Publico/PagoBombonasPage.jsx`; `frontend/src/utils/bombonaPago.js` (nuevo); `frontend/test/bombonaPublica.test.js`; `documentacion/implementado_frontend.md`.
- **Cambios:**
  - Las cantidades se leen con `useWatch` y `updateQuantity` reemplaza el objeto `bombonas` completo, evitando que `useMemo` conserve referencias viejas. El resumen usa dependencias primitivas por tipo.
  - El resumen solo renderiza tipos con `cantidad > 0`; si no hay ninguno muestra “Aún no ha agregado bombonas” y mantiene el total en cero.
  - Nuevo botón “Copiar todo” en Pago Móvil: copia `banco documento teléfono monto` en una sola cadena, con el monto en formato plano (`300.00`) y deshabilitado sin bombonas.
  - Se eliminaron los tres degradados de la página pública (`header`, confirmación y resumen); ahora usan `bg-primary` plano. No se modificaron degradados de otros módulos.
  - Helpers puros `calcularResumenBombonas`, `filtrarItemsAgregados` y `buildPagoMovilCopyText` para poder probar el cálculo y la cadena de copiado.
- **Verificación:** `frontend/pnpm test` → 32/32 OK (3 pruebas nuevas); `frontend/pnpm build` → 519 módulos, 0 errores. Persisten los warnings preexistentes de Browserslist y chunk >500 kB. Falta prueba manual en navegador con una jornada real.
- **Riesgos:** el total sigue siendo estimado en la UI; el backend lo recalcula con los precios vigentes. El copiado depende del permiso de portapapeles del navegador y muestra toast de error si falla.

---

## 2026-11-10 — Corrección: `isError` en la página pública de Bombonas

- **Objetivo:** eliminar el `ReferenceError: isError is not defined` que impedía renderizar `PagoBombonasPage`.
- **Archivos:** `frontend/src/pages/Publico/PagoBombonasPage.jsx`; `documentacion/implementado_frontend.md`.
- **Cambio:** se agregó `isError` al destructuring de `useBombonaJornadaActiva`, que ya lo devuelve TanStack Query. El estado de error se usa para mostrar el panel de “No hay jornadas activas” cuando el backend responde `JORNADA_NO_ACTIVA`.
- **Verificación:** `frontend/pnpm test` → 29/29 OK; `frontend/pnpm build` → 518 módulos, 0 errores. Persisten los warnings preexistentes de Browserslist y chunk >500 kB.
- **Riesgos:** ninguno nuevo. El cambio es una definición faltante en el componente; no altera contratos ni scoping.

---

## 2026-11-10 — Módulo Jornadas/Bombonas administrativo

- **Objetivo:** crear la pantalla administrativa para gestionar la jornada activa de bombonas, consultar/filtrar sus pagos y revisar comprobantes, usando el contrato real del backend y el endpoint de calles agregado en la Fase A.
- **Archivos:** `frontend/src/pages/Jornadas/JornadasBombonasPage.jsx` y `components/{JornadaActivaCard,CrearJornadaModal,CerrarJornadaModal,PagosTable,PagoDetalleModal}.jsx`; `frontend/src/{components/ui/Modal.jsx,components/layout/RoleRoute.jsx,components/layout/Sidebar.jsx,App.jsx}`; `frontend/src/{services/bombonaAdminService.js,hooks/useBombonaAdminQueries.js,validations/bombonaAdmin.js,utils/{bombonaAdmin,currency}.js}`; `frontend/src/hooks/useComunidadQueries.js`; `frontend/src/pages/Publico/PagoBombonasPage.jsx`; `frontend/test/bombonaAdmin.test.js`.
- **Cambios:**
  - Ruta `/jornadas/bombonas` protegida con `RoleRoute` (`admin`, `JEFE_COMUNIDAD`); `/jornadas` redirige. `LIDER_CALLE` vuelve a `/` sin toast en render.
  - Sidebar con grupo expandible Jornadas > Bombonas, `aria-expanded`, apertura automática por URL y cierre del drawer móvil.
  - Admin selecciona comunidad desde dropdown; jefe queda fijo a la comunidad de su sesión. Crear jornada se deshabilita si ya existe una activa.
  - `Modal` reutilizable con portal, Escape, bloqueo de scroll, foco inicial/restaurado y `aria-modal`. Crear/cerrar jornada y detalle de pago lo reutilizan.
  - Crear jornada: RHF+Zod con precios de máximo dos decimales y Pago Móvil; `409 JORNADA_ACTIVA_EXISTENTE` cierra el modal e invalida la jornada activa. Cerrar jornada pide motivo opcional y advierte que el formulario público dejará de recibir pagos.
  - Tabla solo de la jornada activa; filtros server-side por estado, calle (`/pagos/calles`) y búsqueda; `placeholderData` conserva la página anterior solo dentro de la misma jornada; fila y botón accesible abren el detalle.
  - Detalle: datos del pago, cantidades, precios snapshot, revisión y comprobante con URL firmada (en esa entrega se abría en pestaña nueva; desde el 2026-11-16 se muestra en modal ampliado). Verificar/rechazar con motivo (Zod) e invalidación del listado/detalle; `PAGO_YA_REVISADO` refresca el estado.
  - `formatVES` se extrajo a `utils/currency.js`; `TIPOS_BOMBONA` quedó en un único origen (`utils/bombonaAdmin.js`) y la página pública lo importa.
- **Verificación:** `frontend/pnpm test` → 29/29 OK (11 nuevas de helpers, servicio autenticado y validaciones); `frontend/pnpm build` → 518 módulos, 0 errores; `git diff --check` sin errores de whitespace. Persisten warnings preexistentes de Browserslist y chunk >500 kB. No se ejecutó prueba manual con backend/Mongo ni subida real a Cloudinary.
- **Riesgos / pendientes:** R-34 edición de precios, R-35 historial de jornadas y R-36 migración de guardas a `RoleRoute` quedan registrados. La validación frontend es UX; scoping, precios y revisión siguen siendo autoritativos en backend.

---

## 2026-11-09 — Integración pública de Bombonas

- **Objetivo:** conectar la vista pública con el API de Bombonas, actualizarla al contrato calle+casa y optimizar comprobantes localmente sin guardar PII ni tokens en almacenamiento persistente.
- **Archivos:** `frontend/src/pages/Publico/PagoBombonasPage.jsx`; `frontend/src/services/publicApi.js`; `frontend/src/services/bombonaPublicaService.js`; `frontend/src/hooks/useBombonaPublicaQueries.js`; `frontend/src/utils/{bombonaImage,bombonaErrors,idempotencyKey,routeAccess}.js`; `frontend/src/validations/pagoBombonas.js`; `frontend/src/App.jsx`; `frontend/.env.example`; `frontend/test/bombonaPublica.test.js`.
- **Cambios:**
  - Ruta pública consulta jornada y viviendas reales; bootstrap y chequeos de auth se omiten solo en `/publico/*`.
  - Selección dinámica calle→casa; precios/Pago Móvil desde API; errores para jornada cerrada, enlace inválido, comunidad sin viviendas y fallos de red/Cloudinary.
  - Cliente público aislado del axios autenticado; envío multipart con UUID v4 `Idempotency-Key`, sin precios, total ni credenciales.
  - JPG/PNG únicamente; Canvas recodifica a JPEG con calidad/dimensión configurables, límite de salida 5 MiB y fallback al original compatible cuando cabe.
  - Confirmación usa código/total devuelto por servidor; reintentos conservan clave para el mismo payload y no hay persistencia de File/PII/token.
- **Verificación:** `frontend/pnpm test` → 18/18 OK; `frontend/pnpm build` → 505 módulos, 0 errores; `git diff --check` OK. Warnings existentes: Browserslist desactualizado y chunk principal >500 kB.
- **Riesgos / pendientes:** R-26 y R-32 resueltos. No se probó subida real: falta configurar Cloudinary y el backend/Mongo en el entorno. R-24 antivirus, R-30 compartición temporal, R-31 compensación de assets y scheduler siguen documentados.

---

## 2026-11-04 — R-03 frontend: sesión en memoria y fallback iOS

- **Objetivo:** eliminar tokens de `localStorage`, usar el refresh solo por cookie `HttpOnly` y degradar a login cuando iOS cross-site bloquea la cookie.
- **Archivos:** `authStore.js`, `api.js`, `authService.js`, `App.jsx`, `LoginPage.jsx`, `frontend/package.json`, `frontend/test/auth.test.js`.
- **Cambios:**
  - `authStore` sin `persist`: solo `user`, `isAuthenticated` y `accessToken` en memoria.
  - Limpieza de la entrada heredada `auth-storage`.
  - `initializeAuth` restaura con `/auth/refresh` + `/auth/me`, deduplicado para StrictMode.
  - Interceptor con una sola promesa de refresh compartida; sin token en body ni `localStorage`.
  - Fallo de refresh: limpia estado y caché de TanStack Query y muestra aviso genérico.
  - Logout limpia cookies, estado y caché.
  - `App.jsx` ya no usa expiración local artificial.
- **Verificación:** `pnpm test` → 9/9 OK (store, concurrencia, ausencia de cookie, logout y limpieza de caché); `pnpm build` → 496 módulos, 0 errores (solo warning de tamaño de chunk).
- **iOS:** la prueba automatizada simula ausencia de cookie y confirma que no hay llamada a `/me` ni sesión. Falta validación física en dispositivo, recomendada antes de producción.
- **Riesgos:** R-03 resuelto. R-06 (CSRF) sigue abierto.

---

## 2026-11-04 — Línea base documental (sin cambios de código)

- **Objetivo:** documentar el estado real del frontend y establecer la gobernanza del proyecto.
- **Módulos verificados:** Login, Dashboard, Comunidades, Habitantes, Usuarios, Auditoría y Perfil.
- **Archivos revisados:** `App.jsx`, `main.jsx`, `api.js`, `authStore`, `uiStore`, hooks de TanStack Query, services, validaciones, layout, componentes UI, `formatters.js`, `pdfExport.js`, `tailwind.config.js` e `index.css`.
- **Cambios:** ninguno en código de aplicación. Se crearon `AGENTS.md`, `MEMORY.md`, `PROJECT_CONTEXT.md`, `conocimiento_back.md`, `conocimiento_front.md` y las reglas en `.agents/rules/`.
- **Verificación:** `pnpm build` ejecutado en `frontend/`: **496 módulos transformados, 0 errores**. Warnings preexistentes: chunk principal de 972.50 kB y dynamic import de `authStore` (también importado estáticamente).
- **Riesgos / deudas (estado de la línea base):** tokens en `localStorage` (resuelto después como R-03), guardas de rol duplicadas, `limit=9999` en habitantes, errores de servidor sin mapeo a inputs, código muerto y ausencia de tests. Ver [`MEMORY.md`](../MEMORY.md).

---

## 2026-11-04 — Consolidación documental (sin cambios de código)

- **Objetivo:** cerrar la deuda documental y dejar un registro accionable de los riesgos detectados.
- **Archivos:** [`README.md`](../README.md) reescrito como documentación real de ComunApp; [`documentacion/riesgos_pendientes.md`](./riesgos_pendientes.md) creado con R-01 a R-21; [`MEMORY.md`](../MEMORY.md), [`PROJECT_CONTEXT.md`](../PROJECT_CONTEXT.md), [`AGENTS.md`](../AGENTS.md), [`conocimiento_front.md`](../conocimiento_front.md) y [`.agents/rules/`](../.agents/rules/) sincronizados.
- **Cambios:** documentación únicamente. No se modificó código de aplicación.
- **Verificación:** `pnpm build` en `frontend/`: 496 módulos, 0 errores; warnings preexistentes (chunk 972.50 kB y dynamic import de `authStore`). Enlaces relativos de Markdown: OK.
- **Riesgos / deudas:** R-21 resuelto. El resto queda abierto en el registro, priorizado por fases.

---

## 2026-11-04 — Formulario público de prueba para pagos de bombonas

- **Objetivo:** crear una vista frontend pública para visualizar y validar el flujo de solicitud de bombonas asociado a una comunidad.
- **Archivos:** [`frontend/src/pages/Publico/PagoBombonasPage.jsx`](../frontend/src/pages/Publico/PagoBombonasPage.jsx), [`frontend/src/validations/pagoBombonas.js`](../frontend/src/validations/pagoBombonas.js), [`frontend/src/App.jsx`](../frontend/src/App.jsx).
- **Cambios:**
  - Se añadió la ruta pública `/publico/pago-bombonas/:comunidadId`, fuera de `ProtectedRoute` y `AppLayout`.
  - Se incorporaron datos mock de comunidad, casas numéricas y precios referenciales.
  - Se añadieron selectores de cantidad para bombonas grandes, medianas y pequeñas, con cálculo reactivo del total en VES.
  - Se agregaron campos obligatorios para casa, propietario, referencia y comprobante de pago.
  - La confirmación de envío es simulada; no se usa axios, no se persisten datos y no se implementó backend.
- **Verificación:** `frontend/pnpm build` → 498 módulos, 0 errores; `frontend/pnpm test` → 9/9 pruebas OK. Warnings: chunk principal mayor a 500 kB y Browserslist desactualizado.
- **Riesgos / deudas:** R-22 a R-26 agregados al registro de riesgos. Antes de conectar backend deben resolverse abuso del flujo público, autoridad del cálculo/precios, seguridad de archivos, exposición de datos comunitarios y bootstrap de autenticación global.
