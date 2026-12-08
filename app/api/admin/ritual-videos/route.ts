import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/admin-auth'
import { refrescarTienda } from '@/lib/refrescar-tienda'
import { MAX_DESTACADOS_INICIO } from '@/lib/ritual-inicio'
import {
  pareceTiktok, resolverEnlaceTiktok, videoDisponible, portadaDeTiktok, urlCanonica,
  prepararMiniatura, subirMiniatura, borrarMiniatura, MAX_MINIATURA_BYTES,
} from '@/lib/tiktok'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Extrae el ID de YouTube de cualquier formato de URL
function extraerYoutubeId(url: string): string | null {
  if (!url) return null
  const patrones = [
    /(?:youtube\.com\/watch\?v=)([^&\n?#]+)/,
    /(?:youtu\.be\/)([^&\n?#]+)/,
    /(?:youtube\.com\/embed\/)([^&\n?#]+)/,
    /(?:youtube\.com\/shorts\/)([^&\n?#]+)/,
  ]
  for (const p of patrones) {
    const m = url.match(p)
    if (m && m[1]) return m[1]
  }
  // Si pegaron solo el ID
  if (/^[a-zA-Z0-9_-]{11}$/.test(url.trim())) return url.trim()
  return null
}

// Datos de YouTube para "03 / Ritual" del inicio (si YouTube no responde, se guarda igual sin ellos):
//  - canal: nombre del canal, para el crédito "Por …" cuando no se escribió uno
//  - formato: 'vertical' si YouTube tiene miniatura vertical (Shorts y reels), si no 'horizontal'
async function canalDeYoutube(id: string): Promise<string | null> {
  try {
    const r = await fetch(`https://www.youtube.com/oembed?url=https://www.youtube.com/watch?v=${id}&format=json`, { signal: AbortSignal.timeout(4000) })
    if (!r.ok) return null
    const d = await r.json()
    return typeof d.author_name === 'string' && d.author_name.trim() ? d.author_name.trim().slice(0, 80) : null
  } catch { return null }
}
async function formatoDeYoutube(id: string): Promise<'vertical' | 'horizontal' | null> {
  try {
    const r = await fetch(`https://i.ytimg.com/vi/${id}/oar2.jpg`, { method: 'HEAD', signal: AbortSignal.timeout(4000) })
    return r.ok ? 'vertical' : r.status === 404 ? 'horizontal' : null
  } catch { return null }
}

function generarSlug(titulo: string): string {
  return titulo
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 80)
}

// GET -> todos los videos (admin) con su tema y productos relacionados
export async function GET(req: Request) {
  const adminAuth = await requireAdmin(req, "/admin/ritual")
  if (!adminAuth.ok) return adminAuth.response

  const { data, error } = await supabaseAdmin
    .from('ritual_videos')
    .select('*, ritual_temas(nombre), ritual_video_productos(producto_id, posicion)')
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json(data || [])
}

interface DatosVideo {
  id?: number | null; titulo?: string; descripcion?: string; tema_id?: number | null; tipo?: string
  posicion?: number | string | null; productos?: number[]
  destacado_inicio?: boolean; orden_inicio?: number | string | null; credito?: string
  url?: string; youtube_url?: string   // youtube_url: nombre anterior del campo
}

// POST -> crear o actualizar video (YouTube o TikTok)
// Llega como FormData: "datos" (JSON con los campos) y, opcional, "miniatura" (imagen para un TikTok).
// También acepta JSON simple (sin miniatura).
export async function POST(req: NextRequest) {
  const adminAuth = await requireAdmin(req, "/admin/ritual")
  if (!adminAuth.ok) return adminAuth.response

  let body: DatosVideo
  let archivoMiniatura: File | null = null
  try {
    if ((req.headers.get('content-type') || '').includes('multipart/form-data')) {
      const fd = await req.formData()
      body = JSON.parse(String(fd.get('datos') || '{}'))
      const f = fd.get('miniatura')
      if (f && typeof f !== 'string' && f.size > 0) archivoMiniatura = f
    } else {
      body = await req.json()
    }
  } catch {
    return NextResponse.json({ error: 'No se pudieron leer los datos del formulario.' }, { status: 400 })
  }
  if (archivoMiniatura && archivoMiniatura.size > MAX_MINIATURA_BYTES) {
    return NextResponse.json({ error: 'La miniatura pesa más de 4 MB. Usa una imagen más ligera.' }, { status: 400 })
  }

  const {
    id, titulo, descripcion, tema_id, tipo, posicion, productos,
    destacado_inicio, orden_inicio, credito,
  } = body
  const enlace = String(body.url ?? body.youtube_url ?? '').trim()

  if (!titulo || !enlace) {
    return NextResponse.json({ error: 'Faltan título o URL del video' }, { status: 400 })
  }

  const esTk = pareceTiktok(enlace)
  const youtube_id = esTk ? null : extraerYoutubeId(enlace)
  if (!esTk && !youtube_id) {
    return NextResponse.json({ error: 'Pega un enlace de YouTube o de TikTok: no se pudo leer el video de esa URL.' }, { status: 400 })
  }
  if (archivoMiniatura && !esTk) {
    return NextResponse.json({ error: 'La miniatura propia es solo para videos de TikTok (YouTube ya tiene la suya).' }, { status: 400 })
  }

  const posicionFinal = posicion === '' || posicion === null || posicion === undefined
    ? null
    : Number(posicion)

  // Validar posicion duplicada (1-20)
  if (posicionFinal !== null) {
    if (posicionFinal < 1 || posicionFinal > 20) {
      return NextResponse.json({ error: 'La posicion debe ser del 1 al 20.' }, { status: 400 })
    }
    let checkQuery = supabaseAdmin
      .from('ritual_videos')
      .select('id, titulo')
      .eq('posicion', posicionFinal)
      .eq('activo', true)
    if (id) checkQuery = checkQuery.neq('id', id)
    const { data: ocupada } = await checkQuery.maybeSingle()
    if (ocupada) {
      return NextResponse.json(
        { error: `La posicion #${posicionFinal} ya esta ocupada por "${ocupada.titulo}". Elige otra o libera esa primero.` },
        { status: 409 }
      )
    }
  }

  // Destacado en el inicio: lugar del 1 al 6, sin repetir (la base también lo impide)
  const destacado = destacado_inicio === true
  const ordenInicio = destacado ? Number(orden_inicio) : null
  if (destacado) {
    if (!Number.isInteger(ordenInicio) || ordenInicio! < 1 || ordenInicio! > MAX_DESTACADOS_INICIO) {
      return NextResponse.json({ error: `Elige el lugar del video en el inicio (1 al ${MAX_DESTACADOS_INICIO}).` }, { status: 400 })
    }
    let q = supabaseAdmin.from('ritual_videos').select('id, titulo').eq('destacado_inicio', true).eq('orden_inicio', ordenInicio!)
    if (id) q = q.neq('id', id)
    const { data: ocupado } = await q.maybeSingle()
    if (ocupado) {
      return NextResponse.json(
        { error: `El lugar #${ordenInicio} del inicio ya lo tiene "${ocupado.titulo}". Elige otro o quítale el destacado a ese video.` },
        { status: 409 }
      )
    }
  }

  // Lo ya guardado: si el video no cambió, no se vuelve a consultar YouTube/TikTok ni a bajar la miniatura
  let anterior: {
    plataforma: string; youtube_id: string | null; tiktok_id: string | null
    formato: string; miniatura_url: string | null
  } | null = null
  if (id) {
    const { data } = await supabaseAdmin.from('ritual_videos')
      .select('plataforma, youtube_id, tiktok_id, formato, miniatura_url').eq('id', id).maybeSingle()
    anterior = data
  }
  // Crédito: el escrito se respeta; si está vacío, el canal de YouTube o el @ del creador de TikTok
  const creditoEscrito = typeof credito === 'string' ? credito.trim().slice(0, 80) : ''

  let medio: {
    plataforma: 'youtube' | 'tiktok'; youtube_url: string | null; youtube_id: string | null
    tiktok_id: string | null; tiktok_url: string | null; miniatura_url: string | null; formato: string
  }
  let creditoAuto: string | null = null
  let miniaturaNueva: string | null = null   // subida en este guardado: se borra si el guardado falla

  if (esTk) {
    const r = await resolverEnlaceTiktok(enlace)
    if (!r.ok) return NextResponse.json({ error: r.error }, { status: 400 })

    // El mismo TikTok no puede estar dos veces (la base también lo impide)
    let dq = supabaseAdmin.from('ritual_videos').select('id, titulo').eq('tiktok_id', r.id)
    if (id) dq = dq.neq('id', id)
    const { data: repetido } = await dq.maybeSingle()
    if (repetido) {
      return NextResponse.json({ error: `Este TikTok ya está en Ritual: "${repetido.titulo}".` }, { status: 409 })
    }

    const mismo = anterior?.plataforma === 'tiktok' && anterior.tiktok_id === r.id
    let usuario = r.usuario
    // Portada automática solo si no subieron una y el video es nuevo (o cambió).
    // La página de TikTok también da el @ si el enlace no lo traía.
    const pedirPortada = !archivoMiniatura && !(mismo && anterior?.miniatura_url)
    // Si el enlace no traía el @, primero la página (el oEmbed pide el enlace completo con @usuario)
    const pagina = pedirPortada || !usuario ? await portadaDeTiktok(urlCanonica(r.id, usuario), r.id) : null
    usuario = usuario || pagina?.usuario || null
    const disponible = mismo ? 'si' : await videoDisponible(urlCanonica(r.id, usuario))
    if (disponible === 'no') {
      return NextResponse.json(
        { error: 'TikTok no deja mostrar este video (¿es privado, se borró o el creador desactivó insertarlo en otras páginas?).' },
        { status: 400 }
      )
    }

    let imagen: Buffer | null = null
    if (archivoMiniatura) imagen = Buffer.from(await archivoMiniatura.arrayBuffer())
    else if (pedirPortada) imagen = pagina?.portada || null
    if (pedirPortada && !imagen) {
      return NextResponse.json({
        error: 'No se pudo tomar la portada de TikTok automáticamente. Sube una imagen para la miniatura (una captura o la portada del video) y vuelve a guardar.',
        necesitaMiniatura: true,
      }, { status: 422 })
    }
    if (imagen) {
      const prep = await prepararMiniatura(imagen)
      if (!prep.ok) {
        return archivoMiniatura
          ? NextResponse.json({ error: prep.error }, { status: 400 })
          : NextResponse.json({ error: 'La portada de TikTok no se pudo leer. Sube una imagen para la miniatura y vuelve a guardar.', necesitaMiniatura: true }, { status: 422 })
      }
      miniaturaNueva = await subirMiniatura(supabaseAdmin, r.id, prep.jpg)
      if (!miniaturaNueva) return NextResponse.json({ error: 'No se pudo guardar la miniatura. Intenta de nuevo.' }, { status: 500 })
    }

    medio = {
      plataforma: 'tiktok', youtube_url: null, youtube_id: null,
      tiktok_id: r.id, tiktok_url: urlCanonica(r.id, usuario),
      miniatura_url: miniaturaNueva || anterior!.miniatura_url,
      formato: 'vertical',
    }
    creditoAuto = usuario ? `@${usuario}` : null
  } else {
    // YouTube: el formato se vuelve a leer solo si el video es nuevo o cambió de URL
    const ytId = youtube_id!
    const mismoVideo = anterior?.plataforma !== 'tiktok' && anterior?.youtube_id === ytId
    const [canal, formatoLeido] = await Promise.all([
      creditoEscrito ? Promise.resolve(null) : canalDeYoutube(ytId),
      mismoVideo ? Promise.resolve(null) : formatoDeYoutube(ytId),
    ])
    medio = {
      plataforma: 'youtube', youtube_url: enlace, youtube_id: ytId,
      tiktok_id: null, tiktok_url: null, miniatura_url: null,
      formato: formatoLeido || (mismoVideo ? anterior!.formato : 'horizontal'),
    }
    creditoAuto = canal
  }
  // Miniatura que deja de usarse (cambió el TikTok, se subió otra o pasó a YouTube): se borra tras guardar
  const miniaturaVieja = anterior?.miniatura_url && anterior.miniatura_url !== medio.miniatura_url ? anterior.miniatura_url : null

  const slug = generarSlug(titulo)

  const registro = {
    titulo,
    slug,
    descripcion: descripcion || '',
    ...medio,
    tema_id: tema_id || null,
    tipo: tipo || 'ambos',
    posicion: posicionFinal,
    destacado_inicio: destacado,
    orden_inicio: ordenInicio,
    credito: creditoEscrito || creditoAuto || null,
  }

  let videoId = id

  // Si dos guardados ganan el mismo lugar (o el mismo TikTok) a la vez, la base rechaza el segundo (índices únicos)
  const errorGuardar = (error: { code?: string; message: string }) => {
    borrarMiniatura(supabaseAdmin, miniaturaNueva)   // no dejar en el bucket una miniatura sin video
    if (error.code === '23505' && error.message.includes('ritual_videos_tiktok_id_uq')) {
      return NextResponse.json({ error: 'Este TikTok ya está en Ritual.' }, { status: 409 })
    }
    return error.code === '23505'
      ? NextResponse.json({ error: `El lugar #${ordenInicio} del inicio acaba de ocuparse. Elige otro.` }, { status: 409 })
      : NextResponse.json({ error: error.message }, { status: 500 })
  }
  if (id) {
    const { error } = await supabaseAdmin.from('ritual_videos').update(registro).eq('id', id)
    if (error) return errorGuardar(error)
  } else {
    const { data, error } = await supabaseAdmin.from('ritual_videos').insert(registro).select('id').single()
    if (error) return errorGuardar(error)
    videoId = data.id
  }

  // El video ya está guardado: la tienda debe enterarse aunque fallen los productos relacionados
  refrescarTienda(`video de Ritual ${videoId}`)
  await borrarMiniatura(supabaseAdmin, miniaturaVieja)

  // Actualizar productos relacionados: borrar y re-insertar. Si falla, se avisa (antes decía "guardado" igual)
  const fallaProductos = (detalle: string) => {
    console.error(`Ritual: video ${videoId} guardado, pero fallaron sus productos relacionados:`, detalle)
    return NextResponse.json(
      { error: 'El video se guardó, pero no se pudieron guardar sus productos relacionados. Vuelve a guardar.', id: videoId },
      { status: 500 }
    )
  }
  const { error: errBorrar } = await supabaseAdmin.from('ritual_video_productos').delete().eq('video_id', videoId)
  if (errBorrar) return fallaProductos(errBorrar.message)
  if (Array.isArray(productos) && productos.length > 0) {
    const filas = productos.map((pid: number, i: number) => ({
      video_id: videoId,
      producto_id: pid,
      posicion: i,
    }))
    const { error: errInsertar } = await supabaseAdmin.from('ritual_video_productos').insert(filas)
    if (errInsertar) return fallaProductos(errInsertar.message)
  }

  return NextResponse.json({ ok: true, id: videoId })
}

// DELETE -> borrar video
export async function DELETE(req: NextRequest) {
  const adminAuth = await requireAdmin(req, "/admin/ritual")
  if (!adminAuth.ok) return adminAuth.response

  const { searchParams } = new URL(req.url)
  const id = searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'Falta id' }, { status: 400 })

  const { data: borrado, error } = await supabaseAdmin.from('ritual_videos').delete().eq('id', id).select('miniatura_url').maybeSingle()
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  refrescarTienda(`video de Ritual ${id} borrado`)
  await borrarMiniatura(supabaseAdmin, borrado?.miniatura_url)
  return NextResponse.json({ ok: true })
}
