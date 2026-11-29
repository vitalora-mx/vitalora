'use client'

import { useEffect, useState } from 'react'
import { fechaRewards } from '@/components/admin/rewards-textos'

interface Evento { id: number; parte: string; accion: 'pausa' | 'reanudacion'; motivo: string; admin_email: string; created_at: string }
interface Datos {
  partes: { parte: string; pausado: boolean; evento_id: number; evento: Evento | null }[]
  historial: Evento[]
  lanzado: boolean; visible: boolean
  permisos: { pausar: boolean; reanudar: boolean }
}

const NOMBRES: Record<string, [string, string]> = {
  inscripciones: ['Inscripciones', 'Que se inscriban personas nuevas'],
  codigos: ['Códigos', 'Usar códigos Rewards en pedidos nuevos'],
  puntos: ['Uso de puntos', 'Pagar con puntos en pedidos nuevos'],
}

async function leer(): Promise<{ datos: Datos | null; error?: string }> {
  try {
    const r = await fetch('/api/admin/rewards/interruptores', { cache: 'no-store' })
    const d = await r.json().catch(() => ({}))
    return r.ok ? { datos: d } : { datos: null, error: d.error || 'No se pudieron leer los interruptores.' }
  } catch { return { datos: null, error: 'Error de conexión. No se sabe el estado de los interruptores.' } }
}

// Freno de emergencia de Rewards (tabla rewards_interruptores).
export default function InterruptoresRewards() {
  const [datos, setDatos] = useState<Datos | null>(null)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [abierta, setAbierta] = useState<string | null>(null)
  const [motivo, setMotivo] = useState('')
  const [enviando, setEnviando] = useState(false)

  function aplicar(r: { datos: Datos | null; error?: string }) {
    setDatos(r.datos)
    if (r.error) setError(r.error)
  }
  useEffect(() => {
    let vigente = true
    leer().then(r => { if (vigente) aplicar(r) })
    return () => { vigente = false }
  }, [])

  async function cambiar(parte: string, pausar: boolean, eventoVisto: number) {
    const nombre = NOMBRES[parte][0]
    if (!window.confirm(pausar
      ? `¿Pausar "${nombre}" en la tienda?\n\nLos pedidos ya creados se respetan.`
      : `¿Reanudar "${nombre}" en la tienda?`)) return
    setEnviando(true); setError(''); setAviso('')
    try {
      const r = await fetch('/api/admin/rewards/interruptores', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parte, pausar, motivo: motivo.trim(), eventoVisto }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.ok) { setAviso(`${nombre}: ${pausar ? 'en pausa' : 'reanudado'}.`); setAbierta(null); setMotivo('') }
      else setError(d.error || 'No se pudo cambiar.')
    } catch { setError('Se cortó la conexión y no se sabe si el cambio se hizo. Revisa el estado.') }
    aplicar(await leer())
    setEnviando(false)
  }

  const boton: React.CSSProperties = { padding: '8px 16px', borderRadius: '6px', fontSize: '12px', fontWeight: 600, fontFamily: 'inherit', cursor: 'pointer', border: '1px solid #E8E4DA', background: '#fff', color: '#2C2C2C' }
  const etiqueta = (pausado: boolean): React.CSSProperties => ({ padding: '2px 10px', borderRadius: '100px', fontSize: '11px', whiteSpace: 'nowrap', background: pausado ? 'rgba(180,83,9,0.12)' : 'rgba(58,138,58,0.12)', color: pausado ? '#B45309' : '#3A7A3A' })

  return (
    <section aria-label="Freno de emergencia" style={{ background: '#fff', border: '1px solid #E8E4DA', borderRadius: '8px', padding: '18px 20px', marginBottom: '24px' }}>
      <h2 style={{ fontSize: '15px', fontWeight: 600, margin: '0 0 4px' }}>Freno de emergencia</h2>
      <p style={{ fontSize: '12px', color: '#8A8A8A', margin: '0 0 12px', lineHeight: 1.6 }}>
        Pausar solo frena lo nuevo: los pedidos ya creados, las cancelaciones, los reembolsos y los puntos pendientes siguen igual.
        {datos && !datos.lanzado && ' El programa está apagado en el código: nada funciona para los clientes.'}
        {datos?.lanzado && !datos.visible && ' "Visible" está apagado en el código: las tres partes están en pausa, digan lo que digan abajo.'}
      </p>
      {error && <p role="alert" style={{ color: '#B91C1C', fontSize: '13px', margin: '0 0 10px' }}>{error}</p>}
      {aviso && <p role="status" style={{ color: '#3A7A3A', fontSize: '13px', margin: '0 0 10px' }}>{aviso}</p>}

      {datos?.partes.map(p => {
        const [nombre, que] = NOMBRES[p.parte] ?? [p.parte, '']
        const puede = p.pausado ? datos.permisos.reanudar : datos.permisos.pausar
        return (
          <div key={p.parte} style={{ borderTop: '1px solid #F0EDE5', padding: '12px 0' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ minWidth: 0, flex: '1 1 260px' }}>
                <div style={{ fontSize: '14px', fontWeight: 600 }}>{nombre} <span style={etiqueta(p.pausado)}>{p.pausado ? 'En pausa' : 'Funcionando'}</span></div>
                <div style={{ fontSize: '12px', color: '#8A8A8A', overflowWrap: 'anywhere' }}>{que}{p.evento && ` · ${fechaRewards(p.evento.created_at, true)}, ${p.evento.admin_email}: ${p.evento.motivo}`}</div>
              </div>
              {puede && abierta !== p.parte && (
                <button style={boton} disabled={enviando} onClick={() => { setAbierta(p.parte); setMotivo(''); setError(''); setAviso('') }}>{p.pausado ? `Reanudar ${nombre.toLowerCase()}` : `Pausar ${nombre.toLowerCase()}`}</button>
              )}
            </div>
            {puede && abierta === p.parte && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '10px' }}>
                <input value={motivo} onChange={e => setMotivo(e.target.value)} maxLength={500} aria-label={`Motivo para ${p.pausado ? 'reanudar' : 'pausar'} ${nombre}`} placeholder="Motivo (solo lo ve el admin)"
                  style={{ flex: '1 1 220px', minWidth: 0, padding: '8px 12px', border: '1px solid #E8E4DA', borderRadius: '6px', fontFamily: 'inherit', fontSize: '13px' }} />
                <button style={{ ...boton, background: '#0E0E0E', color: '#C9A961' }} disabled={enviando || motivo.trim().length < 3} onClick={() => cambiar(p.parte, !p.pausado, p.evento_id)}>{enviando ? 'Un momento…' : p.pausado ? 'Confirmar reanudar' : 'Confirmar pausa'}</button>
                <button style={boton} disabled={enviando} onClick={() => setAbierta(null)}>Cancelar</button>
              </div>
            )}
          </div>
        )
      })}

      {datos && datos.historial.length > 0 && (
        <details style={{ borderTop: '1px solid #F0EDE5', paddingTop: '12px', fontSize: '12px', color: '#6B6B6B' }}>
          <summary style={{ cursor: 'pointer' }}>Historial (últimos {datos.historial.length})</summary>
          {datos.historial.map(e => (
            <div key={e.id} style={{ padding: '6px 0', overflowWrap: 'anywhere' }}>
              {fechaRewards(e.created_at, true)} · {NOMBRES[e.parte]?.[0] ?? e.parte}: {e.accion === 'pausa' ? 'pausa' : 'reanudación'} · {e.admin_email} · {e.motivo}
            </div>
          ))}
        </details>
      )}
      {!datos && !error && <p style={{ fontSize: '13px', color: '#8A8A8A' }}>Cargando…</p>}
    </section>
  )
}
