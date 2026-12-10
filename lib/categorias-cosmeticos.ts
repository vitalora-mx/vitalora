// Subcategorías de cosméticos y su dirección propia (/cosmeticos/serum…). Una sola lista para la
// tienda (carrusel de /cosmeticos, inicio, redirecciones), el sitemap y el admin. Seguro para el navegador.
// El nombre es el mismo que productos.categoria y que la clave de categoria_textos.
// Las direcciones ya publicadas no deben cambiar (Google y los enlaces las conocen).

export interface CategoriaCosmetico {
  nombre: string
  slug: string
  img: string
  // Foto propia: el producto está abajo, así que el nombre va arriba para no taparlo
  etiquetaArriba?: boolean
}

// Mismo orden y fotos del carrusel de /cosmeticos
export const CATEGORIAS_COSMETICOS: CategoriaCosmetico[] = [
  { nombre: 'Limpiador & Exfoliante', slug: 'limpiador-exfoliante', img: '/images/categorias/cat-limpiador.webp' },
  { nombre: 'Tónico & Mist', slug: 'tonico-mist', img: '/images/categorias/cat-tonico.webp' },
  { nombre: 'Sérum', slug: 'serum', img: '/images/categorias/cat-serum.webp' },
  { nombre: 'Crema & Balm', slug: 'crema-balm', img: '/images/categorias/cat-crema.webp' },
  { nombre: 'Protector Solar', slug: 'protector-solar', img: '/images/categorias/cat-protector.webp' },
  { nombre: 'Cuidado de Ojos', slug: 'cuidado-de-ojos', img: '/images/categorias/cat-ojos.webp' },
  { nombre: 'Mascarillas & Parche', slug: 'mascarillas-parche', img: '/images/categorias/cat-mascarillas.webp' },
  { nombre: 'Parches para Acné', slug: 'parches-para-acne', img: '/images/categorias/cat-acne.webp' },
  { nombre: 'Labios', slug: 'labios', img: '/images/categorias/cat-labios.webp' },
  { nombre: 'Make Up', slug: 'make-up', img: '/images/categorias/cat-makeup.webp' },
  { nombre: 'Cuidado del Cabello', slug: 'cuidado-del-cabello', img: '/images/categorias/cat-cabello.webp' },
  { nombre: 'Kits', slug: 'kits', img: '/images/inicio/kits.webp', etiquetaArriba: true },
  { nombre: 'Mini Kits', slug: 'mini-kits', img: '/images/categorias/cat-mini-kits.webp' },
  { nombre: 'Cuidado Corporal', slug: 'cuidado-corporal', img: '/images/categorias/cat-corporal.webp' },
]

export const TODAS = 'Todas'

// "Tónico & Mist", "tonico-mist", "TONICO MIST" -> "tonicomist"
function comparable(s: string): string {
  return (s || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]/g, '')
}

export function categoriaPorSlug(slug: string): CategoriaCosmetico | null {
  return CATEGORIAS_COSMETICOS.find(c => c.slug === slug) ?? null
}

// Para las direcciones viejas (?categoria=Sérum, ?categoria=serum…): sin mayúsculas, acentos ni signos
export function buscarCategoria(texto: string): CategoriaCosmetico | null {
  const k = comparable(texto)
  if (!k) return null
  return CATEGORIAS_COSMETICOS.find(c => comparable(c.nombre) === k || comparable(c.slug) === k) ?? null
}

// Dirección de una categoría por su nombre ('Todas' o una desconocida -> /cosmeticos)
export function rutaCategoriaCosmetico(nombre: string | null | undefined): string {
  if (!nombre || nombre === TODAS) return '/cosmeticos'
  const c = CATEGORIAS_COSMETICOS.find(x => x.nombre === nombre) ?? buscarCategoria(nombre)
  return c ? `/cosmeticos/${c.slug}` : '/cosmeticos'
}

// Categoría a partir de la dirección (/cosmeticos -> 'Todas'; otra ruta -> null)
export function categoriaDeRuta(pathname: string): string | null {
  const limpio = (pathname || '').replace(/\/+$/, '')
  if (limpio === '/cosmeticos') return TODAS
  const m = limpio.match(/^\/cosmeticos\/([a-z0-9-]+)$/)
  return m ? categoriaPorSlug(m[1])?.nombre ?? null : null
}
