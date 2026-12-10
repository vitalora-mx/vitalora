// ============================================================
// Cambiar contraseña y correo de una cuenta (SOLO SERVIDOR).
// Lo usan Mi cuenta (clientes) y Mi cuenta del panel (equipo): es la misma cuenta
// de Supabase Auth, así que las reglas son las mismas.
//
// Contraseña: pide la actual, cierra las demás sesiones y avisa por correo.
// Correo: pide la contraseña; manda un enlace de confirmación al correo NUEVO y un aviso
//   con enlace para cancelar al ANTERIOR (tabla cambios_correo, solo hashes de los enlaces).
//   Al confirmar se cambia en Supabase Auth y la base alinea sus copias del correo
//   (RPC cuenta_sincronizar_correo: admin_usuarios, pedidos en curso, embajadora,
//   enlaces de recuperación). Pedidos, facturas, Rewards, reseñas y direcciones van
//   por user_id y no cambian.
// ============================================================
import crypto from 'crypto'
import type { SupabaseClient } from '@supabase/supabase-js'
import { createServiceClient, createLoginClient } from '@/lib/supabase/service'
import { permitirClave, permitirIp, hashClave, ipDe } from '@/lib/limites'
import { esCorreoValido } from '@/lib/facturas'
import {
  enviarPasswordCambiada, enviarConfirmarCorreoNuevo, enviarAvisoCambioSolicitado, enviarCorreoCambiado,
} from '@/lib/correo-seguridad'

export const PASSWORD_MIN = 8
export const PASSWORD_MAX = 72
const CAMBIO_CORREO_MS = 60 * 60 * 1000 // 1 hora

export type Resultado<T = object> = ({ ok: true } & T) | { ok: false; status: number; error: string }

const falla = (status: number, error: string) => ({ ok: false as const, status, error })
const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex')

// Enlaces de los correos: en producción siempre el dominio; en local, el servidor local
export function baseUrl(req: Request): string {
  return process.env.NODE_ENV === 'production' ? 'https://vitalora.com.mx' : new URL(req.url).origin
}

// Revisa la contraseña con un cliente aparte (no toca las cookies de la sesión)
// y cierra enseguida la sesión que abre la prueba.
async function passwordCorrecta(email: string, password: string): Promise<boolean> {
  const cliente = createLoginClient()
  const { data, error } = await cliente.auth.signInWithPassword({ email, password })
  if (error || !data.session) return false
  await cliente.auth.signOut({ scope: 'local' }).catch(() => {})
  return true
}

// Límite de intentos con la contraseña actual: 5 por hora y 20 por día por cuenta; 20/60 por IP
async function verificarConLimite(req: Request, userId: string, email: string, password: string): Promise<Resultado> {
  if (!(await permitirIp(req, 'cuenta-verificar', 20, 60)) || !(await permitirClave(`cuenta-verificar:${hashClave(userId)}`, 5, 20))) {
    return falla(429, 'Demasiados intentos. Espera un rato e inténtalo de nuevo.')
  }
  if (!(await passwordCorrecta(email, password))) return falla(400, 'Tu contraseña actual no es correcta.') // 400 y no 401: en la tienda un 401 cierra la sesión
  return { ok: true }
}

// Bitácora y limpieza de dispositivos de confianza para cuentas del panel (no hace nada con clientes)
async function registrarEventoAdmin(userId: string, tipo: string, req: Request, detalle: Record<string, unknown> = {}) {
  const db = createServiceClient()
  const { data: admin } = await db.from('admin_usuarios').select('id').eq('id', userId).maybeSingle()
  if (!admin) return
  const ip = hashClave(ipDe(req))
  const [ev, limpiar] = await Promise.all([
    db.from('admin_eventos_seguridad').insert({ admin_id: userId, tipo, detalle, ip }),
    db.rpc('admin_limpiar_2fa', { p_admin: userId, p_codigos: false }),
  ])
  if (ev.error) console.error('Seguridad: no se guardó el evento', tipo, ev.error)
  if (limpiar.error) console.error('Seguridad: no se quitaron los dispositivos de confianza', limpiar.error)
}

// ── Contraseña ────────────────────────────────────────────────────────────────

export async function cambiarPassword(p: {
  req: Request
  userId: string
  email: string
  actual: unknown
  nueva: unknown
  confirmacion: unknown
  // Cliente con la sesión de quien llama (cookies de la tienda o del panel)
  sesion: { auth: Pick<SupabaseClient['auth'], 'updateUser' | 'signOut'> }
}): Promise<Resultado<{ sesionCerrada: boolean }>> {
  const actual = typeof p.actual === 'string' ? p.actual : ''
  const nueva = typeof p.nueva === 'string' ? p.nueva : ''
  if (!actual || !nueva) return falla(400, 'Escribe tu contraseña actual y la nueva.')
  if (nueva.length < PASSWORD_MIN) return falla(400, `La contraseña nueva debe tener al menos ${PASSWORD_MIN} caracteres.`)
  if (nueva.length > PASSWORD_MAX) return falla(400, `La contraseña nueva es demasiado larga (máximo ${PASSWORD_MAX} caracteres).`)
  if (p.confirmacion !== nueva) return falla(400, 'Las contraseñas nuevas no coinciden. Escríbela igual en los dos campos.')
  if (nueva === actual) return falla(400, 'La contraseña nueva debe ser distinta de la actual.')

  const v = await verificarConLimite(p.req, p.userId, p.email, actual)
  if (!v.ok) return v

  // Se cambia con la propia sesión: así sigue abierta y luego se cierran las demás.
  // (Cambiarla con la llave de servicio cierra TODAS las sesiones, también esta.)
  const db = createServiceClient()
  let sesionCerrada = false
  const { error } = await p.sesion.auth.updateUser({ password: nueva })
  if (!error) {
    const { error: errSalir } = await p.sesion.auth.signOut({ scope: 'others' })
    if (errSalir) console.error('Seguridad: no se cerraron las otras sesiones:', errSalir)
  } else {
    // Respaldo (por ejemplo, si Supabase pide volver a autenticarse): cambia la contraseña y cierra todas
    console.error('Seguridad: updateUser rechazó el cambio de contraseña, se usa el respaldo:', error.message)
    const { error: err2 } = await db.auth.admin.updateUserById(p.userId, { password: nueva })
    if (err2) {
      console.error('Seguridad: no se pudo cambiar la contraseña:', err2)
      return falla(500, 'No se pudo cambiar la contraseña. Inténtalo de nuevo.')
    }
    sesionCerrada = true
  }

  // Un enlace de recuperación pendiente ya no debe servir
  await db.from('password_reset_tokens').update({ usado: true }).eq('email', p.email.toLowerCase()).eq('usado', false)
  await registrarEventoAdmin(p.userId, 'password_cambiada', p.req)
  await enviarPasswordCambiada({ email: p.email, base: baseUrl(p.req) })
  return { ok: true, sesionCerrada }
}

// ── Correo ───────────────────────────────────────────────────────────────────

export async function cambioCorreoPendiente(userId: string): Promise<{ email_nuevo: string; expira_at: string } | null> {
  const { data } = await createServiceClient()
    .from('cambios_correo')
    .select('email_nuevo, expira_at')
    .eq('user_id', userId)
    .eq('estado', 'pendiente')
    .gt('expira_at', new Date().toISOString())
    .order('id', { ascending: false })
    .limit(1)
    .maybeSingle()
  return data ?? null
}

export async function solicitarCambioCorreo(p: {
  req: Request
  userId: string
  emailActual: string
  nuevo: unknown
  password: unknown
}): Promise<Resultado<{ email: string }>> {
  const nuevo = typeof p.nuevo === 'string' ? p.nuevo.trim().toLowerCase() : ''
  const password = typeof p.password === 'string' ? p.password : ''
  const actual = p.emailActual.toLowerCase()
  if (!esCorreoValido(nuevo)) return falla(400, 'Escribe un correo válido.')
  if (nuevo === actual) return falla(400, 'Ese ya es el correo de tu cuenta.')
  if (!password) return falla(400, 'Escribe tu contraseña actual para confirmar que eres tú.')

  if (!(await permitirClave(`cambio-correo:${hashClave(p.userId)}`, 3, 5))) {
    return falla(429, 'Ya pediste varios cambios de correo. Espera un rato e inténtalo de nuevo.')
  }
  const v = await verificarConLimite(p.req, p.userId, actual, password)
  if (!v.ok) return v

  const db = createServiceClient()
  const { data: otro, error: errOtro } = await db.rpc('usuario_por_correo', { p_email: nuevo })
  if (errOtro) {
    console.error('Seguridad: no se pudo revisar el correo nuevo:', errOtro)
    return falla(500, 'No se pudo pedir el cambio. Inténtalo de nuevo.')
  }
  if (otro) return falla(409, 'Ese correo ya está en uso en otra cuenta.')

  // Solo un cambio pendiente por cuenta: el anterior deja de servir
  await db.from('cambios_correo')
    .update({ estado: 'reemplazado', resuelto_at: new Date().toISOString() })
    .eq('user_id', p.userId).eq('estado', 'pendiente')

  const token = crypto.randomBytes(32).toString('hex')
  const cancelar = crypto.randomBytes(32).toString('hex')
  const { data: fila, error } = await db.from('cambios_correo').insert({
    user_id: p.userId,
    email_anterior: actual,
    email_nuevo: nuevo,
    token_hash: sha256(token),
    cancelar_hash: sha256(cancelar),
    expira_at: new Date(Date.now() + CAMBIO_CORREO_MS).toISOString(),
  }).select('id').single()
  if (error || !fila) {
    console.error('Seguridad: no se guardó el cambio de correo:', error)
    return falla(500, 'No se pudo pedir el cambio. Inténtalo de nuevo.')
  }

  const base = baseUrl(p.req)
  const enviado = await enviarConfirmarCorreoNuevo({ email: nuevo, enlace: `${base}/cuenta/correo?token=${token}` })
  if (!enviado) {
    await db.from('cambios_correo').update({ estado: 'cancelado', resuelto_at: new Date().toISOString() }).eq('id', fila.id)
    return falla(502, 'No pudimos mandar el correo de confirmación. Revisa la dirección e inténtalo de nuevo.')
  }
  await enviarAvisoCambioSolicitado({ email: actual, nuevo, enlaceCancelar: `${base}/cuenta/correo?cancelar=${cancelar}` })
  return { ok: true, email: nuevo }
}

const ENLACE_NO_VALIDO = 'Este enlace ya no sirve: el cambio ya se confirmó, se canceló, se reemplazó por otro o venció.'

export async function cancelarCambioCorreo(req: Request, enlace: unknown): Promise<Resultado> {
  if (!(await permitirIp(req, 'cambio-correo-enlace', 20, 60))) return falla(429, 'Demasiados intentos. Espera un momento.')
  const valor = typeof enlace === 'string' ? enlace.trim() : ''
  if (!/^[0-9a-f]{64}$/.test(valor)) return falla(400, ENLACE_NO_VALIDO)
  const { data } = await createServiceClient().from('cambios_correo')
    .update({ estado: 'cancelado', resuelto_at: new Date().toISOString() })
    .eq('cancelar_hash', sha256(valor)).eq('estado', 'pendiente')
    .select('id').maybeSingle()
  return data ? { ok: true } : falla(400, ENLACE_NO_VALIDO)
}

export async function confirmarCambioCorreo(req: Request, enlace: unknown): Promise<Resultado<{ email: string }>> {
  if (!(await permitirIp(req, 'cambio-correo-enlace', 20, 60))) return falla(429, 'Demasiados intentos. Espera un momento.')
  const valor = typeof enlace === 'string' ? enlace.trim() : ''
  if (!/^[0-9a-f]{64}$/.test(valor)) return falla(400, ENLACE_NO_VALIDO)

  const db = createServiceClient()
  const ahora = new Date().toISOString()
  // Reclamar el enlace: solo una petición puede usarlo
  const { data: c } = await db.from('cambios_correo')
    .update({ estado: 'confirmado', resuelto_at: ahora })
    .eq('token_hash', sha256(valor)).eq('estado', 'pendiente').gt('expira_at', ahora)
    .select('id, user_id, email_anterior, email_nuevo').maybeSingle()
  if (!c) return falla(400, ENLACE_NO_VALIDO)

  const marcar = (estado: 'pendiente' | 'cancelado') =>
    db.from('cambios_correo').update({ estado, resuelto_at: estado === 'pendiente' ? null : new Date().toISOString() }).eq('id', c.id)

  const { data: u } = await db.auth.admin.getUserById(c.user_id)
  if (!u?.user || (u.user.email ?? '').toLowerCase() !== c.email_anterior) {
    await marcar('cancelado')
    return falla(409, 'Tu cuenta cambió desde que pediste esto. Pide el cambio de correo otra vez.')
  }
  const { data: otro } = await db.rpc('usuario_por_correo', { p_email: c.email_nuevo })
  if (otro) {
    await marcar('cancelado')
    return falla(409, 'Ese correo ya lo usa otra cuenta. Pide el cambio con otro correo.')
  }

  const { error } = await db.auth.admin.updateUserById(c.user_id, { email: c.email_nuevo, email_confirm: true })
  if (error) {
    console.error('Seguridad: no se pudo cambiar el correo en Auth:', error)
    await marcar('pendiente')
    return falla(500, 'No se pudo cambiar el correo. Inténtalo de nuevo con el mismo enlace.')
  }

  // La cuenta ya tiene el correo nuevo; si esto falla, queda en el registro para corregirlo a mano
  const { error: errSync } = await db.rpc('cuenta_sincronizar_correo', {
    p_user: c.user_id, p_anterior: c.email_anterior, p_nuevo: c.email_nuevo,
  })
  if (errSync) console.error('Seguridad: correo cambiado en Auth pero no en las tablas (cambio', c.id, '):', errSync)

  await registrarEventoAdmin(c.user_id, 'correo_cambiado', req)
  await enviarCorreoCambiado({ email: c.email_anterior, nuevo: c.email_nuevo })
  return { ok: true, email: c.email_nuevo }
}
