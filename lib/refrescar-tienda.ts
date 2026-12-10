// ============================================================
// Avisa a la tienda que cambió un producto o un video de Ritual (SOLO SERVIDOR, rutas del admin).
// Las páginas de la tienda se guardan una hora (revalidate = 3600); sin este aviso,
// una foto nueva o un precio nuevo tardaban hasta 60 minutos en verse.
// En un Route Handler, revalidatePath marca la página y se regenera en la siguiente visita.
// ============================================================
import { revalidatePath, revalidateTag } from 'next/cache'
import { TAG_PRODUCTOS_LISTADO } from '@/lib/catalogo'

export function refrescarTienda(motivo: string): void {
  try {
    // /cosmeticos se arma en cada visita con los productos guardados una hora (lib/catalogo.ts):
    // expire 0 = la siguiente visita ya lee los datos nuevos
    revalidateTag(TAG_PRODUCTOS_LISTADO, { expire: 0 })
    revalidatePath('/')
    revalidatePath('/cosmeticos')
    revalidatePath('/suplementos')
    revalidatePath('/cosmeticos/producto/[slug]', 'page')
    revalidatePath('/suplementos/producto/[slug]', 'page')
    // Ritual no tiene layout.tsx propio: con 'layout' no se refrescaba nada; van sus tres páginas
    revalidatePath('/ritual')
    revalidatePath('/ritual/videos')
    revalidatePath('/ritual/[slug]', 'page')
    revalidatePath('/sitemap-imagenes.xml')
    revalidatePath('/sitemap-paginas.xml')  // /sitemap.xml es solo el índice (no cambia)
  } catch (e) {
    // Nunca debe tumbar el guardado: en el peor caso la tienda se actualiza sola en una hora
    console.error(`No se pudo refrescar la tienda (${motivo}):`, e)
  }
}
