import { notFound } from 'next/navigation'
import { metadatosPagina } from '@/lib/compartir'
import { REWARDS_LANZADO } from '@/lib/rewards-config'

// Metadatos de /rewards (la página es componente de cliente; /rewards/terminos tiene los suyos).
// Solo lleva noindex sin lanzar (y entonces da 404). Con "visible" apagado /rewards
// también da 404 (proxy.ts), así que no hace falta otra condición.
export const metadata = metadatosPagina({
  titulo: 'Vitalora Rewards',
  ruta: '/rewards',
  descripcion: 'Vitalora Rewards: comparte tu código; quien compra obtiene 5% de descuento en productos y tú recibes 10% en puntos en tu Monedero Rewards.',
  indexar: REWARDS_LANZADO,
})

export default function Layout({ children }: { children: React.ReactNode }) {
  // Segunda capa (la primera es proxy.ts)
  if (!REWARDS_LANZADO) notFound()
  return children
}
