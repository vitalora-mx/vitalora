// ============================================================
// Vitalora Rewards — freno de emergencia. SOLO SERVIDOR.
// Tabla rewards_interruptores (inscripciones, codigos, puntos): la mueve el admin en
// /admin/rewards con la función rewards_cambiar_interruptor. Se lee en cada operación, sin caché.
// Si no se puede leer, esa parte se trata como PAUSADA (la compra normal sigue).
// Con "visible" apagado (lib/rewards-config.ts) las tres están en pausa.
//
// La pausa solo frena lo NUEVO: pedidos ya creados, cancelaciones, reembolsos, devolución de
// puntos y acreditación de pendientes no pasan por aquí.
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'
import { REWARDS_VISIBLE } from '@/lib/rewards-config'
import type { EstadoRewards } from '@/lib/lora-rewards'

const TODO_EN_PAUSA: EstadoRewards = { inscripciones: false, codigos: false, puntos: false }
const ESPERA_MAX_MS = 4000

export const MENSAJE_PAUSA = {
  inscripciones: 'Las inscripciones a Vitalora Rewards están en pausa por ahora.',
  codigos: 'Los códigos Rewards están en pausa por ahora.',
  puntos: 'El uso de puntos está en pausa por ahora. Tus puntos siguen en tu Monedero.',
}

// true = funciona, false = en pausa
export async function leerInterruptores(): Promise<EstadoRewards> {
  if (!REWARDS_VISIBLE) return { ...TODO_EN_PAUSA }
  try {
    const { data, error } = await createServiceClient()
      .from('rewards_interruptores').select('parte, pausado').abortSignal(AbortSignal.timeout(ESPERA_MAX_MS))
    if (error) throw error
    const activo = (parte: string) => (data ?? []).find(f => f.parte === parte)?.pausado === false
    return { inscripciones: activo('inscripciones'), codigos: activo('codigos'), puntos: activo('puntos') }
  } catch (e) {
    console.error('Rewards: no se leyeron los interruptores; se tratan como en pausa:', e)
    return { ...TODO_EN_PAUSA }
  }
}
