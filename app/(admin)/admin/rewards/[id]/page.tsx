'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { formatearNumeroPedido } from '@/lib/utils'
import { ESTADOS_MIEMBRO, TIPOS_MOVIMIENTO, entero, fechaRewards, puntosTexto } from '@/components/admin/rewards-textos'

interface Movimiento {
  id: number; tipo: string; estado: string; puntos: number; puntos_originales: number | null; pedido_id: number | null
  disponible_desde: string | null; motivo: string | null; nota_interna: string | null; admin_email: string | null; created_at: string
}
interface Detalle {
  miembro: {
    id: number; codigo: string; nombre: string | null; email: string | null; telefono: string | null; estado: string
    como_se_entero: string | null; created_at: string; terminos_aceptados_at: string | null; mayor_edad_at: string | null; eliminado_at: string | null
  }
  saldo: { disponibles: number; pendientes: number }
  eventos: { id: number; tipo: string; motivo: string; admin_email: string; created_at: string }[]
  pedidos: { id: number; created_at: string; estado: string; total: number; descuento: number; puntos_usados: number; propio: boolean }[]
  totalPedidos: number
  movimientos: Movimiento[]
  hayMas: boolean
  permisos: { ajustar: boolean; suspender: boolean; reactivar: boolean }
}

const tarjeta: React.CSSProperties = { background: '#fff', border: '1px solid #E8E4DA', borderRadius: '8px', overflow: 'hidden', marginBottom: '20px' }
const cabecera: React.CSSProperties = { padding: '14px 18px', borderBottom: '1px solid #E8E4DA', background: '#FAFAF7', fontSize: '10px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#6B6B6B', fontWeight: 600 }
const campo: React.CSSProperties = { width: '100%', padding: '9px 10px', border: '1px solid #E8E4DA', borderRadius: '5px', fontSize: '13px', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }
const etiqueta: React.CSSProperties = { display: 'block', fontSize: '12px', color: '#2C2C2C', marginBottom: '4px', fontWeight: 600 }
const ayuda: React.CSSProperties = { fontSize: '11px', color: '#6B6B6B', marginTop: '4px', lineHeight: 1.5 }
const renglon: React.CSSProperties = { padding: '12px 18px', borderBottom: '1px solid #F0EDE5', fontSize: '12px', color: '#2C2C2C', lineHeight: 1.6 }
const boton = (activo: boolean, fondo = '#0E0E0E', color = '#C9A961'): React.CSSProperties => ({
  width: '100%', padding: '10px', border: 'none', borderRadius: '5px', fontSize: '13px', fontWeight: 600, fontFamily: 'inherit',
  background: activo ? fondo : '#E8E4DA', color: activo ? color : '#8A8A8A', cursor: activo ? 'pointer' : 'not-allowed',
})
const signo = (n: number) => (n > 0 ? '+' : '') + entero(n)

export default function MiembroRewardsPage() {
  const { id } = useParams<{ id: string }>()
  const [d, setD] = useState<Detalle | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState<{ texto: string; mal: boolean } | null>(null)
  const [ocupado, setOcupado] = useState(false)

  // Candado inmediato: el estado `ocupado` tarda un render y un doble clic se le adelanta
  const enCurso = useRef(false)
  function ocupar(si: boolean) { enCurso.current = si; setOcupado(si) }

  // Ajuste
  const [puntos, setPuntos] = useState('')
  const [motivo, setMotivo] = useState('')
  const [nota, setNota] = useState('')
  const [avisar, setAvisar] = useState(false)
  // La clave identifica un ajuste: se conserva al reintentar lo mismo y se renueva si cambian los datos
  const intento = useRef<{ datos: string; clave: string; saldoVisto: number } | null>(null)
  // Estado
  const [motivoEstado, setMotivoEstado] = useState('')

  const cargar = useCallback(async () => {
    try {
      const r = await fetch(`/api/admin/rewards/${id}`, { cache: 'no-store' })
      const data = await r.json().catch(() => ({}))
      if (r.ok) { setD(data); setError('') } else setError(data.error || 'No se pudo cargar el miembro.')
    } catch { setError('Error de conexión.') }
  }, [id])

  useEffect(() => {
    const t = setTimeout(cargar, 0)
    return () => clearTimeout(t)
  }, [cargar])

  async function post(ruta: string, cuerpo: object) {
    const r = await fetch(`/api/admin/rewards/${id}/${ruta}`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) })
    return { r, data: await r.json().catch(() => ({})) }
  }

  const n = /^[+-]?[0-9]{1,4}$/.test(puntos.trim()) ? Number(puntos.trim()) : NaN
  const puntosOk = Number.isInteger(n) && n !== 0 && Math.abs(n) <= 5000
  const motivoOk = motivo.trim().length >= 3
  const saldoNuevo = d && puntosOk ? d.saldo.disponibles + n : null

  async function ajustar() {
    if (!d || !puntosOk || !motivoOk || enCurso.current) return
    const datos = JSON.stringify([n, motivo.trim(), nota.trim()])
    // Un reintento de lo mismo conserva su clave y el saldo que se vio la primera vez
    const previo = intento.current?.datos === datos ? intento.current : null
    const saldoVisto = previo?.saldoVisto ?? d.saldo.disponibles
    const final = saldoVisto + n
    const negativo = n < 0 && final < 0
    if (!window.confirm(`${d.miembro.codigo}: ajuste de ${signo(n)} puntos.\nSaldo: ${entero(saldoVisto)} → ${entero(final)}\n\nEl cliente verá el motivo: "${motivo.trim()}"\n${avisar ? 'Se le enviará un correo.' : 'No se le enviará correo.'}\n\nEl movimiento no se puede borrar. ¿Continuar?`)) return
    if (negativo && !window.confirm(`El saldo quedará en NEGATIVO (${entero(final)}). El cliente no podrá usar puntos hasta cubrirlo.\n\n¿Confirmas el saldo negativo?`)) return

    const actual = previo ?? { datos, clave: crypto.randomUUID(), saldoVisto }
    intento.current = actual
    ocupar(true); setAviso(null)
    try {
      const { r, data } = await post('ajustar', { puntos: n, motivo: motivo.trim(), nota: nota.trim(), saldoVisto, clave: actual.clave, permitirNegativo: negativo, avisar })
      if (r.ok) {
        intento.current = null
        setPuntos(''); setMotivo(''); setNota(''); setAvisar(false)
        setAviso({
          texto: (data.repetido ? 'El ajuste ya estaba hecho; no se duplicó.' : 'Ajuste registrado.') + ` Saldo: ${puntosTexto(data.saldo)}.`
            + (data.correo === 'enviado' ? ' Correo enviado.' : data.correo === 'fallo' ? ' El correo NO se pudo enviar.' : ''),
          mal: data.correo === 'fallo',
        })
      } else {
        // Rechazado por la base o por datos: no se hizo nada. Con un error 500 se conserva la clave para reintentar sin duplicar.
        if (r.status < 500) intento.current = null
        setAviso({ texto: data.error || 'No se pudo hacer el ajuste.', mal: true })
      }
    } catch {
      setAviso({ texto: 'Error de conexión: no se sabe si el ajuste se hizo. Revisa los movimientos; si lo reintentas igual, no se duplica.', mal: true })
    }
    await cargar()
    ocupar(false)
  }

  async function cambiarEstado(estado: 'activo' | 'suspendido') {
    if (!d || motivoEstado.trim().length < 3 || enCurso.current) return
    const pregunta = estado === 'suspendido'
      ? `¿Suspender a ${d.miembro.codigo}?\n\nSu código dejará de funcionar y no podrá usar puntos. Los pedidos con su código que se paguen mientras esté suspendido no le darán puntos, aunque después se reactive. No se le envía correo.`
      : `¿Reactivar a ${d.miembro.codigo}? Su código y sus puntos volverán a funcionar.`
    if (!window.confirm(pregunta)) return
    ocupar(true); setAviso(null)
    try {
      const { r, data } = await post('estado', { estado, motivo: motivoEstado.trim() })
      if (r.ok) { setMotivoEstado(''); setAviso({ texto: estado === 'suspendido' ? 'Miembro suspendido.' : 'Miembro reactivado.', mal: false }) }
      else setAviso({ texto: data.error || 'No se pudo cambiar el estado.', mal: true })
    } catch { setAviso({ texto: 'Error de conexión. Revisa el estado antes de repetir.', mal: true }) }
    await cargar()
    ocupar(false)
  }

  async function verMas() {
    if (!d || enCurso.current) return
    ocupar(true)
    try {
      const r = await fetch(`/api/admin/rewards/${id}?antesDe=${d.movimientos[d.movimientos.length - 1].id}`)
      const data = await r.json().catch(() => ({}))
      if (r.ok) setD(x => x && { ...x, movimientos: [...x.movimientos, ...data.movimientos], hayMas: data.hayMas })
      else setAviso({ texto: data.error || 'No se pudieron cargar más movimientos.', mal: true })
    } catch { setAviso({ texto: 'Error de conexión.', mal: true }) }
    ocupar(false)
  }

  if (!d) {
    return (
      <div style={{ padding: '32px', fontSize: '13px', color: error ? '#B91C1C' : '#8A8A8A' }}>
        {error || 'Cargando…'}<br /><Link href="/admin/rewards" style={{ color: '#8B7530' }}>← Rewards</Link>
      </div>
    )
  }

  const { miembro: m, permisos } = d
  const e = ESTADOS_MIEMBRO[m.estado]
  const datos: [string, string][] = [
    ['Correo', m.email ?? '—'], ['Teléfono', m.telefono ?? '—'], ['Miembro desde', fechaRewards(m.created_at)],
    ['Aceptó términos', fechaRewards(m.terminos_aceptados_at, true)], ['Confirmó ser mayor de edad', fechaRewards(m.mayor_edad_at, true)],
    ['Cómo se enteró', m.como_se_entero ?? '—'], ...(m.eliminado_at ? [['Cuenta eliminada', fechaRewards(m.eliminado_at, true)] as [string, string]] : []),
  ]
  const accion = m.estado === 'activo' && permisos.suspender ? 'suspendido' : m.estado === 'suspendido' && permisos.reactivar ? 'activo' : null
  const motivoEstadoOk = motivoEstado.trim().length >= 3 && !ocupado

  return (
    <div style={{ padding: '32px', maxWidth: '1200px' }}>
      <style>{`.rwa-det { display: grid; grid-template-columns: minmax(0, 1fr) 340px; gap: 20px; align-items: start; } @media (max-width: 1000px) { .rwa-det { grid-template-columns: minmax(0, 1fr); } }`}</style>
      <Link href="/admin/rewards" style={{ fontSize: '12px', color: '#8B7530', textDecoration: 'none' }}>← Rewards</Link>
      <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', margin: '10px 0 24px' }}>
        <h1 style={{ fontFamily: "'Italiana', serif", fontSize: '32px', color: '#0E0E0E', lineHeight: 1.1 }}>{m.nombre ?? m.codigo}</h1>
        <span style={{ fontFamily: 'monospace', fontSize: '15px' }}>{m.codigo}</span>
        <span style={{ padding: '3px 12px', borderRadius: '100px', fontSize: '12px', background: e?.bg, color: e?.color }}>{e?.nombre ?? m.estado}</span>
      </div>

      {error && <p role="alert" style={{ color: '#B91C1C', fontSize: '13px', marginBottom: '12px' }}>{error} Los datos pueden estar desactualizados.</p>}
      {aviso && (
        <div role="status" style={{ padding: '12px 16px', borderRadius: '6px', marginBottom: '20px', fontSize: '13px', background: aviso.mal ? '#FFF5F5' : 'rgba(168,181,160,0.2)', border: `1px solid ${aviso.mal ? '#E8B4B4' : '#C5D0BE'}`, color: aviso.mal ? '#B91C1C' : '#4F6F47' }}>{aviso.texto}</div>
      )}

      <div className="rwa-det">
        <div>
          <div style={tarjeta}>
            <div style={cabecera}>Movimientos</div>
            {d.movimientos.length === 0 && <div style={{ ...renglon, color: '#8A8A8A' }}>Sin movimientos.</div>}
            {d.movimientos.map(x => (
              <div key={x.id} style={renglon}>
                <div style={{ display: 'flex', justifyContent: 'space-between', gap: '12px' }}>
                  <strong>
                    {TIPOS_MOVIMIENTO[x.tipo] ?? x.tipo}
                    {x.estado !== 'acreditado' ? ` (${x.estado})` : ''}
                    {x.pedido_id ? <> · <Link href={`/admin/pedidos/${x.pedido_id}`} style={{ color: '#8B7530' }}>{formatearNumeroPedido(x.pedido_id)}</Link></> : null}
                  </strong>
                  <strong style={{ color: x.estado === 'cancelado' ? '#8A8A8A' : x.puntos < 0 ? '#B91C1C' : '#3A7A3A', textDecoration: x.estado === 'cancelado' ? 'line-through' : 'none' }}>{signo(x.puntos)}</strong>
                </div>
                <div style={{ color: '#6B6B6B' }}>
                  {fechaRewards(x.created_at, true)} · mov. {x.id}{x.admin_email ? ` · ${x.admin_email}` : ''}
                  {x.puntos_originales && x.puntos_originales !== x.puntos ? ` · eran ${entero(x.puntos_originales)}` : ''}
                  {x.estado === 'pendiente' ? (x.disponible_desde ? ` · disponible el ${fechaRewards(x.disponible_desde)}` : ' · espera la entrega') : ''}
                </div>
                {x.motivo && <div style={{ overflowWrap: 'anywhere' }}>Motivo: {x.motivo}</div>}
                {x.nota_interna && <div style={{ color: '#8B6914', overflowWrap: 'anywhere' }}>Nota interna: {x.nota_interna}</div>}
              </div>
            ))}
            {d.hayMas && <button onClick={verMas} disabled={ocupado} style={{ width: '100%', padding: '12px', border: 'none', background: '#FAFAF7', color: '#8B7530', cursor: 'pointer', fontFamily: 'inherit', fontSize: '12px', fontWeight: 600 }}>Ver más movimientos</button>}
          </div>

          <div style={tarjeta}>
            <div style={cabecera}>Pedidos con su código ({entero(d.totalPedidos)})</div>
            {d.pedidos.length === 0 && <div style={{ ...renglon, color: '#8A8A8A' }}>Ninguno todavía.</div>}
            {d.pedidos.map(p => (
              <div key={p.id} style={{ ...renglon, display: 'flex', justifyContent: 'space-between', gap: '12px', flexWrap: 'wrap' }}>
                <span><Link href={`/admin/pedidos/${p.id}`} style={{ color: '#8B7530', fontWeight: 600 }}>{formatearNumeroPedido(p.id)}</Link> · {fechaRewards(p.created_at)} · {p.estado}{p.propio ? ' · compra propia' : ''}</span>
                <span>${entero(p.total)}{Number(p.puntos_usados) > 0 ? ` + ${puntosTexto(p.puntos_usados)}` : ''}</span>
              </div>
            ))}
            {d.totalPedidos > d.pedidos.length && <div style={{ ...renglon, color: '#8A8A8A' }}>Se muestran los {d.pedidos.length} más recientes.</div>}
          </div>
        </div>

        <div>
          <div style={tarjeta}>
            <div style={cabecera}>Monedero</div>
            <div style={{ padding: '18px' }}>
              <p style={{ fontSize: '34px', fontWeight: 600, lineHeight: 1, color: d.saldo.disponibles < 0 ? '#B91C1C' : '#0E0E0E' }}>{entero(d.saldo.disponibles)}</p>
              <p style={{ fontSize: '12px', color: '#6B6B6B', marginTop: '6px' }}>disponibles · {entero(d.saldo.pendientes)} pendientes</p>
            </div>
          </div>

          <div style={tarjeta}>
            <div style={cabecera}>Datos</div>
            <div style={{ padding: '14px 18px', fontSize: '12px', lineHeight: 1.6 }}>
              {datos.map(([k, v]) => <div key={k} style={{ marginBottom: '6px', overflowWrap: 'anywhere' }}><span style={{ color: '#6B6B6B' }}>{k}:</span> {v}</div>)}
            </div>
          </div>

          {permisos.ajustar && m.estado !== 'eliminado' && (
            <div style={tarjeta}>
              <div style={cabecera}>Ajustar puntos</div>
              <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div>
                  <label htmlFor="rwa-puntos" style={etiqueta}>Puntos</label>
                  <input id="rwa-puntos" value={puntos} onChange={x => setPuntos(x.target.value)} disabled={ocupado} placeholder="Ej. 50 o -50" maxLength={5} style={campo} />
                  <p style={ayuda}>{saldoNuevo !== null
                    ? <>Saldo: {entero(d.saldo.disponibles)} → <strong style={{ color: saldoNuevo < 0 ? '#B91C1C' : '#0E0E0E' }}>{entero(saldoNuevo)}</strong></>
                    : 'Número entero, con − para quitar. Máximo 5,000.'}</p>
                </div>
                <div>
                  <label htmlFor="rwa-motivo" style={etiqueta}>Motivo (lo ve el cliente)</label>
                  <textarea id="rwa-motivo" value={motivo} onChange={x => setMotivo(x.target.value)} disabled={ocupado} maxLength={500} rows={2} style={{ ...campo, resize: 'vertical' }} />
                </div>
                <div>
                  <label htmlFor="rwa-nota" style={etiqueta}>Nota interna (opcional)</label>
                  <textarea id="rwa-nota" value={nota} onChange={x => setNota(x.target.value)} disabled={ocupado} maxLength={500} rows={2} style={{ ...campo, resize: 'vertical' }} />
                  <p style={ayuda}>Solo se ve en el admin.</p>
                </div>
                <label style={{ display: 'flex', gap: '8px', alignItems: 'center', fontSize: '12px', cursor: 'pointer' }}>
                  <input type="checkbox" checked={avisar} disabled={ocupado} onChange={x => setAvisar(x.target.checked)} /> Avisar al cliente por correo
                </label>
                <button onClick={ajustar} disabled={!puntosOk || !motivoOk || ocupado} style={boton(puntosOk && motivoOk && !ocupado)}>{ocupado ? 'Procesando…' : 'Ajustar puntos'}</button>
              </div>
            </div>
          )}

          {(accion || d.eventos.length > 0) && (
            <div style={tarjeta}>
              <div style={cabecera}>Suspensión</div>
              {accion && (
                <div style={{ padding: '16px 18px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  <label htmlFor="rwa-estado" style={{ ...etiqueta, marginBottom: 0 }}>Motivo (solo se ve en el admin)</label>
                  <textarea id="rwa-estado" value={motivoEstado} onChange={x => setMotivoEstado(x.target.value)} disabled={ocupado} maxLength={500} rows={2} style={{ ...campo, resize: 'vertical' }} />
                  <button onClick={() => cambiarEstado(accion)} disabled={!motivoEstadoOk} style={boton(motivoEstadoOk, accion === 'suspendido' ? '#A33' : '#3A7A3A', '#fff')}>
                    {accion === 'suspendido' ? 'Suspender miembro' : 'Reactivar miembro'}
                  </button>
                </div>
              )}
              {d.eventos.map(x => (
                <div key={x.id} style={renglon}>
                  <strong>{x.tipo === 'suspension' ? 'Suspensión' : 'Reactivación'}</strong>
                  <div style={{ color: '#6B6B6B' }}>{fechaRewards(x.created_at, true)} · {x.admin_email}</div>
                  <div style={{ overflowWrap: 'anywhere' }}>{x.motivo}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
