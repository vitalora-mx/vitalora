import { createClient } from '@supabase/supabase-js'
import { NextResponse } from 'next/server'
import { requireAdmin } from '@/lib/admin-auth'
import { bloqueoPorArchivado } from '@/lib/productos-admin'
import { refrescarTienda } from '@/lib/refrescar-tienda'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

// Recibe { orden: number[] }: los ids de producto_imagenes en el orden deseado.
// La posición 0 será la imagen principal. Todas deben ser del mismo producto.
// Si alguna actualización falla se responde con error (el editor regresa al orden anterior).
export async function POST(request: Request) {
  const adminAuth = await requireAdmin(request, "/admin/productos")
  if (!adminAuth.ok) return adminAuth.response

  try {
    const { orden } = await request.json().catch(() => ({}))
    if (!Array.isArray(orden) || orden.length === 0 || !orden.every(id => Number.isInteger(id) && id > 0) || new Set(orden).size !== orden.length) {
      return NextResponse.json({ error: 'Orden inválido.' }, { status: 400 })
    }

    const { data: filas, error: errLeer } = await supabase.from('producto_imagenes').select('id, producto_id').in('id', orden)
    if (errLeer) return NextResponse.json({ error: errLeer.message }, { status: 500 })
    const productos = new Set((filas || []).map(f => Number(f.producto_id)))
    if ((filas || []).length !== orden.length || productos.size !== 1) {
      return NextResponse.json({ error: 'Las fotos ya no coinciden con las del producto. Recarga la página.' }, { status: 409 })
    }
    const bloqueo = await bloqueoPorArchivado([...productos][0])
    if (bloqueo) return bloqueo

    const fallas: string[] = []
    for (let i = 0; i < orden.length; i++) {
      const { error } = await supabase.from('producto_imagenes').update({ posicion: i }).eq('id', orden[i])
      if (error) fallas.push(`${orden[i]}: ${error.message}`)
    }
    refrescarTienda('fotos reordenadas')
    if (fallas.length) {
      console.error('Error al reordenar imágenes:', fallas)
      return NextResponse.json({ error: 'No se pudo guardar el nuevo orden de algunas fotos. Recarga la página.' }, { status: 500 })
    }
    return NextResponse.json({ ok: true })
  } catch (err) {
    console.error('Error al reordenar imagenes:', err)
    return NextResponse.json({ error: 'Error al reordenar las imágenes.' }, { status: 500 })
  }
}
