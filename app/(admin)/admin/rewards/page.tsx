'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import InterruptoresRewards from '@/components/admin/InterruptoresRewards'
import { formatearNumeroPedido } from '@/lib/utils'
import { ALERTAS_REWARDS, ESTADOS_MIEMBRO, entero, fechaRewards } from '@/components/admin/rewards-textos'

interface Miembro {
  id: number; codigo: string; nombre: string | null; email: string | null; telefono: string | null
  estado: string; disponibles: number; pendientes: number; created_at: string
}
interface Alerta { miembro_id: number; codigo: string; tipo: string; cantidad: number; pedidos: number[] | null }
type Resumen = Record<'activos' | 'suspendidos' | 'eliminados' | 'disponibles' | 'deuda' | 'pendientes' | 'ganados' | 'usados' | 'apartados' | 'ajustes_manuales', number>

const FILTROS = [['todos', 'Todos'], ['activo', 'Activos'], ['suspendido', 'Suspendidos'], ['eliminado', 'Eliminados']] as const
const celda: React.CSSProperties = { padding: '12px 16px', fontSize: '13px', color: '#2C2C2C', verticalAlign: 'middle' }

export default function RewardsAdminPage() {
  const [miembros, setMiembros] = useState<Miembro[]>([])
  const [total, setTotal] = useState(0)
  const [porPagina, setPorPagina] = useState(50)
  const [resumen, setResumen] = useState<Resumen | null>(null)
  const [alertas, setAlertas] = useState<Alerta[]>([])
  const [texto, setTexto] = useState('')
  const [filtros, setFiltros] = useState({ buscar: '', estado: 'todos', pagina: 1 })
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')

  // El buscador espera a que se deje de escribir
  useEffect(() => {
    const t = setTimeout(() => setFiltros(f => (f.buscar === texto ? f : { ...f, buscar: texto, pagina: 1 })), 300)
    return () => clearTimeout(t)
  }, [texto])

  // Resumen y alertas: una vez al entrar
  useEffect(() => {
    let vigente = true
    fetch('/api/admin/rewards?resumen=1').then(async r => {
      const d = await r.json().catch(() => ({}))
      if (!vigente || !r.ok) return
      setResumen(d.resumen); setAlertas(d.alertas ?? [])
    }).catch(() => {})
    return () => { vigente = false }
  }, [])

  useEffect(() => {
    let vigente = true // si cambian los filtros, se ignora la respuesta anterior
    const q = new URLSearchParams({ buscar: filtros.buscar, estado: filtros.estado, pagina: String(filtros.pagina) })
    fetch('/api/admin/rewards?' + q).then(async r => {
      const d = await r.json().catch(() => ({}))
      if (!vigente) return
      if (!r.ok) { setError(d.error || 'No se pudo cargar Rewards.'); setCargando(false); return }
      setMiembros(d.miembros); setTotal(d.total); setPorPagina(d.porPagina); setError(''); setCargando(false)
    }).catch(() => { if (vigente) { setError('Error de conexión.'); setCargando(false) } })
    return () => { vigente = false }
  }, [filtros])

  const paginas = Math.max(1, Math.ceil(total / porPagina))
  const tarjetas: [string, string, string][] = resumen ? [
    ['Miembros activos', entero(resumen.activos), `${entero(resumen.suspendidos)} ${resumen.suspendidos === 1 ? 'suspendido' : 'suspendidos'} · ${entero(resumen.eliminados)} ${resumen.eliminados === 1 ? 'eliminado' : 'eliminados'}`],
    ['Puntos disponibles', entero(resumen.disponibles), `Lo que se debe en descuentos${resumen.deuda > 0 ? ` · deuda de miembros: ${entero(resumen.deuda)}` : ''}`],
    ['Puntos pendientes', entero(resumen.pendientes), 'Por acreditar'],
    ['Ganados / usados', `${entero(resumen.ganados)} / ${entero(resumen.usados)}`, `Apartados: ${entero(resumen.apartados)} · ajustes manuales: ${entero(resumen.ajustes_manuales)}`],
  ] : []

  return (
    <div style={{ padding: '32px', maxWidth: '1200px' }}>
      <style>{`
        .rwa-row:hover { background: #FAFAF7; }
        .rwa-filtro { padding: 6px 14px; font-size: 12px; border: none; background: none; cursor: pointer; border-radius: 4px; color: #6B6B6B; font-weight: 500; font-family: inherit; }
        .rwa-filtro.activo { background: #0E0E0E; color: #C9A961; }
      `}</style>

      <p style={{ fontSize: '11px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#6B6B6B', marginBottom: '4px' }}>Personas</p>
      <h1 style={{ fontFamily: "'Italiana', serif", fontSize: '32px', color: '#0E0E0E', lineHeight: 1, marginBottom: '28px' }}>
        Vitalora <em style={{ fontFamily: "'Cormorant Garamond', serif", fontStyle: 'italic', color: '#C9A961' }}>Rewards</em>
      </h1>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '16px', marginBottom: '24px' }}>
        {tarjetas.map(([titulo, valor, sub]) => (
          <div key={titulo} style={{ background: '#fff', border: '1px solid #E8E4DA', borderTop: '3px solid #C9A961', borderRadius: '8px', padding: '18px 20px' }}>
            <p style={{ fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', color: '#6B6B6B', marginBottom: '8px' }}>{titulo}</p>
            <p style={{ fontFamily: "'Italiana', serif", fontSize: '30px', color: '#0E0E0E', lineHeight: 1 }}>{valor}</p>
            <p style={{ fontSize: '12px', color: '#8A8A8A', marginTop: '8px' }}>{sub}</p>
          </div>
        ))}
      </div>

      <InterruptoresRewards />

      {alertas.length > 0 && (
        <div style={{ padding: '14px 18px', background: '#FFF9F0', border: '1px solid #E8D5B0', borderRadius: '8px', marginBottom: '24px', fontSize: '13px', color: '#6B5212', lineHeight: 1.7 }}>
          <strong>Para revisar (últimos 90 días).</strong> Son avisos: no suspenden ni cambian nada.
          {alertas.map((a, i) => (
            <div key={i}>
              <Link href={`/admin/rewards/${a.miembro_id}`} style={{ color: '#6B5212', fontWeight: 600 }}>{a.codigo}</Link>
              {' · '}{ALERTAS_REWARDS[a.tipo]?.(a.cantidad) ?? a.tipo}
              {(a.pedidos ?? []).slice(0, 10).map(id => (
                <span key={id}>{' '}<Link href={`/admin/pedidos/${id}`} style={{ color: '#8B6914' }}>{formatearNumeroPedido(id)}</Link></span>
              ))}
              {(a.pedidos?.length ?? 0) > 10 ? ` y ${a.pedidos!.length - 10} más` : ''}
            </div>
          ))}
        </div>
      )}

      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <div style={{ display: 'flex', gap: '4px', background: '#fff', padding: '4px', borderRadius: '6px', border: '1px solid #E8E4DA', flexWrap: 'wrap' }}>
          {FILTROS.map(([valor, nombre]) => (
            <button key={valor} className={`rwa-filtro${filtros.estado === valor ? ' activo' : ''}`} onClick={() => setFiltros(f => ({ ...f, estado: valor, pagina: 1 }))}>{nombre}</button>
          ))}
        </div>
        <input value={texto} onChange={e => setTexto(e.target.value)} maxLength={100} aria-label="Buscar miembro"
          placeholder="Buscar por código, nombre, correo o teléfono…"
          style={{ flex: 1, minWidth: '260px', padding: '8px 12px', border: '1px solid #E8E4DA', background: '#fff', borderRadius: '6px', fontFamily: 'inherit', fontSize: '13px' }} />
      </div>

      {error && <p role="alert" style={{ color: '#B91C1C', fontSize: '13px', marginBottom: '12px' }}>{error}</p>}

      <div style={{ background: '#fff', border: '1px solid #E8E4DA', borderRadius: '8px', overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: '820px' }}>
          <thead style={{ background: '#FAFAF7', borderBottom: '1px solid #E8E4DA' }}>
            <tr>{['Código', 'Miembro', 'Teléfono', 'Estado', 'Disponibles', 'Pendientes', 'Desde', ''].map(h => (
              <th key={h} style={{ textAlign: 'left', padding: '12px 16px', fontSize: '10px', letterSpacing: '0.1em', textTransform: 'uppercase', color: '#6B6B6B' }}>{h}</th>
            ))}</tr>
          </thead>
          <tbody>
            {miembros.map(m => {
              const e = ESTADOS_MIEMBRO[m.estado]
              return (
                <tr key={m.id} className="rwa-row" style={{ borderBottom: '1px solid #F0EDE5' }}>
                  <td style={{ ...celda, fontFamily: 'monospace', fontWeight: 600 }}>{m.codigo}</td>
                  <td style={celda}>{m.nombre ?? '—'}<div style={{ fontSize: '11px', color: '#8A8A8A' }}>{m.email ?? ''}</div></td>
                  <td style={celda}>{m.telefono ?? '—'}</td>
                  <td style={celda}><span style={{ padding: '2px 10px', borderRadius: '100px', fontSize: '11px', background: e?.bg, color: e?.color }}>{e?.nombre ?? m.estado}</span></td>
                  <td style={{ ...celda, fontWeight: 600, color: m.disponibles < 0 ? '#B91C1C' : '#2C2C2C' }}>{entero(m.disponibles)}</td>
                  <td style={celda}>{entero(m.pendientes)}</td>
                  <td style={celda}>{fechaRewards(m.created_at)}</td>
                  <td style={celda}><Link href={`/admin/rewards/${m.id}`} style={{ fontSize: '12px', color: '#8B7530', textDecoration: 'none', fontWeight: 600 }}>Ver →</Link></td>
                </tr>
              )
            })}
            {miembros.length === 0 && (
              <tr><td colSpan={8} style={{ padding: '48px', textAlign: 'center', color: '#8A8A8A', fontSize: '13px' }}>{cargando ? 'Cargando…' : 'No hay miembros con estos filtros.'}</td></tr>
            )}
          </tbody>
        </table>
      </div>

      <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: '12px', marginTop: '12px', fontSize: '12px', color: '#6B6B6B' }}>
        {entero(total)} {total === 1 ? 'miembro' : 'miembros'}
        {(paginas > 1 || filtros.pagina > 1) && (
          <>
            <button disabled={filtros.pagina <= 1} onClick={() => setFiltros(f => ({ ...f, pagina: f.pagina - 1 }))}>← Anterior</button>
            Página {filtros.pagina} de {paginas}
            <button disabled={filtros.pagina >= paginas} onClick={() => setFiltros(f => ({ ...f, pagina: f.pagina + 1 }))}>Siguiente →</button>
          </>
        )}
      </div>
    </div>
  )
}
