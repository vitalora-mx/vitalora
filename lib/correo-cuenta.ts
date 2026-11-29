// ============================================================
// Confirmación al cliente de que su cuenta se eliminó (SOLO SERVIDOR).
// La dirección llega de la base en el momento y no se guarda después.
// ============================================================
import { Resend } from 'resend'

const escapar = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const PARRAFO = 'font-size:14px;color:#555;line-height:1.8;margin:0 0 16px;'

export async function enviarCuentaEliminada(p: {
  email: string; nombre: string | null; folio: number; pedidos: number; resenas: number; archivos: number; miembro: boolean
}): Promise<boolean> {
  const borrado = ['tu acceso, tu perfil y tus direcciones guardadas']
  if (p.archivos > 0) borrado.push('las fotos de tus reseñas')
  const conservado: string[] = []
  if (p.pedidos > 0) conservado.push('Tus pedidos y los documentos relacionados (como facturas y comprobantes), para cumplir obligaciones legales y atender aclaraciones. Ya no están ligados a una cuenta.')
  if (p.resenas > 0) conservado.push('El texto de tus reseñas, publicado como “Cliente de Vitalora”. Si quieres que lo borremos, escríbenos.')
  try {
    const { error } = await new Resend(process.env.RESEND_API_KEY).emails.send({
      from: 'Vitalora <hola@vitalora.com.mx>',
      to: p.email,
      subject: 'Eliminamos tu cuenta de Vitalora',
      html: `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:Georgia,'Times New Roman',serif;">
<div style="max-width:600px;margin:0 auto;background:white;">
  <div style="background:#0E0E0E;padding:32px;text-align:center;">
    <img src="https://vitalora.com.mx/images/logo/logo-footer.png" alt="Vitalora" width="160" style="display:block;margin:0 auto;max-width:160px;height:auto;" />
    <div style="font-size:10px;letter-spacing:0.3em;color:#C9A961;margin-top:4px;">WELLNESS</div>
  </div>
  <div style="padding:40px 32px;">
    <h1 style="font-size:24px;color:#0E0E0E;margin:0 0 24px;font-weight:400;text-align:center;">Eliminamos tu cuenta</h1>
    <p style="${PARRAFO}">Hola${p.nombre ? ', ' + escapar(p.nombre) : ''}: atendimos tu solicitud de eliminar tu cuenta de Vitalora (folio ${p.folio}).</p>
    <p style="${PARRAFO}"><strong>Qué eliminamos:</strong> ${borrado.join(' y ')}.${p.miembro ? ' También cerramos tu Monedero Rewards; tu código ya no funciona.' : ''}</p>
    ${conservado.length ? `<p style="${PARRAFO}"><strong>Qué conservamos:</strong></p><ul style="${PARRAFO}padding-left:20px;">${conservado.map(c => `<li style="margin:0 0 8px;">${c}</li>`).join('')}</ul>` : ''}
    <p style="${PARRAFO}">Si no pediste esto o tienes dudas, escríbenos a <a href="mailto:hola@vitalora.com.mx" style="color:#A8873F;">hola@vitalora.com.mx</a> con tu folio.</p>
  </div>
  <div style="background:#0E0E0E;padding:24px;text-align:center;">
    <p style="font-size:12px;color:rgba(245,240,232,0.6);margin:0;">Vitalora · hola@vitalora.com.mx</p>
  </div>
</div></body></html>`,
    })
    if (error) throw error
    return true
  } catch (e) {
    console.error('Error al enviar la confirmación de cuenta eliminada, folio', p.folio, e)
    return false
  }
}
