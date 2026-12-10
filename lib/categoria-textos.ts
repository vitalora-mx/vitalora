// Textos por defecto de las páginas de categoría, mientras no se escriba otra cosa en
// Admin → Productos → Categorías (tabla categoria_textos). Sin código de servidor:
// lo usan la página /cosmeticos y la vista previa del admin.

export const LIMITE_TITULO_PAGINA = 80
export const LIMITE_TEXTO_CATEGORIA = 20000

export const DEFECTO_COSMETICOS = {
  ruta: 'cosmeticos',
  h1: 'Cosméticos coreanos originales',
  seoTitle: 'Cosméticos Coreanos | K-Beauty Auténtica | Vitalora',
  seoDescription:
    'Descubre cosméticos coreanos originales: limpiadores, sérums, protectores solares, mascarillas y más. K-Beauty auténtica con envío a todo México.',
  // Al compartir en redes, mientras no haya textos propios para Google
  ogDescription: 'Cosméticos coreanos originales con envío a todo México. Limpiadores, sérums, protectores solares y más.',
}

// Subcategorías (/cosmeticos/serum…): lo que se usa mientras sus campos estén vacíos en el admin
export function defectoCategoria(nombre: string) {
  return {
    h1: nombre,
    seoTitle: `${nombre} | Cosméticos Coreanos | Vitalora`,
    seoDescription: `${nombre}: cosméticos coreanos originales, importados de Corea. Envío a todo México. Compra en Vitalora.`,
  }
}

// Textos finales de una página de listado: lo escrito en el admin o, si está vacío, lo de por defecto.
// El H1 siempre se muestra; el texto solo si está activo.
export function textosPaginaCategoria(
  categoria: string,
  fila: { titulo?: string | null; contenido?: string | null; seo_title?: string | null; seo_description?: string | null; activo?: boolean } | null,
) {
  const d = categoria === 'Todas'
    ? { h1: DEFECTO_COSMETICOS.h1, seoTitle: DEFECTO_COSMETICOS.seoTitle, seoDescription: DEFECTO_COSMETICOS.seoDescription }
    : defectoCategoria(categoria)
  return {
    h1: fila?.titulo?.trim() || d.h1,
    contenido: fila && fila.activo !== false ? (fila.contenido || '') : '',
    title: fila?.seo_title?.trim() || d.seoTitle,
    description: fila?.seo_description?.trim() || d.seoDescription,
    manual: !!(fila?.seo_title?.trim() || fila?.seo_description?.trim()),
  }
}
