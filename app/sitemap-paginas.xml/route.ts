import { createClient } from '@supabase/supabase-js'
import { SUPLEMENTOS_ACTIVO, productoVisible, videoVisible } from '@/lib/tienda'
import { REWARDS_LANZADO, REWARDS_VISIBLE } from '@/lib/rewards-config'
import { CATEGORIAS_COSMETICOS } from '@/lib/categorias-cosmeticos'

const BASE = 'https://vitalora.com.mx'

// Sitemap de páginas (fijas, productos, videos de Ritual y guías). /sitemap.xml es solo el índice.
// No vive en /sitemap.xml a propósito: Next trata cualquier ruta que termine en /sitemap.xml como
// ruta de metadata (por el nombre, sea sitemap.ts o route.ts) y en Vercel quedaba congelada desde
// el despliegue (10-dic-2026). Aquí, igual que sitemap-imagenes.xml, se guarda una hora y el admin
// lo refresca al momento al cambiar productos, videos o guías (refrescarTienda / refrescarGuias).
export const revalidate = 3600

interface Entrada {
  url: string
  lastModified?: Date
  changeFrequency: 'always' | 'hourly' | 'daily' | 'weekly' | 'monthly' | 'yearly' | 'never'
  priority: number
}

// Escapa caracteres especiales para XML
function esc(txt: string): string {
  return (txt || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;')
}

// Mismo formato que generaba Next con el antiguo app/sitemap.ts
function aXml(entradas: Entrada[]): string {
  const urls = entradas.map((e) => [
    '<url>',
    `<loc>${esc(e.url)}</loc>`,
    ...(e.lastModified && !isNaN(e.lastModified.getTime()) ? [`<lastmod>${e.lastModified.toISOString()}</lastmod>`] : []),
    `<changefreq>${e.changeFrequency}</changefreq>`,
    `<priority>${e.priority}</priority>`,
    '</url>',
  ].join('\n')).join('\n')
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls}
</urlset>
`
}

export async function GET() {
  // Paginas fijas del sitio
  const paginasFijas: Entrada[] = [
    { url: `${BASE}/`, changeFrequency: 'daily', priority: 1 },
    { url: `${BASE}/cosmeticos`, changeFrequency: 'daily', priority: 0.9 },
    ...(SUPLEMENTOS_ACTIVO ? [{ url: `${BASE}/suplementos`, changeFrequency: 'daily' as const, priority: 0.9 }] : []),
    { url: `${BASE}/ritual`, changeFrequency: 'weekly', priority: 0.7 },
    { url: `${BASE}/ritual/videos`, changeFrequency: 'weekly', priority: 0.6 },
    // /rewards solo si está visible (si no, da 404); sus términos, en cuanto está lanzado
    ...(REWARDS_VISIBLE ? [{ url: `${BASE}/rewards`, changeFrequency: 'monthly' as const, priority: 0.6 }] : []),
    ...(REWARDS_LANZADO ? [{ url: `${BASE}/rewards/terminos`, changeFrequency: 'yearly' as const, priority: 0.3 }] : []),
    { url: `${BASE}/nosotros`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${BASE}/contacto`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${BASE}/faq`, changeFrequency: 'monthly', priority: 0.4 },
    { url: `${BASE}/terminos`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE}/privacidad`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${BASE}/envios-devoluciones`, changeFrequency: 'monthly', priority: 0.4 },
  ]

  const supabase = createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.SUPABASE_SERVICE_ROLE_KEY!
  )

  // Paginas de productos (leidas de Supabase)
  let paginasProductos: Entrada[] = []
  // Subcategorías de cosméticos (/cosmeticos/serum…): solo las que tienen al menos un producto activo
  // (las vacías existen pero no se indexan; entran solas al tener su primer producto)
  let paginasCategorias: Entrada[] = []
  try {
    const { data } = await supabase
      .from('productos')
      .select('slug, tipo, categoria')
      .eq('activo', true)

    if (data) {
      const conProductos = new Set(data.filter((p) => p.tipo === 'cosmetico').map((p) => p.categoria))
      paginasCategorias = CATEGORIAS_COSMETICOS
        .filter((c) => conProductos.has(c.nombre))
        .map((c) => ({ url: `${BASE}/cosmeticos/${c.slug}`, changeFrequency: 'daily' as const, priority: 0.8 }))
      paginasProductos = data.filter(productoVisible).map((p) => {
        const ruta = p.tipo === 'suplemento' ? 'suplementos' : 'cosmeticos'
        return {
          url: `${BASE}/${ruta}/producto/${p.slug}`,
          changeFrequency: 'weekly' as const,
          priority: 0.8,
        }
      })
    }
  } catch (e) {
    console.error('Error generando sitemap de productos:', e)
  }

  // Paginas de videos de Ritual
  let paginasVideos: Entrada[] = []
  try {
    const { data } = await supabase
      .from('ritual_videos')
      .select('slug, created_at, tipo')
      .eq('activo', true)

    if (data) {
      paginasVideos = data.filter(videoVisible).map((v) => ({
        url: `${BASE}/ritual/${v.slug}`,
        lastModified: v.created_at ? new Date(v.created_at) : undefined,
        changeFrequency: 'monthly' as const,
        priority: 0.6,
      }))
    }
  } catch (e) {
    console.error('Error generando sitemap de videos:', e)
  }

  // Guías publicadas (/guias solo si hay al menos una: vacía no se indexa)
  let paginasGuias: Entrada[] = []
  try {
    const { data } = await supabase
      .from('guias')
      .select('slug, updated_at, publicada_at')
      .eq('estado', 'publicada')
      .order('publicada_at', { ascending: false })

    if (data && data.length > 0) {
      paginasGuias = [
        // La lista cambia cuando cambia cualquiera de sus guías
        { url: `${BASE}/guias`, lastModified: new Date(Math.max(...data.map((g) => Date.parse(g.updated_at) || 0))), changeFrequency: 'weekly' as const, priority: 0.7 },
        ...data.map((g) => ({
          url: `${BASE}/guias/${g.slug}`,
          lastModified: g.updated_at ? new Date(g.updated_at) : undefined,
          changeFrequency: 'monthly' as const,
          priority: 0.7,
        })),
      ]
    }
  } catch (e) {
    console.error('Error generando sitemap de guías:', e)
  }

  return new Response(aXml([...paginasFijas, ...paginasProductos, ...paginasVideos, ...paginasGuias, ...paginasCategorias]), {
    headers: {
      'Content-Type': 'application/xml',
      'Cache-Control': 'public, max-age=3600, s-maxage=3600',
    },
  })
}