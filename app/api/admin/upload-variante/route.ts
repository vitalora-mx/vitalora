import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/admin-auth'
import { optimizarImagen, rutasDeImagen, SUFIJO_MINIATURA } from '@/lib/optimizar-imagen'
import { bloqueoPorArchivado, productoDeVariante, siguientePosicion } from '@/lib/productos-admin'
import { refrescarTienda } from '@/lib/refrescar-tienda'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// POST: sube una foto de variante, optimizada en WebP (máx. 1600 px) + miniatura de 600 px.
// La posición la decide el servidor (la última + 1). Los rechazos quedan en los registros.
export async function POST(req: NextRequest) {
  const adminAuth = await requireAdmin(req, "/admin/productos")
  if (!adminAuth.ok) return adminAuth.response

  let detalle: Record<string, unknown> = {}
  const rechazar = (error: string, status: number) => {
    console.warn('Foto de variante rechazada:', JSON.stringify({ ...detalle, status, motivo: error }))
    return NextResponse.json({ error }, { status })
  }

  try {
    const formData = await req.formData()
    const file = formData.get('file')
    const varianteNum = parseInt(String(formData.get('variante_id') ?? ''))
    detalle = file instanceof File
      ? { variante: varianteNum, archivo: file.name, tipo: file.type || '?', kb: Math.round(file.size / 1024) }
      : { variante: varianteNum, archivo: null }

    if (!(file instanceof File) || file.size === 0 || !Number.isInteger(varianteNum) || varianteNum <= 0) {
      return rechazar('Archivo y variante_id requeridos', 400)
    }
    const bloqueo = await bloqueoPorArchivado(await productoDeVariante(varianteNum))
    if (bloqueo) {
      console.warn('Foto de variante rechazada:', JSON.stringify({ ...detalle, status: bloqueo.status }))
      return bloqueo
    }

    const opt = await optimizarImagen(await file.arrayBuffer())
    if (!opt.ok) return rechazar(opt.error, 400)

    const nombre = `variantes/${varianteNum}/${Date.now()}`
    const rutaPrincipal = `${nombre}.webp`
    const rutaMiniatura = `${nombre}${SUFIJO_MINIATURA}.webp`
    const bucket = supabaseAdmin.storage.from('productos')

    const subida = await bucket.upload(rutaPrincipal, opt.principal, { contentType: 'image/webp', upsert: false })
    if (subida.error) return rechazar(`No se pudo guardar la foto: ${subida.error.message}`, 500)
    const subidaMini = await bucket.upload(rutaMiniatura, opt.miniatura, { contentType: 'image/webp', upsert: false })
    if (subidaMini.error) {
      await bucket.remove([rutaPrincipal])
      return rechazar(`No se pudo guardar la miniatura: ${subidaMini.error.message}`, 500)
    }

    const publicUrl = bucket.getPublicUrl(rutaPrincipal).data.publicUrl
    const urlMiniatura = bucket.getPublicUrl(rutaMiniatura).data.publicUrl

    let posicion: number
    try {
      posicion = await siguientePosicion('variante_imagenes', 'variante_id', varianteNum)
    } catch (e) {
      await bucket.remove([rutaPrincipal, rutaMiniatura])
      return rechazar((e as Error).message, 500)
    }

    const { error: dbError } = await supabaseAdmin
      .from('variante_imagenes')
      .insert({ variante_id: varianteNum, url: publicUrl, url_miniatura: urlMiniatura, posicion })

    if (dbError) {
      await bucket.remove([rutaPrincipal, rutaMiniatura])
      return rechazar(`No se pudo registrar la foto: ${dbError.message}`, 500)
    }

    refrescarTienda('foto de variante subida')
    return NextResponse.json({ url: publicUrl, url_miniatura: urlMiniatura, posicion })
  } catch (error) {
    console.error('Error subiendo imagen de variante:', JSON.stringify(detalle), error)
    return NextResponse.json({ error: 'Error inesperado al subir la foto. Intenta de nuevo.' }, { status: 500 })
  }
}

// DELETE ?id=123 -> borra una imagen de variante (del storage, con su miniatura, y de la BD)
export async function DELETE(req: NextRequest) {
  const adminAuth = await requireAdmin(req, "/admin/productos")
  if (!adminAuth.ok) return adminAuth.response

  const { searchParams } = new URL(req.url)
  const id = parseInt(searchParams.get('id') || '')
  if (!Number.isInteger(id) || id <= 0) return NextResponse.json({ error: 'ID requerido' }, { status: 400 })

  const { data: img } = await supabaseAdmin.from('variante_imagenes').select('url, url_miniatura, variante_id').eq('id', id).maybeSingle()
  if (!img) return NextResponse.json({ error: 'Imagen no encontrada' }, { status: 404 })
  // Las fotos de un producto archivado son historial: no se tocan
  const bloqueo = await bloqueoPorArchivado(await productoDeVariante(Number(img.variante_id)))
  if (bloqueo) return bloqueo

  // Primero la fila (si falla, la foto sigue completa); después los archivos
  const { error } = await supabaseAdmin.from('variante_imagenes').delete().eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })

  const rutas = rutasDeImagen(img, 'productos')
  if (rutas.length) {
    const { error: errStorage } = await supabaseAdmin.storage.from('productos').remove(rutas)
    if (errStorage) console.error('Foto de variante quitada, pero falló borrar sus archivos:', errStorage)
  }
  refrescarTienda('foto de variante borrada')
  return NextResponse.json({ success: true })
}
