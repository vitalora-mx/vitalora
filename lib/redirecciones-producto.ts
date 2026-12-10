// ============================================================
// Direcciones de productos que ya no se pueden ver (SOLO SERVIDOR).
// Cuando /cosmeticos/producto/[slug] o /suplementos/producto/[slug] no encuentra
// un producto activo, en lugar de dar 404 se busca a dónde mandar:
//   1) Tabla producto_redirecciones (la llenan disparadores de la base al BORRAR
//      un producto o CAMBIARLE el slug, más las que se agregan a mano):
//      al producto destino si sigue visible; si no, a su categoría.      → permanente (308)
//   2) Producto archivado → a su categoría.                               → permanente (308)
//   3) Producto solo desactivado (puede volver) → a su categoría.         → temporal (307)
//   4) Nada de lo anterior → null (la página da 404).
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'
import { productoVisible } from '@/lib/tienda'
import { rutaCategoriaCosmetico } from '@/lib/categorias-cosmeticos'

export interface RedireccionProducto {
  destino: string
  permanente: boolean
}

type Tipo = string | null | undefined

const rutaProducto = (tipo: Tipo, slug: string) =>
  `/${tipo === 'suplemento' ? 'suplementos' : 'cosmeticos'}/producto/${slug}`

// Cosméticos: dirección propia de la subcategoría (/cosmeticos/serum). Suplementos (pausados): como antes.
const rutaCategoria = (tipo: Tipo, categoria: string | null | undefined) => {
  if (tipo !== 'suplemento') return rutaCategoriaCosmetico(categoria)
  return categoria ? `/suplementos?categoria=${encodeURIComponent(categoria)}` : '/suplementos'
}

// Slug con forma válida (evita consultas con basura en la URL)
const SLUG_VALIDO = /^[a-z0-9][a-z0-9-]{0,199}$/

export async function buscarRedireccionProducto(slug: string): Promise<RedireccionProducto | null> {
  if (!SLUG_VALIDO.test(slug)) return null
  const db = createServiceClient()

  // 1) Redirección guardada
  const { data: r, error: errR } = await db
    .from('producto_redirecciones')
    .select('tipo, destino_slug, categoria')
    .eq('slug', slug)
    .maybeSingle()
  if (errR) console.error('Redirecciones de producto: no se pudo leer', slug, errR)

  if (r) {
    if (r.destino_slug) {
      const { data: d } = await db
        .from('productos')
        .select('slug, tipo, categoria, activo')
        .eq('slug', r.destino_slug)
        .maybeSingle()
      if (d?.activo && productoVisible(d)) return { destino: rutaProducto(d.tipo, d.slug), permanente: true }
      // El destino ya no se puede ver: a su categoría (o a la guardada)
      return { destino: rutaCategoria(d?.tipo ?? r.tipo, d?.categoria ?? r.categoria), permanente: true }
    }
    return { destino: rutaCategoria(r.tipo, r.categoria), permanente: true }
  }

  // 2 y 3) El producto existe pero no está activo
  const { data: p } = await db
    .from('productos')
    .select('tipo, categoria, activo, archivado')
    .eq('slug', slug)
    .maybeSingle()
  if (p && !p.activo) {
    return { destino: rutaCategoria(p.tipo, p.categoria), permanente: !!p.archivado }
  }

  return null
}
