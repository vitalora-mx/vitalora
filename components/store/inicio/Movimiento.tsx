'use client'

// Movimiento de la página de inicio que funciona en todos los navegadores:
//  - [data-rv]: aparece al entrar en pantalla (sube, se desliza o se descubre). Lo que ya se ve al
//    cargar no se toca, y nada se oculta antes de que corra este código: sin JavaScript todo se ve.
//    --rv-i en el estilo escalona elementos hermanos (tarjetas una tras otra).
//  - [data-cifra="127"]: cuenta de 0 a la cifra al entrar en pantalla. El HTML ya trae la cifra final.
// Con "reducir movimiento" no hace nada. El resto (profundidad, secciones fijas) es CSS: inicio.css.

import { useEffect } from 'react'

const DURACION_CIFRA = 1600

export default function Movimiento() {
  useEffect(() => {
    const raiz = document.getElementById('inicio')
    if (!raiz || !('IntersectionObserver' in window)) return
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return

    const fueraDePantalla = (el: Element) => el.getBoundingClientRect().top > window.innerHeight * 0.9

    const aparecer = new IntersectionObserver(entradas => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue
        e.target.classList.add('rv-visto')
        aparecer.unobserve(e.target)
      }
    }, { rootMargin: '0px 0px -10% 0px' })
    for (const el of raiz.querySelectorAll('[data-rv]')) {
      if (!fueraDePantalla(el)) continue
      el.classList.add('rv-oculto')
      aparecer.observe(el)
    }

    const cuadros: number[] = []
    const contar = new IntersectionObserver(entradas => {
      for (const e of entradas) {
        if (!e.isIntersecting) continue
        contar.unobserve(e.target)
        const el = e.target as HTMLElement
        const final = Number(el.dataset.cifra) || 0
        const inicio = performance.now()
        const paso = (ahora: number) => {
          const t = Math.min(1, (ahora - inicio) / DURACION_CIFRA)
          el.textContent = String(Math.round(final * (1 - Math.pow(1 - t, 3))))
          if (t < 1) cuadros.push(requestAnimationFrame(paso))
        }
        cuadros.push(requestAnimationFrame(paso))
      }
    }, { rootMargin: '0px 0px -15% 0px' })
    for (const el of raiz.querySelectorAll<HTMLElement>('[data-cifra]')) {
      if (!fueraDePantalla(el)) continue
      el.textContent = '0'
      contar.observe(el)
    }

    return () => {
      aparecer.disconnect()
      contar.disconnect()
      cuadros.forEach(cancelAnimationFrame)
      // Al salir de la página (o en desarrollo, al montarse dos veces) todo queda visible
      for (const el of raiz.querySelectorAll('.rv-oculto')) el.classList.remove('rv-oculto', 'rv-visto')
      for (const el of raiz.querySelectorAll<HTMLElement>('[data-cifra]')) el.textContent = el.dataset.cifra || ''
    }
  }, [])

  return null
}
