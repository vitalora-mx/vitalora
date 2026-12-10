// Página de listado de cosméticos, compartida por /cosmeticos ('Todas') y /cosmeticos/[categoria].
// Se arma en cada visita con los productos y textos guardados una hora (lib/catalogo.ts), que el
// admin borra al guardar: el HTML inicial ya trae los productos de esa categoría, su H1 y su texto.
import type { Metadata } from 'next'
import CosmeticosCliente from './CosmeticosCliente'
import TextoCategoria from '@/components/store/TextoCategoria'
import { OG_IMAGEN_DEFECTO } from '@/lib/compartir'
import { obtenerProductosListado, textoCategoriaSeguro } from '@/lib/catalogo'
import { DEFECTO_COSMETICOS, textosPaginaCategoria } from '@/lib/categoria-textos'
import { TODAS, rutaCategoriaCosmetico } from '@/lib/categorias-cosmeticos'

const BASE = 'https://vitalora.com.mx'

function productosSeguros() {
  // Si falla, la cuadrícula los pide desde el navegador (/api/tienda/productos), como antes
  return obtenerProductosListado('cosmetico').catch((e) => { console.error(e); return [] })
}

export async function metadataListado(categoria: string): Promise<Metadata> {
  const [fila, productos] = await Promise.all([
    textoCategoriaSeguro('cosmetico', categoria),
    categoria === TODAS ? Promise.resolve(null) : productosSeguros(),
  ])
  const t = textosPaginaCategoria(categoria, fila)
  const url = `${BASE}${rutaCategoriaCosmetico(categoria)}`
  // Subcategoría sin productos activos: la página existe (su tarjeta se puede tocar), pero no se
  // indexa hasta que tenga al menos uno (mismo criterio que el sitemap de páginas).
  // Si no se pudieron leer los productos, se deja indexar: no se quita una página por un error pasajero.
  const vacia = productos !== null && productos.length > 0 && !productos.some(p => p.categoria === categoria)
  return {
    title: { absolute: t.title },
    description: t.description,
    alternates: { canonical: url },
    openGraph: {
      locale: 'es_MX',
      siteName: 'Vitalora',
      title: t.title,
      // /cosmeticos conserva al compartir su texto corto de antes, salvo que se escriba uno propio
      description: categoria === TODAS && !t.manual ? DEFECTO_COSMETICOS.ogDescription : t.description,
      url,
      images: [OG_IMAGEN_DEFECTO],
    },
    robots: vacia ? { index: false, follow: true } : { index: true, follow: true },
  }
}

export async function PaginaListado({ categoria, marca }: { categoria: string; marca: string | null }) {
  const [productos, fila] = await Promise.all([
    productosSeguros(),
    textoCategoriaSeguro('cosmetico', categoria),
  ])
  const t = textosPaginaCategoria(categoria, fila)
  return (
    <CosmeticosCliente
      productosIniciales={productos}
      categoriaInicial={categoria}
      marcaURL={marca}
      // Apagado en el admin: se va el texto, el H1 se queda (la página no debe quedar sin título principal)
      textoAbajo={<TextoCategoria titulo={t.h1} contenido={t.contenido} />}
    />
  )
}

export function primero(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v
  return s && s.trim() ? s : null
}
