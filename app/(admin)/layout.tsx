'use client'

import { useState, useEffect, useRef } from 'react'
import { usePathname } from 'next/navigation'
import Link from 'next/link'
import { puedeVer, ROL_LABEL, type RolAdmin } from '@/lib/admin-permisos'
import { PantallaCodigo, PantallaInscribir } from '@/components/admin/DosPasos'

const ICON = (path: string) => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: path }} />
)

interface NavItem {
  label: string
  href: string
  icon: React.ReactNode
  badgeKey?: 'pedidos' | 'resenas' | 'facturas'
}

const SECCIONES: { label: string; items: NavItem[] }[] = [
  {
    label: 'Operación',
    items: [
      { label: 'Dashboard', href: '/admin', icon: ICON('<rect x="3" y="3" width="7" height="7"/><rect x="14" y="3" width="7" height="7"/><rect x="14" y="14" width="7" height="7"/><rect x="3" y="14" width="7" height="7"/>') },
      { label: 'Pedidos', href: '/admin/pedidos', badgeKey: 'pedidos', icon: ICON('<path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/>') },
      { label: 'Transferencias', href: '/admin/transferencias', icon: ICON('<polyline points="17 1 21 5 17 9"/><path d="M3 11V9a4 4 0 0 1 4-4h14"/><polyline points="7 23 3 19 7 15"/><path d="M21 13v2a4 4 0 0 1-4 4H3"/>') },
      { label: 'Facturas', href: '/admin/facturas', badgeKey: 'facturas', icon: ICON('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="16" y1="13" x2="8" y2="13"/><line x1="16" y1="17" x2="8" y2="17"/>') },
    ],
  },
  {
    label: 'Catálogo',
    items: [
      { label: 'Inventario', href: '/admin/inventario', icon: ICON('<path d="M21 8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16Z"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="M12 22V12"/>') },
      { label: 'Productos', href: '/admin/productos', icon: ICON('<path d="M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z"/>') },
      { label: 'Ritual', href: '/admin/ritual', icon: ICON('<path d="M12 2v20M2 12h20"/>') },
      { label: 'Guías', href: '/admin/guias', icon: ICON('<path d="M2 3h6a4 4 0 0 1 4 4v14a3 3 0 0 0-3-3H2z"/><path d="M22 3h-6a4 4 0 0 0-4 4v14a3 3 0 0 1 3-3h7z"/>') },
    ],
  },
  {
    label: 'Marketing',
    items: [
      { label: 'Reseñas', href: '/admin/resenas', badgeKey: 'resenas', icon: ICON('<polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/>') },
      { label: 'Cupones', href: '/admin/codigos', icon: ICON('<path d="M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82z"/><line x1="7" y1="7" x2="7.01" y2="7"/>') },
      { label: 'Influencers', href: '/admin/influencers', icon: ICON('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>') },
      { label: 'Pagos', href: '/admin/influencer-pagos', icon: ICON('<rect x="1" y="4" width="22" height="16" rx="2" ry="2"/><line x1="1" y1="10" x2="23" y2="10"/>') },
      { label: 'Cambios fiscales', href: '/admin/cambios-fiscales', icon: ICON('<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/><line x1="9" y1="15" x2="15" y2="15"/>') },
    ],
  },
  {
    label: 'Personas',
    items: [
      { label: 'Clientes', href: '/admin/clientes', icon: ICON('<path d="M17 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M23 21v-2a4 4 0 0 0-3-3.87"/><path d="M16 3.13a4 4 0 0 1 0 7.75"/>') },
      { label: 'Rewards', href: '/admin/rewards', icon: ICON('<polyline points="20 12 20 22 4 22 4 12"/><rect x="2" y="7" width="20" height="5"/><line x1="12" y1="22" x2="12" y2="7"/><path d="M12 7H7.5a2.5 2.5 0 0 1 0-5C11 2 12 7 12 7z"/><path d="M12 7h4.5a2.5 2.5 0 0 0 0-5C13 2 12 7 12 7z"/>') },
    ],
  },
  {
    label: 'Contabilidad',
    items: [
      { label: 'Reportes', href: '/admin/reportes', icon: ICON('<line x1="18" y1="20" x2="18" y2="10"/><line x1="12" y1="20" x2="12" y2="4"/><line x1="6" y1="20" x2="6" y2="14"/>') },
    ],
  },
  {
    label: 'Asistente',
    items: [
      { label: 'Lora', href: '/admin/lora', icon: ICON('<path d="M12 8V4H8"/><rect x="4" y="8" width="16" height="12" rx="2"/><path d="M2 14h2"/><path d="M20 14h2"/><path d="M15 13v2"/><path d="M9 13v2"/>') },
    ],
  },
  {
    label: 'Administración',
    items: [
      { label: 'Usuarios', href: '/admin/usuarios', icon: ICON('<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><line x1="19" y1="8" x2="19" y2="14"/><line x1="22" y1="11" x2="16" y2="11"/>') },
    ],
  },
]

interface AdminUser {
  id: string
  email: string
  nombre: string
  rol: RolAdmin
}

function Sidebar({ usuario, onNavigate, onLogout }: { usuario: AdminUser; onNavigate?: () => void; onLogout: () => void }) {
  const pathname = usePathname()
  const [badges, setBadges] = useState<{ pedidos: number; resenas: number; facturas: number }>({ pedidos: 0, resenas: 0, facturas: 0 })

  useEffect(() => {
    const cargarBadges = () => {
      fetch('/api/admin/dashboard')
        .then(r => r.json())
        .then(d => {
          if (d.alertas) setBadges({ pedidos: d.alertas.esperandoGuia || 0, resenas: d.alertas.resenasPendientes || 0, facturas: d.alertas.facturasPendientes || 0 })
        })
        .catch(() => {})
    }
    cargarBadges()
    // Las páginas avisan cuando cambian algo que afecta los contadores (sin cambiar de URL)
    window.addEventListener('vitalora:actualizar-badges', cargarBadges)
    return () => window.removeEventListener('vitalora:actualizar-badges', cargarBadges)
  }, [pathname])

  function esActivo(href: string) {
    if (href === '/admin') return pathname === '/admin'
    return pathname.startsWith(href)
  }

  // Filtrar secciones segun el rol del usuario
  const seccionesVisibles = SECCIONES
    .map(sec => ({
      ...sec,
      items: sec.items.filter(item => puedeVer(usuario.rol, item.href)),
    }))
    .filter(sec => sec.items.length > 0)

  return (
    <aside style={{ background: '#0E0E0E', color: 'rgba(245,240,232,0.7)', padding: '24px 0', width: '240px', minHeight: '100vh', display: 'flex', flexDirection: 'column', position: 'sticky', top: 0, height: '100vh', overflowY: 'auto', flexShrink: 0 }}>
      <div style={{ fontFamily: "'Italiana', serif", fontSize: '24px', letterSpacing: '0.2em', color: '#F5F0E8', textAlign: 'center', padding: '0 24px 24px', borderBottom: '1px solid rgba(245,240,232,0.1)', marginBottom: '16px' }}>VITALORA</div>

      <div style={{ flex: 1 }}>
        {seccionesVisibles.map(sec => (
          <div key={sec.label} style={{ padding: '12px 0' }}>
            <div style={{ fontSize: '10px', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'rgba(245,240,232,0.4)', padding: '0 24px', marginBottom: '8px' }}>{sec.label}</div>
            {sec.items.map(item => {
              const activo = esActivo(item.href)
              const badge = item.badgeKey ? badges[item.badgeKey] : 0
              return (
                <Link key={item.href} href={item.href} onClick={onNavigate}
                  style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 24px', color: activo ? '#C9A961' : 'rgba(245,240,232,0.7)', background: activo ? 'rgba(201,169,97,0.08)' : 'transparent', borderLeft: activo ? '2px solid #C9A961' : '2px solid transparent', textDecoration: 'none', fontSize: '13px', fontWeight: activo ? 500 : 400, transition: 'all 0.2s' }}>
                  {item.icon}
                  <span>{item.label}</span>
                  {badge > 0 && <span style={{ marginLeft: 'auto', background: '#C9A961', color: '#0E0E0E', fontSize: '10px', padding: '1px 7px', borderRadius: '100px', fontWeight: 600 }}>{badge}</span>}
                </Link>
              )
            })}
          </div>
        ))}
      </div>

      <div style={{ marginTop: 'auto' }}>
        <Link href="/" style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 24px', color: 'rgba(245,240,232,0.5)', textDecoration: 'none', fontSize: '12px' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M18 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h6"/><polyline points="15 3 21 3 21 9"/><line x1="10" y1="14" x2="21" y2="3"/></svg>
          Ver tienda
        </Link>
        <Link href="/admin/mi-cuenta" onClick={onNavigate} title="Mi cuenta" style={{ padding: '16px 24px', borderTop: '1px solid rgba(245,240,232,0.1)', display: 'flex', alignItems: 'center', gap: '12px', textDecoration: 'none', background: esActivo('/admin/mi-cuenta') ? 'rgba(201,169,97,0.08)' : 'transparent' }}>
          <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'linear-gradient(135deg, #C9A961, #D9BE7B)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Italiana', serif", color: '#0E0E0E', fontSize: '14px', flexShrink: 0 }}>{usuario.nombre.charAt(0).toUpperCase()}</div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '13px', color: '#F5F0E8', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{usuario.nombre}</div>
            <div style={{ fontSize: '11px', color: 'rgba(245,240,232,0.4)' }}>{ROL_LABEL[usuario.rol]} · Mi cuenta</div>
          </div>
        </Link>
        <button onClick={onLogout} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 24px', width: '100%', background: 'none', border: 'none', color: 'rgba(245,240,232,0.5)', cursor: 'pointer', fontSize: '12px', fontFamily: 'inherit', textAlign: 'left' }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          Cerrar sesión
        </button>
      </div>
    </aside>
  )
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const [usuario, setUsuario] = useState<AdminUser | null>(null)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(true)
  const [entrando, setEntrando] = useState(false)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const haySesionRef = useRef(false)
  // Verificación en dos pasos: qué pantalla falta tras la contraseña (y de quién es la sesión)
  const [dosPasos, setDosPasos] = useState<{ paso: 'codigo' | 'inscribir'; usuario: AdminUser; aviso?: string } | null>(null)
  const dosPasosRef = useRef(false)
  useEffect(() => { dosPasosRef.current = !!dosPasos }, [dosPasos])

  // La sesión vive en cookies httpOnly; el servidor dice quién es el usuario.
  // Se revisa al cargar, al cambiar de sección y cada 5 minutos.
  useEffect(() => {
    // Limpiar la sesión antigua (uuid en localStorage) si quedó guardada
    try { localStorage.removeItem('vitalora-admin-user') } catch {}

    let cancelado = false
    async function revisarSesion() {
      try {
        const res = await fetch('/api/admin/auth', { cache: 'no-store' })
        const d = await res.json().catch(() => ({}))
        if (cancelado) return
        // Con una pantalla de dos pasos abierta (por ejemplo, mostrando los códigos de respaldo) no se cambia nada
        if (dosPasosRef.current) return
        if (res.ok && d.dosPasos) {
          setDosPasos({ paso: d.dosPasos, usuario: d.usuario })
          setUsuario(null)
        } else if (res.ok && d.valido) {
          haySesionRef.current = true
          setUsuario(d.usuario)
        } else {
          // Si había sesión y ya no, avisar en la pantalla de login
          if (haySesionRef.current) setError(d.error || 'Tu sesión expiró. Inicia sesión de nuevo.')
          haySesionRef.current = false
          setUsuario(null)
        }
      } catch {
        // Error de red: no cerrar la sesión por eso
      } finally {
        if (!cancelado) setChecking(false)
      }
    }

    revisarSesion()
    const intervalo = setInterval(revisarSesion, 5 * 60 * 1000)
    // Mi cuenta avisa cuando cambia el nombre, para actualizarlo en el menú
    window.addEventListener('vitalora:admin-actualizado', revisarSesion)
    return () => { cancelado = true; clearInterval(intervalo); window.removeEventListener('vitalora:admin-actualizado', revisarSesion) }
  }, [pathname])

  async function handleLogin() {
    setEntrando(true)
    setError('')
    try {
      const res = await fetch('/api/admin/auth', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await res.json()
      if (data.error) {
        setError(data.error)
      } else if (data.paso === 'codigo' || data.paso === 'inscribir') {
        // Falta la verificación en dos pasos
        setDosPasos({ paso: data.paso, usuario: data.usuario })
        setPassword('')
      } else {
        // La sesión quedó en cookies httpOnly; aquí solo guardamos los datos para pintar el panel
        haySesionRef.current = true
        setUsuario(data.usuario)
        setPassword('')
      }
    } catch {
      setError('Error al iniciar sesión. Intenta de nuevo.')
    }
    setEntrando(false)
  }

  async function handleLogout() {
    try {
      await fetch('/api/admin/auth', { method: 'DELETE' })
    } catch {
      // Aunque falle la red, se sale del panel en este navegador
    }
    haySesionRef.current = false
    setUsuario(null)
    setDosPasos(null)
    setError('')
    setMenuAbierto(false)
  }

  // Dos pasos completos: entrar al panel
  function dosPasosListo() {
    if (!dosPasos) return
    haySesionRef.current = true
    setUsuario(dosPasos.usuario)
    setDosPasos(null)
  }

  function handleKeyDown(e: React.KeyboardEvent) {
    if (e.key === 'Enter') handleLogin()
  }

  if (checking) return null

  if (dosPasos?.paso === 'codigo') {
    return <PantallaCodigo nombre={dosPasos.usuario.nombre} onListo={dosPasosListo} onSalir={handleLogout}
      onInscribir={aviso => setDosPasos({ ...dosPasos, paso: 'inscribir', aviso })} />
  }
  if (dosPasos?.paso === 'inscribir') {
    return <PantallaInscribir nombre={dosPasos.usuario.nombre} aviso={dosPasos.aviso} onListo={dosPasosListo} onSalir={handleLogout} />
  }

  // Pantalla de login
  if (!usuario) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#F5F0E8', fontFamily: 'system-ui, sans-serif' }}>
        <div style={{ background: 'white', padding: '48px', borderRadius: '12px', border: '1px solid #E5E5E5', boxShadow: '0 4px 20px rgba(0,0,0,0.08)', maxWidth: '400px', width: '100%', textAlign: 'center' }}>
          <img src="/images/logo/logo-header.webp" alt="Vitalora" style={{ height: '40px', width: 'auto', display: 'block', marginBottom: '8px', marginLeft: 'auto', marginRight: 'auto' }} />
          <div style={{ fontSize: '10px', letterSpacing: '0.3em', color: '#C9A961', marginBottom: '32px' }}>PANEL DE ADMINISTRACIÓN</div>
          <input type="email" value={email} onChange={e => setEmail(e.target.value)} onKeyDown={handleKeyDown} placeholder="Correo electrónico"
            style={{ width: '100%', padding: '14px 16px', border: '1px solid #DDD', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit', outline: 'none', marginBottom: '12px', boxSizing: 'border-box', textAlign: 'center' }} autoFocus />
          <input type="password" value={password} onChange={e => setPassword(e.target.value)} onKeyDown={handleKeyDown} placeholder="Contraseña"
            style={{ width: '100%', padding: '14px 16px', border: '1px solid #DDD', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit', outline: 'none', marginBottom: '16px', boxSizing: 'border-box', textAlign: 'center' }} />
          {error && <p style={{ fontSize: '13px', color: '#D33', marginBottom: '12px' }}>{error}</p>}
          <button onClick={handleLogin} disabled={entrando} style={{ width: '100%', padding: '14px', background: entrando ? '#999' : '#111', color: 'white', border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: 600, cursor: entrando ? 'default' : 'pointer', fontFamily: 'inherit' }}>{entrando ? 'Entrando…' : 'Entrar'}</button>
        </div>
      </div>
    )
  }

  // Proteccion: si el usuario no puede ver la ruta actual, bloquear
  const tieneAcceso = puedeVer(usuario.rol, pathname)

  return (
    <div style={{ display: 'flex', minHeight: '100vh', background: '#FAFAF7' }}>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:wght@400;500;600&family=Italiana&display=swap');
        @media (max-width: 900px) {
          .admin-sidebar-desktop { display: none !important; }
          .admin-mobile-bar { display: flex !important; }
          .admin-content-wrap { padding-top: 56px; }
        }
        @media (min-width: 901px) {
          .admin-mobile-bar { display: none !important; }
        }
      `}</style>

      <div className="admin-sidebar-desktop"><Sidebar usuario={usuario} onLogout={handleLogout} /></div>

      <div className="admin-mobile-bar" style={{ display: 'none', position: 'fixed', top: 0, left: 0, right: 0, height: '56px', background: '#0E0E0E', zIndex: 100, alignItems: 'center', justifyContent: 'space-between', padding: '0 16px' }}>
        <span style={{ fontFamily: "'Italiana', serif", fontSize: '20px', letterSpacing: '0.2em', color: '#F5F0E8' }}>VITALORA</span>
        <button onClick={() => setMenuAbierto(!menuAbierto)} style={{ background: 'none', border: 'none', color: '#F5F0E8', cursor: 'pointer', padding: '8px' }}>
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><line x1="3" y1="12" x2="21" y2="12"/><line x1="3" y1="6" x2="21" y2="6"/><line x1="3" y1="18" x2="21" y2="18"/></svg>
        </button>
      </div>

      {menuAbierto && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 99, background: 'rgba(0,0,0,0.5)' }} onClick={() => setMenuAbierto(false)}>
          <div onClick={e => e.stopPropagation()} style={{ marginTop: '56px' }}><Sidebar usuario={usuario} onNavigate={() => setMenuAbierto(false)} onLogout={handleLogout} /></div>
        </div>
      )}

      <div style={{ flex: 1, minWidth: 0 }} className="admin-content-wrap">
        {tieneAcceso ? children : (
          <div style={{ padding: '60px 32px', textAlign: 'center', fontFamily: 'system-ui, sans-serif' }}>
            <div style={{ fontSize: '48px', marginBottom: '16px' }}>🔒</div>
            <h2 style={{ fontSize: '22px', color: '#0E0E0E', marginBottom: '8px' }}>Acceso restringido</h2>
            <p style={{ fontSize: '14px', color: '#6B6B6B' }}>Tu rol ({ROL_LABEL[usuario.rol]}) no tiene permiso para ver esta sección.</p>
            <Link href="/admin" style={{ display: 'inline-block', marginTop: '20px', padding: '12px 24px', background: '#0E0E0E', color: '#C9A961', textDecoration: 'none', borderRadius: '6px', fontSize: '13px' }}>Volver al inicio</Link>
          </div>
        )}
      </div>
    </div>
  )
}
