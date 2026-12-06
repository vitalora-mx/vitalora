import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/admin-auth'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Alias de marca para el buscador de la tienda: otras formas en que la gente escribe una marca
// ("klairs" → DEAR KLAIRS, "equal berry" → Eqqual Berry). Los usa /api/tienda/buscar.
// Mismo permiso que Productos.

// GET — marcas activas con sus alias
export async function GET(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/productos')
  if (!adminAuth.ok) return adminAuth.response

  const [marcas, alias] = await Promise.all([
    supabaseAdmin.from('marcas').select('id, nombre, tipo').eq('activa', true).order('nombre', { ascending: true }),
    supabaseAdmin.from('marca_alias').select('id, marca_id, alias').order('alias', { ascending: true }),
  ])
  if (marcas.error || alias.error) {
    console.error('Alias de marca:', marcas.error || alias.error)
    return NextResponse.json({ error: 'No se pudieron cargar las marcas' }, { status: 500 })
  }
  return NextResponse.json({ marcas: marcas.data, alias: alias.data })
}

// POST { marca_id, alias } — agregar un alias
export async function POST(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/productos')
  if (!adminAuth.ok) return adminAuth.response

  const body = await req.json().catch(() => null)
  const marcaId = Number(body?.marca_id)
  const alias = String(body?.alias ?? '').trim().replace(/\s+/g, ' ').toLowerCase()
  if (!Number.isInteger(marcaId) || marcaId <= 0) return NextResponse.json({ error: 'Marca no válida' }, { status: 400 })
  if (alias.length < 2 || alias.length > 40) return NextResponse.json({ error: 'El alias debe tener de 2 a 40 caracteres' }, { status: 400 })

  const { data, error } = await supabaseAdmin
    .from('marca_alias')
    .insert({ marca_id: marcaId, alias })
    .select('id, marca_id, alias')
    .single()
  if (error) {
    if (error.code === '23505') return NextResponse.json({ error: 'Esa marca ya tiene ese alias' }, { status: 409 })
    if (error.code === '23503') return NextResponse.json({ error: 'La marca no existe' }, { status: 400 })
    console.error('Alias de marca:', error)
    return NextResponse.json({ error: 'No se pudo guardar el alias' }, { status: 500 })
  }
  return NextResponse.json(data)
}

// DELETE ?id= — quitar un alias
export async function DELETE(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/productos')
  if (!adminAuth.ok) return adminAuth.response

  const id = Number(new URL(req.url).searchParams.get('id'))
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'ID requerido' }, { status: 400 })

  const { error } = await supabaseAdmin.from('marca_alias').delete().eq('id', id)
  if (error) {
    console.error('Alias de marca:', error)
    return NextResponse.json({ error: 'No se pudo quitar el alias' }, { status: 500 })
  }
  return NextResponse.json({ success: true })
}
