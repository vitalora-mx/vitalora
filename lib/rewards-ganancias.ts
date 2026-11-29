// ============================================================
// Vitalora Rewards — ganancias de puntos (Parte 4). SOLO SERVIDOR.
//
//  1. Al pagarse un pedido con código Rewards → ganancia PENDIENTE para el dueño
//     (webhook de Mercado Pago y aprobación de transferencias).
//  2. Al entregarse → disponible_desde = entregado_at + 15 días (lib/rastreo.ts y admin).
//  3. Cron diario → las vencidas pasan a ACREDITADO (pedido entregado y miembro activo).
//  4. Cancelación / reembolso → la pendiente se cancela o se reduce; si ya estaba
//     acreditada, se registra un 'ajuste' negativo (el saldo puede quedar negativo).
//
// Reglas: un miembro suspendido no gana puntos y sus pendientes no se acreditan hasta
// reactivarlo. Los miembros eliminados se ignoran (el trigger de la Parte 1 ya cerró su
// Monedero). Nada de esto lanza errores hacia quien lo llama: se registran y se sigue,
// para no tumbar un pago, un reembolso ni el cron.
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'
import { formatearNumeroPedido } from '@/lib/utils'
import { DIAS_ACREDITACION, PORCENTAJE_GANANCIA, gananciaPorPedido, saldoDe } from '@/lib/rewards'
import { enviarGananciaPendiente, enviarPuntosDisponibles, enviarAjusteRewards } from '@/lib/correo-rewards'

const DIA_MS = 24 * 60 * 60 * 1000

// ------------------------------------------------------------
// Cálculo puro: puntos que le tocan a una ganancia después de reembolsos parciales.
// Lo que queda de la base = base original × (1 − precio de las piezas devueltas / subtotal).
// Equivale a quitar el precio de las piezas devueltas menos la parte del descuento que
// les tocó (igual que calcularReembolso en lib/reembolsos.ts). Nunca más que el original.
// Se calcula en centavos para que el piso no falle por decimales.
// ------------------------------------------------------------
export function gananciaRestante(p: {
  puntosOriginales: number
  baseCalculo: number
  subtotal: number
  piezas: { precio: number; cantidad: number; cantidadReembolsada: number }[]
}): number {
  if (p.subtotal <= 0 || p.baseCalculo <= 0) return 0
  const devueltoBruto = p.piezas.reduce((s, x) => s + x.precio * Math.min(x.cantidad, Math.max(0, x.cantidadReembolsada)), 0)
  const factor = Math.max(0, 1 - devueltoBruto / p.subtotal)
  const baseCentavos = Math.round(p.baseCalculo * factor * 100)
  const puntos = Math.floor((baseCentavos * PORCENTAJE_GANANCIA) / 10000)
  return Math.max(0, Math.min(p.puntosOriginales, puntos))
}

// Correo y nombre del dueño de un miembro (null si no hay cuenta: miembro eliminado)
export async function contactoMiembro(miembroId: number): Promise<{ email: string; nombre: string; userId: string } | null> {
  const db = createServiceClient()
  const { data: m } = await db.from('rewards_miembros').select('user_id').eq('id', miembroId).maybeSingle()
  if (!m?.user_id) return null
  const { data: u } = await db.auth.admin.getUserById(m.user_id)
  const email = u?.user?.email
  if (!email) return null
  const { data: perfil } = await db.from('perfiles').select('nombre').eq('id', m.user_id).maybeSingle()
  return { email, nombre: (perfil?.nombre || '').trim() || 'hola', userId: m.user_id }
}

// ------------------------------------------------------------
// 1. Ganancia pendiente al pagarse el pedido
// ------------------------------------------------------------
export async function registrarGananciaPendiente(pedido: {
  id: number; rewards_miembro_id?: number | null; subtotal?: number | null; descuento?: number | null
  puntos_usados?: number | null; user_id?: string | null
}): Promise<void> {
  if (!pedido?.rewards_miembro_id) return
  try {
    const db = createServiceClient()
    const { data: miembro } = await db.from('rewards_miembros').select('id, user_id, estado').eq('id', pedido.rewards_miembro_id).maybeSingle()
    if (!miembro || miembro.estado !== 'activo') return // suspendido o eliminado: no gana

    const subtotal = Number(pedido.subtotal || 0)
    const descuento = Number(pedido.descuento || 0)
    const puntosUsados = Number(pedido.puntos_usados || 0)
    const puntos = gananciaPorPedido({ subtotal, descuento, puntosUsados })
    if (puntos <= 0) return

    const { error } = await db.from('rewards_movimientos').insert({
      miembro_id: miembro.id,
      tipo: 'ganancia',
      estado: 'pendiente',
      puntos,
      puntos_originales: puntos,
      base_calculo: Math.round((subtotal - descuento - puntosUsados) * 100) / 100,
      porcentaje: PORCENTAJE_GANANCIA,
      pedido_id: pedido.id,
    })
    if (error) {
      if (error.code === '23505') return // ya existía (Mercado Pago repitió el aviso)
      throw error
    }

    const contacto = await contactoMiembro(miembro.id)
    if (contacto) {
      await enviarGananciaPendiente({
        email: contacto.email, nombre: contacto.nombre, puntos,
        propia: !!pedido.user_id && pedido.user_id === miembro.user_id,
        numeroPedido: formatearNumeroPedido(pedido.id),
      })
    }
  } catch (e) {
    console.error(`Rewards: no se pudo registrar la ganancia del pedido ${pedido.id}:`, e)
  }
}

// ------------------------------------------------------------
// 2. Entrega: fecha desde la que se puede acreditar (solo si aún no la tiene)
// ------------------------------------------------------------
export async function fijarDisponibilidad(pedidoId: number): Promise<void> {
  try {
    const db = createServiceClient()
    const { data: p } = await db.from('pedidos').select('entregado_at').eq('id', pedidoId).maybeSingle()
    if (!p?.entregado_at) return
    const desde = new Date(Date.parse(p.entregado_at) + DIAS_ACREDITACION * DIA_MS).toISOString()
    const { error } = await db.from('rewards_movimientos')
      .update({ disponible_desde: desde })
      .eq('pedido_id', pedidoId).eq('tipo', 'ganancia').eq('estado', 'pendiente').is('disponible_desde', null)
    if (error) throw error
  } catch (e) {
    console.error(`Rewards: no se pudo fijar la disponibilidad del pedido ${pedidoId}:`, e)
  }
}

// ------------------------------------------------------------
// 3. Acreditación (cron diario)
// ------------------------------------------------------------
export async function acreditarGananciasVencidas(): Promise<{ fechasFijadas: number; acreditadas: number[]; correos: number }> {
  const db = createServiceClient()
  const resumen = { fechasFijadas: 0, acreditadas: [] as number[], correos: 0 }

  // a) Respaldo: ganancias de pedidos ya entregados que no tienen fecha
  const { data: sinFecha } = await db.from('rewards_movimientos')
    .select('pedido_id').eq('tipo', 'ganancia').eq('estado', 'pendiente').is('disponible_desde', null).limit(500)
  const pedidosSinFecha = [...new Set((sinFecha || []).map(m => m.pedido_id).filter(Boolean))] as number[]
  if (pedidosSinFecha.length) {
    const { data: entregados } = await db.from('pedidos').select('id').in('id', pedidosSinFecha).not('entregado_at', 'is', null)
    for (const p of entregados || []) { await fijarDisponibilidad(p.id); resumen.fechasFijadas++ }
  }

  // b) Vencidas → acreditado (pedido entregado y miembro activo)
  const ahora = new Date().toISOString()
  const { data: vencidas, error } = await db.from('rewards_movimientos')
    .select('id, miembro_id, puntos, pedido_id')
    .eq('tipo', 'ganancia').eq('estado', 'pendiente').lte('disponible_desde', ahora).limit(500)
  if (error) throw error
  if (!vencidas?.length) return resumen

  const idsPedidos = [...new Set(vencidas.map(v => v.pedido_id))]
  const idsMiembros = [...new Set(vencidas.map(v => v.miembro_id))]
  const [{ data: pedidos }, { data: miembros }] = await Promise.all([
    db.from('pedidos').select('id, estado').in('id', idsPedidos),
    db.from('rewards_miembros').select('id, estado').in('id', idsMiembros),
  ])
  const estadoPedido = new Map((pedidos || []).map(p => [p.id, p.estado]))
  const estadoMiembro = new Map((miembros || []).map(m => [m.id, m.estado]))

  const porMiembro = new Map<number, number>()
  for (const v of vencidas) {
    if (!['entregado', 'reembolso_parcial'].includes(estadoPedido.get(v.pedido_id) ?? '')) continue
    if (estadoMiembro.get(v.miembro_id) !== 'activo') continue // suspendido: espera a que lo reactiven
    const { data: hecho } = await db.from('rewards_movimientos')
      .update({ estado: 'acreditado', acreditado_at: ahora })
      .eq('id', v.id).eq('estado', 'pendiente').select('id')
    if (!hecho?.length) continue
    resumen.acreditadas.push(v.id)
    porMiembro.set(v.miembro_id, (porMiembro.get(v.miembro_id) || 0) + v.puntos)
  }

  // c) Un correo por miembro
  for (const [miembroId, puntos] of porMiembro) {
    try {
      const contacto = await contactoMiembro(miembroId)
      if (!contacto) continue
      const saldo = await saldoDe(miembroId)
      if (await enviarPuntosDisponibles({ email: contacto.email, nombre: contacto.nombre, puntos, saldo: saldo.disponibles })) resumen.correos++
    } catch (e) {
      console.error(`Rewards: no se pudo avisar al miembro ${miembroId}:`, e)
    }
  }
  return resumen
}

// ------------------------------------------------------------
// 4. Cancelación y reembolsos (llamar DESPUÉS de marcar las piezas devueltas)
// ------------------------------------------------------------
export async function ajustarGananciaPorReembolso(pedidoId: number, opciones: {
  total: boolean; reembolsoId?: number | null; motivo: string
}): Promise<void> {
  try {
    const db = createServiceClient()
    const { data: ganancia } = await db.from('rewards_movimientos')
      .select('id, miembro_id, estado, puntos, puntos_originales, base_calculo')
      .eq('pedido_id', pedidoId).eq('tipo', 'ganancia').neq('estado', 'cancelado').maybeSingle()
    if (!ganancia) return
    const { data: miembro } = await db.from('rewards_miembros').select('estado').eq('id', ganancia.miembro_id).maybeSingle()
    if (!miembro || miembro.estado === 'eliminado') return

    let debida = 0
    if (!opciones.total) {
      const { data: pedido } = await db.from('pedidos')
        .select('subtotal, pedido_items(precio, cantidad, cantidad_reembolsada)').eq('id', pedidoId).maybeSingle()
      debida = gananciaRestante({
        puntosOriginales: Number(ganancia.puntos_originales ?? ganancia.puntos),
        baseCalculo: Number(ganancia.base_calculo || 0),
        subtotal: Number(pedido?.subtotal || 0),
        piezas: ((pedido?.pedido_items as any[]) || []).map(it => ({
          precio: Number(it.precio), cantidad: Number(it.cantidad), cantidadReembolsada: Number(it.cantidad_reembolsada || 0),
        })),
      })
    }
    const motivo = opciones.motivo.slice(0, 500)
    let quitados = 0

    if (ganancia.estado === 'pendiente') {
      if (debida >= ganancia.puntos) return
      quitados = ganancia.puntos - debida
      const cambios = debida <= 0 ? { estado: 'cancelado', motivo } : { puntos: debida, motivo }
      const { data: hecho, error } = await db.from('rewards_movimientos')
        .update(cambios).eq('id', ganancia.id).eq('estado', 'pendiente').select('id')
      if (error) throw error
      if (!hecho?.length) return // la acreditó el cron mientras tanto: el siguiente reembolso lo corrige
    } else {
      const { data: ajustes } = await db.from('rewards_movimientos')
        .select('puntos').eq('tipo', 'ajuste').eq('movimiento_origen_id', ganancia.id)
      const vigente = ganancia.puntos + (ajustes || []).reduce((s, a) => s + a.puntos, 0)
      quitados = vigente - debida
      if (quitados <= 0) return
      const { error } = await db.from('rewards_movimientos').insert({
        miembro_id: ganancia.miembro_id,
        tipo: 'ajuste',
        estado: 'acreditado',
        puntos: -quitados,
        pedido_id: pedidoId,
        movimiento_origen_id: ganancia.id,
        reembolso_id: opciones.reembolsoId ?? null,
        motivo,
      })
      if (error) throw error
    }

    const contacto = await contactoMiembro(ganancia.miembro_id)
    if (contacto && quitados > 0) {
      const saldo = await saldoDe(ganancia.miembro_id)
      await enviarAjusteRewards({
        email: contacto.email, nombre: contacto.nombre, puntos: quitados,
        eranPendientes: ganancia.estado === 'pendiente', saldo: saldo.disponibles,
      })
    }
  } catch (e) {
    console.error(`Rewards: no se pudo ajustar la ganancia del pedido ${pedidoId}:`, e)
  }
}
