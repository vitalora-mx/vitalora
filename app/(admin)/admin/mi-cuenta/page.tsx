'use client'

// Mi cuenta del panel: cada persona del equipo cambia su nombre, su correo y su contraseña.
import { useEffect, useState } from 'react'
import { ROL_LABEL, type RolAdmin } from '@/lib/admin-permisos'
import SeguridadCuenta from '@/components/cuenta/SeguridadCuenta'
import { SeccionDosPasos } from '@/components/admin/DosPasos'

interface Yo { id: string; email: string; nombre: string; rol: RolAdmin }

const S: React.CSSProperties = { width: '100%', padding: '12px 14px', border: '1px solid #DDD', borderRadius: '6px', fontSize: '14px', fontFamily: 'inherit', outline: 'none', background: 'white', boxSizing: 'border-box' }
const L: React.CSSProperties = { display: 'block', fontSize: '12px', fontWeight: 600, color: '#555', marginBottom: '6px', letterSpacing: '0.05em' }
const TARJETA: React.CSSProperties = { background: 'white', border: '1px solid #E8E4DA', borderRadius: '8px', padding: '24px', marginBottom: '20px' }

// Tarjeta solo si hay algo que mostrar (la sección se oculta sola con el interruptor apagado)
function SeccionDosPasosTarjeta() {
  return (
    <>
      <div className="tarjeta-dos-pasos"><SeccionDosPasos /></div>
      <style>{`.tarjeta-dos-pasos:not(:empty){background:white;border:1px solid #E8E4DA;border-radius:8px;padding:24px;margin-bottom:20px}`}</style>
    </>
  )
}

export default function MiCuentaAdminPage() {
  const [yo, setYo] = useState<Yo | null>(null)
  const [nombre, setNombre] = useState('')
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null)

  useEffect(() => {
    fetch('/api/admin/mi-cuenta', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (d?.usuario) { setYo(d.usuario); setNombre(d.usuario.nombre) } })
      .catch(() => {})
  }, [])

  async function guardarNombre() {
    setGuardando(true); setMensaje(null)
    try {
      const res = await fetch('/api/admin/mi-cuenta', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ nombre }) })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) { setMensaje({ ok: false, texto: d.error || 'No se pudo guardar.' }); return }
      setNombre(d.nombre)
      setYo(y => (y ? { ...y, nombre: d.nombre } : y))
      setMensaje({ ok: true, texto: 'Nombre guardado.' })
      window.dispatchEvent(new Event('vitalora:admin-actualizado'))
    } catch {
      setMensaje({ ok: false, texto: 'Sin conexión. Inténtalo de nuevo.' })
    } finally {
      setGuardando(false)
    }
  }

  if (!yo) return null
  const sinCambios = nombre.trim().replace(/\s+/g, ' ') === yo.nombre

  return (
    <div style={{ padding: '32px', maxWidth: '720px', margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <h1 style={{ fontSize: '26px', fontWeight: 700, color: '#0E0E0E', margin: 0 }}>Mi cuenta</h1>
      <p style={{ fontSize: '14px', color: '#6B6B6B', marginTop: '6px', marginBottom: '24px', lineHeight: 1.6 }}>
        Tu acceso al panel como <strong>{ROL_LABEL[yo.rol]}</strong>. Si también compras en la tienda, es la misma cuenta: el correo y la contraseña cambian en los dos lados.
      </p>

      <div style={TARJETA}>
        <h2 style={{ fontSize: '20px', fontWeight: 600, margin: '0 0 16px' }}>Tu nombre</h2>
        <label htmlFor="mc-nombre" style={L}>Nombre que ve el equipo</label>
        <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
          <input id="mc-nombre" value={nombre} maxLength={100} onChange={e => setNombre(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' && !sinCambios) guardarNombre() }} style={{ ...S, flex: '1 1 240px', width: 'auto' }} />
          <button type="button" onClick={guardarNombre} disabled={guardando || sinCambios}
            style={{ padding: '12px 24px', background: guardando || sinCambios ? '#999' : '#0E0E0E', color: guardando || sinCambios ? 'white' : '#C9A961', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: guardando || sinCambios ? 'default' : 'pointer', fontFamily: 'inherit' }}>
            {guardando ? 'Guardando…' : 'Guardar'}
          </button>
        </div>
        {mensaje && <p role={mensaje.ok ? 'status' : 'alert'} style={{ fontSize: '13px', color: mensaje.ok ? '#3A3' : '#A33', margin: '10px 0 0' }}>{mensaje.texto}</p>}
      </div>

      <div style={TARJETA}>
        <SeguridadCuenta endpoint="/api/admin/mi-cuenta" emailActual={yo.email} estiloInput={S} estiloEtiqueta={L} />
      </div>

      {/* Solo aparece con la verificación en dos pasos encendida (ADMIN_DOS_PASOS=activa) */}
      <SeccionDosPasosTarjeta />
    </div>
  )
}
