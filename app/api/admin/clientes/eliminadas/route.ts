import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { borrarFotosPendientes, listaEliminadas } from '@/lib/cuentas'

export const maxDuration = 60

// GET /api/admin/clientes/eliminadas → folios (solo dueño)
export async function GET(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/clientes', { roles: ['dueno'] })
  if (!adminAuth.ok) return adminAuth.response
  try {
    return NextResponse.json({ cuentas: await listaEliminadas() })
  } catch (e) {
    console.error('Cuentas: lista de eliminadas', e)
    return NextResponse.json({ error: 'No se pudo cargar la lista.' }, { status: 500 })
  }
}

// POST /api/admin/clientes/eliminadas { folio } → reintenta borrar las fotos pendientes
export async function POST(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/clientes', { roles: ['dueno'] })
  if (!adminAuth.ok) return adminAuth.response
  const b = await req.json().catch(() => null)
  if (!Number.isSafeInteger(b?.folio) || b.folio <= 0) return NextResponse.json({ error: 'Folio no válido.' }, { status: 400 })
  try {
    return NextResponse.json({ ok: true, fotosPendientes: await borrarFotosPendientes(b.folio) })
  } catch (e) {
    console.error('Cuentas: reintento de fotos', b.folio, e)
    return NextResponse.json({ error: 'No se pudieron borrar las fotos. Intenta más tarde.' }, { status: 500 })
  }
}
