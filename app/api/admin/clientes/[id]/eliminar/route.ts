import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { borrarFotosPendientes, eliminarCuenta, UUID } from '@/lib/cuentas'
import { enviarCuentaEliminada } from '@/lib/correo-cuenta'

export const maxDuration = 60

// POST /api/admin/clientes/[id]/eliminar (solo dueño). NO se puede deshacer.
// Body: { correo, fecha: 'AAAA-MM-DD', huella, clave, identidad: true, condonar?, borrarResenas? }
// La base hace todo en un solo cambio. Repetir la misma clave no duplica nada ni reenvía el correo.
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const adminAuth = await requireAdmin(req, '/admin/clientes', { roles: ['dueno'] })
  if (!adminAuth.ok) return adminAuth.response

  const { id } = await params
  const b = await req.json().catch(() => null)
  const fechaOk = typeof b?.fecha === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(b.fecha)
    && !isNaN(Date.parse(b.fecha)) && new Date(b.fecha).toISOString().slice(0, 10) === b.fecha
  if (!UUID.test(id) || !b || !fechaOk || typeof b.correo !== 'string' || !b.correo.trim()
      || typeof b.huella !== 'string' || !/^[0-9a-f]{32}$/.test(b.huella) || typeof b.clave !== 'string' || !UUID.test(b.clave)) {
    return NextResponse.json({ error: 'Datos no válidos. Revisa la fecha y el correo.' }, { status: 400 })
  }
  if (b.identidad !== true) return NextResponse.json({ error: 'Confirma que verificaste la identidad de la persona.' }, { status: 400 })

  let r: Awaited<ReturnType<typeof eliminarCuenta>>
  try {
    r = await eliminarCuenta({
      userId: id, adminId: adminAuth.admin.id, correo: b.correo, fecha: b.fecha, huella: b.huella, clave: b.clave,
      condonar: b.condonar === true, borrarResenas: b.borrarResenas === true,
    })
  } catch (e) {
    console.error('Cuentas: eliminación', e)
    return NextResponse.json({ error: 'Error interno: no se sabe si se completó. Puedes reintentar sin recargar; no se duplica.' }, { status: 500 })
  }
  if (!r.ok) return NextResponse.json({ error: r.error, codigo: r.codigo }, { status: r.status })

  // La cuenta ya se eliminó. Primero el correo: es lo único que no se puede reintentar después.
  const c = r.cuenta
  let correo: 'enviado' | 'fallo' | 'desconocido' = 'desconocido'
  if (!c.repetido && c.email) {
    correo = await enviarCuentaEliminada({
      email: c.email, nombre: c.nombre ?? null, folio: c.folio, pedidos: c.pedidos ?? 0, resenas: c.resenas ?? 0, archivos: c.archivos ?? 0, miembro: !!c.miembro,
    }) ? 'enviado' : 'fallo'
  }
  let fotosPendientes: number | null = null
  try {
    fotosPendientes = await borrarFotosPendientes(c.folio)
  } catch (e) {
    console.error('Cuentas: fotos del folio', c.folio, e)
  }
  return NextResponse.json({ ok: true, folio: c.folio, repetido: c.repetido, correo, fotosPendientes })
}
