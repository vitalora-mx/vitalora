import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { listaMiembros, resumenYAlertas, MIEMBROS_POR_PAGINA } from '@/lib/rewards-admin'

// GET /api/admin/rewards?buscar=&estado=&pagina=1 → lista de miembros.
// Con resumen=1 agrega el resumen del programa y las alertas (dueño, gerente y ventas).
export async function GET(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/rewards')
  if (!adminAuth.ok) return adminAuth.response

  const q = new URL(req.url).searchParams
  const buscar = (q.get('buscar') ?? '').trim().slice(0, 100)
  const estado = q.get('estado') ?? 'todos'
  const pagina = Number(q.get('pagina') ?? 1)
  if (!['todos', 'activo', 'suspendido', 'eliminado'].includes(estado) || !Number.isInteger(pagina) || pagina < 1 || pagina > 10000) {
    return NextResponse.json({ error: 'Filtro no válido.' }, { status: 400 })
  }
  try {
    const [lista, extra] = await Promise.all([
      listaMiembros({ buscar, estado, pagina }),
      q.get('resumen') === '1' ? resumenYAlertas() : null,
    ])
    return NextResponse.json({ ...lista, porPagina: MIEMBROS_POR_PAGINA, ...(extra ?? {}) })
  } catch (e) {
    console.error('Rewards admin: lista', e)
    return NextResponse.json({ error: 'No se pudo cargar Rewards.' }, { status: 500 })
  }
}
