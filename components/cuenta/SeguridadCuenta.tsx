'use client'

// Cambiar correo y contraseña. Lo usan Mi cuenta (tienda) y Mi cuenta del panel:
//   endpoint: '/api/cuenta/seguridad' o '/api/admin/mi-cuenta' (GET → { pendiente }, POST → acciones)
//   pedir:    fetch a usar (en la tienda, fetchCliente: limpia la sesión local si responde 401)
import { useEffect, useState } from 'react'
import CampoContrasena from '@/components/store/CampoContrasena'

type Pendiente = { email_nuevo: string; expira_at: string } | null

const horaMexico = (iso: string) =>
  new Date(iso).toLocaleTimeString('es-MX', { timeZone: 'America/Mexico_City', hour: 'numeric', minute: '2-digit' })

export default function SeguridadCuenta({
  endpoint, emailActual, pedir = fetch, estiloInput, estiloEtiqueta,
}: {
  endpoint: string
  emailActual: string
  pedir?: (input: string, init?: RequestInit) => Promise<Response>
  estiloInput: React.CSSProperties
  estiloEtiqueta: React.CSSProperties
}) {
  const [abierto, setAbierto] = useState<'correo' | 'password' | null>(null)
  const [pendiente, setPendiente] = useState<Pendiente>(null)
  const [nuevoCorreo, setNuevoCorreo] = useState('')
  const [passCorreo, setPassCorreo] = useState('')
  const [pass, setPass] = useState({ actual: '', nueva: '', confirmacion: '' })
  const [verPass, setVerPass] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  useEffect(() => {
    let vigente = true
    pedir(endpoint, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (vigente && d) setPendiente(d.pendiente ?? null) })
      .catch(() => {})
    return () => { vigente = false }
  }, [endpoint, pedir])

  function abrir(cual: 'correo' | 'password' | null) {
    setAbierto(cual); setError(''); setAviso(''); setVerPass(false)
    setNuevoCorreo(''); setPassCorreo(''); setPass({ actual: '', nueva: '', confirmacion: '' })
  }

  async function enviar(datos: Record<string, string>) {
    setEnviando(true); setError(''); setAviso('')
    try {
      const res = await pedir(endpoint, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) { setError(d.error || 'No se pudo completar. Inténtalo de nuevo.'); return null }
      return d
    } catch {
      setError('Sin conexión. Inténtalo de nuevo.')
      return null
    } finally {
      setEnviando(false)
    }
  }

  async function cambiarCorreo() {
    if (!nuevoCorreo.trim() || !passCorreo) { setError('Escribe el correo nuevo y tu contraseña actual.'); return }
    const d = await enviar({ accion: 'correo', nuevo: nuevoCorreo, password: passCorreo })
    if (!d) return
    setPendiente({ email_nuevo: d.email, expira_at: new Date(Date.now() + 60 * 60 * 1000).toISOString() })
    abrir(null)
    setAviso(`Te mandamos un enlace a ${d.email}. Ábrelo para confirmar el cambio; hasta entonces sigues entrando con ${emailActual}.`)
  }

  async function cambiarPassword() {
    if (pass.nueva.length < 8) { setError('La contraseña nueva debe tener al menos 8 caracteres.'); return }
    if (pass.nueva !== pass.confirmacion) { setError('Las contraseñas nuevas no coinciden. Escríbela igual en los dos campos.'); return }
    const d = await enviar({ accion: 'password', ...pass })
    if (!d) return
    if (d.sesionCerrada) {
      // Supabase cerró todas las sesiones, también esta: hay que entrar otra vez
      alert('Listo, tu contraseña cambió. Por seguridad se cerró tu sesión: entra otra vez con tu contraseña nueva.')
      window.location.reload()
      return
    }
    abrir(null)
    setAviso('Listo, tu contraseña cambió. Cerramos tu sesión en los demás dispositivos y te mandamos un aviso por correo.')
  }

  const fila: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', padding: '16px 0', borderTop: '1px solid #EEE' }
  const botonSec: React.CSSProperties = { padding: '10px 18px', background: 'none', border: '1px solid #DDD', borderRadius: '6px', color: '#111', fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }
  const botonPri: React.CSSProperties = { padding: '12px 24px', background: enviando ? '#999' : '#111', color: 'white', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: enviando ? 'default' : 'pointer', fontFamily: 'inherit' }
  const caja: React.CSSProperties = { display: 'grid', gap: '14px', padding: '4px 0 20px', maxWidth: '420px' }

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 600, margin: '0 0 4px' }}>Acceso y seguridad</h2>
      <p style={{ fontSize: '13px', color: '#888', margin: '0 0 12px' }}>Tus pedidos, facturas y Rewards siguen en tu cuenta aunque cambies tu correo.</p>

      {aviso && <div role="status" style={{ padding: '12px 16px', background: '#EFE', border: '1px solid #ADA', borderRadius: '6px', margin: '0 0 12px', fontSize: '14px', color: '#3A3' }}>{aviso}</div>}

      {/* Correo */}
      <div style={fila}>
        <div style={{ minWidth: 0 }}>
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#555', letterSpacing: '0.05em' }}>CORREO</div>
          <div style={{ fontSize: '14px', color: '#111', marginTop: '4px', overflowWrap: 'anywhere' }}>{emailActual}</div>
          {pendiente && (
            <div style={{ fontSize: '12px', color: '#A8873F', marginTop: '6px' }}>
              Cambio pendiente a {pendiente.email_nuevo}: confírmalo desde ese correo (el enlace vence a las {horaMexico(pendiente.expira_at)})
            </div>
          )}
        </div>
        {abierto !== 'correo' && <button type="button" onClick={() => abrir('correo')} style={botonSec}>Cambiar correo</button>}
      </div>
      {abierto === 'correo' && (
        <div style={caja}>
          <div>
            <label htmlFor="seg-correo" style={estiloEtiqueta}>Correo nuevo</label>
            <input id="seg-correo" type="email" autoComplete="email" value={nuevoCorreo} onChange={e => setNuevoCorreo(e.target.value)} style={estiloInput} />
          </div>
          <CampoContrasena id="seg-pass-correo" etiqueta="Tu contraseña actual" valor={passCorreo} onCambio={setPassCorreo}
            visible={verPass} onAlternar={() => setVerPass(v => !v)} onEnter={cambiarCorreo} estiloEtiqueta={estiloEtiqueta} estiloInput={estiloInput} />
          <p style={{ fontSize: '12px', color: '#888', margin: 0, lineHeight: 1.6 }}>
            Te mandaremos un enlace al correo nuevo para confirmarlo, y un aviso a {emailActual}.
          </p>
          {error && <p role="alert" style={{ fontSize: '13px', color: '#A33', margin: 0 }}>{error}</p>}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="button" onClick={cambiarCorreo} disabled={enviando} style={botonPri}>{enviando ? 'Enviando…' : 'Enviar enlace'}</button>
            <button type="button" onClick={() => abrir(null)} style={botonSec}>Cancelar</button>
          </div>
        </div>
      )}

      {/* Contraseña */}
      <div style={fila}>
        <div>
          <div style={{ fontSize: '12px', fontWeight: 600, color: '#555', letterSpacing: '0.05em' }}>CONTRASEÑA</div>
          <div style={{ fontSize: '14px', color: '#111', marginTop: '4px', letterSpacing: '0.2em' }}>••••••••</div>
        </div>
        {abierto !== 'password' && <button type="button" onClick={() => abrir('password')} style={botonSec}>Cambiar contraseña</button>}
      </div>
      {abierto === 'password' && (
        <div style={caja}>
          <CampoContrasena id="seg-pass-actual" etiqueta="Contraseña actual" valor={pass.actual} onCambio={v => setPass(p => ({ ...p, actual: v }))}
            visible={verPass} onAlternar={() => setVerPass(v => !v)} estiloEtiqueta={estiloEtiqueta} estiloInput={estiloInput} />
          <CampoContrasena id="seg-pass-nueva" etiqueta="Contraseña nueva (mínimo 8 caracteres)" valor={pass.nueva} onCambio={v => setPass(p => ({ ...p, nueva: v }))}
            visible={verPass} onAlternar={() => setVerPass(v => !v)} autoComplete="new-password" estiloEtiqueta={estiloEtiqueta} estiloInput={estiloInput} />
          <CampoContrasena id="seg-pass-confirmar" etiqueta="Confirmar contraseña nueva" valor={pass.confirmacion} onCambio={v => setPass(p => ({ ...p, confirmacion: v }))}
            visible={verPass} onAlternar={() => setVerPass(v => !v)} autoComplete="new-password" onEnter={cambiarPassword} estiloEtiqueta={estiloEtiqueta} estiloInput={estiloInput} />
          <p style={{ fontSize: '12px', color: '#888', margin: 0, lineHeight: 1.6 }}>
            Al cambiarla cerramos tu sesión en los demás dispositivos y te avisamos por correo.
          </p>
          {error && <p role="alert" style={{ fontSize: '13px', color: '#A33', margin: 0 }}>{error}</p>}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
            <button type="button" onClick={cambiarPassword} disabled={enviando} style={botonPri}>{enviando ? 'Guardando…' : 'Cambiar contraseña'}</button>
            <button type="button" onClick={() => abrir(null)} style={botonSec}>Cancelar</button>
          </div>
        </div>
      )}
    </div>
  )
}
