'use client'

// "Productos de esta guía": las mismas tarjetas de /cosmeticos (Agregar/Comprar, agotados, descuentos).
// Las columnas las pone el CSS (.guia-productos-grid), así el celular no ve un instante las de escritorio.
import { useIsMobile } from '@/hooks/useIsMobile'
import TarjetaProducto, { type ProductoTarjeta } from '@/components/store/producto/TarjetaProducto'

export default function ProductosGuia({ productos }: { productos: ProductoTarjeta[] }) {
  const isMobile = useIsMobile()
  if (productos.length === 0) return null
  return (
    <section className="guia-seccion" aria-labelledby="guia-productos">
      <div className="guia-seccion-etiqueta">Lo que usamos</div>
      <h2 id="guia-productos" className="guia-seccion-titulo">Productos de esta guía</h2>
      <div className="guia-productos-grid">
        {productos.map(p => <TarjetaProducto key={p.id} producto={p} isMobile={isMobile} />)}
      </div>
    </section>
  )
}
