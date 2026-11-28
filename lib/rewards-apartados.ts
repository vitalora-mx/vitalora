// ============================================================
// Vitalora Rewards — puntos apartados en pedidos sin pagar. SOLO SERVIDOR.
// Solo consulta: quién cierra pedidos y libera puntos es lib/abandonados.ts.
// Los pedidos se buscan por la cuenta de la sesión, no por el navegador.
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'
import { formatearNumeroPedido } from '@/lib/utils'

// Con puntos apartados, el enlace de Mercado Pago vence a las 2 horas (luego se liberan)
export const HORAS_PAGO_CON_PUNTOS = 2
const HORA_MS = 60 * 60 * 1000

export const ESTADOS_CON_PUNTOS_APARTADOS = ['pendiente', 'esperando_comprobante', 'comprobante_rechazado', 'comprobante_en_revision']

export interface PedidoApartado {
  id: number
  puntos: number            // puntos que siguen apartados
  metodo: 'mercadopago' | 'transferencia'
  // pagar: se puede completar o cancelar · ficha: pago en proceso (OXXO) · revision: comprobante en revisión
  situacion: 'pagar' | 'ficha' | 'revision'
  vence: string | null      // ISO; null si no aplica (ficha o en revisión)
  huella: string | null
  initPoint: string | null
  token: string | null
}

// Lo que se manda al navegador (sin enlaces de pago ni tokens)
export interface ApartadoVisible {
  id: number; numero: string; puntos: number; metodo: string
  situacion: PedidoApartado['situacion']; vence: string | null; vencido: boolean
}

export async function apartadosDe(userId: string): Promise<PedidoApartado[]> {
  const db = createServiceClient()
  const { data: pedidos, error } = await db
    .from('pedidos')
    .select('id, created_at, estado, metodo_pago, mp_payment_id, rewards_canje_id, huella, mp_init_point, acceso_token, limite_transferencia_at')
    .eq('user_id', userId)
    .gt('puntos_usados', 0)
    .in('estado', ESTADOS_CON_PUNTOS_APARTADOS)
    .order('id', { ascending: false })
    .limit(20)
  if (error) throw error
  if (!pedidos?.length) return []

  const { data: movs, error: errMovs } = await db
    .from('rewards_movimientos')
    .select('id, tipo, puntos, pedido_id')
    .in('pedido_id', pedidos.map(p => p.id))
    .in('tipo', ['canje', 'devolucion_canje'])
  if (errMovs) throw errMovs

  const lista: PedidoApartado[] = []
  for (const p of pedidos) {
    const puntos = -(movs || []).filter(m => m.pedido_id === p.id).reduce((s, m) => s + m.puntos, 0)
    if (puntos <= 0) continue
    const esTransferencia = p.metodo_pago === 'transferencia'
    const situacion = esTransferencia
      ? (p.estado === 'comprobante_en_revision' ? 'revision' : 'pagar')
      : (p.mp_payment_id ? 'ficha' : 'pagar')
    lista.push({
      id: p.id, puntos, metodo: esTransferencia ? 'transferencia' : 'mercadopago', situacion,
      vence: situacion !== 'pagar' ? null
        : esTransferencia ? p.limite_transferencia_at
        : new Date(Date.parse(p.created_at) + HORAS_PAGO_CON_PUNTOS * HORA_MS).toISOString(),
      huella: p.huella, initPoint: p.mp_init_point, token: p.acceso_token,
    })
  }
  return lista
}

// Un pedido nuevo con puntos puede reemplazar a los de Mercado Pago sin ningún pago. Los de
// transferencia NO: el cliente pudo transferir ya; esos solo se cancelan con su botón.
export function esReemplazable(p: PedidoApartado): boolean {
  return p.metodo === 'mercadopago' && p.situacion === 'pagar'
}

export function vencido(p: PedidoApartado): boolean {
  return !!p.vence && Date.parse(p.vence) <= Date.now()
}

export function apartadoVisible(p: PedidoApartado): ApartadoVisible {
  return { id: p.id, numero: formatearNumeroPedido(p.id), puntos: p.puntos, metodo: p.metodo, situacion: p.situacion, vence: p.vence, vencido: vencido(p) }
}
