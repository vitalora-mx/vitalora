'use client'

// Botones "Agregar" y "Comprar" de las tarjetas de producto (listas de cosméticos, búsqueda y Ritual).
//  - Agregar: suma 1 pieza sin abrir el carrito lateral y muestra un aviso breve (AvisoCarrito).
//    Si el carrito ya tiene todas las piezas disponibles, no suma y lo avisa.
//  - Comprar: agrega 1 pieza solo si el producto no estaba (no duplica) y lleva al checkout.
//  - Con variantes: cualquiera de los dos abre una ventanita para elegir la opción.
//  - Agotado: los dos quedan desactivados.
// El aviso se monta una sola vez en app/(store)/layout.tsx.

import { useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useRouter } from 'next/navigation'
import { create } from 'zustand'
import { useCartStore, type CartItem } from '@/store/cartStore'
import { miniatura } from '@/lib/imagenes'
import { useIsMobile } from '@/hooks/useIsMobile'

interface ImagenCompra { url: string; url_miniatura?: string | null; posicion: number }
export interface VarianteCompra {
  id: number; nombre: string; tipo: string | null; stock: number; precio: number | null; posicion: number
  variante_imagenes?: ImagenCompra[]
}
export interface ProductoCompra {
  id: number; slug: string; nombre: string; marca: string; precio: number; stock: number
  tipo?: string | null
  producto_imagenes?: ImagenCompra[]
  producto_variantes?: VarianteCompra[] | null
}
type Accion = 'agregar' | 'comprar'

export const TEXTO_AGREGADO = 'Agregado al carrito'
export const TEXTO_LIMITE = 'Ya tienes todas las piezas disponibles'

// ── Aviso breve ──────────────────────────────────────────────────────────────
interface AvisoStore { texto: string; tipo: 'ok' | 'limite'; visible: boolean; mostrar: (texto: string, tipo: 'ok' | 'limite') => void }
let temporizador: ReturnType<typeof setTimeout> | undefined
const useAviso = create<AvisoStore>(set => ({
  texto: '', tipo: 'ok', visible: false,
  mostrar: (texto, tipo) => {
    clearTimeout(temporizador)
    set({ texto, tipo, visible: true })
    temporizador = setTimeout(() => set({ visible: false }), 2200)
  },
}))

export function AvisoCarrito() {
  const { texto, tipo, visible } = useAviso()
  return (
    <div role="status" aria-live="polite" style={{
      position: 'fixed', left: '50%', bottom: 'calc(24px + env(safe-area-inset-bottom))', zIndex: 1200,
      transform: `translate(-50%, ${visible ? '0' : '12px'})`, opacity: visible ? 1 : 0,
      transition: 'opacity 0.2s ease, transform 0.2s ease', pointerEvents: 'none',
      maxWidth: 'calc(100vw - 32px)', padding: '12px 20px', borderRadius: '4px',
      background: tipo === 'ok' ? '#0E0E0E' : '#7A5A10', color: 'white', border: '1px solid rgba(255,255,255,0.22)',
      fontSize: '13px', letterSpacing: '0.02em', boxShadow: '0 8px 24px rgba(0,0,0,0.18)', textAlign: 'center',
    }}>
      {texto ? `${tipo === 'ok' ? '✓ ' : ''}${texto}` : ''}
    </div>
  )
}

// ── Reglas compartidas ───────────────────────────────────────────────────────
function ordenar<T extends { posicion: number }>(xs: T[] | null | undefined): T[] {
  return (xs || []).slice().sort((a, b) => a.posicion - b.posicion)
}
export function variantesDe(p: ProductoCompra): VarianteCompra[] { return ordenar(p.producto_variantes) }
export function stockDe(p: ProductoCompra): number {
  const vs = variantesDe(p)
  return vs.length > 0 ? vs.reduce((s, v) => s + Math.max(0, v.stock || 0), 0) : Math.max(0, p.stock || 0)
}
function imagenDe(p: ProductoCompra, v?: VarianteCompra | null): string {
  const deVariante = v ? ordenar(v.variante_imagenes)[0] : undefined
  return miniatura(deVariante || ordenar(p.producto_imagenes)[0])
}
function nombreVariante(v: VarianteCompra): string { return v.tipo ? `${v.tipo}: ${v.nombre}` : v.nombre }
export function itemDe(p: ProductoCompra, v?: VarianteCompra | null): Omit<CartItem, 'cantidad'> {
  return {
    id: p.id, slug: p.slug, nombre: p.nombre, marca: p.marca,
    precio: v && v.precio != null ? v.precio : p.precio,
    imagen: imagenDe(p, v),
    tipo: p.tipo === 'suplemento' ? 'suplemento' : 'cosmetico',
    ...(v ? { varianteId: v.id, varianteNombre: nombreVariante(v) } : {}),
  }
}

function useComprar() {
  const router = useRouter()
  const mostrar = useAviso(s => s.mostrar)
  return (accion: Accion, p: ProductoCompra, v?: VarianteCompra | null): boolean => {
    const stock = v ? v.stock : p.stock
    if (!(stock > 0)) return false
    const carrito = useCartStore.getState()
    const item = itemDe(p, v)
    const enCarrito = carrito.cantidadDe(p.id, v?.id ?? null)
    if (accion === 'agregar') {
      if (enCarrito >= stock) { mostrar(TEXTO_LIMITE, 'limite'); return false }
      carrito.agregarItem(item, { abrir: false })
      mostrar(TEXTO_AGREGADO, 'ok')
      return true
    }
    if (enCarrito === 0) carrito.asegurarItem(item, 1)
    router.push('/checkout')
    return true
  }
}

// ── Estilos ──────────────────────────────────────────────────────────────────
export type Tema = 'claro' | 'oscuro'
function estiloBoton(principal: boolean, tema: Tema, activo: boolean, compacto: boolean): React.CSSProperties {
  const tinta = tema === 'claro' ? '#0E0E0E' : '#E8E4DA'
  const fondo = tema === 'claro' ? 'white' : 'transparent'
  return {
    flex: 1, minWidth: 0, minHeight: '44px', padding: compacto ? '0 4px' : '0 10px', borderRadius: '2px',
    border: `1px solid ${activo ? tinta : (tema === 'claro' ? '#D6D6D6' : 'rgba(232,228,218,0.25)')}`,
    background: !activo ? (tema === 'claro' ? '#F2F2F2' : 'rgba(255,255,255,0.04)') : principal ? tinta : fondo,
    color: !activo ? (tema === 'claro' ? '#A8A8A8' : 'rgba(232,228,218,0.35)') : principal ? (tema === 'claro' ? 'white' : '#0E0E0E') : tinta,
    fontFamily: 'inherit', fontSize: compacto ? '11px' : '11px', fontWeight: 600,
    letterSpacing: compacto ? '0.06em' : '0.12em', textTransform: 'uppercase', whiteSpace: 'nowrap',
    cursor: activo ? 'pointer' : 'not-allowed', WebkitTapHighlightColor: 'transparent', touchAction: 'manipulation',
  }
}

// ── Botones de la tarjeta ────────────────────────────────────────────────────
// apilado 'auto': uno arriba del otro en tarjetas de celular angosto (< 380 px), donde lado a lado quedan apretados
export function BotonesTarjeta({ producto, tema = 'claro', compacto = false, apilado = 'auto' }: {
  producto: ProductoCompra; tema?: Tema; compacto?: boolean; apilado?: boolean | 'auto'
}) {
  const angosto = useIsMobile(379)
  const enColumna = apilado === 'auto' ? compacto && angosto : apilado
  const comprar = useComprar()
  const [ventana, setVentana] = useState<Accion | null>(null)
  const cerrar = useCallback(() => setVentana(null), [])
  const conVariantes = variantesDe(producto).length > 0
  const activo = stockDe(producto) > 0
  const nombre = producto.nombre.trim()

  function tocar(accion: Accion) {
    if (!activo) return
    if (conVariantes) setVentana(accion)
    else comprar(accion, producto)
  }

  return (
    <>
      <div style={{ display: 'flex', flexDirection: enColumna ? 'column' : 'row', gap: enColumna ? '8px' : '6px' }}>
        <button type="button" disabled={!activo} onClick={() => tocar('agregar')} aria-label={`Agregar ${nombre} al carrito`}
          style={estiloBoton(false, tema, activo, compacto)}>Agregar</button>
        <button type="button" disabled={!activo} onClick={() => tocar('comprar')} aria-label={`Comprar ${nombre}`}
          style={estiloBoton(true, tema, activo, compacto)}>Comprar</button>
      </div>
      {ventana && <SelectorVariante producto={producto} accion={ventana} alCerrar={cerrar} onConfirmar={comprar} />}
    </>
  )
}

// ── Ventanita para elegir variante ───────────────────────────────────────────
function SelectorVariante({ producto, accion, alCerrar, onConfirmar }: {
  producto: ProductoCompra; accion: Accion; alCerrar: () => void
  onConfirmar: (accion: Accion, p: ProductoCompra, v?: VarianteCompra | null) => boolean
}) {
  const variantes = variantesDe(producto)
  const [sel, setSel] = useState<number | null>(variantes.find(v => v.stock > 0)?.id ?? null)
  const movil = useIsMobile()
  const panelRef = useRef<HTMLDivElement>(null)
  const elegida = variantes.find(v => v.id === sel) || null
  const precio = elegida && elegida.precio != null ? elegida.precio : producto.precio
  const titulo = variantes[0]?.tipo || 'Opción'

  useEffect(() => {
    const previo = document.activeElement as HTMLElement | null
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    panelRef.current?.querySelector<HTMLElement>('button[data-opcion]:not([disabled])')?.focus()
    const tecla = (e: KeyboardEvent) => {
      if (e.key === 'Escape') { alCerrar(); return }
      if (e.key !== 'Tab' || !panelRef.current) return
      const enfocables = [...panelRef.current.querySelectorAll<HTMLElement>('button:not([disabled])')]
      if (enfocables.length === 0) return
      const primero = enfocables[0], ultimo = enfocables[enfocables.length - 1]
      if (e.shiftKey && document.activeElement === primero) { e.preventDefault(); ultimo.focus() }
      else if (!e.shiftKey && document.activeElement === ultimo) { e.preventDefault(); primero.focus() }
    }
    document.addEventListener('keydown', tecla)
    return () => { document.removeEventListener('keydown', tecla); document.body.style.overflow = overflow; previo?.focus?.() }
  }, [alCerrar])

  function confirmar() {
    if (!elegida || elegida.stock <= 0) return
    onConfirmar(accion, producto, elegida)
    alCerrar()
  }

  const img = imagenDe(producto, elegida)
  return createPortal(
    <div onClick={alCerrar} style={{ position: 'fixed', inset: 0, zIndex: 1100, background: 'rgba(14,14,14,0.45)', display: 'flex', alignItems: movil ? 'flex-end' : 'center', justifyContent: 'center' }}>
      <div ref={panelRef} role="dialog" aria-modal="true" aria-label={`Elige ${titulo.toLowerCase()} de ${producto.nombre.trim()}`} onClick={e => e.stopPropagation()}
        style={{ background: 'white', width: movil ? '100%' : '440px', maxHeight: movil ? '85vh' : '80vh', overflowY: 'auto', borderRadius: movil ? '12px 12px 0 0' : '6px', padding: movil ? '20px 16px calc(20px + env(safe-area-inset-bottom))' : '24px', boxShadow: '0 20px 60px rgba(0,0,0,0.25)', color: '#0E0E0E' }}>
        <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', marginBottom: '18px' }}>
          <div style={{ width: '72px', height: '72px', flexShrink: 0, background: '#F5F0E8', borderRadius: '4px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            {img ? <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <span style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '24px', color: 'rgba(0,0,0,0.2)' }}>V</span>}
          </div>
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontSize: '10px', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: '4px' }}>{producto.marca}</div>
            <div style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '17px', lineHeight: 1.3, marginBottom: '4px' }}>{producto.nombre}</div>
            <div style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '18px', fontWeight: 600 }}>${precio.toLocaleString()} MXN</div>
          </div>
          <button type="button" onClick={alCerrar} aria-label="Cerrar" style={{ width: '44px', height: '44px', marginTop: '-10px', marginRight: '-10px', border: 'none', background: 'none', fontSize: '20px', cursor: 'pointer', color: '#6B6B6B', flexShrink: 0 }}>✕</button>
        </div>
        <div style={{ fontSize: '12px', letterSpacing: '0.12em', textTransform: 'uppercase', color: '#6B6B6B', marginBottom: '10px' }}>
          {titulo}{elegida && <>: <strong style={{ color: '#0E0E0E' }}>{elegida.nombre}</strong></>}
        </div>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
          {variantes.map(v => {
            const agotada = v.stock <= 0
            const marcada = v.id === sel
            return (
              <button key={v.id} type="button" data-opcion disabled={agotada} aria-pressed={marcada} onClick={() => setSel(v.id)}
                style={{ minHeight: '44px', padding: '0 16px', borderRadius: '2px', fontFamily: 'inherit', fontSize: '13px', cursor: agotada ? 'not-allowed' : 'pointer',
                  border: marcada ? '2px solid #0E0E0E' : '1px solid #D9D2C4', background: agotada ? '#F5F5F5' : 'white',
                  color: agotada ? '#AAA' : '#0E0E0E', textDecoration: agotada ? 'line-through' : 'none' }}>
                {v.nombre}{agotada ? ' (agotado)' : ''}
              </button>
            )
          })}
        </div>
        <button type="button" onClick={confirmar} disabled={!elegida}
          style={{ width: '100%', minHeight: '52px', border: 'none', borderRadius: '2px', background: elegida ? '#0E0E0E' : '#DDD', color: 'white', fontFamily: 'inherit', fontSize: '13px', letterSpacing: '0.16em', textTransform: 'uppercase', fontWeight: 600, cursor: elegida ? 'pointer' : 'not-allowed' }}>
          {accion === 'agregar' ? 'Agregar al carrito' : 'Comprar'}
        </button>
      </div>
    </div>,
    document.body,
  )
}
