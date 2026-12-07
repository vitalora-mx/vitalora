import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/admin-auth'
import { refrescarTienda } from '@/lib/refrescar-tienda'
import { MAX_DESTACADOS_INICIO } from '@/lib/ritual-inicio'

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

// POST -> crear o actualizar video
export async function POST(req: NextRequest) {
  const adminAuth = await requireAdmin(req, "/admin/ritual")
  if (!adminAuth.ok) return adminAuth.response

  const body = await req.json()
  const {
    id, titulo, descripcion, youtube_url, tema_id, tipo, posicion, productos,
    destacado_inicio, orden_inicio, credito,
  } = body

  if (!titulo || !youtube_url) {
    return NextResponse.json({ error: 'Faltan titulo o URL de YouTube' }, { status: 400 })
  }

  const youtube_id = extraerYoutubeId(youtube_url)
  if (!youtube_id) {
    return NextResponse.json({ error: 'No se pudo leer el ID del video de YouTube. Revisa la URL.' }, { status: 400 })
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

  // Crédito y formato: el crédito escrito se respeta; si está vacío se usa el canal de YouTube.
  // El formato se vuelve a leer de YouTube solo si el video es nuevo o cambió de URL.
  let anterior: { youtube_id: string; formato: string } | null = null
  if (id) {
    const { data } = await supabaseAdmin.from('ritual_videos').select('youtube_id, formato').eq('id', id).maybeSingle()
    anterior = data
  }
  const mismoVideo = anterior?.youtube_id === youtube_id
  const creditoEscrito = typeof credito === 'string' ? credito.trim().slice(0, 80) : ''
  const [canal, formatoLeido] = await Promise.all([
    creditoEscrito ? Promise.resolve(null) : canalDeYoutube(youtube_id),
    mismoVideo ? Promise.resolve(null) : formatoDeYoutube(youtube_id),
  ])
  const formato = formatoLeido || (mismoVideo ? anterior!.formato : 'horizontal')

  const slug = generarSlug(titulo)

  const registro = {
    titulo,
    slug,
    descripcion: descripcion || '',
    youtube_url,
    youtube_id,
    tema_id: tema_id || null,
    tipo: tipo || 'ambos',
    posicion: posicionFinal,
    destacado_inicio: destacado,
    orden_inicio: ordenInicio,
    credito: creditoEscrito || canal || null,
    formato,
  }

  let videoId = id

  // Si dos guardados ganan el mismo lugar a la vez, la base rechaza el segundo (índice único)
  const errorGuardar = (error: { code?: string; message: string }) => error.code === '23505'
    ? NextResponse.json({ error: `El lugar #${ordenInicio} del inicio acaba de ocuparse. Elige otro.` }, { status: 409 })
    : NextResponse.json({ error: error.message }, { status: 500 })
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

  const { error } = await supabaseAdmin.from('ritual_videos').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  refrescarTienda(`video de Ritual ${id} borrado`)
  return NextResponse.json({ ok: true })
}
