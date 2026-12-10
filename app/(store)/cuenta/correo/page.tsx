'use client'

// Enlaces de los correos de cambio de correo:
//   ?token=…    (al correo nuevo)     → confirmar el cambio
//   ?cancelar=… (al correo anterior)  → cancelar el cambio
// No se usa el enlace al abrir la página: hace falta tocar el botón (los revisores
// de enlaces de los correos abren las direcciones solos).
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useAuthStore } from '@/store/authStore'

type Modo = 'confirmar' | 'cancelar' | 'invalido'

export default function CorreoPage() {
  const [modo, setModo] = useState<Modo | null>(null)
  const [valor, setValor] = useState('')
  const [estado, setEstado] = useState<'listo' | 'enviando' | 'hecho' | 'error'>('listo')
  const [mensaje, setMensaje] = useState('')

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const token = params.get('token')
    const cancelar = params.get('cancelar')
    // La URL solo se puede leer ya montada la página (se genera estática), y se borra enseguida:
    // por eso se copia al estado aquí y no con un valor inicial
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (token) { setModo('confirmar'); setValor(token) }
    else if (cancelar) { setModo('cancelar'); setValor(cancelar) }
    else setModo('invalido')
    // El enlace no debe quedar en el historial ni mandarse como referencia a otros sitios
    window.history.replaceState(null, '', window.location.pathname)
  }, [])

  async function enviar() {
    setEstado('enviando'); setMensaje('')
    try {
      const res = await fetch('/api/cuenta/correo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(modo === 'confirmar' ? { token: valor } : { cancelar: valor }),
      })
      const d = await res.json().catch(() => ({}))
      if (!res.ok) { setEstado('error'); setMensaje(d.error || 'No se pudo completar. Inténtalo de nuevo.'); return }
      if (modo === 'confirmar') {
        setMensaje(`Listo: desde ahora inicias sesión con ${d.email}. Tus pedidos, facturas y Rewards siguen en tu cuenta.`)
        // Si esta misma cuenta tiene la sesión abierta en este navegador, actualizar el correo que se muestra
        const r = await fetch('/api/cuenta/auth', { cache: 'no-store' }).catch(() => null)
        const yo = r?.ok ? await r.json().catch(() => null) : null
        if (yo?.user?.id && yo.user.id === useAuthStore.getState().user?.id) useAuthStore.getState().setAuth(yo.user)
      } else {
        setMensaje('Cancelamos el cambio: tu correo sigue igual. Si no lo pediste tú, cambia tu contraseña cuanto antes.')
      }
      setEstado('hecho')
    } catch {
      setEstado('error'); setMensaje('Sin conexión. Inténtalo de nuevo.')
    }
  }

  if (!modo) return null

  const titulo = modo === 'confirmar' ? 'Confirma tu nuevo correo' : modo === 'cancelar' ? 'Cancelar el cambio de correo' : 'Enlace no válido'
  const texto = modo === 'confirmar'
    ? 'Toca el botón para terminar el cambio. Después inicias sesión con este correo.'
    : modo === 'cancelar'
      ? 'Si no pediste cambiar el correo de tu cuenta, cancélalo aquí. Tu correo seguirá igual.'
      : 'Este enlace está incompleto. Ábrelo de nuevo desde el correo que te mandamos.'

  return (
    <main style={{ minHeight: '100svh', background: 'var(--bg-cream)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '40px 16px' }}>
      <div style={{ maxWidth: '440px', width: '100%', background: 'white', borderRadius: '12px', padding: '40px 28px', border: '1px solid #E5E5E5', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', textAlign: 'center' }}>
        <Link href="/" style={{ display: 'inline-block' }}><img src="/images/logo/logo-header.webp" alt="Vitalora" style={{ height: '36px', width: 'auto', display: 'block' }} /></Link>
        <h1 style={{ fontSize: '22px', fontWeight: 600, color: '#111', margin: '24px 0 12px' }}>{estado === 'hecho' ? (modo === 'confirmar' ? 'Correo cambiado' : 'Cambio cancelado') : titulo}</h1>
        <p role={estado === 'error' ? 'alert' : undefined} style={{ fontSize: '14px', lineHeight: 1.7, margin: '0 0 24px', color: estado === 'error' ? '#A33' : '#555' }}>
          {mensaje || texto}
        </p>
        {modo !== 'invalido' && estado !== 'hecho' && (
          <button type="button" onClick={enviar} disabled={estado === 'enviando'}
            style={{ width: '100%', padding: '14px', background: estado === 'enviando' ? '#999' : '#111', color: 'white', border: 'none', borderRadius: '6px', fontSize: '14px', fontWeight: 600, cursor: estado === 'enviando' ? 'default' : 'pointer', fontFamily: 'inherit' }}>
            {estado === 'enviando' ? 'Un momento…' : modo === 'confirmar' ? 'Confirmar mi nuevo correo' : 'Cancelar el cambio'}
          </button>
        )}
        {(estado === 'hecho' || modo === 'invalido') && (
          <Link href="/cuenta" style={{ display: 'inline-block', padding: '12px 24px', background: '#111', color: 'white', textDecoration: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: 600 }}>Ir a Mi cuenta</Link>
        )}
      </div>
    </main>
  )
}
