import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/admin-auth'
import { optimizarImagen, SUFIJO_MINIATURA } from '@/lib/optimizar-imagen'
import { estadoProducto, MENSAJE_ARCHIVADO, siguientePosicion } from '@/lib/productos-admin'
import { refrescarTienda } from '@/lib/refrescar-tienda'

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// POST: sube una foto de producto. Se guarda optimizada en WebP (máx. 1600 px)
// junto con su miniatura de 600 px (lib/optimizar-imagen.ts).
// La posición la decide el servidor (la última + 1), así nunca se repite.
// Cada rechazo queda en los registros de Vercel con el producto, el archivo y el motivo.
export async function POST(req: NextRequest) {
  const adminAuth = await requireAdmin(req, "/admin/productos")
  if (!adminAuth.ok) return adminAuth.response

  let detalle: Record<string, unknown> = {}
  const rechazar = (error: string, status: number) => {
    console.warn('Foto de producto rechazada:', JSON.stringify({ ...detalle, status, motivo: error }))
    return NextResponse.json({ error }, { status })
  }

  try {
    const formData = await req.formData()
    const file = formData.get('file')
    const productoNum = parseInt(String(formData.get('producto_id') ?? ''))
    detalle = file instanceof File
      ? { producto: productoNum, archivo: file.name, tipo: file.type || '?', kb: Math.round(file.size / 1024) }
      : { producto: productoNum, archivo: null }

    if (!(file instanceof File) || file.size === 0 || !Number.isInteger(productoNum) || productoNum <= 0) {
      return rechazar('Archivo y producto_id requeridos', 400)
    }
    const estado = await estadoProducto(productoNum)
    if (!estado) return rechazar('Producto no encontrado', 404)
    if (estado.archivado) return rechazar(MENSAJE_ARCHIVADO, 409)

    const opt = await optimizarImagen(await file.arrayBuffer())
    if (!opt.ok) return rechazar(opt.error, 400)

    const nombre = `${productoNum}/${Date.now()}`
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
      posicion = await siguientePosicion('producto_imagenes', 'producto_id', productoNum)
    } catch (e) {
      await bucket.remove([rutaPrincipal, rutaMiniatura])
      return rechazar((e as Error).message, 500)
    }

    const { data: fila, error: dbError } = await supabaseAdmin
      .from('producto_imagenes')
      .insert({ producto_id: productoNum, url: publicUrl, url_miniatura: urlMiniatura, posicion })
      .select('id')
      .single()

    if (dbError) {
      // No dejar archivos huérfanos si no se pudo guardar en la base
      await bucket.remove([rutaPrincipal, rutaMiniatura])
      return rechazar(`No se pudo registrar la foto: ${dbError.message}`, 500)
    }

    refrescarTienda('foto de producto subida')
    return NextResponse.json({ id: fila.id, url: publicUrl, url_miniatura: urlMiniatura, posicion })
  } catch (error) {
    console.error('Error subiendo imagen de producto:', JSON.stringify(detalle), error)
    return NextResponse.json({ error: 'Error inesperado al subir la foto. Intenta de nuevo.' }, { status: 500 })
  }
}
