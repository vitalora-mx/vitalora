// ============================================================
// Correos de seguridad de la cuenta (SOLO SERVIDOR): contraseña cambiada,
// confirmar correo nuevo, aviso al correo anterior y correo cambiado.
// Sirven igual para clientes y para el equipo del panel.
// ============================================================
import { enviarCorreo } from '@/lib/enviar-correo'

const escapar = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
const PARRAFO = 'font-size:14px;color:#555;line-height:1.7;margin:0 0 16px;'
const PIE = 'font-size:12px;color:#999;line-height:1.6;margin:24px 0 0;'

function boton(enlace: string, texto: string) {
  return `<div style="text-align:center;margin:28px 0;"><a href="${escapar(enlace)}" style="display:inline-block;background:#0E0E0E;color:#C9A961;text-decoration:none;padding:14px 32px;border-radius:4px;font-size:14px;font-weight:600;letter-spacing:0.05em;">${texto}</a></div>`
}

function plantilla(titulo: string, cuerpo: string) {
  return `<!DOCTYPE html><html><head><meta charset="utf-8"></head>
<body style="margin:0;padding:0;background:#F5F0E8;font-family:Georgia,'Times New Roman',serif;">
<div style="max-width:560px;margin:0 auto;background:white;">
  <div style="background:#0E0E0E;padding:32px;text-align:center;">
    <img src="https://vitalora.com.mx/images/logo/logo-footer.png" alt="Vitalora" width="150" style="display:block;margin:0 auto;max-width:150px;height:auto;" />
  </div>
  <div style="padding:40px 32px;">
    <h2 style="font-size:22px;color:#0E0E0E;margin:0 0 16px;font-weight:400;">${titulo}</h2>
    ${cuerpo}
  </div>
  <div style="background:#0E0E0E;padding:24px;text-align:center;">
    <p style="font-size:12px;color:rgba(245,240,232,0.6);margin:0;">Vitalora · hola@vitalora.com.mx</p>
  </div>
</div></body></html>`
}

const DE = 'Vitalora <hola@vitalora.com.mx>'

// Fecha y hora de México para los avisos
function ahoraMexico() {
  return new Date().toLocaleString('es-MX', { timeZone: 'America/Mexico_City', dateStyle: 'long', timeStyle: 'short' })
}

// Oculta parte de un correo para mostrarlo en el aviso al correo anterior: ga****@gmail.com
export function correoOculto(email: string) {
  const [usuario, dominio] = email.split('@')
  if (!dominio) return '****'
  return `${usuario.slice(0, 2)}${'*'.repeat(Math.max(3, usuario.length - 2))}@${dominio}`
}

export function enviarPasswordCambiada(p: { email: string; base: string }) {
  return enviarCorreo({
    from: DE,
    to: p.email,
    subject: 'Tu contraseña de Vitalora cambió',
    html: plantilla('Tu contraseña cambió', `
      <p style="${PARRAFO}">La contraseña de tu cuenta de Vitalora se cambió el ${escapar(ahoraMexico())} (hora del centro de México). Por seguridad, cerramos tu sesión en los demás dispositivos.</p>
      <p style="${PARRAFO}"><strong>¿No fuiste tú?</strong> Crea una contraseña nueva ahora mismo y escríbenos a <a href="mailto:hola@vitalora.com.mx" style="color:#A8873F;">hola@vitalora.com.mx</a>.</p>
      ${boton(`${p.base}/recuperar`, 'Recuperar mi cuenta')}
      <p style="${PIE}">Si fuiste tú, no tienes que hacer nada.</p>`),
  }, 'contraseña cambiada')
}

export function enviarConfirmarCorreoNuevo(p: { email: string; enlace: string }) {
  return enviarCorreo({
    from: DE,
    to: p.email,
    subject: 'Confirma tu nuevo correo — Vitalora',
    html: plantilla('Confirma tu nuevo correo', `
      <p style="${PARRAFO}">Pediste usar este correo para tu cuenta de Vitalora. Para terminar el cambio, confírmalo con el botón. El enlace vence en 1 hora.</p>
      ${boton(p.enlace, 'Confirmar mi correo')}
      <p style="${PIE}">Si no pediste este cambio, ignora este correo: no se cambiará nada.</p>`),
  }, 'confirmar correo nuevo')
}

export function enviarAvisoCambioSolicitado(p: { email: string; nuevo: string; enlaceCancelar: string }) {
  return enviarCorreo({
    from: DE,
    to: p.email,
    subject: 'Pidieron cambiar el correo de tu cuenta de Vitalora',
    html: plantilla('Pidieron cambiar tu correo', `
      <p style="${PARRAFO}">El ${escapar(ahoraMexico())} (hora del centro de México) se pidió cambiar el correo de tu cuenta de Vitalora a <strong>${escapar(correoOculto(p.nuevo))}</strong>. El cambio se hace solo cuando se confirme desde ese correo.</p>
      <p style="${PARRAFO}"><strong>¿No fuiste tú?</strong> Cancela el cambio y crea una contraseña nueva: alguien conoce la actual.</p>
      ${boton(p.enlaceCancelar, 'Cancelar el cambio')}
      <p style="${PIE}">Si fuiste tú, no tienes que hacer nada aquí.</p>`),
  }, 'aviso de cambio de correo')
}

export function enviarCorreoCambiado(p: { email: string; nuevo: string }) {
  return enviarCorreo({
    from: DE,
    to: p.email,
    subject: 'El correo de tu cuenta de Vitalora cambió',
    html: plantilla('Tu correo cambió', `
      <p style="${PARRAFO}">El ${escapar(ahoraMexico())} (hora del centro de México) se confirmó el cambio del correo de tu cuenta de Vitalora a <strong>${escapar(correoOculto(p.nuevo))}</strong>. Desde ahora inicias sesión con ese correo; tus pedidos, facturas y Rewards siguen en tu cuenta.</p>
      <p style="${PARRAFO}"><strong>¿No fuiste tú?</strong> Escríbenos de inmediato a <a href="mailto:hola@vitalora.com.mx" style="color:#A8873F;">hola@vitalora.com.mx</a> para recuperar tu cuenta.</p>`),
  }, 'correo cambiado')
}

// ── Verificación en dos pasos del panel ──────────────────────────────────────

export function enviarDosPasosActivada(p: { email: string }) {
  return enviarCorreo({
    from: DE,
    to: p.email,
    subject: 'Activaste la verificación en dos pasos — Panel de Vitalora',
    html: plantilla('Verificación en dos pasos activada', `
      <p style="${PARRAFO}">El ${escapar(ahoraMexico())} (hora del centro de México) se registró una app de autenticación en tu cuenta del panel de Vitalora. Desde ahora, al entrar te pediremos un código de esa app.</p>
      <p style="${PARRAFO}">Guarda tus códigos de respaldo en un lugar seguro: son la forma de entrar si pierdes el celular.</p>
      <p style="${PIE}">¿No fuiste tú? Avisa de inmediato al dueño del panel.</p>`),
  }, '2fa activada')
}

export function enviarCodigoRespaldoUsado(p: { email: string }) {
  return enviarCorreo({
    from: DE,
    to: p.email,
    subject: 'Se usó un código de respaldo — Panel de Vitalora',
    html: plantilla('Se usó un código de respaldo', `
      <p style="${PARRAFO}">El ${escapar(ahoraMexico())} (hora del centro de México) se entró al panel de Vitalora con uno de tus códigos de respaldo. Por seguridad quitamos tu app de autenticación anterior, tus dispositivos de confianza y tus otros códigos: hay que registrar la app otra vez.</p>
      <p style="${PIE}">¿No fuiste tú? Cambia tu contraseña y avisa de inmediato al dueño del panel.</p>`),
  }, 'código de respaldo usado')
}

export function enviarDosPasosReiniciada(p: { email: string; por: string }) {
  return enviarCorreo({
    from: DE,
    to: p.email,
    subject: 'Se reinició tu verificación en dos pasos — Panel de Vitalora',
    html: plantilla('Verificación en dos pasos reiniciada', `
      <p style="${PARRAFO}">El ${escapar(ahoraMexico())} (hora del centro de México), ${escapar(p.por)} reinició la verificación en dos pasos de tu cuenta del panel de Vitalora. La próxima vez que entres tendrás que registrar tu app de autenticación otra vez.</p>
      <p style="${PIE}">¿No lo pediste? Avisa de inmediato al dueño del panel.</p>`),
  }, '2fa reiniciada')
}

export function enviarDosPasosDesactivada(p: { email: string }) {
  return enviarCorreo({
    from: DE,
    to: p.email,
    subject: 'Desactivaste la verificación en dos pasos — Panel de Vitalora',
    html: plantilla('Verificación en dos pasos desactivada', `
      <p style="${PARRAFO}">El ${escapar(ahoraMexico())} (hora del centro de México) se quitó la app de autenticación de tu cuenta del panel de Vitalora. Desde ahora entras solo con tu contraseña.</p>
      <p style="${PIE}">¿No fuiste tú? Cambia tu contraseña y avisa de inmediato al dueño del panel.</p>`),
  }, '2fa desactivada')
}
