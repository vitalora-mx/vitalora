// ============================================================
// Videos de TikTok para Ritual (SOLO SERVIDOR, lo usa /api/admin/ritual-videos).
//  - resolverEnlaceTiktok: acepta el enlace completo (tiktok.com/@usuario/video/ID) y los cortos
//    (vm.tiktok.com/…, vt.tiktok.com/…, tiktok.com/t/…). Los cortos se siguen salto por salto y
//    solo a dominios de TikTok, para que el guardado no pueda usarse para abrir otras páginas.
//  - videoDisponible: revisión suave con el oEmbed oficial: solo detiene el guardado si TikTok lo rechaza.
//    (Desde dic-2026 el oEmbed ya no trae miniatura ni autor, y responde "sí" aun con IDs que no existen;
//    un video inexistente se nota porque la portada automática no sale y el admin pide subirla.)
//  - portadaDeTiktok: la portada sale de los datos que la propia página del video trae en su código.
//    NO es oficial: puede dejar de funcionar o TikTok puede bloquearla desde Vercel. Por eso el admin
//    puede subir la miniatura a mano (respaldo), y si la sube, gana sobre la automática.
//  - prepararMiniatura / subirMiniatura / borrarMiniatura: copia propia en el bucket público "ritual"
//    (JPG de 720×1280 como máximo), porque la URL de TikTok caduca.
// ============================================================
import sharp from 'sharp'
import type { SupabaseClient } from '@supabase/supabase-js'
import { MENSAJE_HEIC, MENSAJE_FORMATO } from '@/lib/optimizar-imagen'

export const BUCKET_RITUAL = 'ritual'
export const MAX_MINIATURA_BYTES = 4 * 1024 * 1024   // la que se sube a mano (Vercel acepta 4.5 MB por petición)
const MAX_PORTADA_BYTES = 5 * 1024 * 1024
const MAX_PAGINA_BYTES = 6 * 1024 * 1024
const MAX_SALTOS = 4
const NAVEGADOR = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36'

const ES_HOST_TIKTOK = /^(?:[a-z0-9-]+\.)*tiktok\.com$/i
// Servidores de imágenes de TikTok de donde se acepta descargar la portada
const ES_HOST_PORTADA = /(?:^|\.)(?:tiktokcdn(?:-[a-z]+)?\.com|ibyteimg\.com|byteimg\.com)$/i
const USUARIO_VALIDO = /^[A-Za-z0-9._]{1,30}$/
const ID_VALIDO = /^\d{8,25}$/

function leerUrl(texto: string): URL | null {
  const t = (texto || '').trim()
  if (!t || t.length > 500) return null
  try {
    const u = new URL(/^https?:\/\//i.test(t) ? t : `https://${t}`)
    return u.protocol === 'https:' || u.protocol === 'http:' ? u : null
  } catch { return null }
}

// ¿El texto pegado es un enlace de TikTok? (para decidir la plataforma antes de leerlo)
export function pareceTiktok(texto: string): boolean {
  const u = leerUrl(texto)
  return !!u && ES_HOST_TIKTOK.test(u.hostname)
}

type Ruta = { id: string; usuario: string | null } | 'foto' | null

function datosDeRuta(u: URL): Ruta {
  const p = decodeURIComponent(u.pathname)
  if (/^\/@[^/]+\/photo\/\d+/.test(p)) return 'foto'
  let m = p.match(/^\/@([^/]+)\/video\/(\d+)/)
  if (m) return { id: m[2], usuario: USUARIO_VALIDO.test(m[1]) ? m[1] : null }
  m = p.match(/^\/(?:v|embed\/v2|embed|player\/v1)\/(\d+)/)
  if (m) return { id: m[1], usuario: null }
  return null
}

export type EnlaceTiktok =
  | { ok: true; id: string; usuario: string | null; url: string }
  | { ok: false; error: string }

export function urlCanonica(id: string, usuario: string | null): string {
  return usuario ? `https://www.tiktok.com/@${usuario}/video/${id}` : `https://www.tiktok.com/video/${id}`
}

export async function resolverEnlaceTiktok(texto: string): Promise<EnlaceTiktok> {
  const inicial = leerUrl(texto)
  if (!inicial || !ES_HOST_TIKTOK.test(inicial.hostname)) return { ok: false, error: 'No es un enlace de TikTok.' }
  let u: URL = inicial

  for (let salto = 0; salto <= MAX_SALTOS; salto++) {
    const d = datosDeRuta(u)
    if (d === 'foto') return { ok: false, error: 'Ese enlace es una publicación de fotos. En Ritual solo se pueden agregar videos.' }
    if (d) {
      if (!ID_VALIDO.test(d.id)) break
      return { ok: true, id: d.id, usuario: d.usuario, url: urlCanonica(d.id, d.usuario) }
    }
    if (salto === MAX_SALTOS) break
    // Enlace corto: pedir a dónde lleva, sin seguirlo a ciegas
    let destino: string | null = null
    try {
      const r: Response = await fetch(u.toString(), {
        redirect: 'manual',
        headers: { 'User-Agent': NAVEGADOR },
        signal: AbortSignal.timeout(6000),
      })
      destino = r.headers.get('location')
      await r.body?.cancel().catch(() => {})
    } catch {
      return { ok: false, error: 'No se pudo abrir el enlace de TikTok. Revisa tu conexión o pega el enlace completo del video.' }
    }
    if (!destino) break
    let siguiente: URL
    try { siguiente = new URL(destino, u) } catch { break }
    if (!ES_HOST_TIKTOK.test(siguiente.hostname) || siguiente.protocol !== 'https:') break
    u = siguiente
  }
  return { ok: false, error: 'El enlace no lleva a un video de TikTok. Ábrelo en TikTok, toca Compartir → Copiar enlace y pégalo de nuevo.' }
}

// 'si' = público e insertable; 'no' = privado, borrado o no insertable; 'desconocido' = TikTok no respondió
export async function videoDisponible(url: string): Promise<'si' | 'no' | 'desconocido'> {
  try {
    const r = await fetch(`https://www.tiktok.com/oembed?url=${encodeURIComponent(url)}`, {
      headers: { 'User-Agent': NAVEGADOR },
      signal: AbortSignal.timeout(6000),
    })
    if (r.ok) {
      const d = await r.json().catch(() => null)
      return d && d.type === 'video' ? 'si' : 'no'
    }
    return r.status >= 400 && r.status < 500 ? 'no' : 'desconocido'
  } catch { return 'desconocido' }
}

async function descargarPortada(url: string): Promise<Buffer | null> {
  const u = leerUrl(url)
  if (!u || u.protocol !== 'https:' || !ES_HOST_PORTADA.test(u.hostname)) return null
  try {
    const r = await fetch(u.toString(), {
      redirect: 'error',
      headers: { 'User-Agent': NAVEGADOR, Referer: 'https://www.tiktok.com/' },
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok || !(r.headers.get('content-type') || '').startsWith('image/')) return null
    const largo = Number(r.headers.get('content-length') || 0)
    if (largo > MAX_PORTADA_BYTES) return null
    const buf = Buffer.from(await r.arrayBuffer())
    return buf.length > 0 && buf.length <= MAX_PORTADA_BYTES ? buf : null
  } catch { return null }
}

// Portada y @ del creador desde la página del video. null en portada si no se pudo (el admin pide subirla).
// Solo se acepta la portada de los datos de ESTE video (mismo ID): nunca una adivinada de otra parte de la página.
// A veces TikTok entrega la página sin datos: se intenta dos veces.
export async function portadaDeTiktok(url: string, id: string): Promise<{ portada: Buffer | null; usuario: string | null }> {
  let usuario: string | null = null
  for (let intento = 0; intento < 2; intento++) {
    const datos = await datosDePagina(url, id)
    usuario = usuario || datos.usuario
    for (const c of datos.portadas) {
      const portada = await descargarPortada(c)
      if (portada) return { portada, usuario }
    }
  }
  return { portada: null, usuario }
}

async function datosDePagina(url: string, id: string): Promise<{ portadas: string[]; usuario: string | null }> {
  const nada = { portadas: [], usuario: null }
  let html = ''
  try {
    const r = await fetch(url, {
      headers: { 'User-Agent': NAVEGADOR, 'Accept-Language': 'es-MX,es;q=0.9,en;q=0.8', Accept: 'text/html' },
      signal: AbortSignal.timeout(8000),
    })
    // La página puede redirigir, pero debe quedarse en TikTok
    const final = leerUrl(r.url)
    if (!r.ok || !final || !ES_HOST_TIKTOK.test(final.hostname)) return nada
    html = await r.text()
    if (html.length > MAX_PAGINA_BYTES) return nada
  } catch { return nada }

  try {
    const m = html.match(/<script[^>]+id="__UNIVERSAL_DATA_FOR_REHYDRATION__"[^>]*>([\s\S]*?)<\/script>/)
    const item = m ? JSON.parse(m[1])?.__DEFAULT_SCOPE__?.['webapp.video-detail']?.itemInfo?.itemStruct : null
    if (!item || String(item.id) !== id) return nada
    const usuario = typeof item.author?.uniqueId === 'string' && USUARIO_VALIDO.test(item.author.uniqueId) ? item.author.uniqueId : null
    const portadas = ['cover', 'originCover']
      .map(k => item.video?.[k])
      .filter((c): c is string => typeof c === 'string' && c.length > 0)
    return { portadas, usuario }
  } catch { return nada }
}

// Cualquier imagen (portada de TikTok o la que sube el admin) → JPG vertical de 720×1280 como máximo, sin metadatos
export async function prepararMiniatura(entrada: Buffer): Promise<{ ok: true; jpg: Buffer } | { ok: false; error: string }> {
  try {
    const meta = await sharp(entrada, { limitInputPixels: 50_000_000 }).metadata()
    const esAvif = meta.format === 'heif' && meta.compression === 'av1'
    if (meta.format === 'heif' && !esAvif) return { ok: false, error: MENSAJE_HEIC }
    if (!esAvif && !['jpeg', 'png', 'webp'].includes(meta.format || '')) return { ok: false, error: MENSAJE_FORMATO }
    const jpg = await sharp(entrada, { limitInputPixels: 50_000_000 })
      .rotate()
      .resize({ width: 720, height: 1280, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#000000' })
      .jpeg({ quality: 85, mozjpeg: true })
      .toBuffer()
    return { ok: true, jpg }
  } catch {
    return { ok: false, error: 'La imagen no es válida o está dañada.' }
  }
}

// Nombre con marca de tiempo: si la miniatura cambia, la URL cambia y nadie ve la anterior guardada en caché
export async function subirMiniatura(db: SupabaseClient, tiktokId: string, jpg: Buffer): Promise<string | null> {
  const ruta = `tiktok-${tiktokId}-${Date.now()}.jpg`
  const { error } = await db.storage.from(BUCKET_RITUAL).upload(ruta, jpg, {
    contentType: 'image/jpeg', cacheControl: '31536000', upsert: false,
  })
  if (error) { console.error('Ritual: no se pudo subir la miniatura de TikTok', error); return null }
  return db.storage.from(BUCKET_RITUAL).getPublicUrl(ruta).data.publicUrl
}

// Borra una miniatura del bucket a partir de su URL pública. Nunca falla (solo deja aviso en el registro).
export async function borrarMiniatura(db: SupabaseClient, url: string | null | undefined): Promise<void> {
  if (!url) return
  const marca = `/object/public/${BUCKET_RITUAL}/`
  const i = url.indexOf(marca)
  if (i < 0) return
  const ruta = decodeURIComponent(url.slice(i + marca.length).split('?')[0])
  if (!ruta || ruta.includes('/') || ruta.includes('..')) return
  const { error } = await db.storage.from(BUCKET_RITUAL).remove([ruta])
  if (error) console.error(`Ritual: no se pudo borrar la miniatura ${ruta}`, error)
}
