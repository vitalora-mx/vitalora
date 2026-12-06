import { metadatosPagina } from '@/lib/compartir'
import { REWARDS_LANZADO } from '@/lib/rewards-config'

// Se indexa en cuanto Rewards está lanzado (sigue en línea aunque "visible" esté apagado).
export const metadata = metadatosPagina({
  titulo: 'Términos de Vitalora Rewards',
  ruta: '/rewards/terminos',
  descripcion: 'Términos y condiciones del programa Vitalora Rewards.',
  indexar: REWARDS_LANZADO,
})

export default function Layout({ children }: { children: React.ReactNode }) {
  return children
}
