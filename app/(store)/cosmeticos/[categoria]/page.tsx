import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { metadataListado, PaginaListado, primero } from '../listado'
import { categoriaPorSlug } from '@/lib/categorias-cosmeticos'

// /cosmeticos/serum, /cosmeticos/crema-balm…: la misma página de /cosmeticos con la subcategoría
// ya elegida, y con su propio H1, texto y título/descripción para Google (Admin → Productos → Categorías).
// /cosmeticos/producto/[slug] no pasa por aquí: el segmento fijo "producto" tiene prioridad.

export async function generateMetadata({ params }: { params: Promise<{ categoria: string }> }): Promise<Metadata> {
  const c = categoriaPorSlug((await params).categoria)
  if (!c) return { title: { absolute: 'Página no encontrada | Vitalora' }, robots: { index: false, follow: false } }
  return metadataListado(c.nombre)
}

export default async function CategoriaCosmeticosPage({
  params, searchParams,
}: {
  params: Promise<{ categoria: string }>
  searchParams: Promise<{ [clave: string]: string | string[] | undefined }>
}) {
  const c = categoriaPorSlug((await params).categoria)
  if (!c) notFound()
  return <PaginaListado categoria={c.nombre} marca={primero((await searchParams).marca)} />
}
