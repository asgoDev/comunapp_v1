import { formatFechaCorta } from './currency';

/**
 * Catálogo único de presentaciones de bombonas.
 * La vista pública y la administrativa consumen esta misma fuente.
 */
export const TIPOS_BOMBONA = [
  {
    key: 'grande',
    label: 'Bombona grande',
    nombre: 'Bombona grande',
    capacidad: '43 kg',
    icon: 'propane_tank',
  },
  {
    key: 'mediana',
    label: 'Bombona mediana',
    nombre: 'Bombona mediana',
    capacidad: '18 kg',
    icon: 'propane_tank',
  },
  {
    key: 'pequena',
    label: 'Bombona pequeña',
    nombre: 'Bombona pequeña',
    capacidad: '10 kg',
    icon: 'propane_tank',
  },
];

/**
 * Configuración visual de los estados de un pago.
 * Los valores coinciden exactamente con el enum del backend.
 */
export const ESTADO_PAGO = {
  pendiente: {
    label: 'Pendiente',
    icon: 'schedule',
    badge: 'bg-secondary-container/40 text-secondary border-secondary/30',
  },
  verificado: {
    label: 'Verificado',
    icon: 'check_circle',
    badge: 'bg-primary/10 text-primary border-primary/20',
  },
  rechazado: {
    label: 'Rechazado',
    icon: 'cancel',
    badge: 'bg-error/10 text-error border-error/20',
  },
};

export const ESTADOS_FILTRO = [
  { value: '', label: 'Todos los estados' },
  { value: 'pendiente', label: 'Pendientes' },
  { value: 'verificado', label: 'Verificados' },
  { value: 'rechazado', label: 'Rechazados' },
];

/**
 * URL pública absoluta para compartir con los habitantes.
 * @param {string} comunidadId
 * @returns {string}
 */
export const buildPublicJornadaUrl = (comunidadId) =>
  `${window.location.origin}/publico/pago-bombonas/${comunidadId}`;

/**
 * Payload de creación según rol.
 * `admin` envía la comunidad; `JEFE_COMUNIDAD` la omite porque el backend la deriva.
 * @param {object} data
 * @param {{ role: string }} options
 * @returns {object}
 */
export const buildCreateJornadaPayload = (data, { role }) => ({
  ...(role === 'admin' ? { comunidad: data.comunidad } : {}),
  precios: {
    grande: Number(data.precios.grande),
    mediana: Number(data.precios.mediana),
    pequena: Number(data.precios.pequena),
  },
  pagoMovil: data.pagoMovil,
});

/**
 * Parámetros server-side limpios para GET /bombonas/pagos.
 * @param {object} filters
 * @returns {object}
 */
export const buildPagosQueryParams = ({ jornadaId, estado, calle, search, page, limit = 20 }) => {
  const params = { page, limit, jornadaId };
  if (estado) params.estado = estado;
  if (calle) params.calle = calle;
  if (search?.trim()) params.search = search.trim();
  return params;
};

/**
 * Indica si un cambio de filtros debe volver a la primera página.
 * @param {object} prev
 * @param {object} next
 * @returns {boolean}
 */
export const shouldResetPage = (prev, next) =>
  prev.estado !== next.estado ||
  prev.calle !== next.calle ||
  prev.jornadaId !== next.jornadaId;

/**
 * Etiqueta de ubicación de un pago. Nunca renderiza `undefined`: cuando la calle
 * no está registrada (pagos históricos sin el campo) lo declara explícitamente.
 * @param {{ calle?: string|null, numeroCasa?: number|string|null }} pago
 * @returns {string}
 */
export const formatUbicacion = (pago) => {
  const calle = typeof pago?.calle === 'string' ? pago.calle.trim() : '';
  const casa = pago?.numeroCasa ?? '—';
  return calle ? `${calle} · Casa ${casa}` : `Casa ${casa} · calle no registrada`;
};

/**
 * Parámetros server-side de GET /bombonas/jornadas para listar las jornadas
 * cerradas de una comunidad (el backend las ordena de la más reciente a la más antigua).
 * @param {string} comunidadId
 * @returns {object}
 */
export const buildJornadasCerradasParams = (comunidadId) => ({
  comunidadId,
  activa: 'false',
  page: 1,
  limit: 50,
});

/**
 * Etiqueta legible de una jornada cerrada para el selector del historial.
 * Nunca imprime `undefined`: si falta la fecha o el conteo lo declara.
 * @param {object} [jornada]
 * @returns {string}
 */
export const buildJornadaCerradaLabel = (jornada = {}) => {
  const fecha = formatFechaCorta(jornada?.fechaCierre);
  const cantidad = Number(jornada?.pagosRegistrados) || 0;
  const pagos = `${cantidad} ${cantidad === 1 ? 'pago' : 'pagos'}`;
  const motivo = typeof jornada?.motivoCierre === 'string' ? jornada.motivoCierre.trim() : '';
  return `Cierre ${fecha} · ${pagos}${motivo ? ` · ${motivo}` : ''}`;
};

/**
 * Un comprobante solo puede firmarse si sigue disponible y no fue purgado.
 * @param {{ disponible?: boolean, eliminadoEn?: string|Date|null }} [comprobante]
 * @returns {boolean}
 */
export const isComprobanteDisponible = (comprobante) =>
  Boolean(comprobante?.disponible) && !comprobante?.eliminadoEn;

/**
 * Subconjunto del catálogo con cantidad solicitada mayor a cero, en orden de catálogo.
 * @param {{ bombonas?: object }} pago
 * @returns {Array<object>}
 */
export const tiposSolicitados = (pago) =>
  TIPOS_BOMBONA.filter((tipo) => Number(pago?.bombonas?.[tipo.key] || 0) > 0);
