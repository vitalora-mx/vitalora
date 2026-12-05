// Línea de tiempo del envío. Sin estado ni efectos: sirve en Mis pedidos (cliente) y en la
// página de seguimiento (servidor). orientacion 'auto': vertical en celular, horizontal desde 640 px.
import { fechaPaso, type LineaTiempo } from '@/lib/linea-tiempo'

const v = (s: string) => `${s} .lt-paso{display:grid;grid-template-columns:16px 1fr;column-gap:12px;align-items:start;text-align:left;padding:0 0 18px}
${s} .lt-paso:last-child{padding-bottom:0}
${s} .lt-punto{grid-row:1/span 2;margin:1px 0 0}
${s} .lt-linea{position:absolute;left:7px;top:22px;bottom:4px;width:0;height:auto;right:auto;border-top:0;border-left:2px solid #C9A961}
${s} .lt-linea.vacia{border-left-style:dashed;border-left-color:#D4D4D4}`
const h = (s: string) => `${s}{display:flex}
${s} .lt-paso{display:block;flex:1 1 0;min-width:0;text-align:center;padding:0 4px}
${s} .lt-punto{margin:0 auto 8px}
${s} .lt-linea{position:absolute;top:7px;left:calc(50% + 12px);right:calc(-50% + 12px);bottom:auto;width:auto;height:0;border-left:0;border-top:2px solid #C9A961}
${s} .lt-linea.vacia{border-top-style:dashed;border-top-color:#D4D4D4}`

const CSS = `.lt{list-style:none;margin:0;padding:0}
.lt-paso{position:relative}
.lt-punto{display:block;width:16px;height:16px;border-radius:50%;box-sizing:border-box;position:relative;z-index:1}
.lt-paso.hecho .lt-punto{background:#C9A961;border:2px solid #C9A961}
.lt-paso.actual .lt-punto{background:#C9A961;border:2px solid #C9A961;box-shadow:0 0 0 4px rgba(201,169,97,.28)}
.lt-paso.pendiente .lt-punto{background:#fff;border:2px solid #D4D4D4}
.lt-texto{display:block;font-size:13px;line-height:1.35;color:#111;font-weight:500;overflow-wrap:anywhere}
.lt-paso.actual .lt-texto{font-weight:700}
.lt-paso.pendiente .lt-texto{color:#9A9A9A;font-weight:400}
.lt-fecha{display:block;font-size:11px;line-height:1.4;color:#888;margin-top:2px}
.lt-aviso{margin-top:14px;padding:10px 12px;border-radius:8px;background:#FFF7ED;border:1px solid #F5D0A9;color:#9A4D0E;font-size:12px;line-height:1.5}
.lt-nota{margin-top:12px;font-size:12px;line-height:1.5;color:#777}
${v('.lt-v')}
${v('.lt-auto')}
${h('.lt-h')}
@media (min-width:640px){
${h('.lt-auto')}
}`

export default function LineaTiempoEnvio({ linea, paqueteria, orientacion = 'auto' }: {
  linea: LineaTiempo
  paqueteria?: string | null
  orientacion?: 'auto' | 'vertical'
}) {
  const { pasos, aviso, manual } = linea
  return (
    <div>
      {/* React deduplica esta hoja por href aunque haya varias líneas de tiempo en la página */}
      <style href="linea-tiempo-envio" precedence="default">{CSS}</style>
      <ol className={`lt ${orientacion === 'vertical' ? 'lt-v' : 'lt-auto'}`} aria-label="Seguimiento del envío">
        {pasos.map((paso, i) => {
          const siguiente = pasos[i + 1]
          return (
            <li key={paso.clave} className={`lt-paso ${paso.estado}`} aria-current={paso.estado === 'actual' ? 'step' : undefined}>
              <span className="lt-punto" aria-hidden="true" />
              {siguiente && <span className={`lt-linea${siguiente.estado === 'pendiente' ? ' vacia' : ''}`} aria-hidden="true" />}
              <span className="lt-texto">
                {paso.texto}
                {paso.estado === 'pendiente' && <span className="sr-only"> (pendiente)</span>}
              </span>
              {paso.fecha && <span className="lt-fecha">{fechaPaso(paso.fecha)}</span>}
            </li>
          )
        })}
      </ol>
      {aviso && (
        <div className="lt-aviso" role="status">
          ⚠ <strong>{aviso.titulo}</strong> {aviso.texto}
        </div>
      )}
      {manual && (
        <p className="lt-nota">
          Para ver cada movimiento, rastrea tu guía en la página de {paqueteria || 'la paquetería'}.
        </p>
      )}
    </div>
  )
}
