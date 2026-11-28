'use client'

import { useState } from 'react'
import { fetchCliente } from '@/store/authStore'

export interface Apartado {
  id: number; numero: string; puntos: number; metodo: string
  situacion: 'pagar' | 'ficha' | 'revision'; vence: string | null; vencido: boolean
}

const ZONA = 'America/Mexico_City'

// "16:00" si vence hoy; "29 nov, 10:15" si vence otro día (hora de la Ciudad de México)
function horaVence(iso: string): string {
  const d = new Date(iso)
  const dia = (x: Date) => x.toLocaleDateString('es-MX', { timeZone: ZONA })
  const hora = d.toLocaleTimeString('es-MX', { timeZone: ZONA, hour: '2-digit', minute: '2-digit', hour12: false })
  return dia(d) === dia(new Date()) ? hora : `${d.toLocaleDateString('es-MX', { timeZone: ZONA, day: 'numeric', month: 'short' })}, ${hora}`
}

// Aviso de puntos apartados en pedidos sin pagar (Mi cuenta → Rewards y checkout).
// onCambio: volver a pedir el saldo y los apartados.
export default function AvisoApartados({ apartados, onCambio }: { apartados: Apartado[]; onCambio: () => void | Promise<void> }) {
  const [ocupado, setOcupado] = useState<number | null>(null)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)

  async function accion(p: Apartado, tipo: 'completar' | 'cancelar') {
    if (tipo === 'cancelar') {
      const aviso = p.metodo === 'transferencia'
        ? `Si ya hiciste la transferencia, NO canceles: sube tu comprobante.\n\n¿Cancelar el pedido ${p.numero} y regresar ${p.puntos.toLocaleString('es-MX')} puntos a tu Monedero?`
        : `¿Cancelar el pedido ${p.numero} y regresar ${p.puntos.toLocaleString('es-MX')} puntos a tu Monedero?`
      if (!window.confirm(aviso)) return
    }
    setOcupado(p.id); setMensaje(null)
    try {
      const res = await fetchCliente('/api/rewards/apartados', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pedidoId: p.id, accion: tipo }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok && data.url) { setOcupado(null); window.location.assign(data.url); return }
      if (res.ok && data.ok) { setMensaje({ ok: true, texto: data.mensaje }); await onCambio() }
      else {
        setMensaje({ ok: false, texto: data.error || 'No pudimos completar la acción. Intenta de nuevo.' })
        if (data.actualizar) await onCambio()
      }
    } catch {
      setMensaje({ ok: false, texto: 'Error de conexión. Intenta de nuevo.' })
    }
    setOcupado(null)
  }

  if (apartados.length === 0 && !mensaje) return null

  const boton: React.CSSProperties = { flex: '1 1 160px', padding: '11px 14px', borderRadius: '4px', fontSize: '12px', fontWeight: 600, fontFamily: 'inherit', cursor: ocupado ? 'not-allowed' : 'pointer', opacity: ocupado ? 0.6 : 1 }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
      {apartados.map(p => (
        <div key={p.id} style={{ padding: '16px', background: '#FAF6EC', border: '1px solid #EAD9B0', borderRadius: '8px', fontSize: '13px', color: '#5E4A1E', lineHeight: 1.6 }}>
          <div>
            Tienes <strong>{p.puntos.toLocaleString('es-MX')} {p.puntos === 1 ? 'punto apartado' : 'puntos apartados'}</strong> en tu pedido <strong>{p.numero}</strong>,{' '}
            {p.situacion === 'ficha' ? 'con un pago en proceso. Si el pago no se completa, tus puntos regresan a tu Monedero.'
              : p.situacion === 'revision' ? 'con tu comprobante en revisión.'
              : p.vencido ? 'cuyo plazo de pago ya venció.'
              : <>pendiente de pago{p.vence ? <> (vence a las <strong>{horaVence(p.vence)}</strong>)</> : null}.</>}
          </div>
          {p.situacion === 'pagar' && (
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginTop: '12px' }}>
              {!p.vencido && (
                <button type="button" disabled={ocupado !== null} onClick={() => accion(p, 'completar')} style={{ ...boton, background: '#0E0E0E', color: 'white', border: '1px solid #0E0E0E' }}>
                  Completar pago
                </button>
              )}
              <button type="button" disabled={ocupado !== null} onClick={() => accion(p, 'cancelar')} style={{ ...boton, background: 'white', color: '#8A6D2B', border: '1px solid #EAD9B0' }}>
                {ocupado === p.id ? 'Un momento…' : 'Cancelar pedido y regresar mis puntos'}
              </button>
            </div>
          )}
        </div>
      ))}
      {mensaje && <p role="status" style={{ margin: 0, fontSize: '13px', lineHeight: 1.6, color: mensaje.ok ? '#2E7D32' : '#A33' }}>{mensaje.texto}</p>}
    </div>
  )
}
