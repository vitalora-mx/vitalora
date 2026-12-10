import { NextRequest, NextResponse } from 'next/server'
import { revalidatePath, revalidateTag } from 'next/cache'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/admin-auth'
import { normalizarCampoSeo, LIMITE_TITULO_SEO, LIMITE_DESCRIPCION_SEO } from '@/lib/seo-producto'
import { TAG_CATEGORIA_TEXTOS } from '@/lib/catalogo'
import { LIMITE_TITULO_PAGINA as LIMITE_TITULO_H1, LIMITE_TEXTO_CATEGORIA as LIMITE_CONTENIDO } from '@/lib/categoria-textos'
import { CATEGORIAS_COSMETICOS, TODAS } from '@/lib/categorias-cosmeticos'

// Textos de las páginas de categoría (tabla categoria_textos): H1, texto debajo de los productos
// y título/descripción para Google: la página general de cosméticos ('Todas') y cada subcategoría
// (/cosmeticos/serum…, lista en lib/categorias-cosmeticos.ts).
// Mismo permiso que Productos.

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Las que tienen página propia, con su dirección
const PERMITIDAS: Record<string, string> = {
  [`cosmetico|${TODAS}`]: '/cosmeticos',
  ...Object.fromEntries(CATEGORIAS_COSMETICOS.map(c => [`cosmetico|${c.nombre}`, `/cosmeticos/${c.slug}`])),
}

function clave(tipo: unknown, categoria: unknown): string | null {
  const k = `${String(tipo ?? '')}|${String(categoria ?? '')}`
  return k in PERMITIDAS ? k : null
}

// GET ?tipo=cosmetico&categoria=Todas  → el texto de esa página
// GET ?resumen=1                      → lista para el selector: dirección, productos activos y última edición
export async function GET(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/productos')
  if (!adminAuth.ok) return adminAuth.response

  const sp = new URL(req.url).searchParams
  if (sp.get('resumen')) {
    const [prods, textos] = await Promise.all([
      supabaseAdmin.from('productos').select('categoria').eq('activo', true).eq('tipo', 'cosmetico'),
      supabaseAdmin.from('categoria_textos').select('categoria, updated_at').eq('tipo', 'cosmetico'),
    ])
    if (prods.error || textos.error) {
      console.error('Resumen de categorías:', prods.error || textos.error)
      return NextResponse.json({ error: 'No se pudo cargar la lista de categorías' }, { status: 500 })
    }
    const conteo = new Map<string, number>()
    for (const p of prods.data || []) conteo.set(p.categoria, (conteo.get(p.categoria) || 0) + 1)
    const editadas = new Map((textos.data || []).map(t => [t.categoria, t.updated_at as string]))
    const lista = [TODAS, ...CATEGORIAS_COSMETICOS.map(c => c.nombre)].map(nombre => ({
      categoria: nombre,
      ruta: PERMITIDAS[`cosmetico|${nombre}`],
      productos: nombre === TODAS ? (prods.data || []).length : conteo.get(nombre) || 0,
      editada: editadas.get(nombre) || null,
    }))
    return NextResponse.json(lista)
  }

  const k = clave(sp.get('tipo'), sp.get('categoria'))
  if (!k) return NextResponse.json({ error: 'Categoría no válida' }, { status: 400 })
  const [tipo, categoria] = k.split('|')

  const { data, error } = await supabaseAdmin
    .from('categoria_textos')
    .select('tipo, categoria, titulo, contenido, seo_title, seo_description, activo, updated_at, updated_by')
    .eq('tipo', tipo)
    .eq('categoria', categoria)
    .maybeSingle()
  if (error) {
    console.error('Textos de categoría:', error)
    return NextResponse.json({ error: 'No se pudo cargar el texto' }, { status: 500 })
  }
  return NextResponse.json(data)
}

// PUT { tipo, categoria, titulo, contenido, seo_title, seo_description, activo }
export async function PUT(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/productos')
  if (!adminAuth.ok) return adminAuth.response

  const body = await req.json().catch(() => null)
  const k = clave(body?.tipo, body?.categoria)
  if (!k) return NextResponse.json({ error: 'Categoría no válida' }, { status: 400 })
  const [tipo, categoria] = k.split('|')

  const titulo = normalizarCampoSeo(body?.titulo, LIMITE_TITULO_H1, 'Título de la página')
  if ('error' in titulo) return NextResponse.json({ error: titulo.error }, { status: 400 })
  const seoTitle = normalizarCampoSeo(body?.seo_title, LIMITE_TITULO_SEO, 'Título para Google')
  if ('error' in seoTitle) return NextResponse.json({ error: seoTitle.error }, { status: 400 })
  const seoDesc = normalizarCampoSeo(body?.seo_description, LIMITE_DESCRIPCION_SEO, 'Descripción para Google')
  if ('error' in seoDesc) return NextResponse.json({ error: seoDesc.error }, { status: 400 })

  if (body?.contenido !== undefined && typeof body.contenido !== 'string') {
    return NextResponse.json({ error: 'Texto no válido' }, { status: 400 })
  }
  // El texto conserva sus saltos de línea (es Markdown): solo se quitan espacios al inicio y al final
  const contenido = String(body?.contenido ?? '').replace(/\r\n/g, '\n').trim()
  if (contenido.length > LIMITE_CONTENIDO) {
    return NextResponse.json({ error: `El texto puede tener hasta ${LIMITE_CONTENIDO.toLocaleString('es-MX')} caracteres` }, { status: 400 })
  }

  const fila = {
    tipo, categoria,
    titulo: titulo.valor,
    contenido,
    seo_title: seoTitle.valor,
    seo_description: seoDesc.valor,
    activo: body?.activo !== false,
    updated_at: new Date().toISOString(),
    updated_by: adminAuth.admin.email,
  }
  const { data, error } = await supabaseAdmin
    .from('categoria_textos')
    .upsert(fila, { onConflict: 'tipo,categoria' })
    .select('tipo, categoria, titulo, contenido, seo_title, seo_description, activo, updated_at, updated_by')
    .single()
  if (error) {
    console.error('Textos de categoría:', error)
    return NextResponse.json({ error: 'No se pudo guardar el texto' }, { status: 500 })
  }

  // La siguiente visita a la página ya lee el texto nuevo
  try {
    revalidateTag(TAG_CATEGORIA_TEXTOS, { expire: 0 })
    revalidatePath(PERMITIDAS[k])
  } catch (e) {
    console.error('No se pudo refrescar la página de la categoría:', e)
  }
  return NextResponse.json(data)
}
