import type { Metadata } from 'next'
import Link from 'next/link'
import { notFound, permanentRedirect } from 'next/navigation'
import Header from '@/components/store/Header'
import Footer from '@/components/store/Footer'
import LoraChat from '@/components/store/LoraChat'
import ContenidoGuia from '@/components/store/guias/ContenidoGuia'
import ProductosGuia from '@/components/store/guias/ProductosGuia'
import VideosGuia from '@/components/store/guias/VideosGuia'
import { OG_IMAGEN_DEFECTO } from '@/lib/compartir'
import { obtenerGuiaPublicada, slugActualDeGuia, type GuiaCompleta } from '@/lib/guias-articulos'
import { autorEsOrganizacion, fechaGuia, minutosLectura } from '@/lib/guias-articulos-comun'
import { limpiarTexto, descripcionAutomatica } from '@/lib/seo-producto'

// Se guarda una hora; el admin la refresca al guardar (refrescarGuias)
export const revalidate = 3600

const BASE = 'https://vitalora.com.mx'
const LOGO = `${BASE}/images/logo/logo-footer.png`

// El título de una guía es texto normal (no Markdown): solo se quitan espacios de más
const tituloPlano = (t: string) => (t || '').replace(/\s+/g, ' ').trim()

function textosGoogle(g: GuiaCompleta) {
  const title = g.seo_title?.trim() || `${tituloPlano(g.titulo)} | Vitalora`
  // Sin descripción propia: el resumen o, si no hay, el inicio del texto terminado en frase completa
  const description = g.seo_description?.trim() || limpiarTexto(g.resumen) || descripcionAutomatica(
    // Solo párrafos: sin subtítulos, imágenes ni direcciones de enlaces
    (g.contenido || '').replace(/^\s*#.*$/gm, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'),
    g.titulo,
    { cierre: null, respaldo: `${tituloPlano(g.titulo)}. Guía de K-Beauty de Vitalora.` },
  )
  return { title, description }
}

export async function generateMetadata({ params }: { params: Promise<{ slug: string }> }): Promise<Metadata> {
  const { slug } = await params
  const g = await obtenerGuiaPublicada(slug)
  if (!g) return { title: { absolute: 'Guía no encontrada | Vitalora' }, robots: { index: false, follow: false } }

  const { title, description } = textosGoogle(g)
  const url = `${BASE}/guias/${g.slug}`
  const imagen = g.portada_url || OG_IMAGEN_DEFECTO
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: url },
    openGraph: {
      type: 'article', locale: 'es_MX', siteName: 'Vitalora', title, description, url,
      images: [imagen], publishedTime: g.publicada_at, modifiedTime: g.updated_at, authors: [g.autor],
    },
    twitter: { card: 'summary_large_image', title, description, images: [imagen] },
    robots: { index: true, follow: true },
  }
}

export default async function GuiaPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params
  const g = await obtenerGuiaPublicada(slug)
  if (!g) {
    // Slug anterior de una guía publicada: redirige (301) a la dirección actual
    const actual = await slugActualDeGuia(slug)
    if (actual && actual !== slug) permanentRedirect(`/guias/${actual}`)
    notFound()
  }

  const url = `${BASE}/guias/${g.slug}`
  const { description } = textosGoogle(g)
  const organizacion = autorEsOrganizacion(g.autor)

  const articulo: Record<string, unknown> = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: tituloPlano(g.titulo),
    description,
    datePublished: g.publicada_at,
    dateModified: g.updated_at,
    author: organizacion
      ? { '@type': 'Organization', name: g.autor, url: `${BASE}/nosotros` }
      : { '@type': 'Person', name: g.autor },
    publisher: { '@type': 'Organization', name: 'Vitalora', url: BASE, logo: { '@type': 'ImageObject', url: LOGO } },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    url,
    inLanguage: 'es-MX',
  }
  if (g.portada_url) articulo.image = [g.portada_url]

  const migas = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Inicio', item: `${BASE}/` },
      { '@type': 'ListItem', position: 2, name: 'Guías', item: `${BASE}/guias` },
      { '@type': 'ListItem', position: 3, name: tituloPlano(g.titulo), item: url },
    ],
  }

  return (
    <main style={{ background: 'var(--bg-cream)' }}>
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(articulo).replace(/</g, '\\u003c') }} />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(migas).replace(/</g, '\\u003c') }} />
      <Header />

      <article className="guia">
        <nav className="guia-migas" aria-label="Ruta">
          <Link href="/">Inicio</Link><span aria-hidden="true">›</span>
          <Link href="/guias">Guías</Link><span aria-hidden="true">›</span>
          <span aria-current="page">{g.titulo}</span>
        </nav>

        <header className="guia-cabecera">
          <div className="guia-etiqueta">Guía</div>
          <h1 className="guia-h1">{g.titulo}</h1>
          {g.resumen && <p className="guia-resumen">{g.resumen}</p>}
          <div className="guia-meta">
            Por {g.autor} · <time dateTime={g.publicada_at}>{fechaGuia(g.publicada_at)}</time> · {minutosLectura(g.contenido)} min de lectura
          </div>
        </header>

        {g.portada_url && (
          // eslint-disable-next-line @next/next/no-img-element
          <img className="guia-portada" src={g.portada_url} alt={g.portada_alt || ''} fetchPriority="high" decoding="async" />
        )}

        <ContenidoGuia markdown={g.contenido} />
      </article>

      <div className="guia-extras">
        <ProductosGuia productos={g.productos} />
        <VideosGuia videos={g.videos} />
        <div className="guia-volver"><Link href="/guias">← Ver todas las guías</Link></div>
      </div>

      <Footer />
      <LoraChat />
    </main>
  )
}
