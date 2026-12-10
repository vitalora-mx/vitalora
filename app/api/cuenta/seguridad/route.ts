import { NextRequest, NextResponse } from 'next/server'
import { requireCliente, crearClienteAuthCliente } from '@/lib/cliente-auth'
import { cambiarPassword, solicitarCambioCorreo, cambioCorreoPendiente } from '@/lib/cuenta-seguridad'

// GET — cambio de correo pendiente de confirmar (si hay)
export async function GET(req: NextRequest) {
  const auth = await requireCliente(req)
  if (!auth.ok) return auth.response
  return NextResponse.json({ pendiente: await cambioCorreoPendiente(auth.cliente.id) })
}

// POST — { accion: 'password', actual, nueva, confirmacion } | { accion: 'correo', nuevo, password }
export async function POST(req: NextRequest) {
  const auth = await requireCliente(req)
  if (!auth.ok) return auth.response
  const body = await req.json().catch(() => ({}))
  const { id, email } = auth.cliente

  const r = body?.accion === 'password'
    ? await cambiarPassword({
        req, userId: id, email, actual: body.actual, nueva: body.nueva, confirmacion: body.confirmacion,
        sesion: await crearClienteAuthCliente(),
      })
    : body?.accion === 'correo'
      ? await solicitarCambioCorreo({ req, userId: id, emailActual: email, nuevo: body.nuevo, password: body.password })
      : { ok: false as const, status: 400, error: 'Acción no válida' }

  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
  return NextResponse.json(r)
}
