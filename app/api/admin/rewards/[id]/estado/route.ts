import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { cambiarEstadoMiembro, idMiembro } from '@/lib/rewards-admin'

// POST /api/admin/rewards/[id]/estado  { estado: 'suspendido' | 'activo', motivo }
// Suspender: dueño y gerente. Reactivar: solo dueño. No manda correo.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const b = await req.json().catch(() => null)
  const adminAuth = await requireAdmin(req, '/admin/rewards', { roles: b?.estado === 'suspendido' ? ['dueno', 'gerente'] : ['dueno'] })
  if (!adminAuth.ok) return adminAuth.response

  const miembroId = idMiembro((await params).id)
  const motivo = typeof b?.motivo === 'string' ? b.motivo.trim() : ''
  if (!miembroId || (b?.estado !== 'activo' && b?.estado !== 'suspendido')) {
    return NextResponse.json({ error: 'Datos no válidos. Recarga la página.' }, { status: 400 })
  }
  if (motivo.length < 3 || motivo.length > 500) {
    return NextResponse.json({ error: 'El motivo debe tener entre 3 y 500 caracteres.' }, { status: 400 })
  }
  try {
    const r = await cambiarEstadoMiembro({ miembroId, estado: b.estado, motivo, adminId: adminAuth.admin.id })
    if (!r.ok) return NextResponse.json({ error: r.error, codigo: r.codigo }, { status: r.status })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Rewards admin: estado', miembroId, e)
    return NextResponse.json({ error: 'Error interno. Recarga la página y revisa el estado.' }, { status: 500 })
  }
}
