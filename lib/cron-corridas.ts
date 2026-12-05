// ============================================================
// Registro de corridas de los crons de Vercel (tabla cron_corridas). SOLO SERVIDOR.
//
// Cada corrida autorizada deja una fila: se crea al empezar y se cierra al terminar
// con ok, resumen (lo mismo que responde la ruta) y error. Una fila sin `fin` = la
// corrida se cortó a la mitad (p. ej. por el límite de tiempo de la función).
// Las llamadas rechazadas (401) no se registran.
//
// Registrar nunca debe tumbar el cron: nada de esto lanza errores; si falla
// (o la tabla no existe), se anota en el log y se sigue.
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'

export type NombreCron = 'cancelar-transferencias' | 'escalacion-influencers'

// Crea la fila de la corrida. Regresa su id, o null si no se pudo registrar.
export async function iniciarCorrida(cron: NombreCron): Promise<number | null> {
  try {
    const { data, error } = await createServiceClient()
      .from('cron_corridas')
      .insert({ cron, inicio: new Date().toISOString() }) // mismo reloj que `fin`
      .select('id')
      .single()
    if (error) {
      console.error(`Cron ${cron}: no se pudo registrar el inicio de la corrida`, error.message)
      return null
    }
    return data.id as number
  } catch (e) {
    console.error(`Cron ${cron}: no se pudo registrar el inicio de la corrida`, e)
    return null
  }
}

// Cierra la fila de la corrida. Sin id (no se pudo iniciar), no hace nada.
export async function terminarCorrida(
  id: number | null,
  r: { ok: boolean; resumen?: unknown; error?: string | null }
): Promise<void> {
  if (id === null) return
  try {
    const { error } = await createServiceClient()
      .from('cron_corridas')
      .update({
        fin: new Date().toISOString(),
        ok: r.ok,
        resumen: r.resumen ?? null,
        error: r.error ?? null,
      })
      .eq('id', id)
    if (error) console.error(`Cron: no se pudo cerrar la corrida ${id}`, error.message)
  } catch (e) {
    console.error(`Cron: no se pudo cerrar la corrida ${id}`, e)
  }
}

// Texto corto de un error para la columna `error`
export function textoError(e: unknown): string {
  const t = e instanceof Error ? e.message : String(e)
  return t.slice(0, 500)
}
