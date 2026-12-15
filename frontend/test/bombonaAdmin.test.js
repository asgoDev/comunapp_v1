import { after, before, describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'vite';

let vite;
let api;
let useAuthStore;
let bombonaAdminService;
let buildCreateJornadaPayload;
let buildPagosQueryParams;
let buildPublicJornadaUrl;
let shouldResetPage;
let ESTADO_PAGO;
let TIPOS_BOMBONA;
let formatUbicacion;
let tiposSolicitados;
let buildJornadaCerradaLabel;
let buildJornadasCerradasParams;
let isComprobanteDisponible;
let getBombonaErrorMessage;
let crearJornadaSchema;
let rechazarPagoSchema;
let buildAprobadosReport;
let formatFechaCorta;
let formatVES;

const COMUNIDAD_ID = '64f0c2a1b2c3d4e5f6071829';
const JORNADA_ID = '64f0c2a1b2c3d4e5f6071840';

const PAGOS_APROBADOS = [
  {
    _id: '64f0c2a1b2c3d4e5f6071901',
    codigoSeguimiento: 'ABC123',
    calle: 'Calle 2',
    numeroCasa: 14,
    propietario: 'Ana Perez',
    referencia: '123456',
    bombonas: { grande: 1, mediana: 0, pequena: 2 },
    total: 370,
    createdAt: '2026-12-01T12:00:00.000Z',
  },
  {
    _id: '64f0c2a1b2c3d4e5f6071902',
    codigoSeguimiento: 'DEF456',
    calle: '',
    numeroCasa: 7,
    propietario: 'Luis Gomez',
    referencia: '999888',
    bombonas: { grande: 0, mediana: 3, pequena: 0 },
    total: 540,
    createdAt: '2026-12-02T12:00:00.000Z',
  },
];

const TOTALES_APROBADOS = {
  cantidad: 2,
  totalCentavos: 91000,
  total: 910,
  moneda: 'VES',
  bombonas: { grande: 1, mediana: 3, pequena: 2 },
};

const resetAuth = () => {
  useAuthStore.setState({
    user: null,
    isAuthenticated: false,
    accessToken: null,
  });
};

before(async () => {
  vite = await createServer({
    server: { middlewareMode: true },
    appType: 'custom',
    logLevel: 'silent',
  });

  const serviceModule = await vite.ssrLoadModule('/src/services/bombonaAdminService.js');
  const apiModule = await vite.ssrLoadModule('/src/services/api.js');
  const storeModule = await vite.ssrLoadModule('/src/stores/authStore.js');
  const utilsModule = await vite.ssrLoadModule('/src/utils/bombonaAdmin.js');
  const validationsModule = await vite.ssrLoadModule('/src/validations/bombonaAdmin.js');
  const aprobadosPdfModule = await vite.ssrLoadModule('/src/utils/bombonaAprobadosPdf.js');
  const currencyModule = await vite.ssrLoadModule('/src/utils/currency.js');
  const errorsModule = await vite.ssrLoadModule('/src/utils/bombonaErrors.js');

  bombonaAdminService = serviceModule.bombonaAdminService;
  api = apiModule.default;
  useAuthStore = storeModule.useAuthStore;
  ({
    buildCreateJornadaPayload,
    buildPagosQueryParams,
    buildPublicJornadaUrl,
    shouldResetPage,
    ESTADO_PAGO,
    TIPOS_BOMBONA,
    formatUbicacion,
    tiposSolicitados,
    buildJornadaCerradaLabel,
    buildJornadasCerradasParams,
    isComprobanteDisponible,
  } = utilsModule);
  ({ crearJornadaSchema, rechazarPagoSchema } = validationsModule);
  ({ buildAprobadosReport } = aprobadosPdfModule);
  ({ formatFechaCorta, formatVES } = currencyModule);
  ({ getBombonaErrorMessage } = errorsModule);
});

after(async () => {
  await vite?.close();
});

describe('Bombonas administrativas — helpers puros', () => {
  it('incluye la comunidad solo cuando el rol es admin', () => {
    const values = {
      comunidad: COMUNIDAD_ID,
      precios: { grande: 250.5, mediana: 180, pequena: 120 },
      pagoMovil: {
        banco: 'Banesco',
        telefono: '0414-1234567',
        documento: 'V-12345678',
        titular: 'Ana Perez',
      },
    };

    const adminPayload = buildCreateJornadaPayload(values, { role: 'admin' });
    const jefePayload = buildCreateJornadaPayload(values, { role: 'JEFE_COMUNIDAD' });

    assert.equal(adminPayload.comunidad, COMUNIDAD_ID);
    assert.equal('comunidad' in jefePayload, false);
    assert.deepEqual(adminPayload.precios, { grande: 250.5, mediana: 180, pequena: 120 });
    assert.equal(adminPayload.pagoMovil.banco, 'Banesco');
  });

  it('omite filtros vacíos y conserva jornada, página y límite', () => {
    const minimal = buildPagosQueryParams({ jornadaId: JORNADA_ID, page: 2 });
    const complete = buildPagosQueryParams({
      jornadaId: JORNADA_ID,
      estado: 'pendiente',
      calle: 'Calle 2',
      search: '  ABC123  ',
      page: 3,
      limit: 10,
    });

    assert.deepEqual(minimal, { page: 2, limit: 20, jornadaId: JORNADA_ID });
    assert.deepEqual(complete, {
      page: 3,
      limit: 10,
      jornadaId: JORNADA_ID,
      estado: 'pendiente',
      calle: 'Calle 2',
      search: 'ABC123',
    });
  });

  it('resetea la página ante filtros o jornada, pero no ante cambio solo de página', () => {
    const base = { estado: '', calle: '', jornadaId: JORNADA_ID };

    assert.equal(shouldResetPage(base, { ...base, estado: 'pendiente' }), true);
    assert.equal(shouldResetPage(base, { ...base, calle: 'Calle 2' }), true);
    assert.equal(shouldResetPage(base, { ...base, jornadaId: 'otra' }), true);
    assert.equal(shouldResetPage({ ...base, page: 1 }, { ...base, page: 2 }), false);
  });

  it('construye la URL pública con el origen actual', () => {
    const originalWindow = globalThis.window;
    globalThis.window = { location: { origin: 'https://comunapp.test' } };
    try {
      assert.equal(
        buildPublicJornadaUrl(COMUNIDAD_ID),
        `https://comunapp.test/publico/pago-bombonas/${COMUNIDAD_ID}`,
      );
    } finally {
      if (originalWindow) globalThis.window = originalWindow;
      else delete globalThis.window;
    }
  });

  it('expone exactamente los estados Pendiente, Verificado y Rechazado', () => {
    assert.deepEqual(Object.keys(ESTADO_PAGO).sort(), ['pendiente', 'rechazado', 'verificado']);
    assert.equal(ESTADO_PAGO.pendiente.label, 'Pendiente');
    assert.equal(ESTADO_PAGO.verificado.label, 'Verificado');
    assert.equal(ESTADO_PAGO.rechazado.label, 'Rechazado');
    assert.equal(
      Object.values(ESTADO_PAGO).some((estado) => /aprobado/i.test(estado.label)),
      false,
    );
  });
});

describe('Bombonas administrativas — ubicación y tipos solicitados', () => {
  it('muestra calle y casa cuando la calle existe', () => {
    assert.equal(
      formatUbicacion({ calle: 'Calle 2', numeroCasa: 14 }),
      'Calle 2 · Casa 14',
    );
  });

  it('avisa cuando falta la calle en lugar de mostrar undefined', () => {
    assert.equal(
      formatUbicacion({ calle: null, numeroCasa: 14 }),
      'Casa 14 · calle no registrada',
    );
    assert.equal(
      formatUbicacion({ calle: '', numeroCasa: 14 }),
      'Casa 14 · calle no registrada',
    );
    assert.equal(
      formatUbicacion({ calle: '   ', numeroCasa: 14 }),
      'Casa 14 · calle no registrada',
    );
  });

  it('devuelve solo los tipos con cantidad mayor a cero, en orden de catálogo', () => {
    const solicitados = tiposSolicitados({
      bombonas: { grande: 1, mediana: 0, pequena: 2 },
    });

    assert.deepEqual(solicitados, [TIPOS_BOMBONA[0], TIPOS_BOMBONA[2]]);
    assert.deepEqual(solicitados.map((tipo) => tipo.key), ['grande', 'pequena']);
  });

  it('devuelve lista vacía cuando ninguna cantidad es mayor a cero', () => {
    assert.deepEqual(
      tiposSolicitados({ bombonas: { grande: 0, mediana: 0, pequena: 0 } }),
      [],
    );
    assert.deepEqual(tiposSolicitados({}), []);
  });
});

describe('Bombonas administrativas — reporte de aprobados', () => {
  const headEsperado = [
    [
      { content: '#', rowSpan: 2 },
      { content: 'Casa / Calle', rowSpan: 2 },
      { content: 'Pagador', rowSpan: 2 },
      { content: 'Referencia', rowSpan: 2 },
      { content: 'Fecha de pago', rowSpan: 2 },
      { content: 'Bombonas', colSpan: 3 },
      { content: 'Total', rowSpan: 2 },
    ],
    [{ content: 'Grande' }, { content: 'Mediana' }, { content: 'Pequeña' }],
  ];

  it('arma el encabezado de dos filas con el span de Bombonas', () => {
    const { head } = buildAprobadosReport(PAGOS_APROBADOS, TOTALES_APROBADOS);

    assert.deepEqual(head, headEsperado);

    const columnasFilaSuperior = head[0].reduce(
      (total, celda) => total + (celda.colSpan || 1),
      0,
    );
    assert.equal(columnasFilaSuperior, 9);
    assert.equal(head[1].length, 3);
  });

  it('enumera cada pago en el orden exportado con sus cantidades por tipo', () => {
    const { body } = buildAprobadosReport(PAGOS_APROBADOS, TOTALES_APROBADOS);

    assert.deepEqual(body, [
      [
        1,
        'Calle 2 · Casa 14',
        'Ana Perez',
        '123456',
        formatFechaCorta(PAGOS_APROBADOS[0].createdAt),
        1,
        0,
        2,
        formatVES(370),
      ],
      [
        2,
        'Casa 7 · calle no registrada',
        'Luis Gomez',
        '999888',
        formatFechaCorta(PAGOS_APROBADOS[1].createdAt),
        0,
        3,
        0,
        formatVES(540),
      ],
    ]);
  });

  it('cierra con una fila de totales con cantidades por tipo y monto de totales', () => {
    const { foot } = buildAprobadosReport(PAGOS_APROBADOS, TOTALES_APROBADOS);

    assert.deepEqual(foot, [
      [{ content: 'TOTAL', colSpan: 5 }, 1, 3, 2, formatVES(TOTALES_APROBADOS.total)],
    ]);
  });

  it('genera una fila de totales en cero cuando no hay aprobados', () => {
    const reporte = buildAprobadosReport([], {
      cantidad: 0,
      totalCentavos: 0,
      total: 0,
      moneda: 'VES',
      bombonas: { grande: 0, mediana: 0, pequena: 0 },
    });

    assert.deepEqual(reporte.head, headEsperado);
    assert.deepEqual(reporte.body, []);
    assert.deepEqual(reporte.foot, [
      [{ content: 'TOTAL', colSpan: 5 }, 0, 0, 0, formatVES(0)],
    ]);
  });
});

describe('Bombonas administrativas — servicio autenticado', () => {
  it('consulta las calles de la jornada con el endpoint y parámetro correctos', async (t) => {
    resetAuth();
    const previousAdapter = api.defaults.adapter;
    t.after(() => { api.defaults.adapter = previousAdapter; });
    let capturedConfig;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return { data: { calles: [] }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await bombonaAdminService.listCalles({ jornadaId: JORNADA_ID });

    assert.equal(capturedConfig.url, '/bombonas/pagos/calles');
    assert.equal(capturedConfig.method, 'get');
    assert.deepEqual(capturedConfig.params, { jornadaId: JORNADA_ID });
  });

  it('consulta los pagos aprobados con el jornadaId por parámetro', async (t) => {
    resetAuth();
    const previousAdapter = api.defaults.adapter;
    t.after(() => { api.defaults.adapter = previousAdapter; });
    let capturedConfig;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return { data: { pagos: [], totales: {} }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await bombonaAdminService.listPagosAprobados({ jornadaId: JORNADA_ID });

    assert.equal(capturedConfig.url, '/bombonas/pagos/aprobados');
    assert.equal(capturedConfig.method, 'get');
    assert.deepEqual(capturedConfig.params, { jornadaId: JORNADA_ID });
  });

  it('pide las filas de aprobados con incluirPagos "true" cuando se solicitan', async (t) => {
    resetAuth();
    const previousAdapter = api.defaults.adapter;
    t.after(() => { api.defaults.adapter = previousAdapter; });
    let capturedConfig;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return { data: { pagos: [], totales: {} }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await bombonaAdminService.listPagosAprobados({
      jornadaId: JORNADA_ID,
      incluirPagos: true,
    });

    assert.equal(capturedConfig.url, '/bombonas/pagos/aprobados');
    assert.equal(capturedConfig.params.incluirPagos, 'true');
    assert.equal(
      new URLSearchParams(capturedConfig.params).get('incluirPagos'),
      'true',
    );
    assert.equal(capturedConfig.params.jornadaId, JORNADA_ID);
  });

  it('omite incluirPagos cuando no se piden filas', async (t) => {
    resetAuth();
    const previousAdapter = api.defaults.adapter;
    t.after(() => { api.defaults.adapter = previousAdapter; });
    let capturedConfig;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return { data: { pagos: [], totales: {} }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await bombonaAdminService.listPagosAprobados({ jornadaId: JORNADA_ID, incluirPagos: false });

    assert.equal('incluirPagos' in capturedConfig.params, false);
    assert.equal(new URLSearchParams(capturedConfig.params).get('incluirPagos'), null);
  });

  it('envía el filtro de calle al listado de pagos', async (t) => {
    resetAuth();
    const previousAdapter = api.defaults.adapter;
    t.after(() => { api.defaults.adapter = previousAdapter; });
    let capturedConfig;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return { data: { pagos: [] }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await bombonaAdminService.listPagos({
      page: 1,
      limit: 20,
      jornadaId: JORNADA_ID,
      calle: 'Calle 2',
      estado: 'pendiente',
    });

    assert.equal(capturedConfig.url, '/bombonas/pagos');
    assert.equal(capturedConfig.params.calle, 'Calle 2');
    assert.equal(capturedConfig.params.estado, 'pendiente');
  });

  it('usa el cliente autenticado e inyecta el access token en memoria', async (t) => {
    resetAuth();
    useAuthStore.setState({ accessToken: 'token-admin' });
    t.after(() => resetAuth());
    const previousAdapter = api.defaults.adapter;
    t.after(() => { api.defaults.adapter = previousAdapter; });
    let capturedConfig;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return { data: { jornadas: [] }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await bombonaAdminService.listJornadas({ page: 1 });

    const authorization =
      capturedConfig.headers?.Authorization || capturedConfig.headers?.get?.('Authorization');
    assert.equal(authorization, 'Bearer token-admin');
    assert.equal(capturedConfig.withCredentials, true);
  });
});

describe('Bombonas administrativas — historial de jornadas cerradas', () => {
  it('formatea la etiqueta de jornada cerrada con fecha de cierre y pagos registrados', () => {
    const fechaCierre = '2026-12-07T14:30:00.000Z';
    const label = buildJornadaCerradaLabel({
      fechaCierre,
      pagosRegistrados: 12,
    });

    assert.equal(label, `Cierre ${formatFechaCorta(fechaCierre)} · 12 pagos`);
  });

  it('tolera fechaCierre o pagosRegistrados ausentes sin imprimir undefined', () => {
    const fechaCierre = '2026-12-07T14:30:00.000Z';
    const sinFecha = buildJornadaCerradaLabel({ pagosRegistrados: 3 });
    const sinPagos = buildJornadaCerradaLabel({ fechaCierre });
    const vacia = buildJornadaCerradaLabel({});

    for (const label of [sinFecha, sinPagos, vacia]) {
      assert.equal(/undefined|NaN/.test(label), false, `etiqueta inválida: ${label}`);
    }
    assert.equal(sinFecha, `Cierre ${formatFechaCorta(null)} · 3 pagos`);
    assert.equal(sinPagos, `Cierre ${formatFechaCorta(fechaCierre)} · 0 pagos`);
    assert.equal(vacia, `Cierre ${formatFechaCorta(null)} · 0 pagos`);
  });

  it('usa singular cuando hay un solo pago y añade el motivo de cierre si existe', () => {
    const fechaCierre = '2026-12-07T14:30:00.000Z';

    assert.equal(
      buildJornadaCerradaLabel({ fechaCierre, pagosRegistrados: 1 }),
      `Cierre ${formatFechaCorta(fechaCierre)} · 1 pago`,
    );
    assert.equal(
      buildJornadaCerradaLabel({
        fechaCierre,
        pagosRegistrados: 2,
        motivoCierre: '  Culminó la entrega  ',
      }),
      `Cierre ${formatFechaCorta(fechaCierre)} · 2 pagos · Culminó la entrega`,
    );
  });

  it('arma los parámetros de jornadas cerradas con activa "false" y la comunidad', () => {
    assert.deepEqual(buildJornadasCerradasParams(COMUNIDAD_ID), {
      comunidadId: COMUNIDAD_ID,
      activa: 'false',
      page: 1,
      limit: 50,
    });
  });

  it('consulta las jornadas cerradas enviando activa "false" y la comunidad', async (t) => {
    resetAuth();
    const previousAdapter = api.defaults.adapter;
    t.after(() => { api.defaults.adapter = previousAdapter; });
    let capturedConfig;
    api.defaults.adapter = async (config) => {
      capturedConfig = config;
      return { data: { jornadas: [] }, status: 200, statusText: 'OK', headers: {}, config };
    };

    await bombonaAdminService.listJornadas(buildJornadasCerradasParams(COMUNIDAD_ID));

    assert.equal(capturedConfig.url, '/bombonas/jornadas');
    assert.equal(capturedConfig.method, 'get');
    assert.deepEqual(capturedConfig.params, {
      comunidadId: COMUNIDAD_ID,
      activa: 'false',
      page: 1,
      limit: 50,
    });
  });
});

describe('Bombonas administrativas — comprobante purgado y errores de revisión', () => {
  it('considera no disponible el comprobante purgado o eliminado', () => {
    assert.equal(isComprobanteDisponible({ disponible: true }), true);
    assert.equal(isComprobanteDisponible({ disponible: false }), false);
    assert.equal(
      isComprobanteDisponible({
        disponible: true,
        eliminadoEn: '2026-12-05T00:00:00.000Z',
      }),
      false,
    );
    assert.equal(isComprobanteDisponible(undefined), false);
  });

  it('traduce JORNADA_CERRADA a un mensaje en español distinto del genérico', () => {
    const message = getBombonaErrorMessage({
      response: { status: 409, data: { code: 'JORNADA_CERRADA' } },
    });

    assert.match(message, /cerrada/i);
    assert.equal(/No se pudo registrar la solicitud/.test(message), false);
  });
});

describe('Bombonas administrativas — validaciones de formulario', () => {
  const pagoMovilValido = {
    banco: 'Banesco',
    telefono: '0414-1234567',
    documento: 'v-12345678',
    titular: 'Ana Perez',
  };

  it('acepta una jornada válida y normaliza el documento a mayúsculas', () => {
    const result = crearJornadaSchema.safeParse({
      precios: { grande: 250.5, mediana: 180, pequena: 120 },
      pagoMovil: pagoMovilValido,
    });

    assert.equal(result.success, true);
    assert.equal(result.data.pagoMovil.documento, 'V-12345678');
  });

  it('rechaza precios con tres decimales, teléfono mal formado y documento inválido', () => {
    const tresDecimales = crearJornadaSchema.safeParse({
      precios: { grande: 1.234, mediana: 180, pequena: 120 },
      pagoMovil: pagoMovilValido,
    });
    const telefonoInvalido = crearJornadaSchema.safeParse({
      precios: { grande: 250, mediana: 180, pequena: 120 },
      pagoMovil: { ...pagoMovilValido, telefono: '0414-123' },
    });
    const documentoInvalido = crearJornadaSchema.safeParse({
      precios: { grande: 250, mediana: 180, pequena: 120 },
      pagoMovil: { ...pagoMovilValido, documento: '12345678' },
    });

    assert.equal(tresDecimales.success, false);
    assert.equal(telefonoInvalido.success, false);
    assert.equal(documentoInvalido.success, false);
  });

  it('exige un motivo de rechazo de al menos 5 caracteres', () => {
    assert.equal(rechazarPagoSchema.safeParse({ motivoRechazo: 'mal' }).success, false);
    assert.equal(
      rechazarPagoSchema.safeParse({ motivoRechazo: 'Referencia ajena' }).success,
      true,
    );
  });
});
