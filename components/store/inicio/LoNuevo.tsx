'use client'

// 01 Recién llegados: los productos más nuevos con existencias, con Agregar y Comprar siempre visibles.

import Link from 'next/link'
import { useIsMobile } from '@/hooks/useIsMobile'
import { miniatura } from '@/lib/imagenes'
import { BotonesTarjeta } from '@/components/store/producto/BotonesCompra'
import type { ProductoInicio } from '@/lib/inicio'

export default function LoNuevo({ productos }: { productos: ProductoInicio[] }) {
  const isMobile = useIsMobile()
  if (productos.length === 0) return null

  return (
    <section className="in-sec" aria-labelledby="in-nuevos">
      <div className="in-cabeza">
        <div>
          <div className="in-ojo" data-rv>01 / Recién llegados</div>
          <h2 id="in-nuevos" className="in-titulo" data-rv="titulo">Lo <span className="in-it">nuevo</span></h2>
        </div>
        <Link href="/cosmeticos" className="in-enlace" data-rv>Ver todos los cosméticos →</Link>
      </div>

      <div className="in-productos">
        {productos.map((p, i) => {
          const foto = miniatura([...(p.producto_imagenes || [])].sort((a, b) => a.posicion - b.posicion)[0])
          const rebaja = p.precio_original && p.precio_original > p.precio
            ? Math.round(((p.precio_original - p.precio) / p.precio_original) * 100) : 0
          return (
            <article key={p.id} className="in-tarjeta" data-rv style={{ '--rv-i': i } as React.CSSProperties}>
              <Link href={`/cosmeticos/producto/${p.slug}`} className="in-tarjeta-enlace">
                <div className="in-tarjeta-foto">
                  {rebaja > 0 && <div className="in-tarjeta-desc">-{rebaja}%<small>DESC</small></div>}
                  {foto
                    ? <img src={foto} alt={p.nombre} loading="lazy" decoding="async" />
                    : <span style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: 'var(--font-italiana), serif', fontSize: '32px', color: 'rgba(0,0,0,0.2)' }}>V</span>}
                </div>
                <div className="in-tarjeta-info">
                  <div className="in-tarjeta-marca">{p.marca}</div>
                  <h3 className="in-tarjeta-nombre">{p.nombre}</h3>
                  <div>
                    {rebaja > 0 && <span className="in-tarjeta-antes">${p.precio_original!.toLocaleString('es-MX')}</span>}
                    <span className="in-tarjeta-precio">${p.precio.toLocaleString('es-MX')} MXN</span>
                  </div>
                </div>
              </Link>
              <div className="in-tarjeta-botones">
                <BotonesTarjeta producto={p} compacto={isMobile} />
              </div>
            </article>
          )
        })}
      </div>

      <Link href="/cosmeticos" className="in-boton in-boton-linea in-ver-todos">Ver todos los cosméticos →</Link>
    </section>
  )
}
