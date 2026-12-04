import CodigoDesdeEnlace from '@/components/store/CodigoDesdeEnlace'
import { AvisoCarrito } from '@/components/store/producto/BotonesCompra'

// ?codigo=XXXX en cualquier página de la tienda guarda el código para el checkout.
// AvisoCarrito: el aviso breve de los botones "Agregar" de las tarjetas (uno para toda la tienda).
export default function StoreLayout({ children }: { children: React.ReactNode }) {
  return <><CodigoDesdeEnlace />{children}<AvisoCarrito /></>;
}
