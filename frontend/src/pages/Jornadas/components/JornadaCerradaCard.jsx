import Icon from '../../../components/ui/Icon';
import { TIPOS_BOMBONA } from '../../../utils/bombonaAdmin';
import { formatFechaHora, formatVES } from '../../../utils/currency';

/**
 * Tarjeta de solo lectura con los datos de una jornada cerrada.
 * Es la constancia de la jornada: el conjunto de aprobados ya quedó congelado.
 */
export default function JornadaCerradaCard({ jornada, comunidadNombre }) {
  const cerradaPor = [jornada.cerradaPor?.nombre, jornada.cerradaPor?.apellido]
    .filter(Boolean)
    .join(' ') || 'Usuario autorizado';

  return (
    <section className="overflow-hidden rounded-xl border border-outline-variant/15 bg-surface-container-lowest shadow-sm">
      <div className="bg-gradient-to-r from-primary to-primary-container p-lg text-on-primary">
        <div className="flex flex-wrap items-center justify-between gap-md">
          <div className="flex items-center gap-md">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-on-primary/10">
              <Icon name="history" size="28px" />
            </div>
            <div>
              <p className="text-label-sm uppercase tracking-wider text-on-primary/70">Constancia</p>
              <h3 className="text-headline-sm font-bold">Jornada cerrada</h3>
            </div>
          </div>
          <span className="inline-flex items-center gap-1 rounded-full border border-on-primary/20 bg-on-primary/15 px-2.5 py-0.5 text-xs font-semibold">
            <span className="h-1.5 w-1.5 rounded-full bg-on-primary" />
            Cerrada
          </span>
        </div>

        <div className="mt-md flex flex-wrap gap-x-lg gap-y-xs text-label-sm text-on-primary/80">
          <span className="inline-flex items-center gap-xs">
            <Icon name="location_city" size="16px" />
            {comunidadNombre || 'Comunidad asignada'}
          </span>
          <span className="inline-flex items-center gap-xs">
            <Icon name="lock" size="16px" />
            Cerrada el {formatFechaHora(jornada.fechaCierre)}
          </span>
          <span className="inline-flex items-center gap-xs">
            <Icon name="person" size="16px" />
            Cerró {cerradaPor}
          </span>
          <span className="inline-flex items-center gap-xs">
            <Icon name="receipt_long" size="16px" />
            {jornada.pagosRegistrados || 0} pagos registrados
          </span>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-lg p-lg md:grid-cols-2">
        <section className="rounded-lg border border-outline-variant/15 bg-surface-container-low p-md">
          <div className="mb-sm flex items-center gap-xs text-primary">
            <Icon name="sell" size="20px" />
            <h4 className="text-label-lg font-bold">Precios de la jornada</h4>
          </div>
          <dl className="space-y-xs text-body-sm">
            {TIPOS_BOMBONA.map((tipo) => (
              <div key={tipo.key} className="flex items-center justify-between gap-md">
                <dt className="text-on-surface-variant">{tipo.label}</dt>
                <dd className="font-semibold text-on-surface">{formatVES(jornada.precios?.[tipo.key])}</dd>
              </div>
            ))}
          </dl>
        </section>

        <section className="rounded-lg border border-outline-variant/15 bg-surface-container-low p-md">
          <div className="mb-sm flex items-center gap-xs text-primary">
            <Icon name="fact_check" size="20px" />
            <h4 className="text-label-lg font-bold">Datos del cierre</h4>
          </div>
          <dl className="space-y-xs text-body-sm">
            <div className="flex items-center justify-between gap-md">
              <dt className="text-on-surface-variant">Fecha de cierre</dt>
              <dd className="text-right font-semibold text-on-surface">
                {formatFechaHora(jornada.fechaCierre)}
              </dd>
            </div>
            <div className="flex items-center justify-between gap-md">
              <dt className="text-on-surface-variant">Cerrada por</dt>
              <dd className="text-right font-semibold text-on-surface">{cerradaPor}</dd>
            </div>
            <div className="flex items-center justify-between gap-md">
              <dt className="text-on-surface-variant">Pagos registrados</dt>
              <dd className="text-right font-semibold text-on-surface">
                {jornada.pagosRegistrados || 0}
              </dd>
            </div>
            {jornada.motivoCierre && (
              <div className="flex items-center justify-between gap-md">
                <dt className="text-on-surface-variant">Motivo del cierre</dt>
                <dd className="text-right font-semibold text-on-surface">{jornada.motivoCierre}</dd>
              </div>
            )}
          </dl>
        </section>
      </div>
    </section>
  );
}
