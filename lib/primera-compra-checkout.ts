// ============================================================
// Descuento de primera compra al crear pedidos (SOLO SERVIDOR).
// Ver lib/primera-compra.ts para apartarlo y liberarlo.
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'
import type { PedidoCalculado } from '@/lib/checkout'
import { cerrarPedidoSinPago, pagosDelPedido, vencerTransferencia } from '@/lib/abandonados'
import { apartarPrimeraCompra } from '@/lib/primera-compra'
import { formatearNumeroPedido } from '@/lib/utils'

const TERMINADOS = ['abandonado', 'cancelado', 'cancelado_sin_pago', 'reembolsado']
const TRANSFERENCIA_SIN_PAGAR = ['esperando_comprobante', 'comprobante_rechazado', 'comprobante_en_revision']

interface Duenio {
  id: number; estado: string; metodo_pago: string | null; mp_payment_id: string | null; limite_transferencia_at: string | null
}

// apartadaEn: número del pedido sin pagar que la tiene (solo si por eso no se puede usar)
export interface EstadoPrimeraCompra { disponible: boolean; apartadaEn: string | null }

async function leer(userId: string): Promise<{ usada: boolean; duenio: Duenio | null } | null> {
  const db = createServiceClient()
  const { data: perfil, error } = await db
    .from('perfiles').select('primera_compra_usada, primera_compra_pedido_id').eq('id', userId).maybeSingle()
  if (error) throw error
  if (!perfil) return null
  const id = perfil.primera_compra_pedido_id
  if (id == null) return { usada: !!perfil.primera_compra_usada, duenio: null }
  const { data: duenio, error: errDuenio } = await db
    .from('pedidos').select('id, estado, metodo_pago, mp_payment_id, limite_transferencia_at').eq('id', id).maybeSingle()
  if (errDuenio) throw errDuenio
  // El pedido que la tenía ya terminó o no existe: la base deja que otro la tome
  if (!duenio || TERMINADOS.includes(duenio.estado)) return { usada: false, duenio: null }
  return { usada: !!perfil.primera_compra_usada, duenio: duenio as Duenio }
}

const esMPSinPago = (d: Duenio) => d.estado === 'pendiente' && d.metodo_pago === 'mercadopago' && !d.mp_payment_id

// ¿Puede usarse en un pedido nuevo? Si la tiene un pedido de Mercado Pago sin ningún pago, sí (ese
// pedido se reutiliza o se cierra al crear el nuevo). Con ficha, pago en proceso, Mercado Pago sin
// respuesta o una transferencia en espera, no. Una transferencia vencida se cierra aquí mismo.
export async function consultarPrimeraCompra(userId: string): Promise<EstadoPrimeraCompra> {
  const actual = await leer(userId)
  if (!actual) return { disponible: false, apartadaEn: null }
  const { usada, duenio } = actual
  if (!duenio) return { disponible: !usada, apartadaEn: null }

  const apartada: EstadoPrimeraCompra = { disponible: false, apartadaEn: formatearNumeroPedido(duenio.id) }
  if (duenio.metodo_pago === 'transferencia' && TRANSFERENCIA_SIN_PAGAR.includes(duenio.estado)) {
    const vencida = duenio.estado !== 'comprobante_en_revision'
      && !!duenio.limite_transferencia_at && Date.parse(duenio.limite_transferencia_at) <= Date.now()
    if (vencida && await vencerTransferencia(duenio.id)) return { disponible: true, apartadaEn: null }
    return apartada
  }
  if (duenio.estado === 'pendiente') {
    if (esMPSinPago(duenio) && (await pagosDelPedido(duenio.id)) === 'sinPago') return { disponible: true, apartadaEn: null }
    return apartada
  }
  // Pagado (o en revisión de monto): ya se usó
  return { disponible: false, apartadaEn: null }
}

// Aparta el descuento para un pedido recién creado, o para el que se va a reutilizar. Si lo tiene
// otro pedido de Mercado Pago sin pago, antes lo cierra (pregunta a MP, caduca su enlace, vuelve a
// preguntar). true también cuando el pedido no lleva este descuento.
export async function tomarPrimeraCompra(p: PedidoCalculado, pedidoId: number): Promise<boolean> {
  if (p.descuentoTipo !== 'primera_compra' || !p.userId) return true
  try {
    const duenio = (await leer(p.userId))?.duenio
    if (duenio && duenio.id !== pedidoId && esMPSinPago(duenio)) await cerrarPedidoSinPago(duenio.id, 'abandonado', p.userId)
  } catch (e) {
    console.error(`Primera compra: no se revisó el pedido anterior (pedido ${pedidoId}):`, e)
  }
  return apartarPrimeraCompra(pedidoId)
}

export const PRIMERA_COMPRA_CAMBIO = {
  error: 'Tu descuento de primera compra ya no está disponible para este pedido. Lo quitamos: revisa el total y vuelve a intentarlo.',
  primeraCompraCambio: true,
}
