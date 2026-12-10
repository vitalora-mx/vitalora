import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { requireAdmin } from '@/lib/admin-auth'
import { optimizarImagen, SUFIJO_MINIATURA } from '@/lib/optimizar-imagen'

// POST (multipart: file) — sube una imagen de guía (portada o imagen dentro del texto).
// Igual que las fotos de producto: WebP de máx. 1600 px + miniatura de 600 px, sin metadatos.
// Se guardan en la carpeta guias/ del bucket público "productos" (no en el bucket privado
// "guias", que es de las etiquetas de envío).

const supabaseAdmin = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function POST(req: NextRequest) {
  const adminAuth = await requireAdmin(req, '/admin/guias')
  if (!adminAuth.ok) return adminAuth.response

  try {
    const formData = await req.formData()
    const file = formData.get('file')
    if (!(file instanceof File) || file.size === 0) return NextResponse.json({ error: 'Falta la imagen' }, { status: 400 })

    const opt = await optimizarImagen(await file.arrayBuffer())
    if (!opt.ok) {
      console.warn('Imagen de guía rechazada:', JSON.stringify({ archivo: file.name, kb: Math.round(file.size / 1024), motivo: opt.error }))
      return NextResponse.json({ error: opt.error }, { status: 400 })
    }

    const nombre = `guias/${Date.now()}-${randomBytes(4).toString('hex')}`
    const rutaPrincipal = `${nombre}.webp`
    const rutaMiniatura = `${nombre}${SUFIJO_MINIATURA}.webp`
    const bucket = supabaseAdmin.storage.from('productos')

    const subida = await bucket.upload(rutaPrincipal, opt.principal, { contentType: 'image/webp', upsert: false })
    if (subida.error) return NextResponse.json({ error: `No se pudo guardar la imagen: ${subida.error.message}` }, { status: 500 })
    const subidaMini = await bucket.upload(rutaMiniatura, opt.miniatura, { contentType: 'image/webp', upsert: false })
    if (subidaMini.error) {
      await bucket.remove([rutaPrincipal])
      return NextResponse.json({ error: `No se pudo guardar la miniatura: ${subidaMini.error.message}` }, { status: 500 })
    }

    return NextResponse.json({
      url: bucket.getPublicUrl(rutaPrincipal).data.publicUrl,
      url_miniatura: bucket.getPublicUrl(rutaMiniatura).data.publicUrl,
      ancho: opt.ancho,
      alto: opt.alto,
    })
  } catch (e) {
    console.error('Error subiendo imagen de guía:', e)
    return NextResponse.json({ error: 'Error inesperado al subir la imagen. Intenta de nuevo.' }, { status: 500 })
  }
}
