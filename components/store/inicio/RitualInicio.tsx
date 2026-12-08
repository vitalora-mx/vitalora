'use client'

// 03 / Ritual: videos de Ritual marcados en Admin → Ritual como "destacados en el inicio" (lib/inicio.ts).
// - Franja negra con la identidad de Ritual. Computadora: fila de hasta 6; celular: se desliza con el dedo.
// - Cada tarjeta: miniatura vertical (la vertical de YouTube en Shorts/reels; las horizontales se recortan
//   al centro), tema en dorado, título, crédito del creador y "Ver producto" (primer producto relacionado).
// - Al tocar la miniatura el video se abre encima de la página. El reproductor (YouTube en modo sin cookies,
//   o el de TikTok) se carga solo en ese momento y se quita al cerrar: el inicio no descarga nada de
//   YouTube ni de TikTok antes. La miniatura de TikTok es una copia propia (bucket ritual).
// Estilos: inicio.css (bloque "03 Ritual").

import { useEffect, useRef, useState } from 'react'
import Image from 'next/image'
import Link from 'next/link'
import type { VideoInicio } from '@/lib/inicio'
import { reproductorTiktok, PERMISOS_TIKTOK } from '@/lib/ritual-video'

function miniatura(v: VideoInicio, respaldo: boolean): string {
  if (v.plataforma === 'tiktok') return v.miniatura_url || ''
  if (respaldo) return `https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg`
  return `https://i.ytimg.com/vi/${v.youtube_id}/${v.vertical ? 'oar2' : 'maxresdefault'}.jpg`
}

function IconoPlay() {
  return <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true"><path d="M3.5 1.6v10.8L12.2 7z" fill="currentColor" /></svg>
}

function Miniatura({ v }: { v: VideoInicio }) {
  // Si YouTube no tiene la miniatura grande, se usa la normal
  const [respaldo, setRespaldo] = useState(false)
  return (
    <Image src={miniatura(v, respaldo)} alt="" fill sizes="(max-width: 768px) 62vw, 220px"
      onError={() => { if (!respaldo) setRespaldo(true) }} />
  )
}

export default function RitualInicio({ videos }: { videos: VideoInicio[] }) {
  const [abierto, setAbierto] = useState<VideoInicio | null>(null)
  const dialogo = useRef<HTMLDialogElement>(null)
  const cerrar = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    const d = dialogo.current
    if (!d) return
    // Al abrir, el foco va a "Cerrar" (si no, el navegador lo pondría en el video). Al cerrar, regresa a la tarjeta.
    if (abierto && !d.open) { d.showModal(); cerrar.current?.focus() }
    if (!abierto && d.open) d.close()
  }, [abierto])

  // Sin desplazar la página de atrás mientras el video está abierto
  useEffect(() => {
    if (!abierto) return
    const antes = document.documentElement.style.overflow
    document.documentElement.style.overflow = 'hidden'
    return () => { document.documentElement.style.overflow = antes }
  }, [abierto])

  if (videos.length === 0) return null

  return (
    <section className="in-ritual in-oscuro" aria-labelledby="in-ritual-titulo">
      <div className="in-ritual-caja">
        <div className="in-cabeza in-ritual-cabeza">
          <div>
            <div className="in-ojo" data-rv>03 / Ritual</div>
            <h2 id="in-ritual-titulo" className="in-titulo" data-rv="titulo">La rutina, <span className="in-it">en video</span></h2>
            <p className="in-ritual-sub" data-rv>Tutoriales y recomendaciones de creadoras para sacarle todo a tu skincare coreano.</p>
          </div>
          <Link href="/ritual/videos" className="in-enlace" data-rv>Ver todos los videos →</Link>
        </div>
      </div>

      <ul className="in-ritual-pista" role="list" style={{ '--rv-n': videos.length } as React.CSSProperties}>
        {videos.map((v, i) => (
          <li key={v.id} className="in-rv" data-rv style={{ '--rv-i': i } as React.CSSProperties}>
            <button type="button" className="in-rv-media" onClick={() => setAbierto(v)} aria-label={`Ver el video: ${v.titulo}`}>
              <Miniatura v={v} />
              <span className="in-rv-num" aria-hidden="true">{String(i + 1).padStart(2, '0')}</span>
              <span className="in-rv-play" aria-hidden="true"><IconoPlay /></span>
            </button>
            {v.tema && <div className="in-rv-tema">{v.tema}</div>}
            <h3 className="in-rv-titulo">{v.titulo}</h3>
            {v.credito && <p className="in-rv-credito">Por <i>{v.credito}</i></p>}
            {v.producto
              ? <Link href={v.producto.href} className="in-rv-prod" aria-label={`Ver producto: ${v.producto.nombre}`}>Ver producto →</Link>
              : <span className="in-rv-prod-vacio" aria-hidden="true" />}
          </li>
        ))}
      </ul>

      <div className="in-ritual-caja">
        <Link href="/ritual/videos" className="in-boton in-ver-todos in-ritual-ver-todos">Ver todos los videos →</Link>
      </div>

      <dialog
        ref={dialogo}
        className="in-rv-dialogo"
        aria-label={abierto ? abierto.titulo : 'Video'}
        onClose={() => setAbierto(null)}
        onClick={e => { if (e.target === e.currentTarget) setAbierto(null) }}
      >
        {abierto && (
          <div className={`in-rv-caja${abierto.vertical ? '' : ' horizontal'}`} onClick={e => { if (e.target === e.currentTarget) setAbierto(null) }}>
            <div className="in-rv-video">
              {abierto.plataforma === 'tiktok' && abierto.tiktok_id ? (
                <iframe
                  src={reproductorTiktok(abierto.tiktok_id)}
                  title={abierto.titulo}
                  allow={PERMISOS_TIKTOK}
                  allowFullScreen
                />
              ) : (
                <iframe
                  src={`https://www.youtube-nocookie.com/embed/${abierto.youtube_id}?autoplay=1&rel=0&playsinline=1&modestbranding=1`}
                  title={abierto.titulo}
                  allow="autoplay; encrypted-media; picture-in-picture; fullscreen"
                  allowFullScreen
                />
              )}
            </div>
            <div className="in-rv-info">
              {abierto.tema && <div className="in-rv-tema">{abierto.tema}</div>}
              <h3 className="in-rv-titulo">{abierto.titulo}</h3>
              {abierto.credito && <p className="in-rv-credito">Por <i>{abierto.credito}</i></p>}
              <div className="in-rv-acciones">
                {abierto.producto && <Link href={abierto.producto.href} className="in-boton in-boton-oro">✦ Ver producto</Link>}
                <Link href={`/ritual/${abierto.slug}`} className="in-enlace in-rv-ver-ritual">Ver en Ritual →</Link>
              </div>
            </div>
            <button type="button" className="in-rv-cerrar" onClick={() => setAbierto(null)} aria-label="Cerrar el video" ref={cerrar}>✕</button>
          </div>
        )}
      </dialog>
    </section>
  )
}
