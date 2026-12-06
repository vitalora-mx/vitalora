import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { productoVisible } from '@/lib/tienda'
import { normalizar } from '@/lib/busqueda'
import { buscarProductos, type MarcaBuscable } from '@/lib/busqueda-tolerante'
import { compararNombre } from '@/lib/orden'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Límites de seguridad de la búsqueda
const MAX_LARGO_BUSQUEDA = 60
// (MAX_PALABRAS = 8 en lib/busqueda.ts; MAX_TERMINOS = 15 por palabra en lib/sinonimos.ts)

// GET /api/tienda/buscar?q=texto → { productos, correccion }
// Un producto aparece si CADA palabra (o un sinónimo suyo) está en sus campos, en cualquier orden.
// Las marcas se reconocen juntas, separadas o por sus alias (tabla marca_alias); si no hay
// resultados se corrigen las palabras mal escritas y `correccion` trae el texto corregido
// (para el "¿Quisiste decir …?" de /buscar). Detalle en lib/busqueda-tolerante.ts.
export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url)
  const q = (searchParams.get('q') || '').trim().slice(0, MAX_LARGO_BUSQUEDA)
  const vacio = { productos: [], correccion: null }

  if (q.length < 2) return NextResponse.json(vacio)

  // Una sola consulta ligera con los campos de búsqueda de los productos activos, y los alias
  const [{ data: candidatos, error: err1 }, { data: alias, error: errAlias }] = await Promise.all([
    supabase
      .from('productos')
      .select('id, nombre, marca, sku, categoria, tipo, descripcion, ingredientes')
      .eq('activo', true)
      .or('archivado.is.null,archivado.eq.false'),
    supabase.from('marca_alias').select('alias, marcas(nombre)'),
  ])

  if (err1) {
    console.error('Error en búsqueda:', err1)
    return NextResponse.json({ error: 'Error en la búsqueda' }, { status: 500 })
  }
  // Sin alias la búsqueda sigue funcionando (solo no reconoce esos nombres)
  if (errAlias) console.error('Búsqueda: no se pudieron leer los alias de marca:', errAlias)

  const visibles = (candidatos || []).filter(productoVisible)

  // Marcas de los productos visibles, cada una con sus alias
  const marcas = new Map<string, MarcaBuscable>()
  for (const p of visibles) {
    const nombre = String(p.marca || '').trim()
    if (nombre && !marcas.has(normalizar(nombre))) marcas.set(normalizar(nombre), { nombre, alias: [] })
  }
  for (const a of (alias || []) as { alias: string; marcas: { nombre: string } | { nombre: string }[] | null }[]) {
    const marca = Array.isArray(a.marcas) ? a.marcas[0] : a.marcas
    const destino = marca && marcas.get(normalizar(String(marca.nombre).trim()))
    if (destino) destino.alias.push(a.alias)
  }

  const { rango, correccion } = buscarProductos(q, visibles, Array.from(marcas.values()))
  const ids = Array.from(rango.keys())
  if (ids.length === 0) return NextResponse.json(vacio)

  // Traer los productos completos (con imagenes y variantes) de los ids encontrados
  const { data: completos, error: err2 } = await supabase
    .from('productos')
    .select('*, producto_imagenes(*), producto_variantes(*, variante_imagenes(*))')
    .in('id', ids)
    .eq('activo', true)

  if (err2) {
    console.error('Error en búsqueda:', err2)
    return NextResponse.json({ error: 'Error en la búsqueda' }, { status: 500 })
  }

  const productos = (completos || [])
    .filter(productoVisible)
    .sort((a, b) => (rango.get(a.id)! - rango.get(b.id)!) || compararNombre(String(a.nombre), String(b.nombre)) || a.id - b.id)
  return NextResponse.json({ productos, correccion })
}
