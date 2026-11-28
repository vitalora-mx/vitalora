import { createHash, timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import type { PedidoCalculado } from '@/lib/checkout'
import { caducarPreferenciaMP } from '@/lib/reembolsos'
import { devolverPuntosDelPedido } from '@/lib/rewards-canje'

// ============================================================
// Pedidos abandonados (SOLO SERVIDOR)
//
// Un pedido de Mercado Pago en 'pendiente' sin ningún pago pasa a 'abandonado' cuando:
//  - el cliente vuelve a pagar con otro carrito (o con otros datos o dirección),
//  - el cliente cambia a transferencia,
//  - o el cron diario lo encuentra con más de 2 horas.
// 'abandonado': sin correo, sin tocar inventario, fuera de ventas y contadores.
// Si después llega un pago aprobado, el webhook lo procesa normal.
// ============================================================

const HORAS_ABANDONO = 2

// Resumen del pedido: si coincide, es "el mismo pedido" y se reutiliza.
// Incluye carrito, precios, código, envío, total, datos del comprador y dirección.
export function huellaPedido(p: PedidoCalculado): string {
  const norm = (s: unknown) => String(s ?? '').trim().toLowerCase()
  const datos = {
    lineas: p.lineas
      .map(l => [l.productoId, l.varianteId ?? null, l.cantidad, Number(l.precio)])
      .sort((a, b) => String(a).localeCompare(String(b))),
    codigo: norm(p.codigo),
    descuento: Number(p.descuento || 0),
    puntos: Number(p.puntosUsados || 0),
    envio: Number(p.costoEnvio || 0),
    total: Number(p.total || 0),
    usuario: p.userId ?? null,
    comprador: [norm(p.comprador.nombre), norm(p.comprador.apellido), norm(p.comprador.email), norm(p.comprador.telefono)],
    direccion: [p.direccion.calle, p.direccion.numero, p.direccion.interior, p.direccion.colonia, p.direccion.ciudad,
      p.direccion.estado, p.direccion.cp, p.direccion.referencia].map(norm),
  }
  return createHash('sha256').update(JSON.stringify(datos)).digest('hex')
}

function mismoToken(a: string, b: string) {
  const x = Buffer.from(a), y = Buffer.from(b)
  return x.length === y.length && timingSafeEqual(x, y)
}

// Pasa un pedido pendiente sin pago a 'abandonado' y caduca su preferencia de MP.
// Devuelve true si lo abandonó.
export async function abandonarPedido(pedidoId: number): Promise<boolean> {
  const { data } = await createServiceClient()
    .from('pedidos')
    .update({ estado: 'abandonado', abandonado_at: new Date().toISOString() })
    .eq('id', pedidoId)
    .eq('estado', 'pendiente')
    .is('mp_payment_id', null)
    .select('id, mp_preference_id, puntos_usados')
  const pedido = data?.[0]
  if (!pedido) return false
  if (pedido.mp_preference_id) await caducarPreferenciaMP(pedido.mp_preference_id)
  // Vitalora Rewards: los puntos apartados regresan al Monedero
  if (Number(pedido.puntos_usados || 0) > 0) await devolverPuntosDelPedido(pedido.id, { motivo: 'Pedido abandonado: puntos liberados' })
  return true
}

// El checkout manda { id, token } del pedido de MP que creó antes en este navegador.
//  - 'mercadopago': si la huella coincide, se reutiliza; si no, el anterior se abandona.
//  - 'transferencia': el anterior siempre se abandona.
// Si el anterior ya tiene un pago (p. ej. ficha OXXO), no se toca.
export async function revisarPedidoPrevio(
  previo: unknown,
  huella: string,
  destino: 'mercadopago' | 'transferencia',
): Promise<{ reutilizar: { id: number; initPoint: string; token: string } } | null> {
  const id = Number((previo as { id?: unknown })?.id)
  const token = (previo as { token?: unknown })?.token
  if (!Number.isInteger(id) || id <= 0 || typeof token !== 'string' || !token) return null

  const { data: pedido } = await createServiceClient()
    .from('pedidos')
    .select('id, estado, metodo_pago, acceso_token, huella, mp_init_point, mp_payment_id')
    .eq('id', id)
    .maybeSingle()
  if (!pedido || !pedido.acceso_token || !mismoToken(pedido.acceso_token, token)) return null
  if (pedido.estado !== 'pendiente' || pedido.metodo_pago === 'transferencia' || pedido.mp_payment_id) return null

  if (destino === 'mercadopago' && pedido.huella === huella && pedido.mp_init_point) {
    return { reutilizar: { id: pedido.id, initPoint: pedido.mp_init_point, token } }
  }
  await abandonarPedido(pedido.id)
  return null
}

// Cron diario: pendientes de MP sin pago con más de 2 horas.
// Antes de abandonar cada uno, se pregunta a MP si tiene algún pago; si lo tiene, no se toca.
export async function limpiarPendientesViejos(): Promise<{ abandonados: number[]; conPago: number[] }> {
  const limite = new Date(Date.now() - HORAS_ABANDONO * 60 * 60 * 1000).toISOString()
  const { data: viejos } = await createServiceClient()
    .from('pedidos')
    .select('id, metodo_pago')
    .eq('estado', 'pendiente')
    .is('mp_payment_id', null)
    .lt('created_at', limite)
    .limit(200)

  const abandonados: number[] = []
  const conPago: number[] = []
  for (const p of viejos || []) {
    if (p.metodo_pago === 'transferencia') continue
    const r = await abandonarSiNoHayPago(p.id)
    if (r === 'abandonado') abandonados.push(p.id)
    if (r === 'conPago') conPago.push(p.id)
  }
  return { abandonados, conPago }
}

// Pregunta a MP si el pedido tiene algún pago (aprobado, ficha OXXO pendiente, en proceso);
// si no tiene ninguno, lo abandona (y libera sus puntos Rewards). Si MP no responde, no toca nada.
async function abandonarSiNoHayPago(pedidoId: number): Promise<'abandonado' | 'conPago' | 'sinCambio'> {
  try {
    const res = await fetch(`https://api.mercadopago.com/v1/payments/search?external_reference=${pedidoId}`, {
      headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` },
    })
    if (!res.ok) return 'sinCambio' // si MP no responde, se intenta después
    const datos = await res.json()
    const pagos = (datos.results || []) as { status: string }[]
    if (pagos.some(x => ['approved', 'pending', 'in_process', 'authorized'].includes(x.status))) return 'conPago'
    return (await abandonarPedido(pedidoId)) ? 'abandonado' : 'sinCambio'
  } catch (e) {
    console.error('Error revisando pedido pendiente', pedidoId, e)
    return 'sinCambio'
  }
}

// Vitalora Rewards: al abrir el checkout o Mi cuenta → Rewards, los pedidos de Mercado Pago
// del propio cliente que apartaron puntos y llevan más de 2 horas sin pago se abandonan
// (como haría el cron), para que vea su saldo correcto sin esperar al día siguiente.
export async function abandonarPendientesConPuntosDelUsuario(userId: string): Promise<number[]> {
  const limite = new Date(Date.now() - HORAS_ABANDONO * 60 * 60 * 1000).toISOString()
  const { data } = await createServiceClient()
    .from('pedidos')
    .select('id')
    .eq('user_id', userId)
    .eq('estado', 'pendiente')
    .eq('metodo_pago', 'mercadopago')
    .is('mp_payment_id', null)
    .gt('puntos_usados', 0)
    .lt('created_at', limite)
    .limit(10)
  const abandonados: number[] = []
  for (const p of data || []) if ((await abandonarSiNoHayPago(p.id)) === 'abandonado') abandonados.push(p.id)
  return abandonados
}
