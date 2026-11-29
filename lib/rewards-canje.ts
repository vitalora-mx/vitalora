// ============================================================
// Vitalora Rewards — puntos usados en pedidos (Parte 5). SOLO SERVIDOR.
//
// - Al crear el pedido se APARTAN los puntos (rewards_canjear: candado por miembro,
//   un canje activo por pedido). pedidos.puntos_usados y pedidos.rewards_canje_id.
// - Pedido sin pago (abandonado, transferencia vencida, pago rechazado/cancelado,
//   cancelado sin pago) → se LIBERAN todos (devolucion_canje).
// - Pago que llega después de liberar → se intenta apartar de nuevo (asegurarCanje);
//   si ya no alcanza, quien llama manda el pedido a revisión.
// - Cancelación / reembolso total → se devuelven todos; reembolso parcial → en
//   proporción a las piezas devueltas (el último reembolso devuelve lo que falte).
// Nada aquí lanza errores hacia quien llama (pagos, reembolsos y cron no se caen).
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'
import { canjearPuntos, devolverCanje, saldoDe } from '@/lib/rewards'

type PedidoPuntos = { id: number; puntos_usados?: number | null; rewards_canje_id?: number | null }

// Lo que falta por devolver de un canje (0 si no existe o ya se devolvió todo)
async function restanteDelCanje(canjeId: number | null | undefined): Promise<{ restante: number; miembroId: number | null; total: number }> {
  if (!canjeId) return { restante: 0, miembroId: null, total: 0 }
  const db = createServiceClient()
  const [{ data: canje }, { data: devs }] = await Promise.all([
    db.from('rewards_movimientos').select('puntos, miembro_id').eq('id', canjeId).eq('tipo', 'canje').maybeSingle(),
    db.from('rewards_movimientos').select('puntos').eq('tipo', 'devolucion_canje').eq('movimiento_origen_id', canjeId),
  ])
  if (!canje) return { restante: 0, miembroId: null, total: 0 }
  const total = -canje.puntos
  const devuelto = (devs || []).reduce((s, d) => s + d.puntos, 0)
  return { restante: Math.max(0, total - devuelto), miembroId: canje.miembro_id, total }
}

// Aparta los puntos de un pedido recién creado. Si falla, el pedido no debe seguir.
export async function apartarPuntos(pedidoId: number, miembroId: number, puntos: number):
  Promise<{ ok: true } | { ok: false; error: string }> {
  const r = await canjearPuntos(miembroId, pedidoId, puntos)
  if (!r.ok) {
    const error = r.error === 'REWARDS_SALDO_INSUFICIENTE' ? 'Tu saldo de puntos cambió. Revisa cuántos puntos quieres usar.'
      : r.error === 'REWARDS_MIEMBRO_INVALIDO' ? 'Tu Monedero Rewards no está disponible por ahora.'
      : 'No pudimos apartar tus puntos. Intenta de nuevo.'
    return { ok: false, error }
  }
  const { error } = await createServiceClient().from('pedidos').update({ rewards_canje_id: r.canjeId }).eq('id', pedidoId)
  if (error) console.error(`Rewards: no se guardó el canje ${r.canjeId} en el pedido ${pedidoId}:`, error)
  return { ok: true }
}

// ¿Los puntos del pedido siguen apartados? Si se liberaron, intenta apartarlos de nuevo.
// true = apartados (o el pedido no usa puntos); false = ya no alcanza el saldo.
export async function asegurarCanje(pedido: PedidoPuntos): Promise<boolean> {
  const puntos = Number(pedido.puntos_usados || 0)
  if (puntos <= 0) return true
  try {
    const actual = await restanteDelCanje(pedido.rewards_canje_id)
    if (actual.restante >= puntos) return true
    const miembroId = actual.miembroId ?? (await miembroDelPedido(pedido.id))
    if (!miembroId) return false
    const r = await canjearPuntos(miembroId, pedido.id, puntos)
    if (!r.ok) return r.error === 'REWARDS_CANJE_ACTIVO' // otro aviso ya lo apartó
    await createServiceClient().from('pedidos').update({ rewards_canje_id: r.canjeId }).eq('id', pedido.id)
    return true
  } catch (e) {
    console.error(`Rewards: no se pudo asegurar el canje del pedido ${pedido.id}:`, e)
    return false
  }
}

// Miembro dueño de la cuenta del pedido (para volver a apartar si no hay canje guardado)
async function miembroDelPedido(pedidoId: number): Promise<number | null> {
  const db = createServiceClient()
  const { data: p } = await db.from('pedidos').select('user_id').eq('id', pedidoId).maybeSingle()
  if (!p?.user_id) return null
  const { data: m } = await db.from('rewards_miembros').select('id').eq('user_id', p.user_id).maybeSingle()
  return m?.id ?? null
}

// Devuelve puntos del canje del pedido. Sin `puntos`: todo lo que falte. Regresa cuántos devolvió.
export async function devolverPuntosDelPedido(pedidoId: number, opciones: {
  motivo: string; puntos?: number; reembolsoId?: number | null
}): Promise<number> {
  try {
    const { data: p } = await createServiceClient().from('pedidos').select('rewards_canje_id').eq('id', pedidoId).maybeSingle()
    const { restante } = await restanteDelCanje(p?.rewards_canje_id)
    const devolver = Math.min(restante, opciones.puntos ?? restante)
    if (!p?.rewards_canje_id || devolver <= 0) return 0
    const r = await devolverCanje({ canjeId: p.rewards_canje_id, puntos: devolver, reembolsoId: opciones.reembolsoId ?? null, motivo: opciones.motivo })
    if (!r.ok) { console.error(`Rewards: no se devolvieron puntos del pedido ${pedidoId}:`, r.error); return 0 }
    return devolver
  } catch (e) {
    console.error(`Rewards: error devolviendo puntos del pedido ${pedidoId}:`, e)
    return 0
  }
}

// Saldo disponible del dueño de un canje (0 si no se encuentra o falla la consulta)
export async function saldoDelCanje(canjeId: number | null | undefined): Promise<number> {
  try {
    const { miembroId } = await restanteDelCanje(canjeId)
    return miembroId ? (await saldoDe(miembroId)).disponibles : 0
  } catch (e) {
    console.error(`Rewards: no se pudo leer el saldo del canje ${canjeId}:`, e)
    return 0
  }
}

// Libera TODOS los puntos de un pedido que no se pagó. Lo hace la base con el pedido bloqueado
// (rewards_liberar_sin_pago) y solo si sigue sin pagar: si un pago aprobado se le adelantó, no
// libera nada. Regresa los puntos liberados (0 si no había, si ya se pagó o si falló).
export async function liberarPuntosSinPago(pedidoId: number, motivo: string): Promise<number> {
  try {
    const { data, error } = await createServiceClient().rpc('rewards_liberar_sin_pago', { p_pedido_id: pedidoId, p_motivo: motivo.slice(0, 500) })
    if (error) throw error
    if (Number(data) < 0) console.log(`Rewards: el pedido ${pedidoId} ya no está sin pago; sus puntos no se liberan`)
    return Math.max(0, Number(data) || 0)
  } catch (e) {
    console.error(`Rewards: no se liberaron los puntos del pedido ${pedidoId}:`, e)
    return 0
  }
}

// Reembolso parcial: devuelve los puntos que tocan a TODAS las piezas devueltas hasta ahora
// (piso de puntos_usados × precio devuelto / subtotal), menos lo que ya se devolvió.
// Llamar DESPUÉS de marcar las piezas devueltas. El reembolso total usa devolverPuntosDelPedido.
export function puntosADevolverParcial(p: {
  puntosUsados: number; subtotal: number; yaDevueltos: number
  piezas: { precio: number; cantidad: number; cantidadReembolsada: number }[]
}): number {
  if (p.puntosUsados <= 0 || p.subtotal <= 0) return 0
  const bruto = p.piezas.reduce((s, x) => s + x.precio * Math.min(x.cantidad, Math.max(0, x.cantidadReembolsada)), 0)
  const objetivo = Math.floor((p.puntosUsados * Math.round(Math.min(bruto, p.subtotal) * 100)) / Math.round(p.subtotal * 100))
  return Math.max(0, Math.min(p.puntosUsados, objetivo) - p.yaDevueltos)
}

export async function devolverPuntosPorReembolsoParcial(pedidoId: number, reembolsoId: number | null, motivo: string): Promise<number> {
  try {
    const { data: p } = await createServiceClient().from('pedidos')
      .select('puntos_usados, subtotal, rewards_canje_id, pedido_items(precio, cantidad, cantidad_reembolsada)').eq('id', pedidoId).maybeSingle()
    if (!p || !p.rewards_canje_id || Number(p.puntos_usados || 0) <= 0) return 0
    const { total, restante } = await restanteDelCanje(p.rewards_canje_id)
    const puntos = puntosADevolverParcial({
      puntosUsados: total, subtotal: Number(p.subtotal || 0), yaDevueltos: total - restante,
      piezas: ((p.pedido_items as any[]) || []).map(it => ({ precio: Number(it.precio), cantidad: Number(it.cantidad), cantidadReembolsada: Number(it.cantidad_reembolsada || 0) })),
    })
    if (puntos <= 0) return 0
    return devolverPuntosDelPedido(pedidoId, { puntos, reembolsoId, motivo })
  } catch (e) {
    console.error(`Rewards: error en devolución parcial del pedido ${pedidoId}:`, e)
    return 0
  }
}

// Estados de un pedido que ya no se va a pagar: sus puntos se liberan
const SIN_PAGO = ['abandonado', 'cancelado_sin_pago', 'cancelado']

// Respaldo (cron diario): pedidos sin pago que todavía tienen puntos apartados.
// 'cancelado' aquí es el de un pago rechazado/cancelado sin cobro (los cancelados por el
// admin con pago ya devolvieron todo con el reembolso); si nunca se cobró, se libera.
export async function liberarPuntosDePedidosSinPago(soloUsuario?: string): Promise<number[]> {
  const db = createServiceClient()
  let q = db.from('pedidos').select('id, estado, mp_payment_id, metodo_pago, monto_reembolsado')
    .gt('puntos_usados', 0).not('rewards_canje_id', 'is', null).in('estado', SIN_PAGO).limit(200)
  if (soloUsuario) q = q.eq('user_id', soloUsuario)
  const { data } = await q
  const liberados: number[] = []
  for (const p of data || []) {
    const n = await liberarPuntosSinPago(p.id, 'Pedido sin pago: puntos liberados')
    if (n > 0) liberados.push(p.id)
  }
  return liberados
}
