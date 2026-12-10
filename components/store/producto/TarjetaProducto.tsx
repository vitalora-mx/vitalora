'use client'

// Tarjeta de producto de las listas claras de la tienda (/cosmeticos y las guías).
// Sacada tal cual de CosmeticosProductos: foto (y segunda foto al pasar el mouse), etiqueta de
// descuento, "Agotado", marca, nombre, precio tachado y botones Agregar/Comprar.
import Link from 'next/link'
import { miniatura } from '@/lib/imagenes'
import { soloMouse } from '@/lib/hover'
import { BotonesTarjeta, stockDe, type VarianteCompra } from '@/components/store/producto/BotonesCompra'

export interface ProductoTarjeta {
  id: number; slug: string; marca: string; nombre: string
  precio: number; precio_original: number | null; tag: string | null; stock: number
  tipo?: string | null
  producto_imagenes: { url: string; url_miniatura?: string | null; posicion: number }[]
  producto_variantes?: VarianteCompra[] | null
}

function getImagen(p: ProductoTarjeta) {
  const imgs = p.producto_imagenes?.sort((a, b) => a.posicion - b.posicion)
  return imgs?.[0] ? miniatura(imgs[0]) : null
}

function getSegundaImagen(p: ProductoTarjeta) {
  const imgs = p.producto_imagenes?.sort((a, b) => a.posicion - b.posicion)
  return imgs?.[1] ? miniatura(imgs[1]) : null
}

export default function TarjetaProducto({ producto, isMobile }: { producto: ProductoTarjeta; isMobile: boolean }) {
  const agotado = stockDe(producto) <= 0
  return (
    <div style={{ display: 'flex', flexDirection: 'column', background: 'white', borderRadius: '4px', overflow: 'hidden', border: '1px solid #E8E0D5', transition: 'transform 0.3s, box-shadow 0.3s' }}
      onPointerEnter={soloMouse(e => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(0,0,0,0.1)'; const pri = e.currentTarget.querySelector('.prod-img-principal') as HTMLElement | null; const sec = e.currentTarget.querySelector('.prod-img-secundaria') as HTMLElement | null; if (sec) { if (pri) pri.style.opacity = '0'; sec.style.opacity = '1' } })}
      onPointerLeave={soloMouse(e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; const pri = e.currentTarget.querySelector('.prod-img-principal') as HTMLElement | null; const sec = e.currentTarget.querySelector('.prod-img-secundaria') as HTMLElement | null; if (sec) { if (pri) pri.style.opacity = agotado ? '0.45' : '1'; sec.style.opacity = '0' } })}>
      <Link href={`/${producto.tipo === 'suplemento' ? 'suplementos' : 'cosmeticos'}/producto/${producto.slug}`} style={{ textDecoration: 'none', display: 'block', flex: 1 }}>
      <div style={{ aspectRatio: '1', background: '#F5F0E8', display: 'flex', alignItems: 'center', justifyContent: 'center', position: 'relative', overflow: 'hidden' }}>
          {producto.precio_original && producto.precio_original > producto.precio && !agotado && (
            <div style={{ position: 'absolute', top: isMobile ? '10px' : '12px', right: isMobile ? '10px' : '12px', width: isMobile ? '46px' : '54px', height: isMobile ? '46px' : '54px', borderRadius: '50%', background: 'var(--gold)', color: 'white', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', lineHeight: 1, zIndex: 3, boxShadow: '0 2px 8px rgba(0,0,0,0.12)' }}>
              <div style={{ fontSize: isMobile ? '15px' : '17px', fontWeight: 600 }}>-{Math.round(((producto.precio_original - producto.precio) / producto.precio_original) * 100)}%</div>
              <div style={{ fontSize: '7px', letterSpacing: '0.14em', marginTop: '3px', fontWeight: 600 }}>DESC</div>
            </div>
          )}
        {agotado && <div style={{ position: 'absolute', top: '12px', left: '12px', padding: '5px 12px', background: '#C0392B', color: 'white', fontSize: '10px', letterSpacing: '0.1em', borderRadius: '2px', zIndex: 3, fontWeight: 700, textTransform: 'uppercase' }}>Agotado</div>}
        {getImagen(producto) ? (
          <>
            <img src={getImagen(producto)!} alt={producto.nombre} loading="lazy" decoding="async" className="prod-img-principal" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', opacity: agotado ? 0.45 : 1, filter: agotado ? 'grayscale(60%)' : 'none', transition: 'opacity 0.4s ease' }} />
            {getSegundaImagen(producto) && !agotado && (
              <img src={getSegundaImagen(producto)!} alt={producto.nombre} loading="lazy" decoding="async" className="prod-img-secundaria" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain', opacity: 0, transition: 'opacity 0.4s ease' }} />
            )}
          </>
        ) : (
          <div style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '32px', color: 'rgba(0,0,0,0.2)' }}>V</div>
        )}
      </div>
      <div style={{ padding: isMobile ? '12px' : '16px' }}>
        {producto.tag && !agotado && <div style={{ display: 'inline-block', marginBottom: '8px', padding: '4px 10px', background: 'var(--gold)', color: 'white', fontSize: '10px', letterSpacing: '0.1em', borderRadius: '2px' }}>{producto.tag}</div>}
        <div style={{ fontSize: '10px', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: '6px' }}>{producto.marca}</div>
        <h3 style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: isMobile ? '15px' : '16px', fontWeight: 500, color: '#0E0E0E', marginBottom: '8px', lineHeight: 1.4 }}>{producto.nombre}</h3>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
          <div>
            {producto.precio_original && producto.precio_original > producto.precio && (
              <span style={{ fontSize: '12px', color: '#999', textDecoration: 'line-through', marginRight: '6px' }}>${producto.precio_original.toLocaleString()}</span>
            )}
            <span style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: isMobile ? '16px' : '18px', fontWeight: 600, color: '#0E0E0E' }}>${producto.precio.toLocaleString()} MXN</span>
              {producto.precio_original && producto.precio_original > producto.precio && (
                <span style={{ marginLeft: '8px', padding: '3px 8px', background: 'rgba(201,169,97,0.15)', color: 'var(--gold)', fontSize: '11px', fontWeight: 700, letterSpacing: '0.04em', borderRadius: '2px', whiteSpace: 'nowrap' }}>
                  -{Math.round(((producto.precio_original - producto.precio) / producto.precio_original) * 100)}%
                </span>
              )}
          </div>
        </div>
      </div>
      </Link>
      <div style={{ padding: isMobile ? '0 12px 12px' : '0 16px 16px', marginTop: 'auto' }}>
        <BotonesTarjeta producto={producto} compacto={isMobile} />
      </div>
    </div>
  )
}
