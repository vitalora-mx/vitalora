// ============================================================
// Descuento de primera compra: sirve en UN solo pedido (SOLO SERVIDOR).
// El perfil guarda qué pedido lo tiene (primera_compra_pedido_id). Lo apartan y lo liberan dos
// funciones de la base, con candado: primera_compra_apartar y primera_compra_liberar.
// Quién puede usarlo en un pedido nuevo se decide en lib/primera-compra-checkout.ts.
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'

type PedidoPC = { id: number; user_id?: string | null; descuento_tipo?: string | null }

export function usaPrimeraCompra(p: { user_id?: string | null; descuento_tipo?: string | null }): boolean {
  return !!p.user_id && p.descuento_tipo === 'primera_compra'
}

// Aparta el descuento para el pedido (o confirma que sigue siendo suyo). false = lo tiene otro
// pedido, ya se usó o la base no respondió (se intenta dos veces): nunca se da por apartado.
export async function apartarPrimeraCompra(pedidoId: number): Promise<boolean> {
  for (let intento = 1; intento <= 2; intento++) {
    try {
      const { data, error } = await createServiceClient().rpc('primera_compra_apartar', { p_pedido_id: pedidoId })
      if (error) throw error
      return data === true
    } catch (e) {
      console.error(`Primera compra: no se pudo apartar para el pedido ${pedidoId} (intento ${intento}):`, e)
    }
  }
  return false
}

// Pedidos sin primera compra: true (no hay nada que apartar)
export async function asegurarPrimeraCompra(pedido: PedidoPC): Promise<boolean> {
  return usaPrimeraCompra(pedido) ? apartarPrimeraCompra(pedido.id) : true
}

// Libera el descuento si lo tenía ese pedido y el pedido ya terminó (la base lo revisa).
// Llamar DESPUÉS de cambiar el estado. No lanza errores: si falla, la base igual deja que otro
// pedido lo tome, porque su dueño ya terminó.
export async function liberarPrimeraCompra(pedidoId: number): Promise<void> {
  try {
    const { error } = await createServiceClient().rpc('primera_compra_liberar', { p_pedido_id: pedidoId })
    if (error) throw error
  } catch (e) {
    console.error(`Primera compra: no se pudo liberar la del pedido ${pedidoId}:`, e)
  }
}

// Pedido pagado: la cuenta ya la usó. Solo si el descuento sigue siendo de ese pedido.
export async function marcarPrimeraCompraUsada(pedido: PedidoPC): Promise<void> {
  if (!usaPrimeraCompra(pedido)) return
  const { error } = await createServiceClient()
    .from('perfiles')
    .update({ primera_compra_usada: true })
    .eq('id', pedido.user_id)
    .eq('primera_compra_pedido_id', pedido.id)
  if (error) console.error(`Primera compra: no se marcó como usada (pedido ${pedido.id}):`, error)
}
