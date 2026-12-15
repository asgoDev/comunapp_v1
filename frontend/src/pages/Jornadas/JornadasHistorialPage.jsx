import { useEffect, useMemo, useState } from 'react';
import toast from 'react-hot-toast';
import Button from '../../components/ui/Button';
import Icon from '../../components/ui/Icon';
import { useAuthStore } from '../../stores/authStore';
import { useComunidadesDropdown } from '../../hooks/useComunidadQueries';
import { useJornadasCerradas, usePagos, usePagosAprobados } from '../../hooks/useBombonaAdminQueries';
import { bombonaAdminService } from '../../services/bombonaAdminService';
import { buildJornadaCerradaLabel, buildPagosQueryParams } from '../../utils/bombonaAdmin';
import { exportAprobadosToPDF } from '../../utils/bombonaAprobadosPdf';
import { formatVES } from '../../utils/currency';
import JornadaCerradaCard from './components/JornadaCerradaCard';
import PagoDetalleModal from './components/PagoDetalleModal';
import PagosTable from './components/PagosTable';

const InfoCard = ({ icon, title, message, action, tone = 'primary' }) => {
  const toneClasses = tone === 'error'
    ? 'bg-error/10 text-error'
    : 'bg-primary/10 text-primary';

  return (
    <section className="rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-lg text-center shadow-sm sm:p-8">
      <div className={`mx-auto mb-md flex h-14 w-14 items-center justify-center rounded-full ${toneClasses}`}>
        <Icon name={icon} size="30px" />
      </div>
      <h3 className="text-headline-sm font-bold text-on-surface">{title}</h3>
      <p className="mx-auto mt-sm max-w-lg text-body-md text-on-surface-variant">{message}</p>
      {action && <div className="mt-lg flex justify-center">{action}</div>}
    </section>
  );
};

export default function JornadasHistorialPage() {
  const user = useAuthStore((s) => s.user);
  const isAdmin = user?.role === 'admin';
  const comunidadUsuario = user?.comunidad?._id || user?.comunidad || '';

  const [comunidadId, setComunidadId] = useState(isAdmin ? '' : comunidadUsuario);
  const [jornadaSeleccionadaId, setJornadaSeleccionadaId] = useState('');
  const [page, setPage] = useState(1);
  const [pagoSeleccionadoId, setPagoSeleccionadoId] = useState(null);
  const [exportandoAprobados, setExportandoAprobados] = useState(false);

  useEffect(() => {
    if (!isAdmin) setComunidadId(comunidadUsuario);
  }, [comunidadUsuario, isAdmin]);

  useEffect(() => {
    setJornadaSeleccionadaId('');
    setPage(1);
  }, [comunidadId]);

  const { data: comunidades = [] } = useComunidadesDropdown({ enabled: isAdmin });
  const {
    data: jornadas = [],
    isLoading: isLoadingJornadas,
    isError: isErrorJornadas,
    refetch: refetchJornadas,
  } = useJornadasCerradas(comunidadId || null);

  const idsJornadas = useMemo(
    () => jornadas.map((jornada) => jornada._id).join(','),
    [jornadas],
  );

  // Las jornadas llegan ordenadas de la más reciente a la más antigua: se
  // preselecciona la primera y se conserva la elegida si sigue en la lista.
  useEffect(() => {
    if (!idsJornadas) {
      setJornadaSeleccionadaId('');
      return;
    }
    const ids = idsJornadas.split(',');
    setJornadaSeleccionadaId((actual) => (ids.includes(actual) ? actual : ids[0]));
  }, [idsJornadas]);

  const jornada = useMemo(
    () => jornadas.find((item) => item._id === jornadaSeleccionadaId) || null,
    [jornadaSeleccionadaId, jornadas],
  );

  // La tabla de la constancia solo muestra pagos aprobados (`verificado`) de
  // la jornada cerrada, paginados con el endpoint existente de pagos.
  const filters = useMemo(
    () => buildPagosQueryParams({
      jornadaId: jornada?._id,
      estado: 'verificado',
      page,
      limit: 20,
    }),
    [jornada?._id, page],
  );

  const {
    data: pagosData,
    isLoading: isLoadingPagos,
    isError: isErrorPagos,
    refetch: refetchPagos,
  } = usePagos(filters);

  // Consulta liviana: solo `totales` (sin filas). Las filas se piden al exportar.
  const { data: aprobados, isLoading: isLoadingAprobados } = usePagosAprobados(jornada?._id);
  const totalesAprobados = aprobados?.totales;
  const puedeExportar = Number(totalesAprobados?.cantidad || 0) > 0;

  const comunidadSeleccionada = useMemo(
    () => comunidades.find((comunidad) => comunidad._id === comunidadId),
    [comunidadId, comunidades],
  );
  const comunidadNombre = jornada?.comunidad?.nombre
    || comunidadSeleccionada?.nombre
    || (typeof user?.comunidad === 'object' ? user?.comunidad?.nombre : '')
    || '';

  const pagination = pagosData?.pagination || { page: 1, pages: 1, total: 0, limit: 20 };
  const pagos = pagosData?.pagos || [];

  useEffect(() => {
    setPage(1);
  }, [jornada?._id]);

  const handleComunidadChange = (event) => {
    setComunidadId(event.target.value);
    setJornadaSeleccionadaId('');
    setPage(1);
  };

  const exportarAprobados = async () => {
    if (!jornada?._id || !puedeExportar || exportandoAprobados) return;
    setExportandoAprobados(true);
    try {
      const { data } = await bombonaAdminService.listPagosAprobados({
        jornadaId: jornada._id,
        incluirPagos: true,
      });
      const pagosExportables = data?.pagos || [];

      if (pagosExportables.length === 0) {
        toast.error('No hay pagos aprobados para exportar.');
        return;
      }

      exportAprobadosToPDF({
        pagos: pagosExportables,
        totales: data?.totales || totalesAprobados,
        jornada,
        comunidadNombre,
        truncado: Boolean(data?.truncado),
      });
    } catch (error) {
      toast.error(
        error.response?.data?.message || 'No se pudo generar el listado de aprobados.',
      );
    } finally {
      setExportandoAprobados(false);
    }
  };

  const renderContenido = () => {
    if (!comunidadId) {
      return (
        <InfoCard
          icon="home_work"
          title="Seleccione una comunidad"
          message={
            isAdmin
              ? 'Seleccione una comunidad para consultar el historial de sus jornadas cerradas.'
              : 'Su usuario no tiene una comunidad asignada. Contacte al administrador.'
          }
        />
      );
    }

    if (isLoadingJornadas) {
      return (
        <div className="animate-pulse space-y-md rounded-xl border border-outline-variant/15 bg-surface-container-lowest p-lg shadow-sm">
          <div className="h-7 w-1/3 rounded-lg bg-surface-container" />
          <div className="h-4 w-2/3 rounded-lg bg-surface-container" />
          <div className="h-40 rounded-lg bg-surface-container" />
        </div>
      );
    }

    if (isErrorJornadas) {
      return (
        <InfoCard
          icon="cloud_off"
          tone="error"
          title="No se pudo cargar el historial"
          message="Revise su conexión e intente nuevamente."
          action={(
            <Button
              type="button"
              variant="outline"
              onClick={() => refetchJornadas()}
              icon={<Icon name="refresh" size="18px" />}
            >
              Reintentar
            </Button>
          )}
        />
      );
    }

    if (jornadas.length === 0) {
      return (
        <InfoCard
          icon="event_busy"
          title="Sin jornadas cerradas"
          message={`No hay jornadas cerradas para ${comunidadNombre || 'esta comunidad'}. El historial de pagos aprobados aparece cuando se cierra una jornada.`}
        />
      );
    }

    return (
      <>
        <section className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-md shadow-sm">
          <div className="max-w-md space-y-1">
            <label htmlFor="jornada-cerrada" className="block text-label-lg text-on-surface-variant">
              Jornada cerrada
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-outline">
                <Icon name="history" size="20px" />
              </span>
              <select
                id="jornada-cerrada"
                value={jornadaSeleccionadaId}
                onChange={(event) => setJornadaSeleccionadaId(event.target.value)}
                aria-label="Seleccionar jornada cerrada"
                className="w-full appearance-none rounded-lg border border-outline-variant/40 bg-surface-container-low py-2 pl-10 pr-10 text-body-sm text-on-surface transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                {jornadas.map((item) => (
                  <option key={item._id} value={item._id}>
                    {buildJornadaCerradaLabel(item)}
                  </option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-outline">
                <Icon name="arrow_drop_down" />
              </span>
            </div>
          </div>
        </section>

        {jornada && (
          <>
            <JornadaCerradaCard jornada={jornada} comunidadNombre={comunidadNombre} />

            <section className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-md shadow-sm">
              <div className="flex flex-col gap-md sm:flex-row sm:items-center sm:justify-between">
                <div className="grid grid-cols-1 gap-md sm:grid-cols-2">
                  <div className="flex items-center gap-sm">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
                      <Icon name="payments" size="22px" />
                    </div>
                    <div>
                      <p className="text-label-sm text-on-surface-variant">Total recaudado</p>
                      <p className="text-headline-sm font-bold text-on-surface">
                        {isLoadingAprobados ? 'Cargando...' : formatVES(totalesAprobados?.total)}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-sm">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary-container/40 text-secondary">
                      <Icon name="check_circle" size="22px" />
                    </div>
                    <div>
                      <p className="text-label-sm text-on-surface-variant">Pagos aprobados</p>
                      <p className="text-headline-sm font-bold text-on-surface">
                        {isLoadingAprobados ? '—' : totalesAprobados?.cantidad ?? 0}
                      </p>
                    </div>
                  </div>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  onClick={exportarAprobados}
                  disabled={!puedeExportar || exportandoAprobados}
                  loading={exportandoAprobados}
                  title={
                    puedeExportar
                      ? 'Descargar el listado de pagos aprobados en PDF'
                      : 'No hay pagos aprobados para exportar'
                  }
                  icon={<Icon name="picture_as_pdf" size="18px" />}
                >
                  Exportar aprobados a PDF
                </Button>
              </div>

              {aprobados?.truncado && (
                <p className="mt-sm text-label-sm text-on-surface-variant">
                  Se listan los 2000 pagos aprobados más antiguos. Los totales incluyen todos los aprobados.
                </p>
              )}
            </section>

            {isErrorPagos ? (
              <InfoCard
                icon="cloud_off"
                tone="error"
                title="No se pudieron cargar los pagos aprobados"
                message="Revise su conexión e intente nuevamente."
                action={(
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => refetchPagos()}
                    icon={<Icon name="refresh" size="18px" />}
                  >
                    Reintentar
                  </Button>
                )}
              />
            ) : (
              <PagosTable
                pagos={pagos}
                isLoading={isLoadingPagos}
                isError={isErrorPagos}
                onVerDetalle={setPagoSeleccionadoId}
                pagination={pagination}
                onPageChange={setPage}
                isEmpty={!isLoadingPagos && pagos.length === 0}
                emptyTitle="Sin pagos aprobados"
                emptyMessage="Esta jornada cerrada no tiene pagos aprobados."
              />
            )}
          </>
        )}
      </>
    );
  };

  return (
    <div className="space-y-lg animate-fade-in-up">
      <div className="flex flex-col justify-between gap-md md:flex-row md:items-center">
        <div>
          <div className="flex items-center gap-xs text-label-sm text-on-surface-variant">
            <Icon name="event_note" size="16px" />
            <span>Jornadas</span>
            <Icon name="chevron_right" size="14px" />
            <span>Bombonas</span>
            <Icon name="chevron_right" size="14px" />
            <span>Historial</span>
          </div>
          <h2 className="text-headline-lg font-headline-lg text-primary">Historial de Jornadas</h2>
          <p className="text-body-sm text-on-surface-variant">
            Constancia de pagos aprobados de jornadas cerradas por comunidad.
          </p>
        </div>
      </div>

      <section className="rounded-xl border border-outline-variant/10 bg-surface-container-lowest p-md shadow-sm">
        {isAdmin ? (
          <div className="max-w-md space-y-1">
            <label htmlFor="comunidad-historial" className="block text-label-lg text-on-surface-variant">
              Comunidad
            </label>
            <div className="relative">
              <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-outline">
                <Icon name="location_city" size="20px" />
              </span>
              <select
                id="comunidad-historial"
                value={comunidadId}
                onChange={handleComunidadChange}
                className="w-full appearance-none rounded-lg border border-outline-variant/40 bg-surface-container-low py-2 pl-10 pr-10 text-body-sm text-on-surface transition-all focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="">Seleccione una comunidad...</option>
                {comunidades.map((comunidad) => (
                  <option key={comunidad._id} value={comunidad._id}>{comunidad.nombre}</option>
                ))}
              </select>
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-outline">
                <Icon name="arrow_drop_down" />
              </span>
            </div>
          </div>
        ) : (
          <div className="flex items-center gap-sm">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary">
              <Icon name="location_city" size="22px" />
            </div>
            <div>
              <p className="text-label-sm text-on-surface-variant">Mi Comunidad</p>
              <p className="text-label-lg font-bold text-on-surface">
                {comunidadNombre || 'Comunidad asignada'}
              </p>
            </div>
          </div>
        )}
      </section>

      {renderContenido()}

      <PagoDetalleModal
        isOpen={Boolean(pagoSeleccionadoId)}
        onClose={() => setPagoSeleccionadoId(null)}
        pagoId={pagoSeleccionadoId}
        comunidadNombre={comunidadNombre}
        soloLectura
      />
    </div>
  );
}
