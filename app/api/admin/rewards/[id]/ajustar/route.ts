import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { ajustarPuntos, idMiembro } from '@/lib/rewards-admin'
import { contactoMiembro } from '@/lib/rewards-ganancias'
import { enviarAjusteManual } from '@/lib/correo-rewards'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

// POST /api/admin/rewards/[id]/ajustar (solo dueño)
// Body: { puntos, motivo, nota?, saldoVisto, clave, permitirNegativo?, avisar? }
//  - motivo: lo ve el cliente en Mi cuenta. nota: solo el admin.
//  - clave: uuid por ajuste; repetirla no duplica el movimiento ni el correo.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const adminAuth = await requireAdmin(req, '/admin/rewards', { roles: ['dueno'] })
  if (!adminAuth.ok) return adminAuth.response

  const miembroId = idMiembro((await params).id)
  const b = await req.json().catch(() => null)
  const texto = (v: unknown) => (typeof v === 'string' ? v.trim() : '')
  if (!miembroId || !b || !Number.isInteger(b.puntos) || !Number.isInteger(b.saldoVisto)
      || typeof b.clave !== 'string' || !UUID.test(b.clave)) {
    return NextResponse.json({ error: 'Datos no válidos. Recarga la página.' }, { status: 400 })
  }
  const motivo = texto(b.motivo)
  const nota = texto(b.nota)
  if (b.puntos === 0 || Math.abs(b.puntos) > 5000) return NextResponse.json({ error: 'Escribe un número entero de puntos, distinto de 0 y de máximo 5,000.' }, { status: 400 })
  if (motivo.length < 3 || motivo.length > 500 || nota.length > 500) {
    return NextResponse.json({ error: 'El motivo debe tener entre 3 y 500 caracteres (la nota interna, máximo 500).' }, { status: 400 })
  }

  try {
    const r = await ajustarPuntos({
      miembroId, puntos: b.puntos, motivo, nota, adminId: adminAuth.admin.id,
      saldoVisto: b.saldoVisto, clave: b.clave, permitirNegativo: b.permitirNegativo === true,
    })
    if (!r.ok) return NextResponse.json({ error: r.error, codigo: r.codigo }, { status: r.status })

    // Correo solo si se pidió y solo la primera vez. Si falla, el ajuste ya quedó hecho.
    let correo: 'no' | 'enviado' | 'fallo' = 'no'
    if (b.avisar === true && !r.repetido) {
      try {
        const contacto = await contactoMiembro(miembroId)
        correo = contacto && await enviarAjusteManual({ email: contacto.email, nombre: contacto.nombre, puntos: b.puntos, motivo, saldo: r.saldo }) ? 'enviado' : 'fallo'
      } catch (e) {
        console.error('Rewards admin: correo de ajuste', miembroId, e)
        correo = 'fallo'
      }
    }
    return NextResponse.json({ ok: true, saldo: r.saldo, repetido: r.repetido, correo })
  } catch (e) {
    console.error('Rewards admin: ajuste', miembroId, e)
    return NextResponse.json({ error: 'Error interno. Recarga la página y revisa los movimientos antes de volver a intentarlo.' }, { status: 500 })
  }
}
