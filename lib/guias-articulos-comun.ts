// Reglas de las Guías que usan la tienda, el admin y el servidor (sin código de servidor).
// Los límites son los mismos que los "check" de la tabla guias en Supabase.

export const AUTOR_DEFECTO = 'Equipo Vitalora'

export const LIMITES_GUIA = {
  slug: 100,
  titulo: 110,
  resumen: 300,
  contenido: 60000,
  portadaAlt: 150,
  autor: 80,
} as const

export const MAX_PRODUCTOS_GUIA = 24
export const MAX_VIDEOS_GUIA = 12

export type EstadoGuia = 'borrador' | 'publicada'

// "Rutina coreana de 5 pasos" -> "rutina-coreana-de-5-pasos" (igual que el patrón de la tabla)
export function slugDeGuia(texto: string): string {
  return (texto || '')
    .toLowerCase()
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .replace(/ñ/g, 'n')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, LIMITES_GUIA.slug)
    .replace(/-+$/g, '')
}

export function slugValido(slug: string): boolean {
  return slug.length > 0 && slug.length <= LIMITES_GUIA.slug && /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
}

// Minutos de lectura (≈ 200 palabras por minuto, mínimo 1)
export function minutosLectura(markdown: string): number {
  const palabras = (markdown || '')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/[#*_>`-]/g, ' ')
    .split(/\s+/).filter(Boolean).length
  return Math.max(1, Math.round(palabras / 200))
}

// Con el autor por defecto, Google recibe una organización; con otro nombre, una persona
export function autorEsOrganizacion(autor: string): boolean {
  return (autor || '').trim() === AUTOR_DEFECTO
}

export function fechaGuia(iso: string | null | undefined): string {
  if (!iso) return ''
  return new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Mexico_City' })
}
