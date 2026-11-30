// ============================================================
// Recordatorio de entregas pendientes (SOLO SERVIDOR, cron diario).
// Pedidos en "enviado" (o "reembolso_parcial" sin entrega registrada) con más de DIAS_RECORDATORIO_ENTREGA días: un solo correo al
// admin por pedido (candado en alertas_enviadas). Al cliente no se le manda nada y
// el estado NUNCA cambia por el paso del tiempo: lo decide el admin.
// ============================================================
import { Resend } from 'resend'
import { createServiceClient } from '@/lib/supabase/service'
import { formatearNumeroPedido } from '@/lib/utils'
import { linkRastreo } from '@/lib/guia-cliente'
import { DIAS_RECORDATORIO_ENTREGA, diasDesdeEnvio, entregaAtrasada } from '@/lib/estados-pedido'

const ADMIN_EMAIL = 'gabomaciel7@gmail.com'
const SITIO = 'https://vitalora.com.mx'
const MAX_CORREOS = 20

const escapar = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

interface PedidoEnviado {
  id: number; estado: string; nombre: string; apellido: string; email: string; telefono: string | null
  numero_guia: string | null; paqueteria: string | null; guia_url_rastreo: string | null
  guia_entorno: string | null; enviado_at: string | null; entregado_at: string | null
}

async function enviarRecordatorio(p: PedidoEnviado, ahora: number): Promise<boolean> {
  const numero = formatearNumeroPedido(p.id)
  const dias = diasDesdeEnvio(p, ahora)
  const rastreo = p.numero_guia
    ? (p.guia_url_rastreo && /^https:\/\//.test(p.guia_url_rastreo) ? p.guia_url_rastreo : linkRastreo(p.paqueteria || '', p.numero_guia))
    : null
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: 'Vitalora <hola@vitalora.com.mx>',
      to: ADMIN_EMAIL,
      subject: `Revisar entrega: pedido ${numero} lleva ${dias} días enviado`,
      html: `<div style="font-family:Arial,sans-serif;font-size:14px;color:#333;line-height:1.6;max-width:560px;">
        <h2 style="font-size:18px;margin:0 0 12px;">¿Ya se entregó el pedido ${numero}?</h2>
        <p style="margin:0 0 12px;">Se envió hace <strong>${dias} días</strong> y no tiene entrega registrada. Revísalo en la paquetería y, si ya llegó, márcalo como Entregado en el admin.</p>
        <p style="margin:0 0 12px;">${p.numero_guia ? `${escapar(p.paqueteria)} · guía <strong>${escapar(p.numero_guia)}</strong>` : 'El pedido no tiene número de guía.'}</p>
        <p style="margin:0 0 12px;">Cliente: ${escapar(p.nombre)} ${escapar(p.apellido)} · ${escapar(p.email)}${p.telefono ? ' · ' + escapar(p.telefono) : ''}</p>
        <p style="margin:0 0 12px;">
          <a href="${SITIO}/admin/pedidos/${p.id}">Ver el pedido en el admin</a>
          ${rastreo ? ` · <a href="${escapar(rastreo)}">Rastreo en la paquetería</a>` : ''}
        </p>
        <p style="color:#888;font-size:12px;">Aviso automático (uno solo por pedido). El estado del pedido no cambió.</p>
      </div>`,
    })
    // Resend no lanza excepción cuando rechaza el correo: devuelve `error`
    if (error) {
      console.error('Recordatorio de entrega: Resend lo rechazó', p.id, error)
      return false
    }
    return true
  } catch (e) {
    console.error('Recordatorio de entrega: no se pudo enviar', p.id, e)
    return false
  }
}

export async function recordarEntregasPendientes(ahora = Date.now()): Promise<{ atrasados: number; enviados: number; fallidos: number }> {
  const db = createServiceClient()
  const limite = new Date(ahora - DIAS_RECORDATORIO_ENTREGA * 24 * 3600 * 1000).toISOString()
  const { data, error } = await db.from('pedidos')
    .select('id, estado, nombre, apellido, email, telefono, numero_guia, paqueteria, guia_url_rastreo, guia_entorno, enviado_at, entregado_at')
    .in('estado', ['enviado', 'reembolso_parcial'])
    .lt('enviado_at', limite)
    .order('enviado_at', { ascending: true })
  if (error) throw error

  const atrasados = ((data || []) as PedidoEnviado[]).filter(p => entregaAtrasada(p, ahora))
  let enviados = 0, fallidos = 0
  for (const p of atrasados) {
    if (enviados + fallidos >= MAX_CORREOS) break
    const clave = `entrega-pendiente:${p.id}`
    // El candado va primero: si la clave ya existe, ese pedido ya tuvo su correo
    const { error: ocupado } = await db.from('alertas_enviadas').insert({ clave })
    if (ocupado) {
      if (ocupado.code !== '23505') {
        console.error('Recordatorio de entrega: no se pudo registrar', clave, ocupado)
        fallidos++
      }
      continue
    }
    if (await enviarRecordatorio(p, ahora)) {
      enviados++
    } else {
      fallidos++
      // Se suelta el candado para reintentar en el siguiente cron
      const { error: errSoltar } = await db.from('alertas_enviadas').delete().eq('clave', clave)
      if (errSoltar) console.error('Recordatorio de entrega: no se soltó el candado', clave, errSoltar)
    }
  }
  return { atrasados: atrasados.length, enviados, fallidos }
}
