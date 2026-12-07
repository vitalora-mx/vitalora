'use client'

// Portada en carrusel: primero la portada editorial (llega como `children`, generada en el servidor)
// y después los banners del carrusel anterior. Para agregar un banner: súmalo a BANNERS
// (imágenes en public/images/hero/, una de computadora y otra de celular).
//
// - Cambia sola cada 10 s (o lo que diga `duracion`: el banner de originales dura 16 s); se detiene con el mouse encima, al usar el teclado dentro, con el botón
//   de pausa y con "reducir movimiento" (ahí tampoco hay desvanecido).
// - Flechas y puntos abajo a la izquierda, fuera de las imágenes (los banners traen texto dentro); en celular
//   también se desliza con el dedo.
// - Todas las diapositivas miden lo mismo: todo el ancho, y el alto (inicio.css) cabe en la primera
//   pantalla junto con los controles. La imagen de cada banner se descarga hasta que le toca (o es la siguiente).

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import BotonLora from './BotonLora'
import PromoBanner from './PromoBanner'
import OriginalesBanner from './OriginalesBanner'
import { SUPLEMENTOS_ACTIVO } from '@/lib/tienda'

interface Banner {
  id: string
  desktop: string; mobile: string
  ancho: number; alto: number          // imagen de computadora
  anchoMovil: number; altoMovil: number
  alt: string
  // Botón encima de la imagen; top/left en % del banner (centro del botón)
  boton?: { texto: string; href?: string; lora?: true; pos: [string, string]; posMovil: [string, string] }
  promo?: true                          // lleva los números y el texto de PromoBanner encima
  originales?: true                     // lleva el mensaje en 3 tiempos de OriginalesBanner encima
  duracion?: number                     // ms a la vista antes de pasar a la siguiente (si no, INTERVALO)
  suplementos?: true                    // se oculta mientras SUPLEMENTOS_ACTIVO = false
}

const TODOS: Banner[] = [
  {
    // Imagen sin texto: el mensaje (marcas reales, imitaciones, originales) lo pone OriginalesBanner en la zona lisa
    id: 'originales', desktop: '/images/hero/slide-originales-desktop.webp', mobile: '/images/hero/slide-originales-mobile.webp',
    ancho: 1942, alto: 810, anchoMovil: 936, altoMovil: 1681,
    alt: 'Productos coreanos originales sobre escalones de piedra, con una lupa',
    originales: true, duracion: 16000,
  },
  {
    id: 'lora', desktop: '/images/hero/slide-1-desktop.webp', mobile: '/images/hero/slide-1-mobile.webp',
    ancho: 1942, alto: 809, anchoMovil: 936, altoMovil: 1680,
    alt: 'Vitalora — Tu rutina perfecta con ayuda de Lora',
    boton: { texto: '✦ Descubre tu rutina con Lora', lora: true, pos: ['72%', '50%'], posMovil: ['85%', '50%'] },
  },
  // "Cosméticos" (slide-2) quitado por ahora: su imagen de computadora mide 1717×916 y a lo ancho perdía el logo
  // y la barra de marcas. Regresa con una versión de 1942×809 (celular 936×1681; botón '✦ Ver Cosméticos Coreanos'
  // a /cosmeticos en 72%/50%, celular 85%/50%).
  {
    id: 'suplementos', desktop: '/images/hero/slide-3-desktop.webp', mobile: '/images/hero/slide-3-mobile.webp',
    // OJO al reactivar suplementos: esta imagen mide 1717×916 y a lo ancho se recorta como la de cosméticos
    ancho: 1717, alto: 916, anchoMovil: 936, altoMovil: 1681,
    alt: 'Vitalora — Suplementos de Alta Pureza',
    boton: { texto: '✦ Ver Suplementos', href: '/suplementos', pos: ['72%', '50%'], posMovil: ['85%', '50%'] },
    suplementos: true,
  },
  // "Belleza sin fronteras" (slide-4) quitado por ahora: la imagen dice "Miles de clientes felices".
  // Regresa cuando haya una versión sin esa frase (ancho 1774×887, celular 936×1681).
  {
    id: 'promo', desktop: '/images/hero/slide-5-desktop.webp', mobile: '/images/hero/slide-5-mobile.webp',
    ancho: 1944, alto: 809, anchoMovil: 936, altoMovil: 1680,
    alt: 'Vitalora — Descuentos todo el año y 5% adicional en tu primera compra',
    promo: true,
  },
]
const BANNERS = TODOS.filter(b => SUPLEMENTOS_ACTIVO || !b.suplementos)

const INTERVALO = 10000

export default function Carrusel({ children, marcas = [] }: { children: React.ReactNode; marcas?: string[] }) {
  const total = BANNERS.length + 1               // 0 = portada editorial
  const [actual, setActual] = useState(0)
  const [cargadas, setCargadas] = useState(() => new Set([0]))
  const [pausado, setPausado] = useState(false)  // botón de pausa
  const [encima, setEncima] = useState(false)    // mouse o teclado dentro
  const [quieto, setQuieto] = useState(false)    // "reducir movimiento"
  const [vuelta, setVuelta] = useState(0)        // reinicia el reloj al cambiar a mano
  const toque = useRef<{ x: number; y: number } | null>(null)

  useEffect(() => {
    const m = window.matchMedia('(prefers-reduced-motion: reduce)')
    const ver = () => setQuieto(m.matches)
    ver()
    m.addEventListener('change', ver)
    return () => m.removeEventListener('change', ver)
  }, [])

  // La diapositiva a la vista y la siguiente descargan su imagen
  useEffect(() => {
    setCargadas(prev => {
      const sig = (actual + 1) % total
      if (prev.has(actual) && prev.has(sig)) return prev
      return new Set([...prev, actual, sig])
    })
  }, [actual, total])

  useEffect(() => {
    if (pausado || encima || quieto) return
    const t = setTimeout(() => setActual(a => (a + 1) % total), (actual > 0 && BANNERS[actual - 1].duracion) || INTERVALO)
    return () => clearTimeout(t)
  }, [actual, pausado, encima, quieto, vuelta, total])

  const ir = useCallback((i: number) => {
    setActual((i + total) % total)
    setVuelta(v => v + 1)
  }, [total])

  function alSoltar(e: React.PointerEvent) {
    const ini = toque.current
    toque.current = null
    if (!ini || e.pointerType !== 'touch') return
    const dx = e.clientX - ini.x
    const dy = e.clientY - ini.y
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.5) ir(actual + (dx < 0 ? 1 : -1))
  }

  return (
    <section
      className="in-carrusel"
      aria-roledescription="carrusel"
      aria-label="Portada"
      onPointerEnter={e => { if (e.pointerType === 'mouse') setEncima(true) }}
      onPointerLeave={e => { if (e.pointerType === 'mouse') setEncima(false) }}
      onFocus={() => setEncima(true)}
      onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget as Node)) setEncima(false) }}
    >
      <div
        className="in-carrusel-celda"
        onPointerDown={e => { if (e.pointerType === 'touch') toque.current = { x: e.clientX, y: e.clientY } }}
        onPointerUp={alSoltar}
        onPointerCancel={() => { toque.current = null }}
      >
        <Diapositiva n={0} total={total} activa={actual === 0}>{children}</Diapositiva>
        {BANNERS.map((b, i) => {
          const n = i + 1
          const activa = actual === n
          return (
            <Diapositiva key={b.id} n={n} total={total} activa={activa} banner={b}>
              <div className="in-banner">
                {cargadas.has(n) && (
                  <picture>
                    <source media="(max-width: 768px)" srcSet={b.mobile} width={b.anchoMovil} height={b.altoMovil} />
                    <img src={b.desktop} alt={b.alt} width={b.ancho} height={b.alto} decoding="async" />
                  </picture>
                )}
                {activa && b.promo && <PromoBanner />}
                {activa && b.originales && <OriginalesBanner marcas={marcas} />}
                {b.boton && (
                  <div className="in-banner-boton" style={{
                    '--in-top': b.boton.pos[0], '--in-left': b.boton.pos[1],
                    '--in-top-m': b.boton.posMovil[0], '--in-left-m': b.boton.posMovil[1],
                  } as React.CSSProperties}>
                    {b.boton.lora
                      ? <BotonLora className="in-boton in-boton-oro">{b.boton.texto}</BotonLora>
                      : <Link href={b.boton.href!} className="in-boton in-boton-oro">{b.boton.texto}</Link>}
                  </div>
                )}
              </div>
            </Diapositiva>
          )
        })}
      </div>

      {/* Todo a la izquierda: a la derecha queda el botón flotante de Lora */}
      <div className="in-carrusel-control">
        <div className="in-carrusel-flechas">
          <button type="button" onClick={() => ir(actual - 1)} aria-label="Imagen anterior">←</button>
          <button type="button" onClick={() => ir(actual + 1)} aria-label="Imagen siguiente">→</button>
        </div>
        <div className="in-carrusel-puntos">
          {Array.from({ length: total }, (_, i) => (
            <button key={i} type="button" className={i === actual ? 'activo' : undefined}
              aria-label={`Ir a la imagen ${i + 1} de ${total}`} aria-current={i === actual || undefined}
              onClick={() => ir(i)} />
          ))}
        </div>
        <span className="in-carrusel-cuenta" aria-hidden="true">
          {String(actual + 1).padStart(2, '0')} <i>/</i> {String(total).padStart(2, '0')}
        </span>
        {!quieto && (
          <button type="button" className="in-carrusel-pausa" onClick={() => setPausado(p => !p)}
            aria-label={pausado ? 'Reanudar el carrusel' : 'Pausar el carrusel'}>
            {pausado ? 'Reanudar' : 'Pausar'}
          </button>
        )}
      </div>
    </section>
  )
}

function Diapositiva({ n, total, activa, banner, children }: {
  n: number; total: number; activa: boolean; banner?: Banner; children: React.ReactNode
}) {
  return (
    <div
      className={`in-diapositiva${activa ? ' activa' : ''}${banner ? ' in-diapositiva-banner' : ''}`}
      role="group" aria-roledescription="diapositiva" aria-label={`${n + 1} de ${total}`}
      aria-hidden={!activa || undefined} inert={!activa}
    >
      {children}
    </div>
  )
}
