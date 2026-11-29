import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { revisarCuenta, UUID } from '@/lib/cuentas'

// GET /api/admin/clientes/[id] → revisión para eliminar la cuenta (solo dueño). No cambia nada.
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const adminAuth = await requireAdmin(req, '/admin/clientes', { roles: ['dueno'] })
  if (!adminAuth.ok) return adminAuth.response
  const { id } = await params
  if (!UUID.test(id)) return NextResponse.json({ error: 'Cuenta no válida.' }, { status: 400 })
  try {
    const r = await revisarCuenta(id, adminAuth.admin.id)
    if (!r.ok) return NextResponse.json({ error: r.status === 500 ? 'No se pudo revisar la cuenta.' : r.error, codigo: r.codigo }, { status: r.status })
    return NextResponse.json({ revision: r.revision, resenas: r.resenas })
  } catch (e) {
    console.error('Cuentas: revisión', e)
    return NextResponse.json({ error: 'No se pudo revisar la cuenta.' }, { status: 500 })
  }
}
