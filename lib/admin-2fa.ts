// ============================================================
// Verificación en dos pasos del panel (SOLO SERVIDOR).
// - El autenticador (TOTP: Google Authenticator o similar) es el MFA de Supabase Auth:
//   al verificar el código, la sesión sube a "aal2" (va dentro del token, firmado por Supabase).
// - Interruptor: variable ADMIN_DOS_PASOS=activa (Vercel o .env.local). Sin ella, el panel
//   funciona como antes y no se pide nada. Para apagarla rápido: quitarla y volver a desplegar.
// - Obligatoria para dueño y gerente; editor y ventas pueden activarla en Mi cuenta.
// - "Confiar en este dispositivo 30 días": cookie httpOnly con un valor al azar; la base guarda
//   solo su hash (admin_dispositivos_confiables). La contraseña se sigue pidiendo.
// - Códigos de respaldo: 10, de un solo uso, guardados con scrypt (lento y con sal propia).
//   Usar uno quita el autenticador y obliga a registrar uno nuevo en ese momento.
// ============================================================
import crypto from 'crypto'
import { promisify } from 'util'
import { cookies } from 'next/headers'
import type { User } from '@supabase/supabase-js'
import { createServiceClient } from '@/lib/supabase/service'
import { hashClave, ipDe } from '@/lib/limites'
import type { RolAdmin } from '@/lib/admin-permisos'

export type PasoDosPasos = 'listo' | 'codigo' | 'inscribir'

export const ROLES_2FA_OBLIGATORIA: RolAdmin[] = ['dueno', 'gerente']
export const COOKIE_CONFIANZA = 'vt-confianza-admin' // no empieza con "vt-admin": cerrar sesión no la borra
export const DIAS_CONFIANZA = 30
const CODIGOS_RESPALDO = 10
const ALFABETO = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ' // sin 0/O ni 1/I/L

const scrypt = promisify(crypto.scrypt) as (clave: string, sal: Buffer, largo: number) => Promise<Buffer>
const sha256 = (v: string) => crypto.createHash('sha256').update(v).digest('hex')

export function dosPasosActiva(): boolean {
  return process.env.ADMIN_DOS_PASOS === 'activa'
}

export function esObligatoria(rol: RolAdmin): boolean {
  return ROLES_2FA_OBLIGATORIA.includes(rol)
}

// Autenticadores ya confirmados de la cuenta (del usuario que regresa getUser, siempre al día)
export function factoresVerificados(user: Pick<User, 'factors'>) {
  return (user.factors ?? []).filter(f => f.status === 'verified' && f.factor_type === 'totp')
}

// Nivel de la sesión ("aal1" solo contraseña, "aal2" con código) según el token ya validado
export function nivelDelToken(accessToken: string | undefined): string | null {
  if (!accessToken) return null
  try {
    const payload = JSON.parse(Buffer.from(accessToken.split('.')[1], 'base64url').toString('utf8'))
    return typeof payload.aal === 'string' ? payload.aal : null
  } catch {
    return null
  }
}

// ── Dispositivos de confianza ────────────────────────────────────────────────

export async function dispositivoDeConfianza(adminId: string): Promise<number | null> {
  const valor = (await cookies()).get(COOKIE_CONFIANZA)?.value
  if (!valor || !/^[0-9a-f]{64}$/.test(valor)) return null
  const db = createServiceClient()
  const { data } = await db.from('admin_dispositivos_confiables')
    .select('id, ultimo_uso_at')
    .eq('token_hash', sha256(valor)).eq('admin_id', adminId)
    .is('revocado_at', null).gt('expira_at', new Date().toISOString())
    .maybeSingle()
  if (!data) return null
  // Último uso: a lo más una escritura por hora
  if (!data.ultimo_uso_at || Date.now() - Date.parse(data.ultimo_uso_at) > 60 * 60 * 1000) {
    await db.from('admin_dispositivos_confiables').update({ ultimo_uso_at: new Date().toISOString() }).eq('id', data.id)
  }
  return data.id
}

function etiquetaNavegador(ua: string): string {
  const nav = /Edg\//.test(ua) ? 'Edge' : /OPR\//.test(ua) ? 'Opera' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : 'Navegador'
  const so = /iPhone|iPad/.test(ua) ? 'iPhone/iPad' : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'otro sistema'
  return `${nav} en ${so}`
}

export async function confiarEnDispositivo(req: Request, adminId: string): Promise<void> {
  const valor = crypto.randomBytes(32).toString('hex')
  const expira = new Date(Date.now() + DIAS_CONFIANZA * 24 * 60 * 60 * 1000)
  const { error } = await createServiceClient().from('admin_dispositivos_confiables').insert({
    admin_id: adminId,
    token_hash: sha256(valor),
    etiqueta: etiquetaNavegador(req.headers.get('user-agent') ?? ''),
    expira_at: expira.toISOString(),
  })
  if (error) { console.error('2FA: no se guardó el dispositivo de confianza:', error); return }
  ;(await cookies()).set(COOKIE_CONFIANZA, valor, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'strict',
    path: '/',
    maxAge: DIAS_CONFIANZA * 24 * 60 * 60,
  })
}

// ── Paso que le falta a una sesión con contraseña ────────────────────────────

export async function pasoDosPasos(p: {
  user: Pick<User, 'factors'>
  accessToken: string | undefined
  adminId: string
  rol: RolAdmin
}): Promise<PasoDosPasos> {
  if (!dosPasosActiva()) return 'listo'
  const tieneAutenticador = factoresVerificados(p.user).length > 0
  if (!tieneAutenticador) return esObligatoria(p.rol) ? 'inscribir' : 'listo'
  if (nivelDelToken(p.accessToken) === 'aal2') return 'listo'
  return (await dispositivoDeConfianza(p.adminId)) ? 'listo' : 'codigo'
}

// ── Códigos de respaldo ──────────────────────────────────────────────────────

function codigoAlAzar(): string {
  const bytes = crypto.randomBytes(10)
  let c = ''
  for (const b of bytes) c += ALFABETO[b % 32]
  return `${c.slice(0, 5)}-${c.slice(5)}`
}

export function normalizarCodigoRespaldo(v: unknown): string {
  return typeof v === 'string' ? v.toUpperCase().replace(/[^0-9A-Z]/g, '').slice(0, 20) : ''
}

async function hashRespaldo(codigo: string, sal: Buffer = crypto.randomBytes(16)): Promise<string> {
  const h = await scrypt(normalizarCodigoRespaldo(codigo), sal, 32)
  return `scrypt$${sal.toString('hex')}$${h.toString('hex')}`
}

// Genera 10 códigos nuevos (reemplaza los anteriores) y los regresa para mostrarlos UNA vez
export async function nuevosCodigosRespaldo(adminId: string): Promise<string[]> {
  const codigos = Array.from({ length: CODIGOS_RESPALDO }, codigoAlAzar)
  const hashes = await Promise.all(codigos.map(c => hashRespaldo(c)))
  const { error } = await createServiceClient().rpc('admin_reemplazar_codigos', { p_admin: adminId, p_hashes: hashes })
  if (error) throw error
  return codigos
}

// Marca como usado el código si coincide con uno vigente. true = era válido.
export async function usarCodigoRespaldo(adminId: string, codigo: unknown): Promise<boolean> {
  const limpio = normalizarCodigoRespaldo(codigo)
  if (limpio.length !== 10) return false
  const db = createServiceClient()
  const { data } = await db.from('admin_codigos_respaldo').select('id, codigo_hash').eq('admin_id', adminId).is('usado_at', null)
  for (const fila of data ?? []) {
    const [, salHex, hashHex] = String(fila.codigo_hash).split('$')
    if (!salHex || !hashHex) continue
    const calc = (await hashRespaldo(limpio, Buffer.from(salHex, 'hex'))).split('$')[2]
    if (crypto.timingSafeEqual(Buffer.from(calc, 'hex'), Buffer.from(hashHex, 'hex'))) {
      // Solo una petición puede gastarlo
      const { data: gastado } = await db.from('admin_codigos_respaldo')
        .update({ usado_at: new Date().toISOString() }).eq('id', fila.id).is('usado_at', null).select('id').maybeSingle()
      return !!gastado
    }
  }
  return false
}

export async function codigosRestantes(adminId: string): Promise<number> {
  const { count } = await createServiceClient().from('admin_codigos_respaldo')
    .select('id', { count: 'exact', head: true }).eq('admin_id', adminId).is('usado_at', null)
  return count ?? 0
}

// Quita todos los autenticadores de una cuenta (llave de servicio) y sus dispositivos/códigos
export async function reiniciarDosPasos(userId: string): Promise<void> {
  const db = createServiceClient()
  const { data, error } = await db.auth.admin.mfa.listFactors({ userId })
  if (error) throw error
  for (const f of data?.factors ?? []) {
    const { error: e } = await db.auth.admin.mfa.deleteFactor({ id: f.id, userId })
    if (e) throw e
  }
  const { error: e2 } = await db.rpc('admin_limpiar_2fa', { p_admin: userId, p_codigos: true })
  if (e2) throw e2
}

export async function eventoSeguridad(adminId: string, tipo: string, req: Request, detalle: Record<string, unknown> = {}) {
  const { error } = await createServiceClient().from('admin_eventos_seguridad')
    .insert({ admin_id: adminId, tipo, detalle, ip: hashClave(ipDe(req)) })
  if (error) console.error('2FA: no se guardó el evento', tipo, error)
}
