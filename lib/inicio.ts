// Datos en vivo de la página de inicio (SOLO SERVIDOR): productos recién llegados con existencias,
// cifras del catálogo, categorías con productos y videos destacados de Ritual. Se recalcula cada hora (revalidate de la página).
import { createServiceClient } from '@/lib/supabase/service'
import { productoVisible, videoVisible } from '@/lib/tienda'
import { MAX_DESTACADOS_INICIO, MIN_DESTACADOS_INICIO } from '@/lib/ritual-inicio'

export interface ImagenInicio { url: string; url_miniatura?: string | null; posicion: number }
export interface VarianteInicio {
  id: number; nombre: string; tipo: string | null; stock: number; precio: number | null; posicion: number
  variante_imagenes?: ImagenInicio[]
}
export interface ProductoInicio {
  id: number; slug: string; nombre: string; marca: string; precio: number; precio_original: number | null
  stock: number; tipo: string | null
  producto_imagenes: ImagenInicio[]
  producto_variantes: VarianteInicio[] | null
}
export interface VideoInicio {
  id: number; slug: string; titulo: string
  plataforma: 'youtube' | 'tiktok'
  youtube_id: string | null
  tiktok_id: string | null; miniatura_url: string | null   // TikTok: copia propia de la miniatura (bucket ritual)
  tema: string | null; credito: string | null; vertical: boolean
  producto: { nombre: string; href: string } | null   // el primer producto relacionado que se puede comprar
}
export interface CategoriaInicio { nombre: string; img: string; productos: number; encuadre?: string }
export interface DatosInicio {
  nuevos: ProductoInicio[]
  marcas: number
  marcasDestacadas: string[]   // las que tienen más productos activos (banner de originales)
  productos: number
  categorias: CategoriaInicio[]
  videosRitual: VideoInicio[]  // vacío si hay menos de MIN_DESTACADOS_INICIO (la sección no se muestra)
}

// Mismo orden y fotos que tenía el carrusel de categorías; solo se muestran las que tienen productos activos
// [categoría, foto en /images/categorias (o ruta completa), encuadre opcional (object-position)]
const FOTOS_CATEGORIAS: [string, string, string?][] = [
  ['Sérum', 'cat-serum'],
  ['Crema & Balm', 'cat-crema'],
  ['Limpiador & Exfoliante', 'cat-limpiador'],
  ['Tónico & Mist', 'cat-tonico'],
  ['Protector Solar', 'cat-protector'],
  ['Cuidado de Ojos', 'cat-ojos'],
  ['Mascarillas & Parche', 'cat-mascarillas'],
  ['Parches para Acné', 'cat-acne'],
  ['Labios', 'cat-labios'],
  ['Make Up', 'cat-makeup'],
  ['Cuidado del Cabello', 'cat-cabello'],
  // Foto propia (kit SKIN1004 Poremizing); el kit está abajo: encuadre hacia abajo para que se vea completo
  ['Kits', '/images/inicio/kits.webp', '50% 78%'],
  ['Mini Kits', 'cat-mini-kits'],
  ['Cuidado Corporal', 'cat-corporal'],
]

const NUEVOS = 4
const MARCAS_DESTACADAS = 8

interface FilaVideo {
  id: number; slug: string; titulo: string; tipo: string | null
  plataforma: string; youtube_id: string | null; tiktok_id: string | null; miniatura_url: string | null
  credito: string | null; formato: string
  ritual_temas: { nombre: string } | null
  ritual_video_productos: { posicion: number; productos: { nombre: string; slug: string; tipo: string | null; activo: boolean } | null }[] | null
}

function videoDeInicio(v: FilaVideo): VideoInicio {
  const prod = (v.ritual_video_productos || [])
    .slice().sort((a, b) => a.posicion - b.posicion)
    .map(r => r.productos)
    .find(p => p && p.activo && productoVisible(p))
  return {
    id: v.id, slug: v.slug, titulo: v.titulo.replace(/\s+/g, ' ').trim(),
    plataforma: v.plataforma === 'tiktok' ? 'tiktok' : 'youtube',
    youtube_id: v.youtube_id, tiktok_id: v.tiktok_id, miniatura_url: v.miniatura_url,
    tema: v.ritual_temas?.nombre || null, credito: v.credito, vertical: v.formato === 'vertical',
    producto: prod ? { nombre: prod.nombre, href: `/${prod.tipo === 'suplemento' ? 'suplementos' : 'cosmeticos'}/producto/${prod.slug}` } : null,
  }
}

function existencias(p: ProductoInicio): number {
  const vs = p.producto_variantes || []
  return vs.length > 0 ? vs.reduce((s, v) => s + Math.max(0, v.stock || 0), 0) : Math.max(0, p.stock || 0)
}

export async function obtenerDatosInicio(): Promise<DatosInicio> {
  const sb = createServiceClient()
  const [catalogo, recientes, ritual] = await Promise.all([
    sb.from('productos').select('marca, categoria').eq('activo', true).eq('tipo', 'cosmetico'),
    sb.from('productos')
      .select('id, slug, nombre, marca, precio, precio_original, stock, tipo, producto_imagenes(url, url_miniatura, posicion), producto_variantes(id, nombre, tipo, stock, precio, posicion, variante_imagenes(url, url_miniatura, posicion))')
      .eq('activo', true).eq('tipo', 'cosmetico')
      .order('created_at', { ascending: false })
      .limit(40),
    sb.from('ritual_videos')
      .select('id, slug, titulo, plataforma, youtube_id, tiktok_id, miniatura_url, tipo, credito, formato, ritual_temas(nombre), ritual_video_productos(posicion, productos(nombre, slug, tipo, activo))')
      .eq('activo', true).eq('destacado_inicio', true)
      .order('orden_inicio', { ascending: true })
      .limit(MAX_DESTACADOS_INICIO),
  ])
  if (catalogo.error) console.error('Inicio: no se pudo leer el catálogo', catalogo.error)
  if (recientes.error) console.error('Inicio: no se pudieron leer los recién llegados', recientes.error)
  if (ritual.error) console.error('Inicio: no se pudieron leer los videos de Ritual', ritual.error)
  const videos = ((ritual.data || []) as unknown as FilaVideo[]).filter(videoVisible).map(videoDeInicio)

  const filas = catalogo.data || []
  const porCategoria = new Map<string, number>()
  for (const f of filas) porCategoria.set(f.categoria, (porCategoria.get(f.categoria) || 0) + 1)

  return {
    nuevos: ((recientes.data || []) as ProductoInicio[]).filter(p => existencias(p) > 0).slice(0, NUEVOS),
    marcas: new Set(filas.map(f => f.marca).filter(Boolean)).size,
    marcasDestacadas: [...filas.reduce((m, f) => f.marca ? m.set(f.marca, (m.get(f.marca) || 0) + 1) : m, new Map<string, number>())]
      .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, MARCAS_DESTACADAS).map(([m]) => m),
    productos: filas.length,
    categorias: FOTOS_CATEGORIAS
      .filter(([nombre]) => (porCategoria.get(nombre) || 0) > 0)
      .map(([nombre, foto, encuadre]) => ({ nombre, img: foto.startsWith('/') ? foto : `/images/categorias/${foto}.webp`, productos: porCategoria.get(nombre)!, encuadre })),
    videosRitual: videos.length >= MIN_DESTACADOS_INICIO ? videos : [],
  }
}
