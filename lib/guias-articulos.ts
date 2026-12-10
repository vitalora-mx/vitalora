// Lectura de las Guías para la tienda (SOLO SERVIDOR): lista, una guía con sus productos y
// videos de Ritual, y redirección de slugs anteriores. Las páginas /guias se guardan una hora
// y el admin las refresca al guardar (refrescarGuias).
import { revalidatePath } from 'next/cache'
import { createClient } from '@supabase/supabase-js'
import { productoVisible, videoVisible } from '@/lib/tienda'
import type { ProductoListado } from '@/lib/catalogo'

function supabase() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

export interface GuiaResumen {
  id: number; slug: string; titulo: string; resumen: string | null
  portada_url: string | null; portada_miniatura_url: string | null; portada_alt: string | null
  autor: string; publicada_at: string; updated_at: string; contenido: string
}

export interface VideoGuia {
  id: number; slug: string; titulo: string; plataforma: string | null
  youtube_id: string | null; tiktok_id: string | null; miniatura_url: string | null; credito: string | null
}

export interface GuiaCompleta extends GuiaResumen {
  seo_title: string | null; seo_description: string | null
  productos: ProductoListado[]
  videos: VideoGuia[]
}

const CAMPOS_RESUMEN = 'id, slug, titulo, resumen, portada_url, portada_miniatura_url, portada_alt, autor, publicada_at, updated_at, contenido'

// Mismos campos que la cuadrícula de /cosmeticos (lib/catalogo.ts) + lo necesario para filtrar
const CAMPOS_PRODUCTO = 'id, slug, nombre, marca, categoria, tipo, precio, precio_original, tag, stock, created_at, activo, archivado, '
  + 'producto_imagenes(url, url_miniatura, posicion), '
  + 'producto_variantes(id, nombre, tipo, stock, precio, posicion, variante_imagenes(url, url_miniatura, posicion))'

const CAMPOS_VIDEO = 'id, slug, titulo, plataforma, youtube_id, tiktok_id, miniatura_url, credito, activo, tipo'

export async function listarGuiasPublicadas(): Promise<GuiaResumen[]> {
  const { data, error } = await supabase()
    .from('guias')
    .select(CAMPOS_RESUMEN)
    .eq('estado', 'publicada')
    .order('publicada_at', { ascending: false })
  if (error) { console.error('Lista de guías:', error); return [] }
  return (data || []) as GuiaResumen[]
}

export async function obtenerGuiaPublicada(slug: string): Promise<GuiaCompleta | null> {
  const db = supabase()
  const { data: guia, error } = await db
    .from('guias')
    .select(`${CAMPOS_RESUMEN}, seo_title, seo_description`)
    .eq('slug', slug)
    .eq('estado', 'publicada')
    .maybeSingle()
  if (error) { console.error('Guía:', error); return null }
  if (!guia) return null

  const [rp, rv] = await Promise.all([
    db.from('guia_productos').select(`posicion, productos(${CAMPOS_PRODUCTO})`).eq('guia_id', guia.id).order('posicion', { ascending: true }),
    db.from('guia_videos').select(`posicion, ritual_videos(${CAMPOS_VIDEO})`).eq('guia_id', guia.id).order('posicion', { ascending: true }),
  ])
  if (rp.error) console.error('Productos de la guía:', rp.error)
  if (rv.error) console.error('Videos de la guía:', rv.error)

  // Solo activos, no archivados y visibles (suplementos pausados); un producto o video que se
  // desactiva desaparece de la guía sin borrarse de ella
  type FilaP = { productos: (ProductoListado & { activo?: boolean; archivado?: boolean }) | null }
  type FilaV = { ritual_videos: (VideoGuia & { activo?: boolean; tipo?: string | null }) | null }
  const productos = ((rp.data || []) as unknown as FilaP[])
    .map(r => r.productos)
    .filter((p): p is ProductoListado & { activo?: boolean; archivado?: boolean } => !!p && !!p.activo && !p.archivado && productoVisible(p))
  const videos = ((rv.data || []) as unknown as FilaV[])
    .map(r => r.ritual_videos)
    .filter((v): v is VideoGuia & { activo?: boolean; tipo?: string | null } => !!v && !!v.activo && videoVisible(v))

  return { ...(guia as GuiaResumen & { seo_title: string | null; seo_description: string | null }), productos, videos }
}

// Slug anterior de una guía publicada -> slug actual (para redirigir con 301)
export async function slugActualDeGuia(slugAnterior: string): Promise<string | null> {
  const { data, error } = await supabase()
    .from('guias')
    .select('slug')
    .eq('estado', 'publicada')
    .contains('slugs_anteriores', [slugAnterior])
    .limit(1)
  if (error) { console.error('Redirección de guía:', error); return null }
  return data?.[0]?.slug ?? null
}

// Lo llama el admin al guardar: la siguiente visita ya ve los cambios
export function refrescarGuias(slugs: string[] = []): void {
  try {
    revalidatePath('/guias')
    revalidatePath('/guias/[slug]', 'page')
    for (const s of slugs) revalidatePath(`/guias/${s}`)
    revalidatePath('/sitemap-paginas.xml')  // /sitemap.xml es solo el índice (no cambia)
    revalidatePath('/sitemap-imagenes.xml')
  } catch (e) {
    console.error('No se pudo refrescar Guías:', e)
  }
}
