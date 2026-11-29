// Convierte un mensaje de Lora en HTML seguro para el chat: escapa el texto y solo agrega
// negritas, cursivas y enlaces a vitalora.com.mx.

function etiqueta(ruta: string): string {
  if (/^\/(cosmeticos|suplementos)\/producto\/[^/?#]+/.test(ruta)) return 'Ver producto →'
  if (/^\/(rewards\/)?terminos\/?([?#]|$)/.test(ruta)) return 'Ver términos →'
  if (/^\/rewards\/?([?#]|$)/.test(ruta)) return 'Ver Vitalora Rewards →'
  return 'Ver más →'
}

// Puntuación (o un > ya escapado) pegada al final: es de la frase, no del enlace
const FINAL = /(?:&gt;|[.,;:!?)\]}*_…»”’])+$/

function enlace(url: string): string {
  const limpia = url.replace(FINAL, '')
  const ruta = limpia.replace(/^https?:\/\/vitalora\.com\.mx/, '')
  if (ruta.length < 2) return url
  return `<a href="${limpia}" target="_blank" rel="noopener" style="color:#C9A961;text-decoration:underline;font-weight:500;">${etiqueta(ruta)}</a>${url.slice(limpia.length)}`
}

export function htmlMensajeLora(texto: string): string {
  return texto
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    // Títulos (## Título) → negrita, sin los #
    .replace(/^ {0,3}#{1,6}(?:[ \t]+(.*))?$/gm, (_m, titulo) => {
      const limpio = String(titulo ?? '').replace(/[ \t]+#+[ \t]*$/, '').replace(/\*\*/g, '').trim()
      return limpio && `<strong>${limpio}</strong>`
    })
    .replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>')
    .replace(/(?<!_)_(?!_)(.+?)(?<!_)_(?!_)/g, '<em style="color:#6B6B6B;font-size:12px;">$1</em>')
    // Sin < ni comillas: no se come etiquetas de arriba ni puede salirse del href
    .replace(/https?:\/\/vitalora\.com\.mx\/[^\s<"'`]+/g, enlace)
}
