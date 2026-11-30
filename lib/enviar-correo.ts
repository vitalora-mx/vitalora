// ============================================================
// Envío de correos con Resend (SOLO SERVIDOR).
// resend.emails.send NO lanza error cuando Resend rechaza un correo: lo devuelve en `error`.
// Aquí se registra y, si es temporal, se reintenta una vez con la misma clave de idempotencia
// (Resend no lo manda dos veces). Nunca lanza: un correo no tumba un pago ni un reembolso.
// Devuelve true solo si Resend lo aceptó.
// ============================================================
import { randomUUID } from 'crypto'
import { Resend } from 'resend'

// Errores que se pueden reintentar: límite por segundo, falla de Resend o de conexión.
// La cuota agotada y los datos inválidos no mejoran con un reintento.
function esErrorTemporal(error: { name?: string; statusCode?: number | null }): boolean {
  if (error.name === 'daily_quota_exceeded' || error.name === 'monthly_quota_exceeded') return false
  const codigo = error.statusCode
  return codigo == null || codigo === 429 || codigo >= 500 || error.name === 'concurrent_idempotent_requests'
}

export interface Correo { from: string; to: string; subject: string; html: string; replyTo?: string }

// que: qué correo es, para el registro (sin datos del cliente).
// clave: solo si el mismo correo nunca debe salir dos veces. Sin ella, cada llamada usa una clave
// nueva que solo protege su propio reintento (un segundo rechazo o reembolso sí manda su correo).
export async function enviarCorreo(correo: Correo, que: string, clave: string = randomUUID()): Promise<boolean> {
  for (let intento = 1; intento <= 2; intento++) {
    let temporal = true
    try {
      const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send(correo, { idempotencyKey: clave })
      if (!error) return true
      temporal = esErrorTemporal(error)
      console.error(`Correo no enviado (${que}), intento ${intento}: ${error.name} (${error.statusCode}) ${error.message}`)
    } catch (e) {
      console.error(`Correo no enviado (${que}), intento ${intento}:`, e)
    }
    if (!temporal) return false
    if (intento === 1) await new Promise(ok => setTimeout(ok, 1200))
  }
  return false
}
