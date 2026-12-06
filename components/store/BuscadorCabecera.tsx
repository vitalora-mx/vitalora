'use client'

// Buscador de los encabezados de la tienda (Header, Cosméticos, Suplementos y Ritual).
// - Computadora: caja en la barra ("barra").
// - Celular: campo a todo lo ancho ("movil"), dentro del menú ☰ y en el panel que abre la lupa.
// Es un formulario normal (GET /buscar?q=…): si se busca antes de que la página termine
// de cargar, el navegador hace la búsqueda solo; ya cargada, navega sin recargar.

import { useRef, useState, type RefObject } from 'react'
import { flushSync } from 'react-dom'
import { useRouter } from 'next/navigation'

export type TemaBuscador = 'claro' | 'blanco' | 'oscuro' | 'ritual'

const TEMAS: Record<TemaBuscador, { texto: string; borde: string; fondo: string; icono: string; ayuda: string }> = {
  claro:  { texto: 'var(--text)', borde: 'var(--line)', fondo: 'rgba(255,255,255,0.6)', icono: 'var(--text-muted)', ayuda: 'var(--text-muted)' },
  blanco: { texto: '#2C2C2C', borde: '#E8E0D5', fondo: '#F9F5F0', icono: '#6B6B6B', ayuda: '#8A8A8A' },
  oscuro: { texto: '#F5F2EC', borde: '#2A2A2A', fondo: '#1A1A1A', icono: '#A8C5A0', ayuda: '#8F8C86' },
  ritual: { texto: '#E8E4DA', borde: 'rgba(168,181,160,0.25)', fondo: '#1A1A1A', icono: '#A8B5A0', ayuda: '#8F8C86' },
}

const LARGO_MINIMO = 2

const Lupa = ({ tam, color }: { tam: number; color: string }) => (
  <svg width={tam} height={tam} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="2" aria-hidden="true" style={{ flexShrink: 0 }}>
    <circle cx="11" cy="11" r="7" /><path d="m21 21-4.35-4.35" />
  </svg>
)

export default function BuscadorCabecera({ variante, tema, onBuscar, inputRef }: {
  variante: 'barra' | 'movil'
  tema: TemaBuscador
  onBuscar?: () => void                          // p. ej. cerrar el menú o el panel
  inputRef?: RefObject<HTMLInputElement | null>  // para enfocarlo al tocar la lupa
}) {
  const router = useRouter()
  const propio = useRef<HTMLInputElement>(null)
  const ref = inputRef ?? propio
  const [tieneTexto, setTieneTexto] = useState(false)
  const t = TEMAS[tema]
  const movil = variante === 'movil'

  function buscar(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const q = (ref.current?.value || '').trim()
    if (q.length < LARGO_MINIMO) { ref.current?.focus(); return }
    ref.current?.blur()  // baja el teclado del celular
    router.push('/buscar?q=' + encodeURIComponent(q))
    onBuscar?.()
  }

  function borrar() {
    if (ref.current) ref.current.value = ''
    setTieneTexto(false)
    ref.current?.focus()
  }

  return (
    <form role="search" action="/buscar" method="get" onSubmit={buscar}
      style={{
        display: 'flex', alignItems: 'center', gap: '8px',
        border: `1px solid ${t.borde}`, borderRadius: '100px', background: t.fondo,
        padding: movil ? '4px 6px 4px 16px' : '8px 16px',
        width: movil ? '100%' : undefined, boxSizing: 'border-box',
      }}>
      <Lupa tam={movil ? 16 : 14} color={t.icono} />
      <input
        ref={ref}
        type="search"
        name="q"
        className="buscador-cabecera"
        placeholder={movil ? 'Buscar productos...' : 'Buscar...'}
        aria-label="Buscar productos"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="none"
        spellCheck={false}
        maxLength={60}
        onInput={e => setTieneTexto(e.currentTarget.value.length > 0)}
        onKeyDown={e => { if (e.key === 'Escape' && ref.current?.value) { e.stopPropagation(); borrar() } }}
        style={{
          border: 'none', background: 'none', outline: 'none', fontFamily: 'inherit', color: t.texto,
          fontSize: movil ? '16px' : '13px', width: movil ? '100%' : '130px', minWidth: 0, flex: movil ? 1 : undefined,
          padding: movil ? '8px 0' : 0,
          ['--buscador-ayuda' as string]: t.ayuda,
        }}
      />
      {movil && tieneTexto && (
        <button type="button" onClick={borrar} aria-label="Borrar búsqueda"
          style={{ width: '36px', height: '36px', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'none', border: 'none', cursor: 'pointer', color: t.icono, padding: 0 }}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        </button>
      )}
    </form>
  )
}

// Lupa del encabezado en celular: abre y cierra el panel de búsqueda bajo el encabezado.
export function useBuscadorMovil(cerrarMenu: () => void) {
  const [abierto, setAbierto] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)

  function alternar() {
    if (abierto) { setAbierto(false); return }
    // Se muestra y se enfoca en el mismo toque: así iPhone sí abre el teclado
    flushSync(() => { setAbierto(true); cerrarMenu() })
    inputRef.current?.focus()
  }

  return { abierto, alternar, cerrar: () => setAbierto(false), inputRef }
}

export function BotonLupa({ abierto, onClick, color, style }: {
  abierto: boolean
  onClick: () => void
  color: string
  style?: React.CSSProperties
}) {
  return (
    <button type="button" onClick={onClick} aria-label={abierto ? 'Cerrar búsqueda' : 'Buscar'} aria-expanded={abierto}
      style={{ background: 'none', border: 'none', cursor: 'pointer', color, padding: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', ...style }}>
      {abierto
        ? <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><path d="M18 6 6 18M6 6l12 12" /></svg>
        : <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true"><circle cx="11" cy="11" r="7" /><path d="m21 21-4.35-4.35" /></svg>}
    </button>
  )
}

// Panel bajo el encabezado (celular) con el buscador abierto por la lupa
export function PanelBuscador({ abierto, tema, borde, inputRef, onBuscar, onCerrar }: {
  abierto: boolean
  tema: TemaBuscador
  borde: string
  inputRef: RefObject<HTMLInputElement | null>
  onBuscar: () => void
  onCerrar: () => void
}) {
  if (!abierto) return null
  return (
    <div onKeyDown={e => { if (e.key === 'Escape') onCerrar() }} style={{ borderTop: `1px solid ${borde}`, padding: '10px 16px 12px' }}>
      <BuscadorCabecera variante="movil" tema={tema} inputRef={inputRef} onBuscar={onBuscar} />
    </div>
  )
}
