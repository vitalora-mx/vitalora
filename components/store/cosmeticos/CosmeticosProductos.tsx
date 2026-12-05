'use client'

import Link from 'next/link'
import { useState, useRef, useEffect } from 'react'
import { useRouter } from 'next/navigation'
import { useIsMobile } from '@/hooks/useIsMobile'
import { miniatura } from '@/lib/imagenes'
import Paginacion, { desplazarA } from '@/components/store/Paginacion'
import { SUPLEMENTOS_ACTIVO } from '@/lib/tienda'
import { soloMouse } from '@/lib/hover'
import { BotonesTarjeta, stockDe, type VarianteCompra } from '@/components/store/producto/BotonesCompra'
import { compararNombre, mismoNombre, ordenarProductos, OPCIONES_ORDEN, type OrdenProductos } from '@/lib/orden'

interface Producto {
  id: number; slug: string; marca: string; categoria: string; nombre: string
  precio: number; precio_original: number | null; tag: string; stock: number; created_at?: string | null
  producto_imagenes: { url: string; url_miniatura?: string | null; posicion: number }[]
  producto_variantes?: VarianteCompra[] | null
}

interface Props {
  rutinaActiva: string
  marcaURL?: string | null
  productosIniciales?: Producto[]
}

export default function CosmeticosProductos({ rutinaActiva, marcaURL, productosIniciales }: Props) {
  const router = useRouter()
  const [busqueda, setBusqueda] = useState('')
  const [paginaActual, setPaginaActual] = useState(1)
  const [productos, setProductos] = useState<Producto[]>(productosIniciales || [])
  const [marcas, setMarcas] = useState<string[]>(
    productosIniciales && productosIniciales.length > 0
      ? ([...new Set(productosIniciales.map(p => p.marca))].sort(compararNombre) as string[])
      : []
  )
  const [marcasSeleccionadas, setMarcasSeleccionadas] = useState<string[]>([])
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const [orden, setOrden] = useState<OrdenProductos>('nombre')
  const [loading, setLoading] = useState(!productosIniciales || productosIniciales.length === 0)
  const dropdownRef = useRef<HTMLDivElement>(null)
  const isMobile = useIsMobile()
  const barraRef = useRef<HTMLDivElement>(null)
  const listaRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    // Si ya llegaron productos desde el servidor, no hace falta pedir de nuevo
    if (productosIniciales && productosIniciales.length > 0) return
    async function cargar() {
      const res = await fetch('/api/tienda/productos?tipo=cosmetico')
      const data = await res.json()
      if (Array.isArray(data)) {
        setProductos(data)
        const marcasUnicas = [...new Set(data.map((p: Producto) => p.marca))].sort(compararNombre) as string[]
        setMarcas(marcasUnicas)
      }
      setLoading(false)
    }
    cargar()
  }, [productosIniciales])

  useEffect(() => {
    function handleClickOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) setDropdownOpen(false)
    }
    document.addEventListener('mousedown', handleClickOutside)
    return () => document.removeEventListener('mousedown', handleClickOutside)
  }, [])

  function toggleMarca(marca: string) {
    setMarcaSinProductos(false)
    setMarcasSeleccionadas(prev => prev.includes(marca) ? prev.filter(m => m !== marca) : [...prev, marca])
  }

  function limpiarMarcas() { setMarcaSinProductos(false); setMarcasSeleccionadas([]) }

  // Marca de la URL (?marca=anua): se compara sin mayúsculas, acentos, espacios ni signos.
  // Si cambia la URL (otro clic en el menú "Marcas"), reemplaza la selección; se aplica en cuanto hay lista de marcas.
  const marcaObjetivo = marcaURL || ''
  // Si la marca de la URL no tiene productos activos se muestra un aviso en lugar del catálogo completo,
  // hasta que la persona cambie el filtro de marcas.
  const [marcaAplicada, setMarcaAplicada] = useState('')
  const [marcaSinProductos, setMarcaSinProductos] = useState(false)
  if (marcaObjetivo !== marcaAplicada && (marcaObjetivo === '' || !loading)) {
    const coinciden = marcaObjetivo ? marcas.filter(m => mismoNombre(m, marcaObjetivo)) : []
    setMarcaAplicada(marcaObjetivo)
    setMarcasSeleccionadas(coinciden)
    setMarcaSinProductos(marcaObjetivo !== '' && coinciden.length === 0)
  }

  useEffect(() => { setPaginaActual(1) }, [rutinaActiva, marcasSeleccionadas, orden])

  const productosFiltrados = marcaSinProductos ? [] : ordenarProductos(productos.filter(p => {
    const porRutina = rutinaActiva === 'Todas' || p.categoria === rutinaActiva
    const porMarca = marcasSeleccionadas.length === 0 || marcasSeleccionadas.includes(p.marca)
    return porRutina && porMarca
  }), orden, p => stockDe(p) <= 0)

  const PRODUCTOS_POR_PAGINA = 20
  const totalPaginas = Math.max(1, Math.ceil(productosFiltrados.length / PRODUCTOS_POR_PAGINA))
  const paginaSegura = Math.min(paginaActual, totalPaginas)
  const productosPagina = productosFiltrados.slice((paginaSegura - 1) * PRODUCTOS_POR_PAGINA, paginaSegura * PRODUCTOS_POR_PAGINA)

  // Al cambiar de página, ir al inicio de la lista ("N productos encontrados"),
  // dejando libres el encabezado fijo y la barra de filtros
  function cambiarPagina(n: number) {
    setPaginaActual(n)
    desplazarA(listaRef.current, barraRef.current)
  }

  function getImagen(p: Producto) {
    const imgs = p.producto_imagenes?.sort((a, b) => a.posicion - b.posicion)
    return imgs?.[0] ? miniatura(imgs[0]) : null
  }

  function getSegundaImagen(p: Producto) {
    const imgs = p.producto_imagenes?.sort((a, b) => a.posicion - b.posicion)
    return imgs?.[1] ? miniatura(imgs[1]) : null
  }

  return (
    <div style={{ background: '#F9F5F0', minHeight: '600px' }}>
      {/* Barra de filtros */}
      <div ref={barraRef} style={{ background: 'white', borderBottom: '1px solid #E8E0D5', position: 'sticky', top: isMobile ? '61px' : '73px', zIndex: 90, padding: isMobile ? '12px 16px' : '14px 40px' }}>
        <div style={{ maxWidth: '1400px', margin: '0 auto', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: isMobile ? '10px' : '16px', flexWrap: isMobile ? 'wrap' : 'nowrap' }}>
          <div style={{ position: 'relative' }} ref={dropdownRef}>
            <button onClick={() => setDropdownOpen(!dropdownOpen)}
              style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: isMobile ? '8px 16px' : '10px 20px', border: '1px solid', borderColor: marcasSeleccionadas.length > 0 ? 'var(--gold)' : '#E8E0D5', borderRadius: '100px', background: marcasSeleccionadas.length > 0 ? 'var(--gold)' : 'white', color: marcasSeleccionadas.length > 0 ? 'white' : '#2C2C2C', fontSize: isMobile ? '11px' : '12px', letterSpacing: '0.1em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: 'inherit', fontWeight: 500 }}>
              Marcas {marcasSeleccionadas.length > 0 ? `(${marcasSeleccionadas.length})` : ''} <span style={{ fontSize: '10px' }}>{dropdownOpen ? '▲' : '▼'}</span>
            </button>
            {dropdownOpen && (
              <div style={{ position: 'absolute', top: 'calc(100% + 8px)', left: 0, background: 'white', border: '1px solid #E8E0D5', borderRadius: '8px', boxShadow: '0 20px 60px rgba(0,0,0,0.12)', padding: '16px', minWidth: isMobile ? '240px' : '280px', maxWidth: isMobile ? '85vw' : 'none', zIndex: 200 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', paddingBottom: '12px', borderBottom: '1px solid #E8E0D5' }}>
                  <span style={{ fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase', color: '#6B6B6B' }}>Selecciona marcas</span>
                  {marcasSeleccionadas.length > 0 && <button onClick={limpiarMarcas} style={{ background: 'none', border: 'none', fontSize: '11px', color: 'var(--gold)', cursor: 'pointer', fontFamily: 'inherit' }}>Limpiar</button>}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '4px', maxHeight: '320px', overflowY: 'auto' }}>
                  {marcas.map(marca => {
                    const sel = marcasSeleccionadas.includes(marca)
                    return (
                      <button key={marca} onClick={() => toggleMarca(marca)} style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '10px 12px', border: 'none', background: sel ? 'rgba(201,169,97,0.08)' : 'none', borderRadius: '4px', cursor: 'pointer', fontFamily: 'inherit', fontSize: '13px', color: '#2C2C2C', textAlign: 'left' }}>
                        <div style={{ width: '18px', height: '18px', border: '1.5px solid', borderColor: sel ? 'var(--gold)' : '#D9D2C4', borderRadius: '3px', background: sel ? 'var(--gold)' : 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          {sel && <span style={{ color: 'white', fontSize: '11px', fontWeight: 700 }}>✓</span>}
                        </div>
                        {marca}
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
          {/* buscadorGlobal */}
          <form onSubmit={(e) => { e.preventDefault(); if (busqueda.trim()) router.push(`/buscar?q=${encodeURIComponent(busqueda.trim())}`) }} style={{ flex: 1, maxWidth: isMobile ? '100%' : '420px', order: isMobile ? 3 : 0, width: isMobile ? '100%' : 'auto' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', border: '1px solid #E8E0D5', borderRadius: '100px', padding: isMobile ? '8px 16px' : '9px 18px', background: '#FAFAF7' }}>
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#A8A8A8" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
              <input type="text" value={busqueda} onChange={(e) => setBusqueda(e.target.value)} placeholder="Buscar productos..." style={{ flex: 1, border: 'none', background: 'transparent', outline: 'none', fontSize: '13px', fontFamily: 'inherit', color: '#2C2C2C' }} />
            </div>
          </form>
          <div style={{ display: 'flex', alignItems: 'center', gap: isMobile ? '10px' : '16px' }}>
            {SUPLEMENTOS_ACTIVO && !isMobile && <Link href="/suplementos" style={{ padding: '8px 20px', border: '1px solid var(--gold)', borderRadius: '100px', color: 'var(--gold)', textDecoration: 'none', fontSize: '11px', letterSpacing: '0.15em', textTransform: 'uppercase', fontWeight: 500 }}>Suplementos →</Link>}
            {!isMobile && <span style={{ fontSize: '12px', letterSpacing: '0.1em', textTransform: 'uppercase', color: '#6B6B6B' }}>Ordenar:</span>}
            <select value={orden} onChange={e => setOrden(e.target.value as OrdenProductos)} aria-label="Ordenar productos" style={{ padding: isMobile ? '8px 12px' : '8px 16px', border: '1px solid #E8E0D5', borderRadius: '100px', background: 'white', fontSize: isMobile ? '11px' : '12px', color: '#2C2C2C', fontFamily: 'inherit', cursor: 'pointer', outline: 'none' }}>
              {OPCIONES_ORDEN.map(o => <option key={o.valor} value={o.valor}>{o.texto}</option>)}
            </select>
          </div>
        </div>
      </div>

      {/* Grid */}
      <div style={{ maxWidth: '1400px', margin: '0 auto', padding: isMobile ? '24px 16px' : '40px' }}>
        <div ref={listaRef} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: isMobile ? '20px' : '32px' }}>
          <p style={{ fontSize: '13px', color: '#6B6B6B', margin: 0, flex: '1 1 auto', minWidth: 0 }}>
          {productosFiltrados.length} productos encontrados
          {rutinaActiva !== 'Todas' && <span style={{ color: 'var(--gold)', marginLeft: '8px' }}>· {rutinaActiva}</span>}
          {marcasSeleccionadas.length > 0 && <span style={{ color: 'var(--gold)', marginLeft: '8px' }}>· {marcasSeleccionadas.join(', ')}</span>}
          </p>
          {!loading && totalPaginas > 1 && (
            <Paginacion compacta pagina={paginaSegura} totalPaginas={totalPaginas} onCambiar={cambiarPagina} isMobile={isMobile} colorActivo="var(--gold)" />
          )}
        </div>

        {loading ? (
          <p style={{ textAlign: 'center', color: '#6B6B6B', padding: '60px' }}>Cargando productos...</p>
        ) : productosFiltrados.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '80px', color: '#6B6B6B' }}>
            <div style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '32px', marginBottom: '16px', color: 'var(--gold)' }}>✦</div>
            <p>{marcaSinProductos ? 'No hay productos de esta marca por ahora.' : 'No hay productos en esta categoría todavía.'}</p>
          </div>
        ) : (
          <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'repeat(2, 1fr)' : 'repeat(4, 1fr)', gap: isMobile ? '12px' : '24px' }}>
            {productosPagina.map(producto => { const agotado = stockDe(producto) <= 0; return (
                <div key={producto.id} style={{ display: 'flex', flexDirection: 'column', background: 'white', borderRadius: '4px', overflow: 'hidden', border: '1px solid #E8E0D5', transition: 'transform 0.3s, box-shadow 0.3s' }}
                  onPointerEnter={soloMouse(e => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(0,0,0,0.1)'; const pri = e.currentTarget.querySelector('.prod-img-principal') as HTMLElement | null; const sec = e.currentTarget.querySelector('.prod-img-secundaria') as HTMLElement | null; if (sec) { if (pri) pri.style.opacity = '0'; sec.style.opacity = '1' } })}
                  onPointerLeave={soloMouse(e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none'; const pri = e.currentTarget.querySelector('.prod-img-principal') as HTMLElement | null; const sec = e.currentTarget.querySelector('.prod-img-secundaria') as HTMLElement | null; if (sec) { if (pri) pri.style.opacity = agotado ? '0.45' : '1'; sec.style.opacity = '0' } })}>
                  <Link href={`/cosmeticos/producto/${producto.slug}`} style={{ textDecoration: 'none', display: 'block', flex: 1 }}>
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
            ) })}
          </div>
        )}

        {/* paginacion-botones */}
        {!loading && productosFiltrados.length > 0 && totalPaginas > 1 && (
          <div style={{ marginTop: isMobile ? '32px' : '48px' }}>
            <Paginacion pagina={paginaSegura} totalPaginas={totalPaginas} onCambiar={cambiarPagina} isMobile={isMobile} colorActivo="var(--gold)" />
          </div>
        )}
      </div>
    </div>
  )
}