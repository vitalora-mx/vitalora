// ============================================================
// Vitalora Rewards — administración (Parte 6A). SOLO SERVIDOR.
// Ajustes y cambios de estado los hace la base (rewards_ajustar, rewards_cambiar_estado),
// con candado por miembro y revisando ahí también el rol del admin.
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'

export const MIEMBROS_POR_PAGINA = 50
export const MOVIMIENTOS_POR_PAGINA = 50
const PEDIDOS_EN_DETALLE = 50

const ERRORES: Record<string, { status: number; error: string }> = {
  REWARDS_SIN_PERMISO: { status: 403, error: 'Tu rol no tiene permiso para esta acción.' },
  REWARDS_MIEMBRO_INVALIDO: { status: 404, error: 'El miembro no existe o su cuenta fue eliminada.' },
  REWARDS_PUNTOS_INVALIDOS: { status: 400, error: 'Escribe un número entero de puntos, distinto de 0 y de máximo 5,000.' },
  REWARDS_MOTIVO_INVALIDO: { status: 400, error: 'El motivo debe tener entre 3 y 500 caracteres (la nota interna, máximo 500).' },
  REWARDS_DATOS_INVALIDOS: { status: 400, error: 'Datos no válidos. Recarga la página.' },
  REWARDS_SALDO_CAMBIO: { status: 409, error: 'El saldo cambió mientras hacías el ajuste. Revisa el saldo nuevo y vuelve a intentarlo.' },
  REWARDS_QUEDARIA_NEGATIVO: { status: 409, error: 'El ajuste dejaría el saldo en negativo y no se confirmó.' },
  REWARDS_CLAVE_USADA: { status: 409, error: 'Este ajuste ya se había enviado con otros datos. Recarga la página y revisa los movimientos.' },
  REWARDS_YA_ESTABA: { status: 409, error: 'El miembro ya estaba en ese estado. Recarga la página.' },
  REWARDS_INTERRUPTOR_CAMBIO: { status: 409, error: 'Alguien cambió este interruptor mientras tanto. Revisa el estado nuevo antes de reanudar.' },
}

const PARTES = ['inscripciones', 'codigos', 'puntos']

export type Fallo = { ok: false; status: number; error: string; codigo?: string }

function fallo(error: { message?: string } | null, que: string): Fallo {
  const codigo = Object.keys(ERRORES).find(c => error?.message === c)
  if (codigo) return { ok: false, codigo, ...ERRORES[codigo] }
  console.error(`Rewards admin: ${que}:`, error)
  return { ok: false, status: 500, error: 'Error interno. Recarga la página y revisa antes de volver a intentarlo.' }
}

// id de la URL → entero positivo o null
export function idMiembro(valor: string): number | null {
  return /^[1-9][0-9]{0,14}$/.test(valor) ? Number(valor) : null
}

// ── Lecturas ──
export async function listaMiembros(p: { buscar: string; estado: string; pagina: number }) {
  const { data, error } = await createServiceClient().rpc('rewards_admin_lista', {
    p_buscar: p.buscar, p_estado: p.estado, p_limite: MIEMBROS_POR_PAGINA, p_desde: (p.pagina - 1) * MIEMBROS_POR_PAGINA,
  })
  if (error) throw error
  const filas = (data ?? []) as ({ total: number } & Record<string, unknown>)[]
  return { total: Number(filas[0]?.total ?? 0), miembros: filas.map(({ total: _total, ...m }) => { void _total; return m }) }
}

export async function resumenYAlertas() {
  const db = createServiceClient()
  const [resumen, alertas] = await Promise.all([db.rpc('rewards_admin_resumen'), db.rpc('rewards_admin_alertas')])
  if (resumen.error) throw resumen.error
  if (alertas.error) throw alertas.error
  return { resumen: resumen.data, alertas: alertas.data ?? [] }
}

export async function movimientosDe(miembroId: number, antesDe: number | null) {
  let q = createServiceClient().from('rewards_movimientos')
    .select('id, tipo, estado, puntos, puntos_originales, pedido_id, disponible_desde, motivo, nota_interna, admin_email, created_at')
    .eq('miembro_id', miembroId).order('id', { ascending: false }).limit(MOVIMIENTOS_POR_PAGINA + 1)
  if (antesDe) q = q.lt('id', antesDe)
  const { data, error } = await q
  if (error) throw error
  const filas = data ?? []
  return { movimientos: filas.slice(0, MOVIMIENTOS_POR_PAGINA), hayMas: filas.length > MOVIMIENTOS_POR_PAGINA }
}

export async function detalleMiembro(miembroId: number) {
  const db = createServiceClient()
  const { data: m, error } = await db.from('rewards_miembros')
    .select('id, user_id, codigo, telefono, estado, como_se_entero, created_at, terminos_aceptados_at, mayor_edad_at, eliminado_at')
    .eq('id', miembroId).maybeSingle()
  if (error) throw error
  if (!m) return null

  const [saldo, eventos, pedidos, movs, perfil, usuario] = await Promise.all([
    db.from('rewards_saldos').select('disponibles, pendientes').eq('miembro_id', miembroId).single(),
    db.from('rewards_eventos').select('id, tipo, motivo, admin_email, created_at').eq('miembro_id', miembroId).order('id', { ascending: false }),
    db.from('pedidos').select('id, created_at, estado, total, descuento, puntos_usados, user_id', { count: 'exact' })
      .eq('rewards_miembro_id', miembroId).order('id', { ascending: false }).limit(PEDIDOS_EN_DETALLE),
    movimientosDe(miembroId, null),
    m.user_id ? db.from('perfiles').select('nombre, apellido').eq('id', m.user_id).maybeSingle() : null,
    m.user_id ? db.auth.admin.getUserById(m.user_id) : null,
  ])
  if (saldo.error) throw saldo.error
  if (eventos.error) throw eventos.error
  if (pedidos.error) throw pedidos.error
  if (perfil?.error) throw perfil.error

  const { user_id, ...miembro } = m
  return {
    miembro: {
      ...miembro,
      nombre: [perfil?.data?.nombre, perfil?.data?.apellido].filter(Boolean).join(' ') || null,
      email: usuario?.data?.user?.email ?? null,
    },
    saldo: saldo.data,
    eventos: eventos.data ?? [],
    pedidos: (pedidos.data ?? []).map(({ user_id: comprador, ...p }) => ({ ...p, propio: !!user_id && comprador === user_id })),
    totalPedidos: pedidos.count ?? 0,
    ...movs,
  }
}

// ── Escrituras ──
export async function ajustarPuntos(p: {
  miembroId: number; puntos: number; motivo: string; nota: string; adminId: string
  saldoVisto: number; clave: string; permitirNegativo: boolean
}): Promise<{ ok: true; movimientoId: number; saldo: number; repetido: boolean } | Fallo> {
  const { data, error } = await createServiceClient().rpc('rewards_ajustar', {
    p_miembro_id: p.miembroId, p_puntos: p.puntos, p_motivo: p.motivo, p_nota: p.nota || null, p_admin_id: p.adminId,
    p_saldo_visto: p.saldoVisto, p_clave: p.clave, p_permitir_negativo: p.permitirNegativo,
  })
  if (error) return fallo(error, 'ajuste de puntos')
  return { ok: true, movimientoId: Number(data.movimiento_id), saldo: Number(data.saldo), repetido: data.repetido === true }
}

export async function cambiarEstadoMiembro(p: {
  miembroId: number; estado: 'activo' | 'suspendido'; motivo: string; adminId: string
}): Promise<{ ok: true } | Fallo> {
  const { error } = await createServiceClient().rpc('rewards_cambiar_estado', {
    p_miembro_id: p.miembroId, p_estado: p.estado, p_motivo: p.motivo, p_admin_id: p.adminId,
  })
  return error ? fallo(error, 'cambio de estado') : { ok: true }
}

// ── Freno de emergencia (rewards_interruptores). El rol lo revisa también la base. ──
export async function interruptores() {
  const db = createServiceClient()
  const columnas = 'id, parte, accion, motivo, admin_email, created_at'
  const { data: estado, error } = await db.from('rewards_interruptores').select('parte, pausado, evento_id')
  if (error) throw error
  const filas = estado ?? []
  if (PARTES.some(p => !filas.some(f => f.parte === p))) throw new Error('Faltan interruptores')
  const [ultimos, historial] = await Promise.all([
    db.from('rewards_interruptores_eventos').select(columnas).in('id', filas.map(f => f.evento_id)),
    db.from('rewards_interruptores_eventos').select(columnas).order('id', { ascending: false }).limit(20),
  ])
  if (ultimos.error) throw ultimos.error
  if (historial.error) throw historial.error
  return {
    partes: PARTES.map(p => {
      const f = filas.find(x => x.parte === p)!
      return { ...f, evento: ultimos.data?.find(e => e.id === f.evento_id) ?? null }
    }),
    historial: historial.data ?? [],
  }
}

export async function cambiarInterruptor(p: {
  parte: string; pausar: boolean; motivo: string; adminId: string; eventoVisto: number | null
}): Promise<{ ok: true } | Fallo> {
  const { error } = await createServiceClient().rpc('rewards_cambiar_interruptor', {
    p_parte: p.parte, p_pausar: p.pausar, p_motivo: p.motivo, p_admin_id: p.adminId, p_evento_visto: p.eventoVisto,
  })
  if (!error) return { ok: true }
  const r = fallo(error, 'cambio de interruptor')
  return r.codigo === 'REWARDS_YA_ESTABA' ? { ...r, error: `Ya estaba ${p.pausar ? 'en pausa' : 'funcionando'}.` } : r
}
