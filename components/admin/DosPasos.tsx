'use client'

// Pantallas de la verificación en dos pasos del panel (servidor: /api/admin/dos-pasos, lib/admin-2fa.ts)
//   PantallaCodigo     — pide el código de la app al entrar (o un código de respaldo)
//   PantallaInscribir  — registrar la app (QR) y mostrar los códigos de respaldo
//   SeccionDosPasos    — en Mi cuenta: estado, códigos nuevos, dispositivos de confianza
import { useEffect, useState } from 'react'

const FUENTE = 'system-ui, sans-serif'
const CAJA: React.CSSProperties = { background: 'white', padding: '40px 32px', borderRadius: '12px', border: '1px solid #E5E5E5', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', maxWidth: '440px', width: '100%', boxSizing: 'border-box' }
const FONDO: React.CSSProperties = { minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F5F0E8', fontFamily: FUENTE, padding: '24px 16px', boxSizing: 'border-box' }
const INPUT: React.CSSProperties = { width: '100%', padding: '14px 16px', border: '1px solid #DDD', borderRadius: '8px', fontSize: '16px', fontFamily: 'inherit', outline: 'none', boxSizing: 'border-box' }
const TEXTO: React.CSSProperties = { fontSize: '14px', color: '#555', lineHeight: 1.6, margin: '0 0 16px' }
const ENLACE: React.CSSProperties = { background: 'none', border: 'none', padding: 0, color: '#A8873F', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit', textDecoration: 'underline' }

function boton(deshabilitado: boolean): React.CSSProperties {
  return { width: '100%', padding: '14px', background: deshabilitado ? '#999' : '#111', color: 'white', border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: 600, cursor: deshabilitado ? 'default' : 'pointer', fontFamily: 'inherit' }
}

async function pedir(datos: Record<string, unknown>): Promise<{ ok: boolean; d: Record<string, unknown> }> {
  try {
    const res = await fetch('/api/admin/dos-pasos', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) })
    const d = await res.json().catch(() => ({}))
    return { ok: res.ok, d }
  } catch {
    return { ok: false, d: { error: 'Sin conexión. Inténtalo de nuevo.' } }
  }
}

function Logo({ subtitulo }: { subtitulo: string }) {
  return (
    <div style={{ textAlign: 'center', marginBottom: '24px' }}>
      <img src="/images/logo/logo-header.webp" alt="Vitalora" style={{ height: '36px', width: 'auto', display: 'block', margin: '0 auto 8px' }} />
      <div style={{ fontSize: '10px', letterSpacing: '0.3em', color: '#C9A961' }}>{subtitulo}</div>
    </div>
  )
}

function CampoCodigo({ valor, onCambio, onEnter }: { valor: string; onCambio: (v: string) => void; onEnter: () => void }) {
  return (
    <input value={valor} onChange={e => onCambio(e.target.value.replace(/\D/g, '').slice(0, 6))} onKeyDown={e => { if (e.key === 'Enter') onEnter() }}
      inputMode="numeric" autoComplete="one-time-code" placeholder="000000" aria-label="Código de 6 dígitos" autoFocus
      style={{ ...INPUT, textAlign: 'center', fontSize: '24px', letterSpacing: '0.4em', fontVariantNumeric: 'tabular-nums' }} />
  )
}

// ── Códigos de respaldo (se muestran una sola vez) ──────────────────────────

export function CodigosRespaldo({ codigos, onContinuar, textoBoton = 'Entrar al panel' }: { codigos: string[]; onContinuar: () => void; textoBoton?: string }) {
  const [guardados, setGuardados] = useState(false)
  const [copiado, setCopiado] = useState(false)
  const texto = `Códigos de respaldo del panel de Vitalora\nCada código sirve una sola vez.\n\n${codigos.join('\n')}\n`

  function descargar() {
    const url = URL.createObjectURL(new Blob([texto], { type: 'text/plain;charset=utf-8' }))
    const a = document.createElement('a')
    a.href = url; a.download = 'vitalora-codigos-de-respaldo.txt'; a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <div>
      <p style={TEXTO}>Si pierdes el celular, entra con uno de estos códigos. <strong>Cada uno sirve una sola vez</strong> y no los volveremos a mostrar: guárdalos fuera del celular (impresos o en tu gestor de contraseñas).</p>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', padding: '16px', background: '#FAFAF7', border: '1px solid #E8E4DA', borderRadius: '8px', marginBottom: '12px' }}>
        {codigos.map(c => <code key={c} style={{ fontSize: '15px', textAlign: 'center', letterSpacing: '0.08em', color: '#111' }}>{c}</code>)}
      </div>
      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <button type="button" onClick={() => { navigator.clipboard?.writeText(texto).then(() => setCopiado(true)).catch(() => {}) }} style={{ flex: 1, padding: '10px', background: 'white', border: '1px solid #DDD', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' }}>{copiado ? 'Copiados ✓' : 'Copiar'}</button>
        <button type="button" onClick={descargar} style={{ flex: 1, padding: '10px', background: 'white', border: '1px solid #DDD', borderRadius: '6px', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' }}>Descargar .txt</button>
      </div>
      <label style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', fontSize: '14px', color: '#333', marginBottom: '16px', cursor: 'pointer', textAlign: 'left' }}>
        <input type="checkbox" checked={guardados} onChange={e => setGuardados(e.target.checked)} style={{ width: '18px', height: '18px', marginTop: '1px', accentColor: '#111' }} />
        Ya guardé mis códigos en un lugar seguro
      </label>
      <button type="button" onClick={onContinuar} disabled={!guardados} style={boton(!guardados)}>{textoBoton}</button>
    </div>
  )
}

// ── Al entrar: código de la app ──────────────────────────────────────────────

export function PantallaCodigo({ nombre, onListo, onInscribir, onSalir }: { nombre: string; onListo: () => void; onInscribir: (aviso: string) => void; onSalir: () => void }) {
  const [modo, setModo] = useState<'app' | 'respaldo'>('app')
  const [codigo, setCodigo] = useState('')
  const [respaldo, setRespaldo] = useState('')
  const [confiar, setConfiar] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  async function verificar() {
    if (codigo.length !== 6) { setError('Escribe los 6 números que muestra la app.'); return }
    setEnviando(true); setError('')
    const { ok, d } = await pedir({ accion: 'verificar', codigo, confiar })
    setEnviando(false)
    if (!ok) { setError(String(d.error ?? 'No se pudo verificar.')); setCodigo(''); return }
    onListo()
  }

  async function usarRespaldo() {
    if (respaldo.replace(/[^0-9A-Za-z]/g, '').length !== 10) { setError('El código de respaldo tiene 10 letras y números (por ejemplo ABCDE-23456).'); return }
    setEnviando(true); setError('')
    const { ok, d } = await pedir({ accion: 'respaldo', codigo: respaldo })
    setEnviando(false)
    if (!ok) { setError(String(d.error ?? 'No se pudo verificar.')); return }
    if (d.paso === 'inscribir') onInscribir('Entraste con un código de respaldo. Quitamos tu app anterior: registra la app en tu celular nuevo.')
    else onListo()
  }

  return (
    <div style={FONDO}>
      <div style={CAJA}>
        <Logo subtitulo="VERIFICACIÓN EN DOS PASOS" />
        {modo === 'app' ? (
          <>
            <p style={{ ...TEXTO, textAlign: 'center' }}>Hola, {nombre}. Abre Google Authenticator (o tu app de autenticación) y escribe el código de <strong>Vitalora</strong>.</p>
            <CampoCodigo valor={codigo} onCambio={setCodigo} onEnter={verificar} />
            <label style={{ display: 'flex', gap: '10px', alignItems: 'center', fontSize: '14px', color: '#333', margin: '16px 0', cursor: 'pointer' }}>
              <input type="checkbox" checked={confiar} onChange={e => setConfiar(e.target.checked)} style={{ width: '18px', height: '18px', accentColor: '#111' }} />
              Confiar en este dispositivo por 30 días
            </label>
            {error && <p role="alert" style={{ fontSize: '13px', color: '#D33', margin: '0 0 12px', textAlign: 'center' }}>{error}</p>}
            <button type="button" onClick={verificar} disabled={enviando} style={boton(enviando)}>{enviando ? 'Verificando…' : 'Verificar'}</button>
            <div style={{ textAlign: 'center', marginTop: '20px' }}>
              <button type="button" onClick={() => { setModo('respaldo'); setError('') }} style={ENLACE}>¿Perdiste tu celular? Usa un código de respaldo</button>
            </div>
          </>
        ) : (
          <>
            <p style={{ ...TEXTO, textAlign: 'center' }}>Escribe uno de tus códigos de respaldo. Al usarlo quitaremos tu app anterior y te pediremos registrar la app de nuevo.</p>
            <input value={respaldo} onChange={e => setRespaldo(e.target.value.toUpperCase().slice(0, 12))} onKeyDown={e => { if (e.key === 'Enter') usarRespaldo() }}
              placeholder="ABCDE-23456" aria-label="Código de respaldo" autoComplete="off" autoCapitalize="characters" spellCheck={false} autoFocus
              style={{ ...INPUT, textAlign: 'center', fontSize: '20px', letterSpacing: '0.1em', marginBottom: '16px' }} />
            {error && <p role="alert" style={{ fontSize: '13px', color: '#D33', margin: '0 0 12px', textAlign: 'center' }}>{error}</p>}
            <button type="button" onClick={usarRespaldo} disabled={enviando} style={boton(enviando)}>{enviando ? 'Verificando…' : 'Entrar con código de respaldo'}</button>
            <div style={{ textAlign: 'center', marginTop: '20px' }}>
              <button type="button" onClick={() => { setModo('app'); setError('') }} style={ENLACE}>Volver al código de la app</button>
            </div>
          </>
        )}
        <p style={{ fontSize: '12px', color: '#999', textAlign: 'center', margin: '20px 0 0', lineHeight: 1.6 }}>
          ¿Sin celular ni códigos? Pídele al dueño del panel que reinicie tu verificación (el dueño usa el procedimiento de emergencia). · <button type="button" onClick={onSalir} style={{ ...ENLACE, fontSize: '12px', color: '#999' }}>Salir</button>
        </p>
      </div>
    </div>
  )
}

// ── Registrar la app (QR) ────────────────────────────────────────────────────

export function Inscripcion({ onListo, textoFinal }: { onListo: () => void; textoFinal?: string }) {
  const [alta, setAlta] = useState<{ factorId: string; qr: string; secreto: string } | null>(null)
  const [codigo, setCodigo] = useState('')
  const [codigos, setCodigos] = useState<string[] | null>(null)
  const [verSecreto, setVerSecreto] = useState(false)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    let vigente = true
    pedir({ accion: 'inscribir_inicio' }).then(({ ok, d }) => {
      if (!vigente) return
      if (ok) setAlta(d as { factorId: string; qr: string; secreto: string })
      else setError(String(d.error ?? 'No se pudo iniciar el registro.'))
    })
    return () => { vigente = false }
  }, [])

  async function activar() {
    if (!alta) return
    if (codigo.length !== 6) { setError('Escribe los 6 números que muestra la app.'); return }
    setEnviando(true); setError('')
    const { ok, d } = await pedir({ accion: 'inscribir_verificar', factorId: alta.factorId, codigo })
    setEnviando(false)
    if (!ok) { setError(String(d.error ?? 'No se pudo activar.')); setCodigo(''); return }
    setCodigos(d.codigos as string[])
  }

  if (codigos) return (
    <div>
      <h2 style={{ fontSize: '18px', fontWeight: 600, margin: '0 0 12px', color: '#111' }}>Listo. Ahora guarda tus códigos de respaldo</h2>
      <CodigosRespaldo codigos={codigos} onContinuar={onListo} textoBoton={textoFinal} />
    </div>
  )

  return (
    <div>
      <ol style={{ ...TEXTO, paddingLeft: '20px', textAlign: 'left', listStyle: 'decimal' }}>
        <li>Instala <strong>Google Authenticator</strong> (o Microsoft Authenticator, 1Password…) en tu celular.</li>
        <li>En la app toca <strong>+</strong> y <strong>Escanear un código QR</strong>.</li>
        <li>Escribe aquí el código de 6 números que aparece para Vitalora.</li>
      </ol>
      <div style={{ display: 'flex', justifyContent: 'center', margin: '8px 0 12px' }}>
        {alta
          ? <img src={alta.qr} alt="Código QR para tu app de autenticación" width={184} height={184} style={{ display: 'block', background: 'white', padding: '8px', border: '1px solid #E8E4DA', borderRadius: '8px' }} />
          : <div style={{ width: '184px', height: '184px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#999', fontSize: '13px', border: '1px dashed #DDD', borderRadius: '8px' }}>{error ? '—' : 'Preparando…'}</div>}
      </div>
      {alta && (
        <div style={{ textAlign: 'center', marginBottom: '16px' }}>
          {verSecreto
            ? <code style={{ fontSize: '13px', wordBreak: 'break-all', color: '#333' }}>{alta.secreto}</code>
            : <button type="button" onClick={() => setVerSecreto(true)} style={ENLACE}>¿No puedes escanear? Escribe la clave a mano</button>}
        </div>
      )}
      <CampoCodigo valor={codigo} onCambio={setCodigo} onEnter={activar} />
      {error && <p role="alert" style={{ fontSize: '13px', color: '#D33', margin: '12px 0 0', textAlign: 'center' }}>{error}</p>}
      <div style={{ marginTop: '16px' }}>
        <button type="button" onClick={activar} disabled={enviando || !alta} style={boton(enviando || !alta)}>{enviando ? 'Activando…' : 'Activar'}</button>
      </div>
    </div>
  )
}

export function PantallaInscribir({ nombre, aviso, onListo, onSalir }: { nombre: string; aviso?: string; onListo: () => void; onSalir: () => void }) {
  return (
    <div style={FONDO}>
      <div style={CAJA}>
        <Logo subtitulo="VERIFICACIÓN EN DOS PASOS" />
        {aviso
          ? <p role="status" style={{ ...TEXTO, padding: '12px 14px', background: '#FFF8E6', border: '1px solid #EAD9B0', borderRadius: '6px', color: '#7A5F1E' }}>{aviso}</p>
          : <p style={TEXTO}>Hola, {nombre}. Para entrar al panel con tu rol hace falta la verificación en dos pasos: además de tu contraseña, te pediremos un código de una app en tu celular.</p>}
        <Inscripcion onListo={onListo} />
        <p style={{ fontSize: '12px', color: '#999', textAlign: 'center', margin: '20px 0 0' }}>
          <button type="button" onClick={onSalir} style={{ ...ENLACE, fontSize: '12px', color: '#999' }}>Salir</button>
        </p>
      </div>
    </div>
  )
}

// ── Mi cuenta ────────────────────────────────────────────────────────────────

interface Estado {
  activa: boolean
  obligatoria?: boolean
  tieneAutenticador?: boolean
  codigosRestantes?: number
  dispositivos?: { id: number; etiqueta: string | null; creado_at: string; ultimo_uso_at: string | null; expira_at: string; esEste: boolean }[]
}

const fecha = (iso: string) => new Date(iso).toLocaleDateString('es-MX', { timeZone: 'America/Mexico_City', day: 'numeric', month: 'short', year: 'numeric' })

export function SeccionDosPasos() {
  const [estado, setEstado] = useState<Estado | null>(null)
  const [accion, setAccion] = useState<'regenerar_codigos' | 'desactivar' | 'activar' | null>(null)
  const [codigo, setCodigo] = useState('')
  const [codigos, setCodigos] = useState<string[] | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  async function cargar() {
    const res = await fetch('/api/admin/dos-pasos', { cache: 'no-store' }).catch(() => null)
    if (res?.ok) setEstado(await res.json())
  }
  useEffect(() => {
    let vigente = true
    fetch('/api/admin/dos-pasos', { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => { if (vigente && d) setEstado(d) })
      .catch(() => {})
    return () => { vigente = false }
  }, [])

  async function confirmar() {
    if (!accion || accion === 'activar') return
    if (codigo.length !== 6) { setError('Escribe los 6 números que muestra la app.'); return }
    setEnviando(true); setError('')
    const { ok, d } = await pedir({ accion, codigo })
    setEnviando(false)
    if (!ok) { setError(String(d.error ?? 'No se pudo completar.')); setCodigo(''); return }
    if (accion === 'regenerar_codigos') setCodigos(d.codigos as string[])
    else setAviso('Quitamos la verificación en dos pasos de tu cuenta.')
    setAccion(null); setCodigo('')
    cargar()
  }

  async function quitar(id?: number) {
    if (!confirm(id ? '¿Quitar este dispositivo? La próxima vez te pediremos el código ahí.' : '¿Quitar todos los dispositivos de confianza?')) return
    const { ok, d } = await pedir(id ? { accion: 'quitar_dispositivo', id } : { accion: 'quitar_todos' })
    if (!ok) { setError(String(d.error ?? 'No se pudo quitar.')); return }
    cargar()
  }

  if (!estado?.activa) return null
  const fila: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', padding: '14px 0', borderTop: '1px solid #EEE' }
  const botonSec: React.CSSProperties = { padding: '9px 16px', background: 'none', border: '1px solid #DDD', borderRadius: '6px', color: '#111', fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }

  return (
    <div>
      <h2 style={{ fontSize: '20px', fontWeight: 600, margin: '0 0 4px' }}>Verificación en dos pasos</h2>
      <p style={{ fontSize: '13px', color: '#888', margin: '0 0 12px' }}>
        {estado.obligatoria ? 'Obligatoria para tu rol.' : 'Opcional para tu rol: te la recomendamos.'} Al entrar te pedimos un código de la app de tu celular.
      </p>
      {aviso && <div role="status" style={{ padding: '12px 16px', background: '#EFE', border: '1px solid #ADA', borderRadius: '6px', margin: '0 0 12px', fontSize: '14px', color: '#3A3' }}>{aviso}</div>}

      {codigos ? (
        <div style={{ padding: '8px 0 4px', maxWidth: '440px' }}>
          <CodigosRespaldo codigos={codigos} onContinuar={() => setCodigos(null)} textoBoton="Listo" />
        </div>
      ) : accion === 'activar' ? (
        <div style={{ padding: '8px 0 4px', maxWidth: '440px' }}>
          <Inscripcion textoFinal="Listo" onListo={() => { setAccion(null); setAviso('Activaste la verificación en dos pasos.'); cargar() }} />
          <button type="button" onClick={() => setAccion(null)} style={{ ...botonSec, marginTop: '12px' }}>Cancelar</button>
        </div>
      ) : (
        <>
          <div style={fila}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: 600, color: '#555', letterSpacing: '0.05em' }}>APP DE AUTENTICACIÓN</div>
              <div style={{ fontSize: '14px', color: estado.tieneAutenticador ? '#2E7D32' : '#A33', marginTop: '4px' }}>{estado.tieneAutenticador ? 'Activada' : 'No activada'}</div>
            </div>
            {!estado.tieneAutenticador && <button type="button" onClick={() => { setAccion('activar'); setAviso(''); setError('') }} style={botonSec}>Activar</button>}
            {estado.tieneAutenticador && !estado.obligatoria && accion !== 'desactivar' && <button type="button" onClick={() => { setAccion('desactivar'); setError(''); setAviso('') }} style={botonSec}>Desactivar</button>}
          </div>
          {estado.tieneAutenticador && (
            <div style={fila}>
              <div>
                <div style={{ fontSize: '12px', fontWeight: 600, color: '#555', letterSpacing: '0.05em' }}>CÓDIGOS DE RESPALDO</div>
                <div style={{ fontSize: '14px', color: (estado.codigosRestantes ?? 0) <= 3 ? '#A33' : '#111', marginTop: '4px' }}>Te quedan {estado.codigosRestantes} de 10</div>
              </div>
              {accion !== 'regenerar_codigos' && <button type="button" onClick={() => { setAccion('regenerar_codigos'); setError(''); setAviso('') }} style={botonSec}>Generar códigos nuevos</button>}
            </div>
          )}
          {(accion === 'regenerar_codigos' || accion === 'desactivar') && (
            <div style={{ display: 'grid', gap: '12px', padding: '4px 0 16px', maxWidth: '320px' }}>
              <p style={{ fontSize: '13px', color: '#555', margin: 0, lineHeight: 1.6 }}>
                {accion === 'regenerar_codigos' ? 'Los códigos anteriores dejarán de servir. Para confirmar, escribe el código de tu app:' : 'Para confirmar, escribe el código de tu app:'}
              </p>
              <CampoCodigo valor={codigo} onCambio={setCodigo} onEnter={confirmar} />
              {error && <p role="alert" style={{ fontSize: '13px', color: '#A33', margin: 0 }}>{error}</p>}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button type="button" onClick={confirmar} disabled={enviando} style={{ ...boton(enviando), width: 'auto', padding: '12px 20px' }}>{enviando ? 'Un momento…' : accion === 'regenerar_codigos' ? 'Generar' : 'Desactivar'}</button>
                <button type="button" onClick={() => { setAccion(null); setCodigo(''); setError('') }} style={botonSec}>Cancelar</button>
              </div>
            </div>
          )}
          {estado.tieneAutenticador && (
            <div style={{ ...fila, display: 'block' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                <div style={{ fontSize: '12px', fontWeight: 600, color: '#555', letterSpacing: '0.05em' }}>DISPOSITIVOS DE CONFIANZA (30 DÍAS SIN CÓDIGO)</div>
                {(estado.dispositivos?.length ?? 0) > 1 && <button type="button" onClick={() => quitar()} style={botonSec}>Quitar todos</button>}
              </div>
              {(estado.dispositivos?.length ?? 0) === 0
                ? <p style={{ fontSize: '14px', color: '#888', margin: '8px 0 0' }}>Ninguno. Al entrar puedes marcar “Confiar en este dispositivo por 30 días”.</p>
                : (
                  <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0', display: 'grid', gap: '8px' }}>
                    {estado.dispositivos!.map(d => (
                      <li key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', fontSize: '14px', color: '#111' }}>
                        <span>
                          {d.etiqueta || 'Dispositivo'}{d.esEste && <span style={{ fontSize: '11px', color: '#C9A961', marginLeft: '6px' }}>(este)</span>}
                          <span style={{ display: 'block', fontSize: '12px', color: '#888' }}>Desde el {fecha(d.creado_at)} · vence el {fecha(d.expira_at)}</span>
                        </span>
                        <button type="button" onClick={() => quitar(d.id)} style={{ ...botonSec, color: '#A33' }}>Quitar</button>
                      </li>
                    ))}
                  </ul>
                )}
            </div>
          )}
        </>
      )}
    </div>
  )
}
