// "Videos de Ritual" de una guía: tarjetas con miniatura y título que llevan a la página
// del video en /ritual/[slug] (ahí está el reproductor). Componente de servidor.
import Link from 'next/link'
import { esTiktok, miniaturaVideo } from '@/lib/ritual-video'
import type { VideoGuia } from '@/lib/guias-articulos'

export default function VideosGuia({ videos }: { videos: VideoGuia[] }) {
  if (videos.length === 0) return null
  return (
    <section className="guia-seccion" aria-labelledby="guia-videos">
      <div className="guia-seccion-etiqueta">Ritual</div>
      <h2 id="guia-videos" className="guia-seccion-titulo">Videos de Ritual</h2>
      <div className="guia-videos-grid">
        {videos.map(v => {
          const miniatura = miniaturaVideo(v)
          const vertical = esTiktok(v)
          return (
            <Link key={v.id} href={`/ritual/${v.slug}`} className="guia-video">
              <span className={vertical ? 'guia-video-imagen guia-video-vertical' : 'guia-video-imagen'}>
                {miniatura && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={miniatura} alt="" loading="lazy" decoding="async" />
                )}
                <span className="guia-video-play" aria-hidden="true">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="#0E0E0E"><path d="M8 5v14l11-7z" /></svg>
                </span>
              </span>
              <span className="guia-video-titulo">{v.titulo}</span>
              {v.credito && <span className="guia-video-credito">Por {v.credito}</span>}
            </Link>
          )
        })}
      </div>
    </section>
  )
}
