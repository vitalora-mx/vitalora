import { createHash, timingSafeEqual } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import type { PedidoCalculado } from '@/lib/checkout'
import { caducarPreferenciaMP } from '@/lib/reembolsos'
import { liberarPuntosSinPago } from '@/lib/rewards-canje'
import { liberarPrimeraCompra } from '@/lib/primera-compra'
import { apartadosDe, esReemplazable, vencido } from '@/lib/rewards-apartados'
import { formatearNumeroPedido } from '@/lib/utils'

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
  if (Number(pedido.puntos_usados || 0) > 0) await liberarPuntosSinPago(pedido.id, 'Pedido abandonado: puntos liberados')
  await liberarPrimeraCompra(pedido.id)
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
    .select('id, estado, metodo_pago, acceso_token, huella, mp_init_point, mp_payment_id, puntos_usados, descuento_tipo')
    .eq('id', id)
    .maybeSingle()
  if (!pedido || !pedido.acceso_token || !mismoToken(pedido.acceso_token, token)) return null
  if (pedido.estado !== 'pendiente' || pedido.metodo_pago === 'transferencia' || pedido.mp_payment_id) return null

  if (destino === 'mercadopago' && pedido.huella === huella && pedido.mp_init_point) {
    return { reutilizar: { id: pedido.id, initPoint: pedido.mp_init_point, token } }
  }
  // Con puntos o primera compra apartados, antes de abandonarlo se pregunta a Mercado Pago si hay un pago
  if (Number(pedido.puntos_usados || 0) > 0 || pedido.descuento_tipo === 'primera_compra') await cerrarPedidoSinPago(pedido.id, 'abandonado')
  else await abandonarPedido(pedido.id)
  return null
}

// ============================================================
// Vitalora Rewards: cerrar un pedido sin pago y regresar sus puntos al instante
// ============================================================

// ¿Mercado Pago tiene algún pago del pedido (aprobado, ficha OXXO, en proceso)?
export async function pagosDelPedido(pedidoId: number): Promise<'sinPago' | 'conPago' | 'sinRespuesta'> {
  try {
    const res = await fetch(`https://api.mercadopago.com/v1/payments/search?external_reference=${pedidoId}`, {
      headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` },
      cache: 'no-store',
    })
    if (!res.ok) return 'sinRespuesta'
    const datos = await res.json()
    const pagos = (datos.results || []) as { status: string }[]
    return pagos.some(x => ['approved', 'pending', 'in_process', 'authorized', 'in_mediation'].includes(x.status)) ? 'conPago' : 'sinPago'
  } catch (e) {
    console.error('Error consultando pagos del pedido', pedidoId, e)
    return 'sinRespuesta'
  }
}

export type ResultadoCierre = { resultado: 'cerrado' | 'conPago' | 'sinRespuesta' | 'yaCambio'; puntos: number }

export function mensajeNoCerrado(r: Exclude<ResultadoCierre['resultado'], 'cerrado'>, pedidoId: number): string {
  const numero = formatearNumeroPedido(pedidoId)
  if (r === 'conPago') return `Tu pedido ${numero} tiene un pago en proceso. Espera unos minutos a que se confirme.`
  if (r === 'sinRespuesta') return `No pudimos revisar el pago de tu pedido ${numero}. Intenta de nuevo en un momento.`
  return `Tu pedido ${numero} cambió mientras tanto. Revisa su estado en Mi cuenta.`
}

// modo 'abandonado': el cliente siguió con otro pedido. modo 'cliente': lo canceló con su botón
// (si un pago se cuela después, el webhook lo reembolsa solo por cancelado_at). Sin correo.
// Mercado Pago: preguntar → caducar el enlace → volver a preguntar → cerrar → liberar.
// Si hay pago o MP no responde, no se cierra ni se libera nada.
// Transferencia (solo con el botón): pasa a 'cancelado_sin_pago', que el admin todavía puede
// aprobar si el dinero sí llegó; nunca con un comprobante en revisión.
export async function cerrarPedidoSinPago(pedidoId: number, modo: 'abandonado' | 'cliente', userId?: string): Promise<ResultadoCierre> {
  const db = createServiceClient()
  const nada = (resultado: ResultadoCierre['resultado']): ResultadoCierre => ({ resultado, puntos: 0 })
  let leer = db.from('pedidos').select('id, estado, metodo_pago, mp_payment_id, mp_preference_id').eq('id', pedidoId)
  if (userId) leer = leer.eq('user_id', userId)
  const { data: pedido, error: errLeer } = await leer.maybeSingle()
  if (errLeer) return nada('sinRespuesta')
  if (!pedido) return nada('yaCambio')

  if (pedido.metodo_pago === 'transferencia') {
    if (modo !== 'cliente') return nada('yaCambio')
    // Sin cancelado_at: si el dinero sí llegó, el admin todavía puede aprobarla (y se borra la marca)
    const { data } = await db.from('pedidos').update({ estado: 'cancelado_sin_pago', cancelado_por: 'cliente' })
      .eq('id', pedidoId).in('estado', ['esperando_comprobante', 'comprobante_rechazado']).select('id')
    if (!data?.length) return nada('yaCambio')
    await liberarPrimeraCompra(pedidoId)
    return { resultado: 'cerrado', puntos: await liberarPuntosSinPago(pedidoId, 'Cancelado por el cliente: puntos liberados') }
  }

  if (pedido.estado !== 'pendiente') return nada('yaCambio')
  if (pedido.mp_payment_id) return nada('conPago')
  if (pedido.mp_preference_id) {
    const antes = await pagosDelPedido(pedidoId)
    if (antes !== 'sinPago') return nada(antes)
    let caducada = false
    try { caducada = await caducarPreferenciaMP(pedido.mp_preference_id) } catch (e) { console.error('Error caducando preferencia', pedidoId, e) }
    if (!caducada) return nada('sinRespuesta')
  }
  const despues = await pagosDelPedido(pedidoId)
  if (despues !== 'sinPago') return nada(despues)

  const ahora = new Date().toISOString()
  const { data } = await db.from('pedidos')
    .update(modo === 'cliente'
      ? { estado: 'cancelado', cancelado_at: ahora, cancelado_por: 'cliente', motivo_cancelacion: 'Cancelado por el cliente antes de pagar' }
      : { estado: 'abandonado', abandonado_at: ahora })
    .eq('id', pedidoId).eq('estado', 'pendiente').is('mp_payment_id', null).select('id, mp_preference_id')
  if (!data?.length) return nada('yaCambio')
  // El enlace se guardó mientras se cerraba (otra pestaña): también se caduca
  const preferencia = data[0].mp_preference_id
  if (preferencia && preferencia !== pedido.mp_preference_id) {
    try { await caducarPreferenciaMP(preferencia) } catch (e) { console.error('Error caducando preferencia', pedidoId, e) }
  }
  await liberarPrimeraCompra(pedidoId)
  const motivo = modo === 'cliente' ? 'Cancelado por el cliente: puntos liberados' : 'Pedido abandonado: puntos liberados'
  return { resultado: 'cerrado', puntos: await liberarPuntosSinPago(pedidoId, motivo) }
}

// Antes de crear un pedido CON puntos. Si el cliente ya tiene el mismo pedido pendiente (misma
// huella, puntos todavía apartados y enlace vigente), se reutiliza. Si no, los pedidos de Mercado
// Pago anteriores se cierran y sus puntos regresan ANTES de apartar los nuevos; si alguno no se
// puede cerrar, el pedido nuevo no se crea.
const MARGEN_REUSO_MS = 5 * 60 * 1000
export async function prepararPuntos(p: PedidoCalculado, permitirReuso: boolean): Promise<
  | { ok: true; reutilizar: { id: number; initPoint: string; token: string } | null }
  | { ok: false; error: string }
> {
  if (p.puntosUsados <= 0 || !p.userId) return { ok: true, reutilizar: null }
  const anteriores = (await apartadosDe(p.userId)).filter(esReemplazable)
  if (permitirReuso) {
    const huella = huellaPedido(p)
    const igual = anteriores.find(a => a.huella === huella && a.puntos === p.puntosUsados && a.initPoint && a.token
      && !!a.vence && Date.parse(a.vence) - Date.now() > MARGEN_REUSO_MS)
    if (igual) {
      const pagos = await pagosDelPedido(igual.id)
      if (pagos !== 'sinPago') return { ok: false, error: mensajeNoCerrado(pagos, igual.id) }
      return { ok: true, reutilizar: { id: igual.id, initPoint: igual.initPoint!, token: igual.token! } }
    }
  }
  for (const a of anteriores) {
    const r = await cerrarPedidoSinPago(a.id, 'abandonado', p.userId)
    // 'yaCambio': otra pestaña lo cerró o se pagó; apartar los puntos vuelve a revisar el saldo
    if (r.resultado === 'conPago' || r.resultado === 'sinRespuesta') return { ok: false, error: mensajeNoCerrado(r.resultado, a.id) }
  }
  return { ok: true, reutilizar: null }
}

// Cierra una transferencia sin pagar cuyo plazo venció y libera lo que tenía apartado (puntos y
// primera compra). true si la cerró; nunca toca un comprobante en revisión.
export async function vencerTransferencia(pedidoId: number): Promise<boolean> {
  const { data } = await createServiceClient().from('pedidos').update({ estado: 'cancelado_sin_pago' })
    .eq('id', pedidoId).in('estado', ['esperando_comprobante', 'comprobante_rechazado'])
    .lt('limite_transferencia_at', new Date().toISOString()).select('id, puntos_usados')
  if (!data?.length) return false
  if (Number(data[0].puntos_usados || 0) > 0) await liberarPuntosSinPago(pedidoId, 'Transferencia vencida: puntos liberados')
  await liberarPrimeraCompra(pedidoId)
  return true
}

// Transferencias propias con puntos cuyo plazo venció: se cierran sin esperar al cron diario
export async function vencerTransferenciasConPuntosDelUsuario(userId: string): Promise<number[]> {
  const vencidas = (await apartadosDe(userId)).filter(a => a.metodo === 'transferencia' && a.situacion === 'pagar' && vencido(a))
  const ids: number[] = []
  for (const a of vencidas) if (await vencerTransferencia(a.id)) ids.push(a.id)
  return ids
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

// Respaldo (cron diario): pedidos con puntos apartados cuyo pago en Mercado Pago (p. ej. una ficha
// OXXO) ya se canceló, venció o se rechazó, pero el aviso no llegó. Igual que el webhook: pasan a
// 'cancelado' (sin cancelado_at: si después se paga, se procesa normal) y se liberan sus puntos.
// Preguntar → caducar el enlace → volver a preguntar → cerrar → liberar. Solo si Mercado Pago
// confirma que TODOS los pagos terminaron sin cobro; si no responde o hay duda, no se toca nada.
const SIN_COBRO = ['cancelled', 'rejected']
async function pagosTerminaronSinCobro(pedidoId: number, pagoId: string): Promise<boolean> {
  const pedir = async (ruta: string) => {
    const res = await fetch('https://api.mercadopago.com' + ruta, {
      headers: { Authorization: `Bearer ${process.env.MP_ACCESS_TOKEN}` }, cache: 'no-store',
    })
    if (!res.ok) throw new Error(`Mercado Pago respondió ${res.status}`)
    return res.json()
  }
  // El pago guardado se consulta directo: la búsqueda puede tardar en reflejar cambios
  const pago = await pedir(`/v1/payments/${encodeURIComponent(pagoId)}`)
  if (String(pago?.external_reference) !== String(pedidoId) || !SIN_COBRO.includes(pago?.status)) return false
  const busqueda = await pedir(`/v1/payments/search?external_reference=${pedidoId}&limit=100`)
  const pagos = (busqueda?.results ?? []) as { id: number | string; status: string }[]
  const completa = Number(busqueda?.paging?.total ?? pagos.length) <= pagos.length
  return completa && pagos.some(x => String(x.id) === String(pagoId)) && pagos.every(x => SIN_COBRO.includes(x.status))
}

export async function cerrarFichasVencidasConPuntos(): Promise<number[]> {
  const db = createServiceClient()
  const limite = new Date(Date.now() - HORAS_ABANDONO * 60 * 60 * 1000).toISOString()
  const { data, error } = await db.from('pedidos')
    .select('id, mp_payment_id, mp_preference_id')
    .eq('estado', 'pendiente')
    .eq('metodo_pago', 'mercadopago')
    .not('mp_payment_id', 'is', null)
    .gt('puntos_usados', 0)
    .lt('created_at', limite)
    .order('id', { ascending: true })
    .limit(200)
  if (error) throw error
  const cerrados: number[] = []
  for (const p of data || []) {
    try {
      if (!(await pagosTerminaronSinCobro(p.id, p.mp_payment_id))) continue
      if (p.mp_preference_id) {
        if (!(await caducarPreferenciaMP(p.mp_preference_id))) continue
        if (!(await pagosTerminaronSinCobro(p.id, p.mp_payment_id))) continue
      }
      // Solo si nadie lo movió: mismo estado y mismo pago que se consultó
      const { data: cerrado, error: errCerrar } = await db.from('pedidos').update({ estado: 'cancelado' })
        .eq('id', p.id).eq('estado', 'pendiente').eq('mp_payment_id', p.mp_payment_id).select('id')
      if (errCerrar) throw errCerrar
      if (!cerrado?.length) continue
      cerrados.push(p.id)
      await liberarPuntosSinPago(p.id, 'Pago vencido o cancelado: puntos liberados')
      await liberarPrimeraCompra(p.id)
    } catch (e) {
      console.error('Rewards: no se pudo revisar el pago vencido del pedido', p.id, e)
    }
  }
  return cerrados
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
