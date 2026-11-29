import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { cambiarInterruptor, interruptores } from '@/lib/rewards-admin'
import { REWARDS_LANZADO, REWARDS_VISIBLE } from '@/lib/rewards-config'

const PARTES = ['inscripciones', 'codigos', 'puntos']

// GET /api/admin/rewards/interruptores → estado e historial (dueño, gerente y ventas)
export async function GET(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/rewards')
  if (!adminAuth.ok) return adminAuth.response
  try {
    const rol = adminAuth.admin.rol
    return NextResponse.json({
      ...(await interruptores()),
      lanzado: REWARDS_LANZADO, visible: REWARDS_VISIBLE,
      permisos: { pausar: rol === 'dueno' || rol === 'gerente', reanudar: rol === 'dueno' },
    })
  } catch (e) {
    console.error('Rewards admin: interruptores', e)
    return NextResponse.json({ error: 'No se pudieron leer los interruptores. Mientras no se lean, el sitio los trata como en pausa.' }, { status: 500 })
  }
}

// POST { parte, pausar, motivo, eventoVisto } — pausar: dueño y gerente; reanudar: solo dueño.
export async function POST(req: NextRequest) {
  const b = await req.json().catch(() => null)
  const adminAuth = await requireAdmin(req, '/admin/rewards', { roles: b?.pausar === true ? ['dueno', 'gerente'] : ['dueno'] })
  if (!adminAuth.ok) return adminAuth.response

  const motivo = typeof b?.motivo === 'string' ? b.motivo.trim() : ''
  if (!b || !PARTES.includes(b.parte) || typeof b.pausar !== 'boolean' || (!b.pausar && !Number.isInteger(b.eventoVisto))) {
    return NextResponse.json({ error: 'Datos no válidos. Recarga la página.' }, { status: 400 })
  }
  if (motivo.length < 3 || motivo.length > 500) {
    return NextResponse.json({ error: 'El motivo debe tener entre 3 y 500 caracteres.' }, { status: 400 })
  }
  try {
    const r = await cambiarInterruptor({
      parte: b.parte, pausar: b.pausar, motivo, adminId: adminAuth.admin.id,
      eventoVisto: Number.isInteger(b.eventoVisto) ? b.eventoVisto : null,
    })
    if (!r.ok) return NextResponse.json({ error: r.error, codigo: r.codigo }, { status: r.status })
    return NextResponse.json({ ok: true })
  } catch (e) {
    console.error('Rewards admin: cambiar interruptor', b.parte, e)
    return NextResponse.json({ error: 'Error interno. Recarga la página y revisa el estado.' }, { status: 500 })
  }
}
