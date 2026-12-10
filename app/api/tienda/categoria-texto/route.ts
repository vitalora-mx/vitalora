import { NextRequest, NextResponse } from 'next/server'
import { textoCategoriaSeguro } from '@/lib/catalogo'
import { textosPaginaCategoria } from '@/lib/categoria-textos'
import { TODAS, buscarCategoria } from '@/lib/categorias-cosmeticos'

// GET ?categoria=Sérum → { h1, contenido, title }
// Lo pide /cosmeticos al tocar una categoría del carrusel (la página cambia de dirección sin recargar):
// cambia el H1 y el texto de abajo y el título de la pestaña. Solo lectura y solo lo que ya es público.
export async function GET(req: NextRequest) {
  const pedida = new URL(req.url).searchParams.get('categoria') || ''
  const categoria = pedida === TODAS ? TODAS : buscarCategoria(pedida)?.nombre
  if (!categoria) return NextResponse.json({ error: 'Categoría no válida' }, { status: 400 })

  const t = textosPaginaCategoria(categoria, await textoCategoriaSeguro('cosmetico', categoria))
  return NextResponse.json(
    { h1: t.h1, contenido: t.contenido, title: t.title },
    { headers: { 'Cache-Control': 'public, max-age=60' } },
  )
}
