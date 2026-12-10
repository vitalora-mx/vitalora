import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/admin-auth'
import { normalizarCampoSeo, LIMITE_TITULO_SEO, LIMITE_DESCRIPCION_SEO } from '@/lib/seo-producto'
import { rutasDeImagen } from '@/lib/optimizar-imagen'
import { refrescarGuias } from '@/lib/guias-articulos'
import {
  AUTOR_DEFECTO, LIMITES_GUIA, MAX_PRODUCTOS_GUIA, MAX_VIDEOS_GUIA, slugValido,
} from '@/lib/guias-articulos-comun'

// Guías (artículos de /guias) desde Admin → Guías. Permiso propio: /admin/guias (dueño y gerente).
//  GET                → lista de guías
//  GET ?id=N          → una guía con sus productos y videos (ids en orden)
//  GET ?opciones=1    → productos y videos de Ritual para elegir
//  POST               → crea un borrador
//  PUT                → guarda; accion 'publicar' | 'despublicar' además cambia el estado
//  DELETE ?id=N       → borra (solo borradores que nunca se publicaron)

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

const PERMISO = '/admin/guias'
const CAMPOS = 'id, slug, titulo, resumen, contenido, portada_url, portada_miniatura_url, portada_alt, autor, seo_title, seo_description, estado, publicada_at, slugs_anteriores, created_at, updated_at, updated_by'

function error(mensaje: string, status = 400) {
  return NextResponse.json({ error: mensaje }, { status })
}

function idValido(v: unknown): number | null {
  const n = Number(v)
  return Number.isInteger(n) && n > 0 ? n : null
}

// Texto opcional: espacios de más fuera, vacío -> null, con límite
function textoOpcional(v: unknown, limite: number, etiqueta: string): { valor: string | null } | { error: string } {
  return normalizarCampoSeo(v, limite, etiqueta)
}

// Lista de ids sin repetidos, en el orden recibido
function listaIds(v: unknown, max: number, etiqueta: string): { ids: number[] } | { error: string } {
  if (v === undefined) return { ids: [] }
  if (!Array.isArray(v)) return { error: `${etiqueta}: lista no válida` }
  const ids: number[] = []
  for (const x of v) {
    const n = idValido(x)
    if (!n) return { error: `${etiqueta}: valor no válido` }
    if (!ids.includes(n)) ids.push(n)
  }
  if (ids.length > max) return { error: `${etiqueta}: máximo ${max}` }
  return { ids }
}

// ¿Lo usa otra guía, como slug actual o como dirección anterior?
async function slugOcupado(slug: string, idPropio: number | null): Promise<boolean> {
  let q = supabaseAdmin.from('guias').select('id').or(`slug.eq.${slug},slugs_anteriores.cs.{${slug}}`)
  if (idPropio) q = q.neq('id', idPropio)
  const { data, error: e } = await q.limit(1)
  if (e) throw new Error(e.message)
  return (data?.length ?? 0) > 0
}

export async function GET(req: NextRequest) {
  const adminAuth = await requireAdmin(req, PERMISO)
  if (!adminAuth.ok) return adminAuth.response
  const sp = new URL(req.url).searchParams

  if (sp.get('opciones')) {
    const [prods, vids] = await Promise.all([
      supabaseAdmin.from('productos')
        .select('id, nombre, marca, tipo, activo, stock, producto_imagenes(url, url_miniatura, posicion)')
        .or('archivado.is.null,archivado.eq.false')
        .order('nombre', { ascending: true }),
      supabaseAdmin.from('ritual_videos')
        .select('id, slug, titulo, activo, tipo, plataforma, youtube_id, tiktok_id, miniatura_url')
        .order('titulo', { ascending: true }),
    ])
    if (prods.error || vids.error) {
      console.error('Opciones de guías:', prods.error || vids.error)
      return error('No se pudieron cargar los productos y videos', 500)
    }
    return NextResponse.json({ productos: prods.data, videos: vids.data })
  }

  const idParam = sp.get('id')
  if (idParam !== null) {
    const id = idValido(idParam)
    if (!id) return error('ID no válido')
    const [g, gp, gv] = await Promise.all([
      supabaseAdmin.from('guias').select(CAMPOS).eq('id', id).maybeSingle(),
      supabaseAdmin.from('guia_productos').select('producto_id, posicion').eq('guia_id', id).order('posicion'),
      supabaseAdmin.from('guia_videos').select('video_id, posicion').eq('guia_id', id).order('posicion'),
    ])
    if (g.error || gp.error || gv.error) {
      console.error('Guía:', g.error || gp.error || gv.error)
      return error('No se pudo cargar la guía', 500)
    }
    if (!g.data) return error('Guía no encontrada', 404)
    return NextResponse.json({
      ...g.data,
      productos: (gp.data || []).map(r => r.producto_id),
      videos: (gv.data || []).map(r => r.video_id),
    })
  }

  const { data, error: e } = await supabaseAdmin
    .from('guias')
    .select('id, slug, titulo, estado, publicada_at, updated_at, updated_by, portada_miniatura_url, portada_url')
    .order('updated_at', { ascending: false })
  if (e) { console.error('Lista de guías:', e); return error('No se pudieron cargar las guías', 500) }
  return NextResponse.json(data)
}

// Valida y prepara los campos de la guía (POST y PUT)
function prepararCampos(body: Record<string, unknown>) {
  const titulo = String(body.titulo ?? '').replace(/\s+/g, ' ').trim()
  if (!titulo) return { error: 'Escribe el título de la guía' }
  if (titulo.length > LIMITES_GUIA.titulo) return { error: `Título: máximo ${LIMITES_GUIA.titulo} caracteres` }

  const slug = String(body.slug ?? '').trim()
  if (!slugValido(slug)) return { error: 'Dirección (slug) no válida: solo minúsculas, números y guiones, sin guion al inicio ni al final' }

  const resumen = textoOpcional(body.resumen, LIMITES_GUIA.resumen, 'Resumen')
  if ('error' in resumen) return resumen
  const portadaAlt = textoOpcional(body.portada_alt, LIMITES_GUIA.portadaAlt, 'Texto alternativo de la portada')
  if ('error' in portadaAlt) return portadaAlt
  const autor = textoOpcional(body.autor, LIMITES_GUIA.autor, 'Autor')
  if ('error' in autor) return autor
  const seoTitle = normalizarCampoSeo(body.seo_title, LIMITE_TITULO_SEO, 'Título para Google')
  if ('error' in seoTitle) return seoTitle
  const seoDesc = normalizarCampoSeo(body.seo_description, LIMITE_DESCRIPCION_SEO, 'Descripción para Google')
  if ('error' in seoDesc) return seoDesc

  if (body.contenido !== undefined && typeof body.contenido !== 'string') return { error: 'Texto no válido' }
  const contenido = String(body.contenido ?? '').replace(/\r\n/g, '\n').trim()
  if (contenido.length > LIMITES_GUIA.contenido) return { error: `El texto puede tener hasta ${LIMITES_GUIA.contenido.toLocaleString('es-MX')} caracteres` }

  // La portada solo puede ser una imagen subida desde el admin (carpeta guias/ del bucket productos)
  const portada = body.portada_url ? String(body.portada_url) : null
  const portadaMini = body.portada_miniatura_url ? String(body.portada_miniatura_url) : null
  for (const u of [portada, portadaMini]) {
    if (u && !rutasDeImagen({ url: u }, 'productos')[0]?.startsWith('guias/')) return { error: 'Portada no válida: súbela desde el admin' }
  }

  const productos = listaIds(body.productos, MAX_PRODUCTOS_GUIA, 'Productos')
  if ('error' in productos) return productos
  const videos = listaIds(body.videos, MAX_VIDEOS_GUIA, 'Videos')
  if ('error' in videos) return videos

  return {
    fila: {
      titulo, slug, contenido,
      resumen: resumen.valor,
      portada_url: portada,
      portada_miniatura_url: portada ? portadaMini : null,
      portada_alt: portadaAlt.valor,
      autor: autor.valor || AUTOR_DEFECTO,
      seo_title: seoTitle.valor,
      seo_description: seoDesc.valor,
    },
    productos: productos.ids,
    videos: videos.ids,
  }
}

// Reemplaza los productos y videos de la guía, en el orden recibido
async function guardarRelaciones(guiaId: number, productos: number[], videos: number[]): Promise<string | null> {
  const borrarP = await supabaseAdmin.from('guia_productos').delete().eq('guia_id', guiaId)
  if (borrarP.error) return borrarP.error.message
  if (productos.length) {
    const r = await supabaseAdmin.from('guia_productos').insert(productos.map((producto_id, posicion) => ({ guia_id: guiaId, producto_id, posicion })))
    if (r.error) return r.error.code === '23503' ? 'Uno de los productos ya no existe' : r.error.message
  }
  const borrarV = await supabaseAdmin.from('guia_videos').delete().eq('guia_id', guiaId)
  if (borrarV.error) return borrarV.error.message
  if (videos.length) {
    const r = await supabaseAdmin.from('guia_videos').insert(videos.map((video_id, posicion) => ({ guia_id: guiaId, video_id, posicion })))
    if (r.error) return r.error.code === '23503' ? 'Uno de los videos ya no existe' : r.error.message
  }
  return null
}

export async function POST(req: NextRequest) {
  const adminAuth = await requireAdmin(req, PERMISO)
  if (!adminAuth.ok) return adminAuth.response

  const body = await req.json().catch(() => null)
  if (!body || typeof body !== 'object') return error('Datos no válidos')
  const p = prepararCampos(body)
  if ('error' in p) return error(p.error!)

  try {
    if (await slugOcupado(p.fila.slug, null)) return error('Esa dirección ya la usa (o la usó) otra guía. Cambia el slug.', 409)
  } catch (e) { console.error(e); return error('No se pudo revisar la dirección', 500) }

  const { data, error: e } = await supabaseAdmin
    .from('guias')
    .insert({ ...p.fila, estado: 'borrador', updated_by: adminAuth.admin.email })
    .select('id')
    .single()
  if (e) {
    if (e.code === '23505') return error('Esa dirección ya la usa otra guía. Cambia el slug.', 409)
    console.error('Crear guía:', e)
    return error('No se pudo crear la guía', 500)
  }
  const fallo = await guardarRelaciones(data.id, p.productos, p.videos)
  if (fallo) return error(`La guía se creó, pero no se guardaron sus productos o videos: ${fallo}`, 500)
  return NextResponse.json({ id: data.id })
}

export async function PUT(req: NextRequest) {
  const adminAuth = await requireAdmin(req, PERMISO)
  if (!adminAuth.ok) return adminAuth.response

  const body = await req.json().catch(() => null)
  const id = idValido(body?.id)
  if (!id) return error('ID requerido')
  const accion = body.accion as string | undefined
  if (accion !== undefined && accion !== 'publicar' && accion !== 'despublicar') return error('Acción no válida')

  const p = prepararCampos(body)
  if ('error' in p) return error(p.error!)

  const { data: actual, error: eActual } = await supabaseAdmin
    .from('guias').select('slug, estado, publicada_at, slugs_anteriores').eq('id', id).maybeSingle()
  if (eActual) { console.error('Guía:', eActual); return error('No se pudo cargar la guía', 500) }
  if (!actual) return error('Guía no encontrada', 404)

  try {
    if (await slugOcupado(p.fila.slug, id)) return error('Esa dirección ya la usa (o la usó) otra guía. Cambia el slug.', 409)
  } catch (e) { console.error(e); return error('No se pudo revisar la dirección', 500) }

  const estado = accion === 'publicar' ? 'publicada' : accion === 'despublicar' ? 'borrador' : actual.estado
  if (estado === 'publicada' && !p.fila.contenido) return error('Para publicar, la guía necesita texto')

  // Si la guía ya se publicó alguna vez y cambia de dirección, la anterior redirige a la nueva.
  // Si regresa a una dirección anterior, esa deja de ser "anterior".
  let anteriores: string[] = (actual.slugs_anteriores || []).filter((s: string) => s !== p.fila.slug)
  if (actual.slug !== p.fila.slug && actual.publicada_at && !anteriores.includes(actual.slug)) {
    anteriores = [...anteriores, actual.slug]
  }

  const { data, error: e } = await supabaseAdmin
    .from('guias')
    .update({
      ...p.fila,
      estado,
      publicada_at: estado === 'publicada' ? (actual.publicada_at || new Date().toISOString()) : actual.publicada_at,
      slugs_anteriores: anteriores,
      updated_at: new Date().toISOString(),
      updated_by: adminAuth.admin.email,
    })
    .eq('id', id)
    .select(CAMPOS)
    .single()
  if (e) {
    if (e.code === '23505') return error('Esa dirección ya la usa otra guía. Cambia el slug.', 409)
    console.error('Guardar guía:', e)
    return error('No se pudo guardar la guía', 500)
  }
  const fallo = await guardarRelaciones(id, p.productos, p.videos)
  refrescarGuias([p.fila.slug, actual.slug, ...anteriores])
  if (fallo) return error(`La guía se guardó, pero no sus productos o videos: ${fallo}`, 500)
  return NextResponse.json({ ...data, productos: p.productos, videos: p.videos })
}

export async function DELETE(req: NextRequest) {
  const adminAuth = await requireAdmin(req, PERMISO)
  if (!adminAuth.ok) return adminAuth.response

  const id = idValido(new URL(req.url).searchParams.get('id'))
  if (!id) return error('ID requerido')
  const { data: g, error: e } = await supabaseAdmin
    .from('guias').select('estado, publicada_at, portada_url, portada_miniatura_url').eq('id', id).maybeSingle()
  if (e) return error('No se pudo cargar la guía', 500)
  if (!g) return error('Guía no encontrada', 404)
  // Una guía que ya se publicó tiene dirección conocida (Google, enlaces): se quita de publicación, no se borra
  if (g.estado === 'publicada' || g.publicada_at) {
    return error('Esta guía ya se publicó alguna vez: quítala de publicación en lugar de borrarla.', 409)
  }

  const { error: eBorrar } = await supabaseAdmin.from('guias').delete().eq('id', id)
  if (eBorrar) { console.error('Borrar guía:', eBorrar); return error('No se pudo borrar la guía', 500) }
  const rutas = rutasDeImagen({ url: g.portada_url, url_miniatura: g.portada_miniatura_url }, 'productos').filter(r => r.startsWith('guias/'))
  if (rutas.length) {
    const { error: eArchivos } = await supabaseAdmin.storage.from('productos').remove(rutas)
    if (eArchivos) console.error('Guía borrada, pero falló borrar su portada:', eArchivos)
  }
  return NextResponse.json({ success: true })
}
