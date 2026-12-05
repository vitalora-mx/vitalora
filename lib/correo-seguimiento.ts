// ============================================================
// Correo con el enlace de seguimiento ("¿No encuentras tu correo?"). SOLO SERVIDOR.
// Sale solo al correo de la compra. Mismo estilo que el correo de guía.
// ============================================================
import { enviarCorreo } from '@/lib/enviar-correo'
import { formatearNumeroPedido } from '@/lib/utils'

const escapar = (s: string) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))

export function enviarCorreoSeguimiento(pedidoId: number, email: string, enlace: string): Promise<boolean> {
  const numeroPedido = formatearNumeroPedido(pedidoId)
  const html = `
<!DOCTYPE html>
<html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:Georgia,'Times New Roman',serif;">
<div style="max-width:600px;margin:0 auto;background:white;">
  <div style="background:#0E0E0E;padding:32px;text-align:center;">
    <img src="https://vitalora.com.mx/images/logo/logo-footer.png" alt="Vitalora" width="160" style="display:block;margin:0 auto;max-width:160px;height:auto;" />
    <div style="font-size:10px;letter-spacing:0.3em;color:#C9A961;margin-top:4px;">WELLNESS</div>
  </div>

  <div style="padding:40px 32px;text-align:center;">
    <div style="font-size:40px;margin-bottom:8px;">📦</div>
    <h1 style="font-size:24px;color:#0E0E0E;margin:0 0 8px;font-weight:400;">Seguimiento de tu envío</h1>
    <p style="font-size:14px;color:#666;line-height:1.6;margin:0 0 28px;">Nos pediste el enlace para seguir el envío de tu pedido <strong>${numeroPedido}</strong>. Aquí está:</p>
    <a href="${escapar(enlace)}" target="_blank" style="display:inline-block;background:#0E0E0E;color:#C9A961;text-decoration:none;padding:16px 36px;border-radius:4px;font-size:15px;font-weight:600;letter-spacing:0.05em;">Ver seguimiento</a>
    <p style="margin:28px 0 0;font-family:Arial,sans-serif;font-size:12px;color:#888;line-height:1.6;">Si no pediste este correo, puedes ignorarlo: el enlace solo muestra la paquetería, la guía y los pasos del envío.</p>
  </div>

  <div style="background:#0E0E0E;padding:24px;text-align:center;">
    <p style="font-size:12px;color:rgba(245,240,232,0.6);margin:0;">Vitalora · hola@vitalora.com.mx</p>
  </div>
</div></body></html>`

  return enviarCorreo({
    from: 'Vitalora <hola@vitalora.com.mx>',
    to: email,
    subject: `Seguimiento de tu pedido ${numeroPedido} 📦`,
    html,
  }, 'enlace de seguimiento')
}
