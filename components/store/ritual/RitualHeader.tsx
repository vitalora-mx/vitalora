'use client'

import Link from 'next/link'
import dynamic from 'next/dynamic'
import { useState, useEffect } from 'react'
import { useCartStore } from '@/store/cartStore'
import { useIsMobile } from '@/hooks/useIsMobile'
import { SUPLEMENTOS_ACTIVO } from '@/lib/tienda'
import BuscadorCabecera, { BotonLupa, PanelBuscador, useBuscadorMovil } from '@/components/store/BuscadorCabecera'

const CarritoDrawer = dynamic(() => import('@/components/store/CarritoDrawer'), { ssr: false })

const SAGE = '#A8B5A0'

// Celular: áreas táctiles de 44 px
const TACTIL = { width: '44px', height: '44px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' } as const
const ENLACE_MENU = { display: 'flex', alignItems: 'center', gap: '10px', minHeight: '48px', color: '#E8E4DA', textDecoration: 'none', fontSize: '14px', letterSpacing: '0.1em', textTransform: 'uppercase', borderBottom: '1px solid rgba(168,181,160,0.15)' } as const

export default function RitualHeader() {
  const [mounted, setMounted] = useState(false)
  const [menuAbierto, setMenuAbierto] = useState(false)
  const isMobile = useIsMobile()
  const { totalItems, abrirCarrito } = useCartStore()
  const buscador = useBuscadorMovil(() => setMenuAbierto(false))

  useEffect(() => { setMounted(true) }, [])

  function alternarMenu() {
    setMenuAbierto(!menuAbierto)
    buscador.cerrar()
  }

  return (
    <>
      {/* Barra superior */}
      {isMobile ? (
        <button type="button" onClick={() => document.getElementById('loraFab')?.click()} style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', width: '100%', minHeight: '44px', padding: '0 16px', background: '#0E0E0E', border: 'none', borderBottom: '1px solid rgba(168,181,160,0.15)', cursor: 'pointer', fontFamily: 'inherit', fontSize: '12px', letterSpacing: '0.1em', color: SAGE, whiteSpace: 'nowrap' }}>
          <span>✦ Chatea con <strong>Lora</strong></span>
        </button>
      ) : (
        <div style={{ background: '#0E0E0E', borderBottom: '1px solid rgba(168,181,160,0.15)', padding: '10px 40px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', letterSpacing: '0.08em', color: '#B4B2A9' }}>
          <span>✦ Aprende a usar tus productos con nuestros videos</span>
          <div style={{ display: 'flex', alignItems: 'center', gap: '24px' }}>
            <span style={{ cursor: 'pointer', color: SAGE, letterSpacing: '0.1em' }} onClick={() => document.getElementById('loraFab')?.click()}>
              ✦ Chatea con <strong>Lora</strong> y descubre tu rutina ideal
            </span>
          </div>
        </div>
      )}

      {/* Header principal */}
      <header style={{ background: '#0E0E0E', borderBottom: '1px solid rgba(168,181,160,0.15)', position: 'sticky', top: 0, zIndex: 100, boxShadow: '0 2px 20px rgba(0,0,0,0.3)' }}>
        <div style={{ maxWidth: '1400px', margin: '0 auto', padding: isMobile ? '8px' : '16px 40px', display: 'grid', gridTemplateColumns: '1fr auto 1fr', alignItems: 'center', gap: isMobile ? '0' : '40px' }}>

          {/* Izquierda: menú ☰ (celular) o nav (computadora) */}
          {isMobile ? (
            <button type="button" onClick={alternarMenu} aria-label="Menú" aria-expanded={menuAbierto} style={{ ...TACTIL, background: 'none', border: 'none', cursor: 'pointer', color: '#E8E4DA' }}>
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
                {menuAbierto ? <path d="M18 6 6 18M6 6l12 12"/> : <><path d="M3 12h18"/><path d="M3 6h18"/><path d="M3 18h18"/></>}
              </svg>
            </button>
          ) : (
            <nav style={{ display: 'flex', gap: '32px', alignItems: 'center' }}>
              <Link href="/cosmeticos" style={{ fontSize: '13px', letterSpacing: '0.1em', textTransform: 'uppercase', color: '#E8E4DA', textDecoration: 'none' }}>Cosméticos</Link>
              {SUPLEMENTOS_ACTIVO && <Link href="/suplementos" style={{ fontSize: '13px', letterSpacing: '0.1em', textTransform: 'uppercase', color: '#E8E4DA', textDecoration: 'none' }}>Suplementos</Link>}
              <Link href="/ritual" style={{ fontSize: '13px', letterSpacing: '0.1em', textTransform: 'uppercase', color: SAGE, textDecoration: 'none', fontWeight: 500 }}>Ritual</Link>
            </nav>
          )}

          {/* Logo */}
          <Link href="/" style={{ textDecoration: 'none' }}>
            <img src="/images/logo/logo-footer.webp" alt="Vitalora" style={{ height: isMobile ? '30px' : '38px', width: 'auto', display: 'block', margin: '0 auto' }} />
            <div style={{ fontSize: '9px', letterSpacing: '0.3em', textTransform: 'uppercase', color: SAGE, textAlign: 'center', marginTop: '2px' }}>Ritual</div>
          </Link>

          {/* Iconos derecha */}
          <div style={{ display: 'flex', gap: isMobile ? '0' : '16px', alignItems: 'center', justifyContent: 'flex-end' }}>
            {/* En celular la cuenta queda solo en el menú ☰ (como en Cosméticos y Suplementos): con la lupa no caben tres iconos junto al logo */}
            {isMobile
              ? <BotonLupa abierto={buscador.abierto} onClick={buscador.alternar} color="#E8E4DA" style={TACTIL} />
              : <BuscadorCabecera variante="barra" tema="ritual" />}
            {!isMobile && (
              <Link href="/cuenta" style={{ color: '#E8E4DA', padding: '4px', display: 'flex', alignItems: 'center' }} aria-label="Mi cuenta">
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              </Link>
            )}
            <button onClick={abrirCarrito} aria-label="Carrito" style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#E8E4DA', position: 'relative', ...(isMobile ? TACTIL : { padding: '4px' }) }}>
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4Z"/><path d="M3 6h18"/><path d="M16 10a4 4 0 0 1-8 0"/></svg>
              {mounted && totalItems() > 0 && (
                <span style={{ position: 'absolute', top: isMobile ? '2px' : '-4px', right: isMobile ? '0' : '-8px', background: SAGE, color: '#0E0E0E', fontSize: '10px', width: '18px', height: '18px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 700 }}>
                  {totalItems()}
                </span>
              )}
            </button>
          </div>

        </div>

        {/* Buscador abierto con la lupa (celular) */}
        {isMobile && (
          <PanelBuscador abierto={buscador.abierto} tema="ritual" borde="rgba(168,181,160,0.15)" inputRef={buscador.inputRef} onBuscar={buscador.cerrar} onCerrar={buscador.cerrar} />
        )}

        {/* Menú desplegable (celular) */}
        {isMobile && menuAbierto && (
          <nav style={{ borderTop: '1px solid rgba(168,181,160,0.15)', padding: '4px 20px 12px', display: 'flex', flexDirection: 'column' }}>
            <div style={{ padding: '10px 0 6px' }}>
              <BuscadorCabecera variante="movil" tema="ritual" onBuscar={() => setMenuAbierto(false)} />
            </div>
            <Link href="/cosmeticos" onClick={() => setMenuAbierto(false)} style={ENLACE_MENU}>Cosméticos</Link>
            {SUPLEMENTOS_ACTIVO && <Link href="/suplementos" onClick={() => setMenuAbierto(false)} style={ENLACE_MENU}>Suplementos</Link>}
            <Link href="/ritual" onClick={() => setMenuAbierto(false)} style={{ ...ENLACE_MENU, color: SAGE, fontWeight: 500 }}>Ritual</Link>
            <Link href="/cuenta" onClick={() => setMenuAbierto(false)} style={{ ...ENLACE_MENU, borderBottom: 'none' }}>
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>
              Mi cuenta
            </Link>
          </nav>
        )}
      </header>

      <CarritoDrawer />
    </>
  )
}
