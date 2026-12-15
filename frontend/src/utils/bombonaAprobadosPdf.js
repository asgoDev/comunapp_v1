import { jsPDF } from 'jspdf';
import 'jspdf-autotable';
import { TIPOS_BOMBONA, formatUbicacion } from './bombonaAdmin';
import { formatFechaCorta, formatVES } from './currency';

/**
 * Encabezado de dos filas: `Bombonas` abarca las tres sub-columnas por tipo.
 * Orden de columnas (9 en total): #, Casa / Calle, Pagador, Referencia,
 * Fecha de pago, Grande, Mediana, Pequeña, Total.
 */
const HEAD_APROBADOS = [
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

const cantidad = (valor) => Number(valor || 0);

/**
 * Suma las cantidades por tipo de las filas exportadas. Solo se usa como
 * respaldo cuando el backend no entrega `totales.bombonas`; la fuente
 * autoritativa es la agregación del servidor.
 * @param {Array<object>} pagos
 * @returns {{ grande: number, mediana: number, pequena: number }}
 */
const sumarBombonas = (pagos) =>
  pagos.reduce(
    (acumulado, pago) => {
      TIPOS_BOMBONA.forEach((tipo) => {
        acumulado[tipo.key] += cantidad(pago.bombonas?.[tipo.key]);
      });
      return acumulado;
    },
    { grande: 0, mediana: 0, pequena: 0 },
  );

/**
 * Construye el reporte de pagos aprobados para `jspdf-autotable`.
 * Función pura: no toca el DOM ni genera archivos.
 *
 * @param {Array<object>} pagos Pagos aprobados en el orden a exportar
 * @param {object} totales Totales agregados del backend (`cantidad`, `total`, `bombonas`)
 * @returns {{ head: Array, body: Array, foot: Array }}
 */
export const buildAprobadosReport = (pagos = [], totales = {}) => {
  const filas = pagos.map((pago, indice) => [
    indice + 1,
    formatUbicacion(pago),
    pago.propietario || '—',
    pago.referencia || '—',
    formatFechaCorta(pago.createdAt),
    cantidad(pago.bombonas?.grande),
    cantidad(pago.bombonas?.mediana),
    cantidad(pago.bombonas?.pequena),
    formatVES(pago.total),
  ]);

  const bombonas = totales?.bombonas ?? sumarBombonas(pagos);

  const pie = [
    [
      { content: 'TOTAL', colSpan: 5 },
      cantidad(bombonas.grande),
      cantidad(bombonas.mediana),
      cantidad(bombonas.pequena),
      formatVES(totales?.total),
    ],
  ];

  return { head: HEAD_APROBADOS, body: filas, foot: pie };
};

/**
 * Genera y descarga el PDF del listado de pagos aprobados de una jornada.
 *
 * @param {object} options
 * @param {Array<object>} options.pagos Pagos aprobados a exportar
 * @param {object} options.totales Totales agregados del backend
 * @param {object} options.jornada Jornada activa (para el encabezado)
 * @param {string} options.comunidadNombre Nombre de la comunidad
 * @param {boolean} [options.truncado] Verdadero si el listado llegó al tope de filas
 */
export const exportAprobadosToPDF = ({
  pagos = [],
  totales = {},
  jornada,
  comunidadNombre,
  truncado = false,
}) => {
  const doc = new jsPDF({
    orientation: 'landscape',
    unit: 'mm',
    format: 'a4',
  });

  const marginX = 14;
  const pageWidth = doc.internal.pageSize.width; // A4 horizontal: 297mm
  const { head, body, foot } = buildAprobadosReport(pagos, totales);

  const generadoEn = new Date();
  const fechaGeneracion = formatFechaCorta(generadoEn);
  const horaGeneracion = new Intl.DateTimeFormat('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
  }).format(generadoEn);

  // Encabezado institucional
  doc.setTextColor(33, 33, 33);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.text('REPÚBLICA BOLIVARIANA DE VENEZUELA', marginX, 12);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  doc.text(`Comunidad: ${(comunidadNombre || '—').toUpperCase()}`, marginX, 17);

  doc.setFont('helvetica', 'bold');
  doc.text(`Fecha: ${fechaGeneracion}`, pageWidth - marginX - 50, 12);
  doc.setFont('helvetica', 'normal');
  doc.text(
    `Aprobados: ${cantidad(totales?.cantidad)}`,
    pageWidth - marginX - 50,
    17,
  );

  // Título del reporte
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(51, 51, 102);
  doc.text('LISTADO DE PAGOS APROBADOS', pageWidth / 2, 28, { align: 'center' });
  doc.setTextColor(0, 0, 0);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.5);
  // En una jornada cerrada el documento es una constancia: lleva la fecha de cierre.
  const cierre = jornada?.fechaCierre ? ` · Cerrada el ${formatFechaCorta(jornada.fechaCierre)}` : '';
  doc.text(
    `Jornada del ${formatFechaCorta(jornada?.createdAt)}${cierre} · Total recaudado: ${formatVES(totales?.total)}${truncado ? ' · Se listan los primeros 2000 pagos; los totales incluyen todos' : ''}`,
    pageWidth / 2,
    34,
    { align: 'center' },
  );

  doc.autoTable({
    startY: 38,
    head,
    body,
    foot,
    theme: 'striped',
    headStyles: {
      fillColor: [51, 51, 102],
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
    },
    footStyles: {
      fillColor: [230, 230, 240],
      textColor: [33, 33, 33],
      fontStyle: 'bold',
      fontSize: 8.5,
      halign: 'center',
    },
    bodyStyles: {
      fontSize: 8,
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: 10, halign: 'center' }, // #
      1: { cellWidth: 52 }, // Casa / Calle
      2: { cellWidth: 52 }, // Pagador
      3: { cellWidth: 34, halign: 'center' }, // Referencia
      4: { cellWidth: 26, halign: 'center' }, // Fecha de pago
      5: { cellWidth: 20, halign: 'center' }, // Grande
      6: { cellWidth: 20, halign: 'center' }, // Mediana
      7: { cellWidth: 20, halign: 'center' }, // Pequeña
      8: { cellWidth: 30, halign: 'right' }, // Total
    },
    margin: { left: marginX, right: marginX },
    styles: {
      overflow: 'linebreak',
    },
  });

  // Pie con la marca de generación
  const finalY = doc.lastAutoTable.finalY || 100;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(80, 80, 80);
  doc.text(
    `Documento generado el ${fechaGeneracion} a las ${horaGeneracion}`,
    marginX,
    finalY + 8,
  );

  const safeComunidad = (comunidadNombre || 'comunidad')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_');
  const filename = `aprobados_${safeComunidad}_${fechaGeneracion.replace(/\//g, '-')}.pdf`;
  doc.save(filename);
};
