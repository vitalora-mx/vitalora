import type { Metadata } from 'next'
import CosmeticosCliente from './CosmeticosCliente'
import TextoCategoria from '@/components/store/TextoCategoria'
import { OG_IMAGEN_DEFECTO } from '@/lib/compartir'
import { obtenerProductosListado, textoCategoriaSeguro } from '@/lib/catalogo'
import { DEFECTO_COSMETICOS } from '@/lib/categoria-textos'

// Se arma en cada visita: lee ?categoria y ?marca en el servidor para que el HTML inicial ya traiga
// los productos (antes Google recibía la página vacía). Los datos vienen de la caché de una hora de
// lib/catalogo.ts, que el admin borra al guardar productos o textos.

export async function generateMetadata(): Promise<Metadata> {
  const texto = await textoCategoriaSeguro('cosmetico', 'Todas')
  const title = texto?.seo_title?.trim() || DEFECTO_COSMETICOS.seoTitle
  const description = texto?.seo_description?.trim() || DEFECTO_COSMETICOS.seoDescription
  const manual = !!(texto?.seo_title?.trim() || texto?.seo_description?.trim())
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: 'https://vitalora.com.mx/cosmeticos' },
    openGraph: {
      locale: 'es_MX',
      siteName: 'Vitalora',
      // Al compartir se conservan los textos cortos de antes, salvo que se escriban unos propios
      title,
      description: manual ? description : DEFECTO_COSMETICOS.ogDescription,
      url: 'https://vitalora.com.mx/cosmeticos',
      images: [OG_IMAGEN_DEFECTO],
    },
    robots: { index: true, follow: true },
  }
}

function primero(v: string | string[] | undefined): string | null {
  const s = Array.isArray(v) ? v[0] : v
  return s && s.trim() ? s : null
}

export default async function CosmeticosPage(
  { searchParams }: { searchParams: Promise<{ [clave: string]: string | string[] | undefined }> }
) {
  const params = await searchParams
  const [productos, texto] = await Promise.all([
    // Si falla, la cuadrícula los pide desde el navegador (/api/tienda/productos), como antes
    obtenerProductosListado('cosmetico').catch((e) => { console.error(e); return [] }),
    textoCategoriaSeguro('cosmetico', 'Todas'),
  ])

  return (
    <CosmeticosCliente
      productosIniciales={productos}
      categoriaURL={primero(params.categoria)}
      marcaURL={primero(params.marca)}
      textoAbajo={
        <TextoCategoria
          titulo={texto?.titulo?.trim() || DEFECTO_COSMETICOS.h1}
          // Apagado en el admin: se va el texto, el H1 se queda (la página no debe quedar sin título principal)
          contenido={texto && texto.activo ? texto.contenido : ''}
        />
      }
    />
  )
}
