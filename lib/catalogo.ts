// Datos de las páginas de listado de la tienda (/cosmeticos), guardados en caché del servidor.
//
// La página lee los filtros de la dirección (?categoria, ?marca) en el servidor, así que se arma
// en cada visita; para no consultar Supabase cada vez, los productos y los textos se guardan una
// hora. El admin borra la caché al guardar (lib/refrescar-tienda.ts y /api/admin/categorias).
import { unstable_cache } from 'next/cache'
import { createClient } from '@supabase/supabase-js'

export const TAG_PRODUCTOS_LISTADO = 'tienda-productos-listado'
export const TAG_CATEGORIA_TEXTOS = 'categoria-textos'

// Solo lo que usan la cuadrícula, los botones Agregar/Comprar (con variantes y sus fotos),
// los agotados, los descuentos, el orden y el carrito. Sin descripción ni ingredientes:
// antes cada visita descargaba ~814 KB, así ~210 KB.
//  - tarjeta: slug, marca, nombre, precio, precio_original (tachado y %), tag, stock, fotos 1 y 2
//  - filtros/orden: categoria, marca, created_at, precio, nombre, id
//  - BotonesTarjeta/carrito: id, slug, nombre, marca, precio, stock, tipo, imagen;
//    variantes: id, nombre, tipo, stock, precio, posicion y sus fotos
const CAMPOS_LISTADO = [
  'id', 'slug', 'nombre', 'marca', 'categoria', 'tipo', 'precio', 'precio_original', 'tag', 'stock', 'created_at',
  'producto_imagenes(url, url_miniatura, posicion)',
  'producto_variantes(id, nombre, tipo, stock, precio, posicion, variante_imagenes(url, url_miniatura, posicion))',
].join(', ')

interface ImagenListado { url: string; url_miniatura: string | null; posicion: number }
export interface ProductoListado {
  id: number; slug: string; nombre: string; marca: string; categoria: string; tipo: string | null
  precio: number; precio_original: number | null; tag: string; stock: number; created_at: string | null
  producto_imagenes: ImagenListado[]
  producto_variantes: {
    id: number; nombre: string; tipo: string | null; stock: number; precio: number | null; posicion: number
    variante_imagenes: ImagenListado[]
  }[]
}

function supabase() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
}

export const obtenerProductosListado = unstable_cache(
  async (tipo: 'cosmetico' | 'suplemento'): Promise<ProductoListado[]> => {
    const { data, error } = await supabase()
      .from('productos')
      .select(CAMPOS_LISTADO)
      .eq('activo', true)
      .eq('tipo', tipo)
      .order('created_at', { ascending: false })
    // Un error no se guarda en caché como lista vacía: se lanza y la siguiente visita reintenta
    if (error) throw new Error(`Productos del listado: ${error.message}`)
    return (data || []) as unknown as ProductoListado[]
  },
  ['productos-listado-v1'],
  { revalidate: 3600, tags: [TAG_PRODUCTOS_LISTADO] }
)

export interface TextoCategoria {
  titulo: string | null
  contenido: string
  seo_title: string | null
  seo_description: string | null
  activo: boolean
}

export const obtenerTextoCategoria = unstable_cache(
  async (tipo: 'cosmetico' | 'suplemento', categoria: string): Promise<TextoCategoria | null> => {
    const { data, error } = await supabase()
      .from('categoria_textos')
      .select('titulo, contenido, seo_title, seo_description, activo')
      .eq('tipo', tipo)
      .eq('categoria', categoria)
      .maybeSingle()
    if (error) throw new Error(`Texto de categoría: ${error.message}`)
    return data
  },
  ['categoria-texto-v1'],
  { revalidate: 3600, tags: [TAG_CATEGORIA_TEXTOS] }
)

// Si falla la lectura del texto, la página se muestra igual (sin texto y con los títulos de siempre)
export async function textoCategoriaSeguro(tipo: 'cosmetico' | 'suplemento', categoria: string): Promise<TextoCategoria | null> {
  try {
    return await obtenerTextoCategoria(tipo, categoria)
  } catch (e) {
    console.error(e)
    return null
  }
}
