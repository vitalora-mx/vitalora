'use client'

import { useState, useEffect, useSyncExternalStore } from 'react'
import CosmeticosHeader from '@/components/store/cosmeticos/CosmeticosHeader'
import CosmeticosBanner from '@/components/store/cosmeticos/CosmeticosBanner'
import CosmeticosRutinas from '@/components/store/cosmeticos/CosmeticosRutinas'
import CosmeticosProductos from '@/components/store/cosmeticos/CosmeticosProductos'
import Footer from '@/components/store/Footer'
import LoraChat from '@/components/store/LoraChat'
import type { VarianteCompra } from '@/components/store/producto/BotonesCompra'

interface Producto {
  id: number; slug: string; marca: string; categoria: string; nombre: string
  precio: number; precio_original: number | null; tag: string; stock: number
  tipo?: string | null; created_at?: string | null
  producto_imagenes: { url: string; url_miniatura?: string | null; posicion: number }[]
  producto_variantes?: VarianteCompra[] | null
}

interface Props {
  productosIniciales: Producto[]
  // Filtros de la dirección, leídos en el servidor (antes useSearchParams dejaba la página vacía en el HTML)
  categoriaURL: string | null
  // /cosmeticos?marca=anua (menú "Marcas" del encabezado): deja esa marca marcada en el filtro
  marcaURL: string | null
  // H1 y texto de Admin → Productos → Categorías, armados en el servidor
  textoAbajo: React.ReactNode
}

const sinSuscripcion = () => () => {}

export default function CosmeticosCliente({ productosIniciales, categoriaURL, marcaURL, textoAbajo }: Props) {
  const [rutinaActiva, setRutinaActiva] = useState(categoriaURL || 'Todas')
  // false en el HTML del servidor y al hidratar; true después (ver .pagina-listado en globals.css)
  const hidratado = useSyncExternalStore(sinSuscripcion, () => true, () => false)

  useEffect(() => {
    if (categoriaURL) {
      setRutinaActiva(categoriaURL)
    }
  }, [categoriaURL])

  return (
    <main className="pagina-listado" data-hidratado={hidratado ? '' : undefined}>
      <CosmeticosHeader />
      <CosmeticosBanner />
      <CosmeticosRutinas rutinaActiva={rutinaActiva} setRutinaActiva={setRutinaActiva} />
      <CosmeticosProductos
        rutinaActiva={rutinaActiva}
        marcaURL={marcaURL}
        productosIniciales={productosIniciales}
      />
      {textoAbajo}
      <Footer />
      <LoraChat />
    </main>
  )
}
