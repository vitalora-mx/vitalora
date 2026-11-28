// ============================================================
// Efectos de un pedido que pasa a PAGADO (SOLO SERVIDOR).
// Los usan el webhook de Mercado Pago y el pedido de $0 pagado con puntos
// (app/api/pedido-con-puntos). La aprobación de transferencias tiene los suyos.
// Quien llama ya movió el pedido a 'pagado' de forma atómica: esto corre una sola vez.
// ============================================================
import { Resend } from 'resend'
import { createServiceClient } from '@/lib/supabase/service'
import { formatearNumeroPedido } from '@/lib/utils'
import { filaDescuentoHTML, resumenInternoHTML, envioSinCargo, filaZonaExtendidaHTML, avisoCancelacionHTML } from '@/lib/correoPedido'
import { registrarComisionYAvisar } from '@/lib/comisiones'
import { descontarStockUnaVez } from '@/lib/inventario'
import { registrarGananciaPendiente } from '@/lib/rewards-ganancias'

const resend = new Resend(process.env.RESEND_API_KEY)

// Errores que se pueden reintentar: límite por segundo, falla de Resend o de conexión.
// La cuota agotada y los datos inválidos no mejoran con un reintento.
function esErrorTemporal(error: { name?: string; statusCode?: number | null }): boolean {
  if (error.name === 'daily_quota_exceeded' || error.name === 'monthly_quota_exceeded') return false
  const codigo = error.statusCode
  return codigo == null || codigo === 429 || codigo >= 500 || error.name === 'concurrent_idempotent_requests'
}

// resend.emails.send NO lanza error cuando Resend rechaza un correo: lo devuelve en `error`.
// Se registra con el número de pedido y, si es temporal, se reintenta una vez con la misma clave
// de idempotencia (Resend no lo manda dos veces). Nunca lanza: un correo no tumba un pago.
async function enviarCorreo(pedidoId: number, cual: 'cliente' | 'admin', correo: { from: string; to: string; subject: string; html: string }): Promise<boolean> {
  const idempotencyKey = `pago-confirmado/${pedidoId}/${cual}`
  for (let intento = 1; intento <= 2; intento++) {
    let temporal = true
    try {
      const { error } = await resend.emails.send(correo, { idempotencyKey })
      if (!error) return true
      temporal = esErrorTemporal(error)
      console.error(`Correo de pago (${cual}) del pedido ${pedidoId}, intento ${intento}: ${error.name} (${error.statusCode}) ${error.message}`)
    } catch (e) {
      console.error(`Correo de pago (${cual}) del pedido ${pedidoId}, intento ${intento}:`, e)
    }
    if (!temporal) return false
    if (intento === 1) await new Promise(ok => setTimeout(ok, 1200))
  }
  return false
}

// pedido: fila completa de pedidos con pedido_items
export async function efectosPagoAprobado(pedido: any, opciones: { conGanancia: boolean }): Promise<void> {
  const supabaseAdmin = createServiceClient()

  // Descontar stock (variante / kit / producto normal) una sola vez
  await descontarStockUnaVez(pedido.id)

  await enviarCorreosPagoConfirmado(pedido)

  // Marcar primera_compra_usada si aplica
  if (pedido.user_id && pedido.descuento_tipo === 'primera_compra') {
    await supabaseAdmin.from('perfiles').update({ primera_compra_usada: true }).eq('id', pedido.user_id)
  }

  // Usos del código de descuento (los códigos Vitalora Rewards no tienen límite de usos)
  if (pedido.codigo_descuento && !pedido.rewards_miembro_id) {
    await supabaseAdmin.rpc('incrementar_uso_codigo', { codigo_param: pedido.codigo_descuento })
    if (pedido.email) {
      try {
        await supabaseAdmin.from('codigos_usados').insert({
          codigo: pedido.codigo_descuento,
          email: pedido.email.toLowerCase(),
          pedido_id: pedido.id,
        })
      } catch {}
    }
    // Comisión de embajadora (si el código es de una)
    await procesarComisionInfluencer(pedido)
  }

  // Vitalora Rewards: ganancia pendiente para el dueño del código
  if (opciones.conGanancia) await registrarGananciaPendiente(pedido)
}

// ============================================================
// PROGRAMA DE INFLUENCERS
// Cuando un pedido pagado usó un código de embajadora:
//   1. Registrar la comisión (lib/comisiones.ts: candado de primera compra,
//      cálculo por porcentaje o monto fijo por pieza, copia de la configuración)
//   2. Avisar a la embajadora por correo
// ============================================================
async function procesarComisionInfluencer(pedido: any) {
  await registrarComisionYAvisar(pedido)
}

export async function enviarCorreosPagoConfirmado(pedido: any) {
  const items = pedido.pedido_items || []
  const subtotal = pedido.subtotal || 0
  const costoEnvio = envioSinCargo(pedido)
  const total = pedido.total || 0

  const productosHTML = items.map((item: any) => `
    <tr>
      <td style="padding: 12px 16px; border-bottom: 1px solid #E8E0D5; font-size: 14px; color: #333;">
        <div style="font-size: 11px; letter-spacing: 0.15em; text-transform: uppercase; color: #C9A961; margin-bottom: 4px;">${item.marca}</div>
        <div style="font-weight: 500;">${item.nombre}${item.variante_nombre ? ` <span style="color:#888;font-weight:400;">(${item.variante_nombre})</span>` : ''}</div>
      </td>
      <td style="padding: 12px 16px; border-bottom: 1px solid #E8E0D5; text-align: center; font-size: 14px; color: #666;">x${item.cantidad}</td>
      <td style="padding: 12px 16px; border-bottom: 1px solid #E8E0D5; text-align: right; font-size: 14px; font-weight: 600; color: #333;">$${(item.precio * item.cantidad).toLocaleString()} MXN</td>
    </tr>
  `).join('')

  // Email al cliente
  const emailCliente = `
<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:Georgia,'Times New Roman',serif;">
<div style="max-width:600px;margin:0 auto;background:white;">
  <div style="background:#0E0E0E;padding:32px;text-align:center;">
    <img src="https://vitalora.com.mx/images/logo/logo-footer.png" alt="Vitalora" width="160" style="display:block;margin:0 auto;max-width:160px;height:auto;" />
    <div style="font-size:10px;letter-spacing:0.3em;color:#C9A961;margin-top:4px;">WELLNESS</div>
  </div>
  <div style="padding:40px 32px;text-align:center;border-bottom:1px solid #E8E0D5;">
    <div style="width:60px;height:60px;border-radius:50%;background:#F0F7F0;border:2px solid #6B8F6B;display:inline-flex;align-items:center;justify-content:center;font-size:24px;margin-bottom:20px;">&#10003;</div>
    <h2 style="font-size:24px;color:#0E0E0E;margin:0 0 8px;font-weight:400;">&iexcl;Pago confirmado, ${pedido.nombre}!</h2>
    <p style="font-size:14px;color:#888;margin:0;">Pedido ${formatearNumeroPedido(pedido.id)} &mdash; Tu pedido est&aacute; siendo preparado.</p>
  </div>
  <div style="padding:32px;">
    <h3 style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#C9A961;margin:0 0 20px;">Detalle del pedido</h3>
    <table style="width:100%;border-collapse:collapse;">
      <thead><tr>
        <th style="padding:12px 16px;text-align:left;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#999;border-bottom:2px solid #E8E0D5;">Producto</th>
        <th style="padding:12px 16px;text-align:center;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#999;border-bottom:2px solid #E8E0D5;">Cant.</th>
        <th style="padding:12px 16px;text-align:right;font-size:11px;letter-spacing:0.1em;text-transform:uppercase;color:#999;border-bottom:2px solid #E8E0D5;">Precio</th>
      </tr></thead>
      <tbody>${productosHTML}</tbody>
    </table>
    <table style="width:100%;margin-top:20px;padding-top:16px;border-top:1px solid #E8E0D5;">
      <tr><td style="font-size:13px;color:#888;padding:4px 0;">Subtotal</td><td style="font-size:13px;color:#333;text-align:right;padding:4px 0;">$${subtotal.toLocaleString()} MXN</td></tr>
      ${filaDescuentoHTML(pedido, 'font-size:13px;padding:4px 0;', 'font-size:13px;text-align:right;padding:4px 0;')}
      <tr><td style="font-size:13px;color:${costoEnvio === 0 ? '#6B8F6B' : '#888'};padding:4px 0;">Env&iacute;o</td><td style="font-size:13px;color:${costoEnvio === 0 ? '#6B8F6B' : '#333'};text-align:right;padding:4px 0;">${costoEnvio === 0 ? 'Gratis' : '$' + costoEnvio + ' MXN'}</td></tr>
      ${filaZonaExtendidaHTML(pedido, 'font-size:13px;padding:4px 0;', 'font-size:13px;text-align:right;padding:4px 0;')}
      <tr><td colspan="2" style="padding-top:12px;border-top:2px solid #0E0E0E;"></td></tr>
      <tr><td style="font-size:18px;font-weight:600;color:#0E0E0E;padding:4px 0;">Total</td><td style="font-size:18px;font-weight:600;color:#0E0E0E;text-align:right;padding:4px 0;">$${total.toLocaleString()} MXN</td></tr>
    </table>
  </div>
  <div style="padding:24px 32px;background:#FAFAF5;border-top:1px solid #E8E0D5;">
    <h3 style="font-size:11px;letter-spacing:0.2em;text-transform:uppercase;color:#C9A961;margin:0 0 12px;">Direcci&oacute;n de env&iacute;o</h3>
    <p style="font-size:14px;color:#333;line-height:1.7;margin:0;">${pedido.nombre} ${pedido.apellido}<br>${pedido.calle} ${pedido.numero}${pedido.interior ? ', Int. ' + pedido.interior : ''}<br>${pedido.colonia || ''}<br>${pedido.ciudad || ''}, ${pedido.estado_dir || ''} CP ${pedido.cp}</p>
  </div>
  <div style="padding:32px;text-align:center;">
    <p style="font-size:13px;color:#888;">Te enviaremos tu n&uacute;mero de gu&iacute;a cuando el pedido sea enviado.</p>
  </div>
  ${avisoCancelacionHTML()}
  <div style="background:#0E0E0E;padding:32px;text-align:center;">
    <div style="margin-bottom:16px;"><img src="https://vitalora.com.mx/images/logo/logo-footer.png" alt="Vitalora" width="110" style="display:block;margin:0 auto;max-width:110px;height:auto;opacity:0.8;" /></div>
    <p style="font-size:12px;color:rgba(245,240,232,0.6);margin:0 0 8px;">&iquest;Tienes dudas? Escr&iacute;benos a</p>
    <a href="mailto:hola@vitalora.com.mx" style="font-size:13px;color:#C9A961;text-decoration:none;">hola@vitalora.com.mx</a>
  </div>
</div></body></html>`

  const envios: Promise<boolean>[] = []
  try {
    envios.push(enviarCorreo(pedido.id, 'cliente', {
      from: 'Vitalora <hola@vitalora.com.mx>',
      to: pedido.email,
      subject: `Pago confirmado - Pedido ${formatearNumeroPedido(pedido.id)} - Vitalora`,
      html: emailCliente,
    }))

    const productosTexto = items.map((item: any) => `${item.marca} - ${item.nombre}${item.variante_nombre ? ` (${item.variante_nombre})` : ''} x${item.cantidad} -> $${(item.precio * item.cantidad).toLocaleString()} MXN`).join('\n')

    // Por separado: si falla el del cliente, el del admin sale de todos modos
    envios.push(enviarCorreo(pedido.id, 'admin', {
      from: 'Vitalora Ventas <hola@vitalora.com.mx>',
      to: 'gabomaciel7@gmail.com',
      subject: `Pago confirmado - Pedido ${formatearNumeroPedido(pedido.id)} - $${total.toLocaleString()} MXN`,
      html: `<html><body style="margin:0;padding:0;background:#F5F0E8;font-family:Arial,sans-serif;"><div style="max-width:600px;margin:0 auto;background:white;"><div style="background:#0E0E0E;padding:24px;text-align:center;"><img src="https://vitalora.com.mx/images/logo/logo-footer.png" alt="Vitalora" width="140" style="display:block;margin:0 auto;max-width:140px;height:auto;" /><div style="font-size:10px;letter-spacing:0.3em;color:#C9A961;margin-top:4px;">PAGO CONFIRMADO</div></div><div style="padding:32px;"><h2 style="font-size:20px;color:#0E0E0E;margin:0 0 24px;">Pedido ${formatearNumeroPedido(pedido.id)}</h2><div style="background:#F0F7F0;border:1px solid #A8C5A0;border-radius:4px;padding:16px;margin-bottom:24px;text-align:center;"><div style="font-size:28px;font-weight:700;color:#333;">$${total.toLocaleString()} MXN</div></div><h3 style="font-size:12px;letter-spacing:0.15em;text-transform:uppercase;color:#C9A961;margin:0 0 12px;">Cliente</h3><p style="font-size:14px;color:#333;line-height:1.7;margin:0 0 20px;">${pedido.nombre} ${pedido.apellido}<br>${pedido.email}<br>${pedido.telefono}</p><h3 style="font-size:12px;letter-spacing:0.15em;text-transform:uppercase;color:#C9A961;margin:0 0 12px;">Direccion</h3><p style="font-size:14px;color:#333;line-height:1.7;margin:0 0 20px;">${pedido.calle} ${pedido.numero}<br>${pedido.colonia || ''}<br>${pedido.ciudad || ''}, ${pedido.estado_dir || ''} CP ${pedido.cp}</p>${resumenInternoHTML(pedido)}<h3 style="font-size:12px;letter-spacing:0.15em;text-transform:uppercase;color:#C9A961;margin:0 0 12px;">Productos</h3><pre style="font-size:13px;color:#333;line-height:1.8;white-space:pre-wrap;margin:0;background:#FAFAF5;padding:16px;border-radius:4px;">${productosTexto}</pre></div></div></body></html>`,
    }))
  } catch (emailError) {
    console.error('Error enviando correos de pago confirmado:', emailError)
  }
  await Promise.all(envios)
}
