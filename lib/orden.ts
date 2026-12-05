// Orden de listas de productos en la tienda y el admin.

// Orden alfabético en español, sin distinguir mayúsculas ni acentos; números en orden natural ("2" antes que "10")
const collator = new Intl.Collator('es', { sensitivity: 'base', numeric: true })
export const compararNombre = (a: string, b: string) => collator.compare(a || '', b || '')

// Igualdad flexible para nombres de marca de la URL: además ignora espacios y signos ("dr. althea" = "Dr Althea")
const collatorFlexible = new Intl.Collator('es', { sensitivity: 'base', ignorePunctuation: true })
export const mismoNombre = (a: string, b: string) => collatorFlexible.compare(a || '', b || '') === 0

export type OrdenProductos = 'nombre' | 'nuevos' | 'precio-asc' | 'precio-desc'

export const OPCIONES_ORDEN: { valor: OrdenProductos; texto: string }[] = [
  { valor: 'nombre', texto: 'Nombre: A → Z' },
  { valor: 'nuevos', texto: 'Más nuevos' },
  { valor: 'precio-asc', texto: 'Precio: Menor a Mayor' },
  { valor: 'precio-desc', texto: 'Precio: Mayor a Menor' },
]

interface ProductoOrdenable { id: number; nombre: string; precio: number; created_at?: string | null }

// Devuelve una copia ordenada. En todos los órdenes los agotados van al final, ordenados entre ellos igual.
//  - nombre: A → Z
//  - nuevos: del más nuevo al más viejo (created_at)
//  - precio: menor o mayor primero
// Empates: por nombre y luego por id, para que el orden nunca dependa de cómo llegaron los datos.
export function ordenarProductos<T extends ProductoOrdenable>(lista: T[], orden: OrdenProductos, agotado: (p: T) => boolean): T[] {
  const ms = (p: T) => (p.created_at ? Date.parse(p.created_at) : 0) || 0
  const principal = orden === 'precio-asc' ? (a: T, b: T) => a.precio - b.precio
    : orden === 'precio-desc' ? (a: T, b: T) => b.precio - a.precio
    : orden === 'nuevos' ? (a: T, b: T) => ms(b) - ms(a)
    : () => 0
  return lista.slice().sort((a, b) =>
    Number(agotado(a)) - Number(agotado(b)) || principal(a, b) || compararNombre(a.nombre, b.nombre) || a.id - b.id)
}
