import { NextRequest, NextResponse } from 'next/server'
import { requireAdmin, crearClienteAuthAdmin } from '@/lib/admin-auth'
import { origenValido } from '@/lib/cliente-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { cambiarPassword, solicitarCambioCorreo, cambioCorreoPendiente } from '@/lib/cuenta-seguridad'

// Mi cuenta del panel: cualquier admin activo, solo sobre su propia cuenta.

export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req)
  if (!auth.ok) return auth.response
  return NextResponse.json({ usuario: auth.admin, pendiente: await cambioCorreoPendiente(auth.admin.id) })
}

// PUT — { nombre }
export async function PUT(req: NextRequest) {
  if (!origenValido(req)) return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 })
  const auth = await requireAdmin(req)
  if (!auth.ok) return auth.response
  const body = await req.json().catch(() => ({}))
  const nombre = typeof body?.nombre === 'string' ? body.nombre.trim().replace(/\s+/g, ' ').slice(0, 100) : ''
  if (nombre.length < 2) return NextResponse.json({ error: 'Escribe tu nombre (al menos 2 letras).' }, { status: 400 })

  const { error } = await createServiceClient().from('admin_usuarios').update({ nombre }).eq('id', auth.admin.id)
  if (error) {
    console.error('Mi cuenta (panel): no se guardó el nombre:', error)
    return NextResponse.json({ error: 'No se pudo guardar el nombre.' }, { status: 500 })
  }
  return NextResponse.json({ ok: true, nombre })
}

// POST — { accion: 'password', actual, nueva, confirmacion } | { accion: 'correo', nuevo, password }
export async function POST(req: NextRequest) {
  if (!origenValido(req)) return NextResponse.json({ error: 'Origen no permitido.' }, { status: 403 })
  const auth = await requireAdmin(req)
  if (!auth.ok) return auth.response
  const body = await req.json().catch(() => ({}))
  const { id, email } = auth.admin

  const r = body?.accion === 'password'
    ? await cambiarPassword({
        req, userId: id, email, actual: body.actual, nueva: body.nueva, confirmacion: body.confirmacion,
        sesion: await crearClienteAuthAdmin(),
      })
    : body?.accion === 'correo'
      ? await solicitarCambioCorreo({ req, userId: id, emailActual: email, nuevo: body.nuevo, password: body.password })
      : { ok: false as const, status: 400, error: 'Acción no válida' }

  if (!r.ok) return NextResponse.json({ error: r.error }, { status: r.status })
  return NextResponse.json(r)
}
