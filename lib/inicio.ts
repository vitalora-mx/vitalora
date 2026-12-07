// Datos en vivo de la página de inicio (SOLO SERVIDOR): productos recién llegados con existencias,
// cifras del catálogo y categorías con productos. Se recalcula cada hora (revalidate de la página).
import { createServiceClient } from '@/lib/supabase/service'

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
export interface CategoriaInicio { nombre: string; img: string; productos: number; encuadre?: string }
export interface DatosInicio {
  nuevos: ProductoInicio[]
  marcas: number
  marcasDestacadas: string[]   // las que tienen más productos activos (banner de originales)
  productos: number
  categorias: CategoriaInicio[]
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

function existencias(p: ProductoInicio): number {
  const vs = p.producto_variantes || []
  return vs.length > 0 ? vs.reduce((s, v) => s + Math.max(0, v.stock || 0), 0) : Math.max(0, p.stock || 0)
}

export async function obtenerDatosInicio(): Promise<DatosInicio> {
  const sb = createServiceClient()
  const [catalogo, recientes] = await Promise.all([
    sb.from('productos').select('marca, categoria').eq('activo', true).eq('tipo', 'cosmetico'),
    sb.from('productos')
      .select('id, slug, nombre, marca, precio, precio_original, stock, tipo, producto_imagenes(url, url_miniatura, posicion), producto_variantes(id, nombre, tipo, stock, precio, posicion, variante_imagenes(url, url_miniatura, posicion))')
      .eq('activo', true).eq('tipo', 'cosmetico')
      .order('created_at', { ascending: false })
      .limit(40),
  ])
  if (catalogo.error) console.error('Inicio: no se pudo leer el catálogo', catalogo.error)
  if (recientes.error) console.error('Inicio: no se pudieron leer los recién llegados', recientes.error)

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
  }
}
