import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { detalleMiembro, idMiembro, movimientosDe } from '@/lib/rewards-admin'

// GET /api/admin/rewards/[id]            → detalle del miembro
// GET /api/admin/rewards/[id]?antesDe=99 → más movimientos (anteriores al 99)
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const adminAuth = await requireAdmin(req, '/admin/rewards')
  if (!adminAuth.ok) return adminAuth.response

  const id = idMiembro((await params).id)
  if (!id) return NextResponse.json({ error: 'Miembro no válido.' }, { status: 400 })
  const antesDe = new URL(req.url).searchParams.get('antesDe')
  try {
    if (antesDe !== null) {
      const desde = idMiembro(antesDe)
      if (!desde) return NextResponse.json({ error: 'Página no válida.' }, { status: 400 })
      return NextResponse.json(await movimientosDe(id, desde))
    }
    const detalle = await detalleMiembro(id)
    if (!detalle) return NextResponse.json({ error: 'Miembro no encontrado.' }, { status: 404 })
    const rol = adminAuth.admin.rol
    return NextResponse.json({
      ...detalle,
      permisos: { ajustar: rol === 'dueno', suspender: rol === 'dueno' || rol === 'gerente', reactivar: rol === 'dueno' },
    })
  } catch (e) {
    console.error('Rewards admin: detalle', id, e)
    return NextResponse.json({ error: 'No se pudo cargar el miembro.' }, { status: 500 })
  }
}
