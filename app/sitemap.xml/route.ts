// Índice de sitemaps (el que anuncian robots.txt y Search Console). Solo apunta a los otros dos:
//  - /sitemap-paginas.xml   páginas fijas, productos, videos de Ritual y guías
//  - /sitemap-imagenes.xml  fotos de productos y portadas de guías
// Next trata /sitemap.xml como ruta de metadata y en Vercel la sirve como archivo fijo (no se
// refresca): por eso aquí no va contenido que cambie, ni siquiera fechas <lastmod>.
// Formato: https://www.sitemaps.org/protocol.html#index
export const dynamic = 'force-static'

const BASE = 'https://vitalora.com.mx'
const SITEMAPS = ['/sitemap-paginas.xml', '/sitemap-imagenes.xml']

export function GET() {
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${SITEMAPS.map((ruta) => `<sitemap>
<loc>${BASE}${ruta}</loc>
</sitemap>`).join('\n')}
</sitemapindex>
`
  return new Response(xml, {
    headers: { 'Content-Type': 'application/xml' },
  })
}
