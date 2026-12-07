// ============================================================
// Avisa a la tienda que cambió un producto (SOLO SERVIDOR, rutas del admin).
// Las páginas de la tienda se guardan una hora (revalidate = 3600); sin este aviso,
// una foto nueva o un precio nuevo tardaban hasta 60 minutos en verse.
// En un Route Handler, revalidatePath marca la página y se regenera en la siguiente visita.
// ============================================================
import { revalidatePath } from 'next/cache'

export function refrescarTienda(motivo: string): void {
  try {
    revalidatePath('/')
    revalidatePath('/cosmeticos')
    revalidatePath('/suplementos')
    revalidatePath('/cosmeticos/producto/[slug]', 'page')
    revalidatePath('/suplementos/producto/[slug]', 'page')
    revalidatePath('/ritual', 'layout')
    revalidatePath('/sitemap-imagenes.xml')
  } catch (e) {
    // Nunca debe tumbar el guardado: en el peor caso la tienda se actualiza sola en una hora
    console.error(`No se pudo refrescar la tienda (${motivo}):`, e)
  }
}
