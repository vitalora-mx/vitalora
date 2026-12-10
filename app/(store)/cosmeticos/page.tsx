import type { Metadata } from 'next'
import { permanentRedirect } from 'next/navigation'
import { metadataListado, PaginaListado, primero } from './listado'
import { TODAS, buscarCategoria } from '@/lib/categorias-cosmeticos'

// /cosmeticos: todos los cosméticos. Las subcategorías tienen dirección propia (/cosmeticos/serum…):
// las direcciones viejas /cosmeticos?categoria=Sérum redirigen (308) a la nueva, conservando ?marca=.

export async function generateMetadata(): Promise<Metadata> {
  return metadataListado(TODAS)
}

export default async function CosmeticosPage(
  { searchParams }: { searchParams: Promise<{ [clave: string]: string | string[] | undefined }> }
) {
  const params = await searchParams
  const marca = primero(params.marca)
  const categoria = primero(params.categoria)

  if (categoria) {
    const c = buscarCategoria(categoria)
    const qs = marca ? `?marca=${encodeURIComponent(marca)}` : ''
    // Categoría desconocida (o 'Todas'): a la página general
    permanentRedirect(`${c ? `/cosmeticos/${c.slug}` : '/cosmeticos'}${qs}`)
  }

  return <PaginaListado categoria={TODAS} marca={marca} />
}
