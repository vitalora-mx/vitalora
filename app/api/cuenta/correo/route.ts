import { NextRequest, NextResponse } from 'next/server'
import { origenValido } from '@/lib/cliente-auth'
import { confirmarCambioCorreo, cancelarCambioCorreo } from '@/lib/cuenta-seguridad'

// POST — enlaces de los correos de cambio de correo (no piden sesión: el enlace es la prueba).
// { token } confirma desde el correo nuevo; { cancelar } cancela desde el correo anterior.
// Es POST (con botón en la página) para que los revisores de enlaces de los correos no lo usen solos.
export async function POST(req: NextRequest) {
  if (!origenValido(req)) return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 })
  const body = await req.json().catch(() => ({}))
  const r = body?.cancelar
    ? await cancelarCambioCorreo(req, body.cancelar)
    : await confirmarCambioCorreo(req, body?.token)
  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
  return NextResponse.json(r)
}
