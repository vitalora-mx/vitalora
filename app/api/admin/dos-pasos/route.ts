import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { requireAdmin, crearClienteAuthAdmin } from '@/lib/admin-auth'
import { origenValido } from '@/lib/cliente-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { permitirClave, permitirIp, hashClave } from '@/lib/limites'
import { UUID } from '@/lib/cuentas'
import {
  dosPasosActiva, esObligatoria, factoresVerificados, confiarEnDispositivo, dispositivoDeConfianza,
  nuevosCodigosRespaldo, usarCodigoRespaldo, codigosRestantes, reiniciarDosPasos, eventoSeguridad,
  pasoDosPasos, COOKIE_CONFIANZA,
} from '@/lib/admin-2fa'
import {
  enviarDosPasosActivada, enviarCodigoRespaldoUsado, enviarDosPasosReiniciada, enviarDosPasosDesactivada,
} from '@/lib/correo-seguridad'

// Verificación en dos pasos del panel (lib/admin-2fa.ts).
// Las acciones para completar el inicio de sesión (verificar, respaldo, inscribir_*) aceptan una
// sesión a la que todavía le falta el código; las demás exigen la sesión completa.

const json = (datos: object, status = 200) => NextResponse.json(datos, { status })
const error = (mensaje: string, status = 400) => json({ error: mensaje }, status)
const CODIGO_INVALIDO = 'El código no es correcto o ya cambió. Escribe el que muestra la app ahora.'

async function conLimite(req: Request, adminId: string): Promise<boolean> {
  return (await permitirIp(req, '2fa', 30, 100)) && (await permitirClave(`2fa:${hashClave(adminId)}`, 10, 30))
}

// Revisa un código de la app con el autenticador ya registrado (no cambia de quién es la sesión)
async function codigoCorrecto(codigo: unknown): Promise<boolean> {
  if (typeof codigo !== 'string' || !/^\d{6}$/.test(codigo.trim())) return false
  const supabase = await crearClienteAuthAdmin()
  const { data } = await supabase.auth.getUser()
  const factor = data.user ? factoresVerificados(data.user)[0] : undefined
  if (!factor) return false
  const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code: codigo.trim() })
  return !e
}

// GET — estado para Mi cuenta
export async function GET(req: NextRequest) {
  const auth = await requireAdmin(req, undefined, { sin2fa: true })
  if (!auth.ok) return auth.response
  const activa = dosPasosActiva()
  if (!activa) return json({ activa })

  const { data } = await (await crearClienteAuthAdmin()).auth.getUser()
  const esteDispositivo = await dispositivoDeConfianza(auth.admin.id)
  const { data: dispositivos } = await createServiceClient().from('admin_dispositivos_confiables')
    .select('id, etiqueta, creado_at, ultimo_uso_at, expira_at')
    .eq('admin_id', auth.admin.id).is('revocado_at', null).gt('expira_at', new Date().toISOString())
    .order('creado_at', { ascending: false })

  return json({
    activa,
    paso: auth.paso,
    obligatoria: esObligatoria(auth.admin.rol),
    tieneAutenticador: data.user ? factoresVerificados(data.user).length > 0 : false,
    codigosRestantes: await codigosRestantes(auth.admin.id),
    dispositivos: (dispositivos ?? []).map(d => ({ ...d, esEste: d.id === esteDispositivo })),
  })
}

export async function POST(req: NextRequest) {
  if (!origenValido(req)) return error('Origen no permitido.', 403)
  if (!dosPasosActiva()) return error('La verificación en dos pasos no está encendida.', 409)
  const body = await req.json().catch(() => ({}))
  const accion = body?.accion

  // ── Para completar el inicio de sesión ──
  if (['verificar', 'respaldo', 'inscribir_inicio', 'inscribir_verificar'].includes(accion)) {
    const auth = await requireAdmin(req, undefined, { sin2fa: true })
    if (!auth.ok) return auth.response
    const { id, email, rol } = auth.admin
    const supabase = await crearClienteAuthAdmin()
    const { data: u } = await supabase.auth.getUser()
    if (!u.user) return error('Tu sesión expiró. Inicia sesión de nuevo.', 401)
    const verificados = factoresVerificados(u.user)

    if (accion === 'verificar') {
      if (auth.paso !== 'codigo') return json({ ok: true, paso: auth.paso })
      if (!(await conLimite(req, id))) return error('Demasiados intentos. Espera un rato e inténtalo de nuevo.', 429)
      const codigo = typeof body.codigo === 'string' ? body.codigo.replace(/\s/g, '') : ''
      if (!/^\d{6}$/.test(codigo)) return error('Escribe los 6 números que muestra la app.')
      const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId: verificados[0].id, code: codigo })
      if (e) return error(CODIGO_INVALIDO)
      if (body.confiar === true) await confiarEnDispositivo(req, id)
      return json({ ok: true, paso: 'listo' })
    }

    if (accion === 'respaldo') {
      if (auth.paso !== 'codigo') return json({ ok: true, paso: auth.paso })
      if (!(await conLimite(req, id))) return error('Demasiados intentos. Espera un rato e inténtalo de nuevo.', 429)
      if (!(await usarCodigoRespaldo(id, body.codigo))) return error('Ese código de respaldo no es válido o ya se usó.')
      try {
        await reiniciarDosPasos(id)
      } catch (e) {
        console.error('2FA: código de respaldo válido pero no se quitó el autenticador:', e)
        return error('No se pudo completar. Inténtalo de nuevo con otro código de respaldo.', 500)
      }
      await eventoSeguridad(id, 'codigo_respaldo_usado', req)
      await enviarCodigoRespaldoUsado({ email })
      // Sin autenticador: dueño y gerente pasan a registrar uno nuevo
      const { data: s } = await supabase.auth.getSession()
      const { data: u2 } = await supabase.auth.getUser()
      const paso = u2.user ? await pasoDosPasos({ user: u2.user, accessToken: s.session?.access_token, adminId: id, rol }) : 'inscribir'
      return json({ ok: true, paso })
    }

    if (accion === 'inscribir_inicio') {
      if (verificados.length > 0) return error('Tu cuenta ya tiene una app de autenticación registrada.', 409)
      // Borrar registros a medias (QR mostrado pero nunca confirmado)
      for (const f of u.user.factors ?? []) {
        if (f.status !== 'verified') await supabase.auth.mfa.unenroll({ factorId: f.id }).catch(() => {})
      }
      const { data, error: e } = await supabase.auth.mfa.enroll({
        factorType: 'totp', issuer: 'Vitalora', friendlyName: `Panel ${new Date().toISOString()}`,
      })
      if (e || !data || data.type !== 'totp') {
        console.error('2FA: no se pudo iniciar el registro:', e)
        return error('No se pudo iniciar el registro. Inténtalo de nuevo.', 500)
      }
      return json({ factorId: data.id, qr: data.totp.qr_code, secreto: data.totp.secret })
    }

    // inscribir_verificar
    if (verificados.length > 0) return error('Tu cuenta ya tiene una app de autenticación registrada.', 409)
    if (!(await conLimite(req, id))) return error('Demasiados intentos. Espera un rato e inténtalo de nuevo.', 429)
    const factorId = typeof body.factorId === 'string' ? body.factorId : ''
    const codigo = typeof body.codigo === 'string' ? body.codigo.replace(/\s/g, '') : ''
    if (!UUID.test(factorId) || !/^\d{6}$/.test(codigo)) return error('Escribe los 6 números que muestra la app.')
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId, code: codigo })
    if (e) return error(CODIGO_INVALIDO)
    let codigos: string[]
    try {
      codigos = await nuevosCodigosRespaldo(id)
    } catch (err) {
      console.error('2FA: no se generaron los códigos de respaldo:', err)
      return error('La app quedó registrada, pero no se generaron los códigos de respaldo. Genéralos en Mi cuenta.', 500)
    }
    await eventoSeguridad(id, '2fa_activada', req)
    await enviarDosPasosActivada({ email })
    return json({ ok: true, codigos })
  }

  // ── Con la sesión completa ──
  if (accion === 'reiniciar_otro') {
    const auth = await requireAdmin(req, '/admin/usuarios', { roles: ['dueno'] })
    if (!auth.ok) return auth.response
    const otro = typeof body.adminId === 'string' ? body.adminId : ''
    if (!UUID.test(otro) || otro === auth.admin.id) return error('Elige a otra persona del equipo.')
    if (!(await conLimite(req, auth.admin.id))) return error('Demasiados intentos. Espera un rato e inténtalo de nuevo.', 429)
    if (!(await codigoCorrecto(body.codigo))) return error('Para confirmar, escribe el código de tu app. ' + CODIGO_INVALIDO)
    const { data: destino } = await createServiceClient().from('admin_usuarios').select('id, email, nombre').eq('id', otro).maybeSingle()
    if (!destino) return error('Esa persona no está en el equipo.', 404)
    try {
      await reiniciarDosPasos(otro)
    } catch (e) {
      console.error('2FA: no se pudo reiniciar a otro admin:', e)
      return error('No se pudo reiniciar. Inténtalo de nuevo.', 500)
    }
    await eventoSeguridad(otro, '2fa_reiniciada', req, { por: auth.admin.id })
    await enviarDosPasosReiniciada({ email: destino.email, por: auth.admin.nombre })
    return json({ ok: true })
  }

  const auth = await requireAdmin(req)
  if (!auth.ok) return auth.response
  const { id, email, rol } = auth.admin
  const db = createServiceClient()

  if (accion === 'regenerar_codigos' || accion === 'desactivar') {
    if (!(await conLimite(req, id))) return error('Demasiados intentos. Espera un rato e inténtalo de nuevo.', 429)
    if (!(await codigoCorrecto(body.codigo))) return error(CODIGO_INVALIDO)
    if (accion === 'regenerar_codigos') {
      try {
        const codigos = await nuevosCodigosRespaldo(id)
        await eventoSeguridad(id, 'codigos_regenerados', req)
        return json({ ok: true, codigos })
      } catch (e) {
        console.error('2FA: no se regeneraron los códigos:', e)
        return error('No se pudieron generar los códigos. Inténtalo de nuevo.', 500)
      }
    }
    if (esObligatoria(rol)) return error('Para tu rol la verificación en dos pasos es obligatoria.', 403)
    try {
      await reiniciarDosPasos(id)
    } catch (e) {
      console.error('2FA: no se pudo desactivar:', e)
      return error('No se pudo desactivar. Inténtalo de nuevo.', 500)
    }
    await eventoSeguridad(id, '2fa_desactivada', req)
    await enviarDosPasosDesactivada({ email })
    return json({ ok: true })
  }

  if (accion === 'quitar_dispositivo' || accion === 'quitar_todos') {
    let q = db.from('admin_dispositivos_confiables').update({ revocado_at: new Date().toISOString() }).eq('admin_id', id).is('revocado_at', null)
    if (accion === 'quitar_dispositivo') {
      if (!Number.isInteger(body.id)) return error('Dispositivo no válido.')
      q = q.eq('id', body.id)
    }
    const esteAntes = await dispositivoDeConfianza(id)
    const { error: e } = await q
    if (e) return error('No se pudo quitar. Inténtalo de nuevo.', 500)
    if (accion === 'quitar_todos' || body.id === esteAntes) (await cookies()).delete(COOKIE_CONFIANZA)
    await eventoSeguridad(id, accion === 'quitar_todos' ? 'dispositivos_quitados' : 'dispositivo_quitado', req)
    return json({ ok: true })
  }

  return error('Acción no válida')
}
