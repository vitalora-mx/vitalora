'use client'

// Carril de categorías que se mueve solo a mano: con el dedo (o la rueda/trackpad) y, en
// computadora, con las flechas junto al título. Nada avanza solo al bajar por la página.

import { useEffect, useRef, useState } from 'react'

export default function CarrilCategorias({ cabeza, enlace, children }: {
  cabeza: React.ReactNode; enlace: React.ReactNode; children: React.ReactNode
}) {
  const carril = useRef<HTMLDivElement>(null)
  const [inicio, setInicio] = useState(true)
  const [fin, setFin] = useState(false)

  useEffect(() => {
    const el = carril.current
    if (!el) return
    const medir = () => {
      setInicio(el.scrollLeft <= 4)
      setFin(el.scrollLeft + el.clientWidth >= el.scrollWidth - 4)
    }
    medir()
    el.addEventListener('scroll', medir, { passive: true })
    window.addEventListener('resize', medir)
    return () => { el.removeEventListener('scroll', medir); window.removeEventListener('resize', medir) }
  }, [])

  function mover(dir: 1 | -1) {
    const el = carril.current
    if (!el) return
    const quieto = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    // Avanza casi una pantalla del carril, dejando ver la última tarjeta para no perder el hilo
    el.scrollBy({ left: dir * Math.max(240, el.clientWidth * 0.8), behavior: quieto ? 'auto' : 'smooth' })
  }

  return (
    <>
      <div className="in-cats-cabeza">
        {cabeza}
        <div className="in-cats-acciones">
          {enlace}
          {!(inicio && fin) && (
            <div className="in-flechas">
              <button type="button" onClick={() => mover(-1)} disabled={inicio} aria-label="Categorías anteriores">←</button>
              <button type="button" onClick={() => mover(1)} disabled={fin} aria-label="Más categorías">→</button>
            </div>
          )}
        </div>
      </div>
      <div className="in-carril" ref={carril}>
        <div className="in-carril-pista">{children}</div>
      </div>
    </>
  )
}
