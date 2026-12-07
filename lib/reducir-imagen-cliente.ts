// ============================================================
// Respaldo en el NAVEGADOR para fotos muy pesadas (solo cliente).
// Vercel corta las peticiones de más de ~4.5 MB, así que si una foto pesa más
// de 4 MB se reduce aquí a 2400 px (JPG 90 %) antes de enviarla.
// La optimización real (WebP 1600 px + miniatura 600 px) la hace el servidor.
// Si el navegador no puede leer la foto (por ejemplo HEIC), se manda tal cual
// y el servidor responde con un mensaje claro.
// ============================================================

const LIMITE_BYTES = 4 * 1024 * 1024
const LADO_MAXIMO = 2400

// Convierte la foto a JPG en el navegador (máx. 2400 px). null si el navegador no la puede abrir.
async function aJpg(file: File, lado = LADO_MAXIMO, calidad = 0.9): Promise<File | null> {
  if (typeof document === 'undefined') return null
  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' } as ImageBitmapOptions)
    const escala = Math.min(1, lado / Math.max(bitmap.width, bitmap.height))
    const ancho = Math.round(bitmap.width * escala)
    const alto = Math.round(bitmap.height * escala)
    const canvas = document.createElement('canvas')
    canvas.width = ancho
    canvas.height = alto
    const ctx = canvas.getContext('2d')
    if (!ctx) return null
    ctx.fillStyle = '#ffffff' // JPG no tiene transparencia
    ctx.fillRect(0, 0, ancho, alto)
    ctx.drawImage(bitmap, 0, 0, ancho, alto)
    bitmap.close?.()
    const blob = await new Promise<Blob | null>(res => canvas.toBlob(res, 'image/jpeg', calidad))
    if (!blob) return null
    const nombre = file.name.replace(/\.[^.]+$/, '') + '.jpg'
    return new File([blob], nombre, { type: 'image/jpeg' })
  } catch {
    return null
  }
}

export async function reducirSiEsMuyPesada(file: File): Promise<File> {
  if (file.size <= LIMITE_BYTES || typeof document === 'undefined') return file
  return (await aJpg(file)) ?? file
}

// ── Fotos del admin: revisión ANTES de enviarlas ──
// Formatos que el servidor acepta tal cual (lib/optimizar-imagen.ts)
const TIPOS_ACEPTADOS = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif'])
const EXT_ACEPTADAS = /\.(jpe?g|png|webp|avif)$/i
const ES_HEIC = /\.(heic|heif)$/i

export type FotoPreparada = { ok: true; file: File } | { ok: false; error: string }

const mb = (n: number) => (n / 1024 / 1024).toFixed(1).replace('.0', '') + ' MB'

// Deja la foto lista para subir o explica por qué no se puede:
//  - JPG, PNG, WebP o AVIF de hasta 4 MB: se manda tal cual.
//  - Más pesada, u otro formato que el navegador sí abra (GIF, BMP...): se convierte a JPG aquí.
//  - HEIC u otro formato que el navegador no abre: error claro, no se envía.
export async function prepararFoto(file: File): Promise<FotoPreparada> {
  const aceptado = TIPOS_ACEPTADOS.has(file.type) || (!file.type && EXT_ACEPTADAS.test(file.name))
  if (file.size === 0) return { ok: false, error: 'El archivo está vacío.' }
  if (aceptado && file.size <= LIMITE_BYTES) return { ok: true, file }

  let jpg = await aJpg(file)
  if (jpg && jpg.size > LIMITE_BYTES) jpg = await aJpg(file, 1800, 0.85)
  if (jpg && jpg.size <= LIMITE_BYTES) return { ok: true, file: jpg }

  if (file.type === 'image/heic' || file.type === 'image/heif' || ES_HEIC.test(file.name)) {
    return { ok: false, error: 'Las fotos HEIC (formato del iPhone) no se aceptan. Ábrela y guárdala como JPG o PNG.' }
  }
  if (!aceptado) return { ok: false, error: `Formato no aceptado (${file.type || file.name.split('.').pop() || 'desconocido'}). Sube una imagen JPG, PNG, WebP o AVIF.` }
  return { ok: false, error: `Pesa ${mb(file.size)} y no se pudo reducir. El máximo es 4 MB.` }
}

// Mensaje claro para una respuesta fallida de las rutas de subida
export async function motivoDeFalla(res: Response): Promise<string> {
  if (res.status === 413) return 'La foto pesa demasiado para el servidor (máximo 4 MB).'
  if (res.status === 401 || res.status === 403) return 'Tu sesión del admin expiró. Vuelve a iniciar sesión y reintenta.'
  const data = await res.json().catch(() => null) as { error?: string } | null
  return data?.error || `El servidor respondió con un error (${res.status}).`
}
