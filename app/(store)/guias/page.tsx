import type { Metadata } from 'next'
import Link from 'next/link'
import Header from '@/components/store/Header'
import Footer from '@/components/store/Footer'
import LoraChat from '@/components/store/LoraChat'
import { OG_IMAGEN_DEFECTO } from '@/lib/compartir'
import { listarGuiasPublicadas } from '@/lib/guias-articulos'
import { fechaGuia, minutosLectura } from '@/lib/guias-articulos-comun'

// Se guarda una hora; el admin la refresca al guardar una guía (refrescarGuias)
export const revalidate = 3600

const TITULO = 'Guías de cuidado de la piel coreano | Vitalora'
const DESCRIPCION = 'Guías de K-Beauty para armar tu rutina coreana: cómo usar cada producto, en qué orden y para qué tipo de piel. Escritas por el Equipo Vitalora.'

export async function generateMetadata(): Promise<Metadata> {
  const guias = await listarGuiasPublicadas()
  return {
    title: { absolute: TITULO },
    description: DESCRIPCION,
    alternates: { canonical: 'https://vitalora.com.mx/guias' },
    openGraph: { locale: 'es_MX', siteName: 'Vitalora', title: TITULO, description: DESCRIPCION, url: 'https://vitalora.com.mx/guias', images: [OG_IMAGEN_DEFECTO] },
    // Mientras no haya guías publicadas, la página no se indexa (y no entra al sitemap)
    robots: guias.length > 0 ? { index: true, follow: true } : { index: false, follow: true },
  }
}

export default async function GuiasPage() {
  const guias = await listarGuiasPublicadas()

  return (
    <main style={{ background: 'var(--bg-cream)' }}>
      <Header />
      <div className="guias-lista">
        <div className="guias-encabezado">
          <div className="guia-etiqueta">Aprende K-Beauty</div>
          <h1 className="guias-h1">Guías</h1>
          <p className="guias-intro">Cómo armar tu rutina coreana, qué hace cada producto y cómo elegir el adecuado para tu piel.</p>
        </div>

        {guias.length === 0 ? (
          <p className="guias-vacio">Muy pronto publicaremos nuestras primeras guías.</p>
        ) : (
          <div className="guias-grid">
            {guias.map(g => (
              <Link key={g.id} href={`/guias/${g.slug}`} className="guia-tarjeta">
                <span className="guia-tarjeta-imagen">
                  {(g.portada_miniatura_url || g.portada_url) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={g.portada_miniatura_url || g.portada_url!} alt={g.portada_alt || ''} loading="lazy" decoding="async" />
                  ) : (
                    <span className="guia-tarjeta-sin-imagen">V</span>
                  )}
                </span>
                <span className="guia-tarjeta-cuerpo">
                  <span className="guia-tarjeta-meta">{fechaGuia(g.publicada_at)} · {minutosLectura(g.contenido)} min de lectura</span>
                  <span className="guia-tarjeta-titulo">{g.titulo}</span>
                  {g.resumen && <span className="guia-tarjeta-resumen">{g.resumen}</span>}
                  <span className="guia-tarjeta-leer">Leer guía →</span>
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>
      <Footer />
      <LoraChat />
    </main>
  )
}
