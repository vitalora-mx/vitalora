'use client'

import { useState, useEffect, useRef, useSyncExternalStore } from 'react'
import { usePathname } from 'next/navigation'
import CosmeticosHeader from '@/components/store/cosmeticos/CosmeticosHeader'
import CosmeticosBanner from '@/components/store/cosmeticos/CosmeticosBanner'
import CosmeticosRutinas from '@/components/store/cosmeticos/CosmeticosRutinas'
import CosmeticosProductos from '@/components/store/cosmeticos/CosmeticosProductos'
import TextoCategoria from '@/components/store/TextoCategoria'
import Footer from '@/components/store/Footer'
import LoraChat from '@/components/store/LoraChat'
import type { VarianteCompra } from '@/components/store/producto/BotonesCompra'
import { DEFECTO_COSMETICOS } from '@/lib/categoria-textos'
import { TODAS, categoriaDeRuta, rutaCategoriaCosmetico } from '@/lib/categorias-cosmeticos'

interface Producto {
  id: number; slug: string; marca: string; categoria: string; nombre: string
  precio: number; precio_original: number | null; tag: string; stock: number
  tipo?: string | null; created_at?: string | null
  producto_imagenes: { url: string; url_miniatura?: string | null; posicion: number }[]
  producto_variantes?: VarianteCompra[] | null
}

interface Props {
  productosIniciales: Producto[]
  // Categoría de la dirección con la que se abrió la página ('Todas' en /cosmeticos)
  categoriaInicial: string
  // /cosmeticos?marca=anua (menú "Marcas" del encabezado): deja esa marca marcada en el filtro
  marcaURL: string | null
  // H1 y texto de Admin → Productos → Categorías de la categoría inicial, armados en el servidor
  textoAbajo: React.ReactNode
}

interface TextosCategoria { h1: string; contenido: string; title: string }

const sinSuscripcion = () => () => {}

export default function CosmeticosCliente({ productosIniciales, categoriaInicial, marcaURL, textoAbajo }: Props) {
  const [rutinaActiva, setRutinaActiva] = useState(categoriaInicial)
  // false en el HTML del servidor y al hidratar; true después (ver .pagina-listado en globals.css)
  const hidratado = useSyncExternalStore(sinSuscripcion, () => true, () => false)

  // Atrás / Adelante del navegador: la categoría sigue a la dirección
  const pathname = usePathname()
  const [rutaVista, setRutaVista] = useState(pathname)
  if (pathname !== rutaVista) {
    setRutaVista(pathname)
    const deRuta = categoriaDeRuta(pathname)
    if (deRuta && deRuta !== rutinaActiva) setRutinaActiva(deRuta)
  }

  // Tocar una categoría: filtra al instante, como siempre, y además cambia la dirección
  // (/cosmeticos/serum) sin recargar ni mover la página. Se conserva ?marca= si estaba.
  function elegirCategoria(nombre: string) {
    setRutinaActiva(nombre)
    const destino = rutaCategoriaCosmetico(nombre) + window.location.search
    if (destino !== window.location.pathname + window.location.search) {
      window.history.pushState(null, '', destino)
    }
  }

  // H1 y texto de abajo y título de la pestaña de la categoría elegida (la inicial ya viene del servidor)
  const [textos, setTextos] = useState<Record<string, TextosCategoria>>({})
  const tituloInicial = useRef<string | null>(null)
  useEffect(() => {
    if (tituloInicial.current === null) tituloInicial.current = document.title
    if (rutinaActiva === categoriaInicial) {
      document.title = tituloInicial.current
      return
    }
    const guardados = textos[rutinaActiva]
    if (guardados) {
      document.title = guardados.title
      return
    }
    let vigente = true
    fetch(`/api/tienda/categoria-texto?categoria=${encodeURIComponent(rutinaActiva)}`)
      .then(r => (r.ok ? r.json() : null))
      .then((t: TextosCategoria | null) => {
        if (!t || !vigente) return
        setTextos(prev => ({ ...prev, [rutinaActiva]: t }))
      })
      .catch(() => {})
    return () => { vigente = false }
  }, [rutinaActiva, categoriaInicial, textos])

  const textoActual = textos[rutinaActiva]
  const bloqueTexto = rutinaActiva === categoriaInicial
    ? textoAbajo
    : <TextoCategoria
        titulo={textoActual?.h1 ?? (rutinaActiva === TODAS ? DEFECTO_COSMETICOS.h1 : rutinaActiva)}
        contenido={textoActual?.contenido ?? ''}
      />

  return (
    <main className="pagina-listado" data-hidratado={hidratado ? '' : undefined}>
      <CosmeticosHeader />
      <CosmeticosBanner />
      <CosmeticosRutinas rutinaActiva={rutinaActiva} setRutinaActiva={elegirCategoria} />
      <CosmeticosProductos
        rutinaActiva={rutinaActiva}
        marcaURL={marcaURL}
        productosIniciales={productosIniciales}
      />
      {bloqueTexto}
      <Footer />
      <LoraChat />
    </main>
  )
}
