'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { formatearNumeroPedido } from '@/lib/utils'
import { TRANSICIONES_MANUALES, DIAS_RECORDATORIO_ENTREGA, diasDesdeEnvio, entregaAtrasada } from '@/lib/estados-pedido'
import { linkRastreo, imprimirGuiaPedido } from '@/lib/guia-cliente'

interface Pedido {
  id: string
  estado: string
  nombre: string
  apellido: string
  email: string
  telefono: string
  total: number
  subtotal: number
  costo_envio: number
  cargo_zona_extendida?: number | null
  zona_verificada?: boolean | null
  numero_guia: string | null
  paqueteria?: string | null
  skydropx_shipment_id?: string | null
  guia_url_rastreo?: string | null
  guia_impresa_at?: string | null
  guia_impresa_por?: string | null
  guia_entorno?: string | null
  enviado_at?: string | null
  entregado_at?: string | null
  requiere_factura: boolean | null
  factura_estado: string | null
  created_at: string
  pedido_items: { nombre: string; marca: string; precio: number; cantidad: number; variante_nombre?: string }[]
}

const ESTADOS = [
  { value: 'pendiente',    label: 'Pendiente',    color: '#F59E0B', bg: 'rgba(245,158,11,0.1)' },
  { value: 'pagado',       label: 'Pagado',       color: '#5B7C99', bg: 'rgba(91,124,153,0.1)' },
  { value: 'revision_monto', label: 'Revisar monto', color: '#B91C1C', bg: 'rgba(185,28,28,0.1)' },
  { value: 'preparando',   label: 'Preparando',   color: '#8060C0', bg: 'rgba(128,96,192,0.1)' },
  { value: 'enviado',      label: 'Enviado',      color: '#6A8A62', bg: 'rgba(106,138,98,0.1)' },
  { value: 'entregado',    label: 'Entregado',    color: '#3A8A3A', bg: 'rgba(58,138,58,0.1)'  },
  { value: 'cancelado',    label: 'Cancelado',    color: '#EF4444', bg: 'rgba(239,68,68,0.1)'  },
  { value: 'reembolso_parcial', label: 'Reembolso parcial', color: '#E08A2B', bg: 'rgba(224,138,43,0.1)' },
  { value: 'reembolsado',  label: 'Reembolsado',  color: '#A8A8A8', bg: 'rgba(168,168,168,0.1)'},
  // Pedidos de MP que nunca se pagaron: ocultos en "Todos", con su propio filtro
  { value: 'abandonado',   label: 'Abandonados',  color: '#B8B4AA', bg: 'rgba(184,180,170,0.12)'},
]

function estadoInfo(estado: string) {
  return ESTADOS.find(e => e.value === estado) ?? { label: estado, color: '#888', bg: '#F0EDE5' }
}

// Estados en los que se puede generar guía desde el detalle (lib/estados-pedido ESTADOS_CON_GUIA, sin los ya enviados)
const ESTADOS_GENERAR_GUIA = ['pagado', 'preparando', 'reembolso_parcial']
// Sin botones en la columna Guía
const ESTADOS_SIN_GUIA = ['cancelado', 'cancelado_sin_pago', 'abandonado', 'pendiente', 'esperando_comprobante', 'comprobante_en_revision', 'comprobante_rechazado', 'revision_monto']

const fechaHora = (iso: string) => new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

function fechaCorta(iso: string) {
  return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', year: 'numeric' })
}

export default function PedidosPage() {
  const [pedidos, setPedidos] = useState<Pedido[]>([])
  const [cargando, setCargando] = useState(true)
  const [filtroEstado, setFiltroEstado] = useState('todos')
  const [busqueda, setBusqueda] = useState('')
  const [desde, setDesde] = useState('')
  const [hasta, setHasta] = useState('')
  const [mostrarFechas, setMostrarFechas] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [ahora, setAhora] = useState(0) // hora de la última carga (para las entregas pendientes)

  const cargar = useCallback(async () => {
    setCargando(true)
    const res = await fetch('/api/admin/pedidos')
    const data = await res.json()
    setPedidos(Array.isArray(data) ? data : [])
    setAhora(Date.now())
    setCargando(false)
  }, [])

  useEffect(() => { cargar() }, [cargar])

  async function actualizarEstado(id: string, estado: string) {
    const res = await fetch('/api/admin/pedidos', {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id, estado }),
    })
    const data = await res.json().catch(() => ({}))
    mostrarMensaje(res.ok ? `Estado actualizado → ${estado}` : (data.error || 'No se pudo cambiar el estado'))
    cargar()
    window.dispatchEvent(new Event('vitalora:actualizar-badges'))
  }

  function mostrarMensaje(msg: string) {
    setMensaje(msg)
    setTimeout(() => setMensaje(''), 3000)
  }

  // Imprimir la guía de Skydropx (guía + hoja de pedido). El servidor registra quién y cuándo.
  const [imprimiendo, setImprimiendo] = useState<string | null>(null)
  async function imprimirGuia(p: Pedido) {
    setImprimiendo(p.id)
    const err = await imprimirGuiaPedido(p, false)
    setImprimiendo(null)
    if (err) mostrarMensaje(err)
    else cargar()
  }

  // Más de 10 días desde el envío sin entrega registrada: se quedan aquí hasta que se resuelvan
  const atrasados = pedidos.filter(p => entregaAtrasada(p, ahora))

  // Filtrado
  const lista = pedidos.filter(p => {
    if (filtroEstado !== 'todos' && p.estado !== filtroEstado) return false
    // Los abandonados solo se ven con su filtro
    if (filtroEstado === 'todos' && p.estado === 'abandonado') return false
    if (desde && p.created_at < desde) return false
    if (hasta) {
      const hastaFin = hasta + 'T23:59:59'
      if (p.created_at > hastaFin) return false
    }
    if (busqueda) {
      const q = busqueda.toLowerCase()
      const nombreCompleto = `${p.nombre} ${p.apellido}`.toLowerCase()
      const productos = p.pedido_items?.map(i => i.nombre.toLowerCase()).join(' ') ?? ''
      return (
        nombreCompleto.includes(q) ||
        p.email.toLowerCase().includes(q) ||
        (p.telefono ?? '').includes(q) ||
        p.id.toString().includes(q) ||
        productos.includes(q)
      )
    }
    return true
  })

  const fmt = (n: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0 }).format(n)

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400;1,600&family=Italiana&display=swap');
        .ped-row:hover { background: #FAFAF7 !important; }
        .ped-filtro { padding: 6px 14px; font-size: 12px; border: none; background: none; cursor: pointer; border-radius: 4px; color: #6B6B6B; font-weight: 500; transition: all 0.15s; font-family: inherit; white-space: nowrap; }
        .ped-filtro.activo { background: #0E0E0E; color: #C9A961; }
        .ped-filtro:not(.activo):hover { background: #F0EDE5; }
        .date-input { padding: 7px 10px; border: 1px solid #E8E4DA; border-radius: 6px; font-family: inherit; font-size: 12px; color: #2C2C2C; outline: none; background: #fff; }
        .date-input:focus { border-color: #C9A961; }
        .ped-estado-select { padding: 5px 8px; border: 1px solid #E8E4DA; border-radius: 4px; font-size: 11px; font-family: inherit; color: #2C2C2C; background: #fff; cursor: pointer; outline: none; }
        .ped-estado-select:focus { border-color: #C9A961; }
      `}</style>

      <div style={{ padding: '32px', maxWidth: '1200px' }}>

        {/* ── Encabezado ── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '28px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <p style={{ fontSize: '11px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#6B6B6B', marginBottom: '4px' }}>Operación</p>
            <h1 style={{ fontFamily: "'Italiana', serif", fontSize: '32px', letterSpacing: '0.02em', color: '#0E0E0E', lineHeight: 1 }}>
              Gestión de <em style={{ fontFamily: "'Cormorant Garamond', serif", fontStyle: 'italic', color: '#C9A961' }}>pedidos</em>
            </h1>
          </div>
          <button onClick={cargar}
            style={{ padding: '8px 16px', background: '#0E0E0E', color: '#C9A961', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
            ↻ Actualizar
          </button>
        </div>

        {/* ── Mensaje ── */}
        {mensaje && (
          <div style={{ padding: '10px 16px', background: 'rgba(168,181,160,0.2)', border: '1px solid rgba(168,181,160,0.4)', borderRadius: '6px', marginBottom: '20px', fontSize: '13px', color: '#6A8A62' }}>
            {mensaje}
          </div>
        )}

        {/* ── Entregas pendientes ── */}
        {atrasados.length > 0 && (
          <div style={{ padding: '12px 16px', background: '#FFF9F0', border: '1px solid #E8D5B0', borderRadius: '6px', marginBottom: '20px', fontSize: '13px', color: '#8B6914', lineHeight: 1.6 }}>
            <strong>Revisar entrega:</strong> {atrasados.length === 1 ? 'este pedido lleva' : `estos ${atrasados.length} pedidos llevan`} más de {DIAS_RECORDATORIO_ENTREGA} días desde el envío. Revisa la paquetería y, si ya llegó, márcalo como Entregado.
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px', marginTop: '4px' }}>
              {atrasados.map(p => (
                <Link key={p.id} href={`/admin/pedidos/${p.id}`} style={{ color: '#8B6914', fontWeight: 600 }}>
                  {formatearNumeroPedido(p.id)} · {diasDesdeEnvio(p, ahora)} días
                </Link>
              ))}
            </div>
          </div>
        )}

        {/* ── Filtros de estado ── */}
        <div style={{ display: 'flex', gap: '4px', background: '#fff', padding: '4px', borderRadius: '6px', border: '1px solid #E8E4DA', marginBottom: '16px', flexWrap: 'wrap' }}>
          <button onClick={() => setFiltroEstado('todos')} className={`ped-filtro${filtroEstado === 'todos' ? ' activo' : ''}`}>
            Todos
            <span style={{ marginLeft: '6px', padding: '1px 6px', borderRadius: '100px', fontSize: '10px', background: filtroEstado === 'todos' ? 'rgba(201,169,97,0.2)' : 'rgba(0,0,0,0.06)', color: filtroEstado === 'todos' ? '#C9A961' : '#6B6B6B' }}>{pedidos.filter(p => p.estado !== 'abandonado').length}</span>
          </button>
          {ESTADOS.map(e => {
            const count = pedidos.filter(p => p.estado === e.value).length
            if (count === 0) return null
            return (
              <button key={e.value} onClick={() => setFiltroEstado(e.value)}
                className={`ped-filtro${filtroEstado === e.value ? ' activo' : ''}`}>
                {e.label}
                <span style={{ marginLeft: '6px', padding: '1px 6px', borderRadius: '100px', fontSize: '10px', background: filtroEstado === e.value ? 'rgba(201,169,97,0.2)' : 'rgba(0,0,0,0.06)', color: filtroEstado === e.value ? '#C9A961' : '#6B6B6B' }}>{count}</span>
              </button>
            )
          })}
        </div>

        {/* ── Búsqueda + Fechas ── */}
        <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
          <input type="text" placeholder="Buscar por nombre, email, teléfono, # pedido o producto…"
            value={busqueda} onChange={e => setBusqueda(e.target.value)}
            style={{ flex: 1, minWidth: '280px', padding: '8px 12px', border: '1px solid #E8E4DA', background: '#fff', borderRadius: '6px', fontFamily: 'inherit', fontSize: '12px', color: '#2C2C2C', outline: 'none' }} />

          <button onClick={() => setMostrarFechas(!mostrarFechas)}
            style={{ padding: '8px 14px', border: `1px solid ${mostrarFechas ? '#C9A961' : '#E8E4DA'}`, background: mostrarFechas ? 'rgba(201,169,97,0.08)' : '#fff', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit', color: mostrarFechas ? '#C9A961' : '#6B6B6B', fontWeight: 500, whiteSpace: 'nowrap' }}>
            📅 {desde && hasta ? `${fechaCorta(desde)} → ${fechaCorta(hasta)}` : 'Rango de fechas'}
          </button>

          {(desde || hasta) && (
            <button onClick={() => { setDesde(''); setHasta(''); setMostrarFechas(false) }}
              style={{ padding: '8px 10px', border: '1px solid #E8E4DA', background: '#fff', borderRadius: '6px', fontSize: '11px', cursor: 'pointer', fontFamily: 'inherit', color: '#6B6B6B' }}>
              ✕ Limpiar
            </button>
          )}
        </div>

        {/* Panel de fechas */}
        {mostrarFechas && (
          <div style={{ background: '#fff', border: '1px solid #E8E4DA', borderRadius: '8px', padding: '14px 18px', marginBottom: '16px', display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{ fontSize: '12px', color: '#6B6B6B', fontWeight: 500 }}>Desde</label>
              <input type="date" value={desde} onChange={e => setDesde(e.target.value)} className="date-input" max={hasta || undefined} />
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <label style={{ fontSize: '12px', color: '#6B6B6B', fontWeight: 500 }}>Hasta</label>
              <input type="date" value={hasta} onChange={e => setHasta(e.target.value)} className="date-input" min={desde || undefined} max={new Date().toISOString().split('T')[0]} />
            </div>
            {desde && hasta && (
              <button onClick={() => setMostrarFechas(false)}
                style={{ padding: '7px 14px', background: '#0E0E0E', color: '#C9A961', border: 'none', borderRadius: '6px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit' }}>
                Aplicar
              </button>
            )}
          </div>
        )}

        {/* ── Tabla ── */}
        <div style={{ background: '#fff', border: '1px solid #E8E4DA', borderRadius: '8px', overflow: 'hidden' }}>
          {cargando ? (
            <div style={{ padding: '60px', textAlign: 'center', color: '#A8A8A8', fontSize: '13px' }}>Cargando pedidos…</div>
          ) : lista.length === 0 ? (
            <div style={{ padding: '60px', textAlign: 'center' }}>
              <p style={{ fontSize: '32px', marginBottom: '8px' }}>📦</p>
              <p style={{ fontSize: '13px', color: '#A8A8A8' }}>
                {busqueda ? 'Sin resultados para esa búsqueda.' : 'No hay pedidos en esta categoría.'}
              </p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead style={{ background: '#FAFAF7', borderBottom: '1px solid #E8E4DA' }}>
                <tr>
                  {['Pedido', 'Cliente', 'Productos', 'Total', 'Estado', 'Guía', 'Detalle'].map((h, i) => (
                    <th key={i} style={{ textAlign: 'left', padding: '12px 16px', fontSize: '10px', letterSpacing: '0.1em', textTransform: 'uppercase', color: '#6B6B6B', fontWeight: 600, whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lista.map(p => {
                  const info = estadoInfo(p.estado)
                  const productos = p.pedido_items?.map(i => `${i.nombre}${i.variante_nombre ? ` (${i.variante_nombre})` : ''} ×${i.cantidad}`).join(', ') ?? '—'

                  return (
                    <tr key={p.id} className="ped-row" style={{ borderBottom: '1px solid #F0EDE5', transition: 'background 0.15s' }}>

                      {/* Pedido */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <p style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: '15px', color: '#0E0E0E', lineHeight: 1 }}>{formatearNumeroPedido(p.id)}</p>
                        <p style={{ fontSize: '11px', color: '#A8A8A8', marginTop: '3px' }}>{fechaCorta(p.created_at)}</p>
                        {p.zona_verificada === false && (
                          <p style={{ fontSize: '10px', color: '#A33', fontWeight: 600, marginTop: '4px' }}>Zona sin verificar</p>
                        )}
                        {Number(p.cargo_zona_extendida || 0) > 0 && (
                          <p style={{ fontSize: '10px', color: '#8B6914', fontWeight: 600, marginTop: '4px' }}>Zona extendida</p>
                        )}
                      </td>

                      {/* Cliente */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', minWidth: '160px' }}>
                        <p style={{ fontWeight: 500, color: '#0E0E0E', fontSize: '13px', lineHeight: 1.2 }}>{p.nombre} {p.apellido}</p>
                        <p style={{ fontSize: '11px', color: '#6B6B6B', marginTop: '2px' }}>{p.email}</p>
                        {p.telefono && <p style={{ fontSize: '11px', color: '#A8A8A8', marginTop: '1px' }}>{p.telefono}</p>}
                      </td>

                      {/* Productos */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', maxWidth: '220px' }}>
                        <p style={{ fontSize: '12px', color: '#6B6B6B', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{productos}</p>
                        <p style={{ fontSize: '11px', color: '#A8A8A8', marginTop: '2px' }}>{p.pedido_items?.length ?? 0} producto{(p.pedido_items?.length ?? 0) !== 1 ? 's' : ''}</p>
                      </td>

                      {/* Total */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <p style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: '16px', fontWeight: 600, color: '#0E0E0E' }}>{fmt(p.total)}</p>
                        {p.requiere_factura && (
                          <span style={{ fontSize: '10px', padding: '2px 6px', borderRadius: '3px', background: p.factura_estado === 'emitida' ? 'rgba(168,181,160,0.2)' : 'rgba(245,158,11,0.1)', color: p.factura_estado === 'emitida' ? '#6A8A62' : '#D97706', fontWeight: 500 }}>
                            {p.factura_estado === 'emitida' ? '✓ Facturado' : '⏳ Factura pend.'}
                          </span>
                        )}
                      </td>

                      {/* Estado */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        {/* Solo el estado actual y a los que se puede pasar a mano */}
                        <select value={p.estado} onChange={e => actualizarEstado(p.id, e.target.value)}
                          className="ped-estado-select"
                          disabled={!(TRANSICIONES_MANUALES[p.estado]?.length)}
                          title={TRANSICIONES_MANUALES[p.estado]?.length ? undefined : 'Este estado no se cambia a mano'}
                          style={{ borderLeft: `3px solid ${info.color}` }}>
                          {ESTADOS.filter(e => e.value === p.estado || (TRANSICIONES_MANUALES[p.estado] ?? []).includes(e.value))
                            .map(e => <option key={e.value} value={e.value}>{e.label}</option>)}
                          {!ESTADOS.some(e => e.value === p.estado) && <option value={p.estado}>{p.estado}</option>}
                        </select>
                      </td>

                      {/* Guía */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <CeldaGuia p={p} imprimiendo={imprimiendo === p.id} onImprimir={() => imprimirGuia(p)} />
                      </td>

                      {/* Detalle */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <Link href={`/admin/pedidos/${p.id}`}
                          style={{ padding: '6px 12px', fontSize: '11px', border: '1px solid #E8E4DA', background: '#fff', borderRadius: '5px', color: '#6B6B6B', textDecoration: 'none', fontWeight: 500, transition: 'all 0.15s', display: 'inline-block' }}
                          onMouseEnter={e => { (e.target as HTMLElement).style.borderColor = '#C9A961'; (e.target as HTMLElement).style.color = '#C9A961' }}
                          onMouseLeave={e => { (e.target as HTMLElement).style.borderColor = '#E8E4DA'; (e.target as HTMLElement).style.color = '#6B6B6B' }}>
                          Ver →
                        </Link>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {!cargando && (
          <p style={{ fontSize: '11px', color: '#A8A8A8', marginTop: '12px', textAlign: 'right' }}>
            {lista.length} de {pedidos.length} pedidos
          </p>
        )}
      </div>
    </>
  )
}

// ── Celda "Guía" ──
const boton = (color: string, bg: string, borde: string): React.CSSProperties => ({ padding: '6px 10px', fontSize: '11px', fontWeight: 600, border: `1px solid ${borde}`, background: bg, color, borderRadius: '5px', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap', textDecoration: 'none', display: 'inline-block' })
const datoGuia: React.CSSProperties = { fontSize: '10px', color: '#A8A8A8', marginTop: '4px', lineHeight: 1.4 }

function CeldaGuia({ p, imprimiendo, onImprimir }: { p: Pedido; imprimiendo: boolean; onImprimir: () => void }) {
  const guiaSkydropx = !!p.skydropx_shipment_id
  const enlaceRastreo = p.numero_guia
    ? (p.guia_url_rastreo && /^https:\/\//.test(p.guia_url_rastreo) ? p.guia_url_rastreo : linkRastreo(p.paqueteria || '', p.numero_guia))
    : null
  const datos = p.numero_guia && (
    <p style={datoGuia}>
      {p.paqueteria ? <>{p.paqueteria}<br /></> : null}
      <span style={{ fontFamily: 'monospace' }}>{p.numero_guia}</span>
    </p>
  )
  const verReembolso = p.estado === 'reembolsado' && (
    <Link href={`/admin/pedidos/${p.id}#reembolsos`} style={{ display: 'inline-block', marginTop: '4px', fontSize: '11px', color: '#EF4444', textDecoration: 'none' }}>↩ Ver reembolso</Link>
  )

  // Cancelados, abandonados o sin pagar: solo un guion (aunque conserven una guía vieja)
  if (ESTADOS_SIN_GUIA.includes(p.estado)) return <span style={{ color: '#C8C4BA' }}>—</span>
  // Reembolsado: solo los datos de la guía (si tuvo) y el enlace al reembolso
  if (p.estado === 'reembolsado') {
    return <>{datos || <span style={{ color: '#C8C4BA' }}>—</span>}<br />{verReembolso}</>
  }
  // Guía de Skydropx lista: imprimir / reimprimir
  if (guiaSkydropx && p.numero_guia) {
    const impresa = !!p.guia_impresa_at
    return (
      <>
        <button onClick={onImprimir} disabled={imprimiendo}
          title={impresa ? `Impresa el ${fechaHora(p.guia_impresa_at!)}${p.guia_impresa_por ? ' por ' + p.guia_impresa_por : ''}` : 'Guía + hoja de pedido'}
          style={impresa ? boton('#5B7C99', 'rgba(91,124,153,0.1)', 'rgba(91,124,153,0.3)') : boton('#C9A961', 'rgba(201,169,97,0.1)', 'rgba(201,169,97,0.4)')}>
          {imprimiendo ? 'Preparando…' : impresa ? '✓ Impreso · Reimprimir' : '🖨 Imprimir guía'}
        </button>
        {datos}
      </>
    )
  }
  // Guía de Skydropx en proceso
  if (guiaSkydropx) {
    return <Link href={`/admin/pedidos/${p.id}#envio`} style={{ fontSize: '11px', color: '#8B6914', textDecoration: 'none' }}>Guía en proceso →</Link>
  }
  // Guía manual: datos y rastreo, sin imprimir
  if (p.numero_guia) {
    return (
      <>
        {datos}
        {enlaceRastreo && <a href={enlaceRastreo} target="_blank" rel="noopener noreferrer" style={{ fontSize: '11px', color: '#C9A961', textDecoration: 'none' }}>Rastrear ↗</a>}
      </>
    )
  }
  // Pagado/preparando sin guía: ir a la tarjeta Envío Skydropx
  if (ESTADOS_GENERAR_GUIA.includes(p.estado)) {
    return <Link href={`/admin/pedidos/${p.id}#envio`} style={boton('#0E0E0E', '#fff', '#C9A961')}>Generar guía →</Link>
  }
  return <span style={{ color: '#C8C4BA' }}>—</span>
}
