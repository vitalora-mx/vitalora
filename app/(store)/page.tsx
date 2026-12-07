import type { Metadata } from 'next'
import AnnouncementBar from '@/components/store/AnnouncementBar'
import Header from '@/components/store/Header'
import SuplementosCarrusel from '@/components/store/SuplementosCarrusel'
import Editorial from '@/components/store/Editorial'
import Trust from '@/components/store/Trust'
import Newsletter from '@/components/store/Newsletter'
import Footer from '@/components/store/Footer'
import LoraChat from '@/components/store/LoraChat'
import { Portada, Franja, Categorias, Origen, Cifras } from '@/components/store/inicio/Secciones'
import LoNuevo from '@/components/store/inicio/LoNuevo'
import Carrusel from '@/components/store/inicio/Carrusel'
import RitualInicio from '@/components/store/inicio/RitualInicio'
import Movimiento from '@/components/store/inicio/Movimiento'
import '@/components/store/inicio/inicio.css'
import { obtenerDatosInicio } from '@/lib/inicio'
import { SUPLEMENTOS_ACTIVO } from '@/lib/tienda'
import { OG_IMAGEN_DEFECTO } from '@/lib/compartir'

// Recién llegados y cifras se leen de la base; la página se regenera cada hora
export const revalidate = 3600

export const metadata: Metadata = {
  title: { absolute: 'Vitalora — K-Beauty & Bienestar Auténtico' },
  description:
    SUPLEMENTOS_ACTIVO
      ? 'Cosméticos coreanos auténticos y suplementos de alta pureza para México. Envío nacional, productos originales importados de Corea.'
      : 'Cosméticos coreanos auténticos para México. Envío nacional, productos originales importados de Corea.',
  alternates: { canonical: 'https://vitalora.com.mx' },
  openGraph: {
    type: 'website',
    locale: 'es_MX',
    siteName: 'Vitalora',
    url: 'https://vitalora.com.mx',
    title: 'Vitalora — K-Beauty & Bienestar Auténtico',
    description: SUPLEMENTOS_ACTIVO
      ? 'Cosméticos coreanos auténticos y suplementos de alta pureza para México.'
      : 'Cosméticos coreanos auténticos para México.',
    images: [OG_IMAGEN_DEFECTO],
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Vitalora — K-Beauty & Bienestar Auténtico',
    images: [OG_IMAGEN_DEFECTO],
  },
  robots: { index: true, follow: true },
}

export default async function HomePage() {
  const datos = await obtenerDatosInicio()
  // "03 / Ritual" solo aparece con 4 o más videos destacados; si no, las secciones de abajo suben un número
  const conRitual = datos.videosRitual.length > 0
  return (
    <main id="inicio" className="in">
      <AnnouncementBar />
      <Header />
      <Carrusel marcas={datos.marcasDestacadas}><Portada /></Carrusel>
      <Franja marcas={datos.marcas} />
      <LoNuevo productos={datos.nuevos} />
      <Categorias categorias={datos.categorias} />
      <RitualInicio videos={datos.videosRitual} />
      {SUPLEMENTOS_ACTIVO && <SuplementosCarrusel />}
      <Origen numero={conRitual ? 4 : 3} />
      <Cifras marcas={datos.marcas} productos={datos.productos} numero={conRitual ? 5 : 4} />
      <Editorial />
      <Trust />
      <Newsletter />
      <Footer />
      <LoraChat />
      <Movimiento />
    </main>
  )
}
