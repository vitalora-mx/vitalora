// Título y descripción para Google de las páginas de producto.
// Lo usan las páginas de producto (servidor) y el editor del admin (vista previa),
// así lo que se ve en la vista previa es exactamente lo que se publica.

export const LIMITE_TITULO_SEO = 60
export const LIMITE_DESCRIPCION_SEO = 155

const CIERRE = 'Envío a todo México. Compra en Vitalora.'

// Quita Markdown y espacios sobrantes
export function limpiarTexto(txt: string | null | undefined): string {
  return (txt || '')
    .replace(/\*\*/g, '')
    .replace(/[*_#`>]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
}

// Abreviaturas que terminan en punto sin cerrar la oración ("DR. ALTHEA", "No. 4")
const ABREVIATURA = /\b(dr|dra|sr|sra|srta|no|núm|num|aprox|vs|etc|st)\.$/i

// Separa en oraciones: punto, signo de cierre o salto de línea seguidos de texto.
// "2.5%" o "50ml." dentro de una oración no la cortan (falta el espacio + mayúscula).
function oraciones(txt: string): string[] {
  const trozos = (txt || '')
    .replace(/\*\*/g, '')
    .replace(/[*_#`>]/g, '')
    .split(/\n+|(?<=[.!?])\s+(?=[¿¡"“(]?[A-ZÁÉÍÓÚÑÜ0-9])/)
    .map(o => o.replace(/\s+/g, ' ').trim())
    .filter(o => o.length > 0)
  // Vuelve a unir lo que se separó por una abreviatura
  const unidas: string[] = []
  for (const t of trozos) {
    const previa = unidas[unidas.length - 1]
    if (previa && ABREVIATURA.test(previa)) unidas[unidas.length - 1] = `${previa} ${t}`
    else unidas.push(t)
  }
  // Una línea sin punto final (renglón de lista o subtítulo) se cierra con punto
  return unidas.map(o => (/[.!?]$/.test(o) ? o : `${o}.`))
}

// Palabras con las que una frase recortada no puede terminar (quedaría incompleta)
const FINAL_INVALIDO = new Set([
  'de', 'del', 'la', 'el', 'los', 'las', 'un', 'una', 'unos', 'unas', 'y', 'e', 'o', 'u', 'a', 'al',
  'en', 'para', 'con', 'por', 'sin', 'su', 'sus', 'que', 'como', 'más', 'muy', 'tan',
  'diseñado', 'diseñada', 'diseñados', 'diseñadas', 'formulado', 'formulada', 'formulados', 'formuladas',
  'desarrollado', 'desarrollada', 'desarrollados', 'desarrolladas', 'ideal', 'especialmente',
])

// Recorta una oración larga en la última pausa natural que quepa y la cierra con punto:
// una coma (o ; :) o justo antes de "mientras", "que", "diseñado para"…
// Nunca corta a media palabra ni deja la frase colgando ("…la apariencia de.").
// null si no hay un corte útil.
function recortarEnPausa(oracion: string, max: number): string | null {
  const limite = max - 1 // deja lugar al punto final
  const zona = oracion.slice(0, limite + 1)
  const cortes = [
    // Una coma a media enumeración no sirve: en "el maquillaje, protector solar, grasa" se puede
    // cortar después de "maquillaje" pero no después de "protector solar" (quedaría una lista trunca)
    ...[...zona.matchAll(/[,;:](?=\s)/g)].map(m => m.index!)
      .filter(i => {
        const antes = oracion.slice(0, i)
        const comaPrevia = antes.lastIndexOf(',')
        return comaPrevia < 0 || antes.slice(comaPrevia + 1).trim().split(/\s+/).length > 3
      }),
    ...[...zona.matchAll(/\s(?=(mientras|que|para|gracias|diseñad[oa]s?|formulad[oa]s?|desarrollad[oa]s?|ideal)\b)/gi)].map(m => m.index!),
  ].filter(i => i <= limite).sort((a, b) => b - a)
  for (const corte of cortes) {
    if (corte < max * 0.4) break
    const frase = oracion.slice(0, corte).replace(/[\s,;:]+$/, '')
    const ultima = (frase.match(/(\p{L}+)$/u)?.[1] || '').toLowerCase()
    if (FINAL_INVALIDO.has(ultima)) continue
    return `${frase}.`
  }
  return null
}

export function tituloAutomatico(nombre: string): string {
  return `${limpiarTexto(nombre)} | Vitalora`
}

// Siempre termina en una oración completa:
// 1) todas las oraciones enteras que quepan + "Envío a todo México. Compra en Vitalora."
// 2) si no cabe ni una con ese cierre: la primera oración sola, si cabe
// 3) si la primera es demasiado larga: cortada en su última coma (o ;/:) que quepa
// 4) si no hay dónde cortar: una frase hecha con el nombre del producto
// Las guías la usan sin cierre (opciones.cierre = null) y con su propia frase de respaldo.
export function descripcionAutomatica(
  descripcion: string | null | undefined,
  nombre: string,
  opciones: { cierre?: string | null; respaldo?: string } = {},
): string {
  const max = LIMITE_DESCRIPCION_SEO
  const nombreLimpio = limpiarTexto(nombre)
  const lista = oraciones(descripcion || '')
  const cierre = opciones.cierre === undefined ? CIERRE : opciones.cierre
  const unir = (partes: string[]) => (cierre ? [...partes, cierre] : partes).join(' ')

  const elegidas: string[] = []
  for (const o of lista) {
    if (unir([...elegidas, o]).length > max) break
    elegidas.push(o)
  }
  if (elegidas.length > 0) return unir(elegidas)

  const primera = lista[0]
  if (primera) {
    const frase = primera.length <= max ? primera : recortarEnPausa(primera, max)
    if (frase) {
      // Si todavía cabe, se agrega el cierre de envío
      const conCierre = unir([frase])
      return conCierre.length <= max ? conCierre : frase
    }
  }

  const generica = opciones.respaldo ?? `Compra ${nombreLimpio} en Vitalora. Envío a todo México.`
  return generica.length <= max ? generica : `${nombreLimpio}.`
}

// Lo que se publica: lo escrito a mano o, si está vacío, lo automático
export function seoProducto(p: { nombre: string; descripcion?: string | null; seo_title?: string | null; seo_description?: string | null }) {
  const titulo = (p.seo_title || '').trim()
  const desc = (p.seo_description || '').trim()
  return {
    title: titulo || tituloAutomatico(p.nombre),
    description: desc || descripcionAutomatica(p.descripcion, p.nombre),
    tituloManual: !!titulo,
    descripcionManual: !!desc,
  }
}

// Para el servidor del admin: quita espacios, vacío -> null y respeta el límite.
// Devuelve { error } si se pasa del límite (no se recorta en silencio).
export function normalizarCampoSeo(valor: unknown, limite: number, etiqueta: string): { valor: string | null } | { error: string } {
  if (valor === undefined || valor === null) return { valor: null }
  if (typeof valor !== 'string') return { error: `${etiqueta}: valor no válido` }
  const limpio = valor.replace(/\s+/g, ' ').trim()
  if (!limpio) return { valor: null }
  if (limpio.length > limite) return { error: `${etiqueta}: máximo ${limite} caracteres (tiene ${limpio.length})` }
  return { valor: limpio }
}
