'use client'
import { useState } from 'react'

const campo: React.CSSProperties = { width: '100%', boxSizing: 'border-box', padding: '12px 14px', border: '1px solid #DDD', borderRadius: '6px', fontSize: '16px', fontFamily: 'inherit', background: 'white', color: '#111' }
const etiqueta: React.CSSProperties = { display: 'block', fontSize: '12px', fontWeight: 600, color: '#555', marginBottom: '6px' }

export default function FormReenvio() {
  const [correo, setCorreo] = useState('')
  const [pedido, setPedido] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [mensaje, setMensaje] = useState('')
  const [error, setError] = useState('')

  async function enviar(e: React.FormEvent) {
    e.preventDefault()
    setEnviando(true); setError(''); setMensaje('')
    try {
      const res = await fetch('/api/seguimiento/reenviar', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ correo, pedido }),
      })
      const data = await res.json().catch(() => ({}))
      if (res.ok) setMensaje(data.mensaje || 'Listo.')
      else setError(data.error || 'No se pudo enviar. Intenta de nuevo.')
    } catch {
      setError('Error de conexión. Intenta de nuevo.')
    } finally {
      setEnviando(false)
    }
  }

  return (
    <form onSubmit={enviar} style={{ background: 'white', border: '1px solid #E5E5E5', borderRadius: '12px', padding: 'clamp(20px, 5vw, 32px)', display: 'grid', gap: '16px' }}>
      <div>
        <label htmlFor="seg-correo" style={etiqueta}>Correo de tu compra</label>
        <input id="seg-correo" type="email" autoComplete="email" required maxLength={254} value={correo} onChange={e => setCorreo(e.target.value)} placeholder="tucorreo@ejemplo.com" style={campo} />
      </div>
      <div>
        <label htmlFor="seg-pedido" style={etiqueta}>Número de pedido</label>
        <input id="seg-pedido" type="text" required maxLength={20} autoCapitalize="characters" value={pedido} onChange={e => setPedido(e.target.value)} placeholder="VIT-10055" style={campo} />
      </div>
      <button type="submit" disabled={enviando} style={{ background: 'var(--black)', color: 'var(--gold)', border: 'none', padding: '14px 20px', borderRadius: '4px', fontSize: '14px', fontWeight: 600, letterSpacing: '0.04em', cursor: enviando ? 'default' : 'pointer', opacity: enviando ? 0.6 : 1, fontFamily: 'inherit' }}>
        {enviando ? 'Enviando…' : 'Reenviar enlace'}
      </button>
      {mensaje && <p role="status" style={{ margin: 0, padding: '12px 14px', borderRadius: '8px', background: '#F1F7F1', border: '1px solid #CFE3CF', color: '#2F5D2F', fontSize: '13px', lineHeight: 1.6 }}>{mensaje}</p>}
      {error && <p role="alert" style={{ margin: 0, color: '#B91C1C', fontSize: '13px', lineHeight: 1.6 }}>{error}</p>}
    </form>
  )
}
