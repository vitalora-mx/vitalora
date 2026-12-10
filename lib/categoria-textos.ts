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
