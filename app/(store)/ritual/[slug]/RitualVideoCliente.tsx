'use client'

import { useState } from 'react'
import { useIsMobile } from '@/hooks/useIsMobile'
import Link from 'next/link'
import RitualHeader from '@/components/store/ritual/RitualHeader'
import Footer from '@/components/store/Footer'
import LoraChat from '@/components/store/LoraChat'
import { miniatura } from '@/lib/imagenes'
import { soloMouse } from '@/lib/hover'
import { BotonesTarjeta, stockDe, type VarianteCompra } from '@/components/store/producto/BotonesCompra'
import { esTiktok, reproductorTiktok, PERMISOS_TIKTOK } from '@/lib/ritual-video'

const SAGE = '#A8B5A0'

interface ProductoImagen { url: string; url_miniatura?: string | null; posicion: number }
interface Producto {
  id: number; slug: string; nombre: string; marca: string; tipo: string
  precio: number; precio_original: number | null; stock: number
  producto_imagenes: ProductoImagen[]
  producto_variantes?: VarianteCompra[] | null
}
interface Video {
  id: number; slug: string; titulo: string; descripcion: string
  plataforma?: string | null; youtube_id: string | null
  tiktok_id?: string | null; miniatura_url?: string | null; credito?: string | null
  tipo: string
  ritual_temas: { nombre: string } | null
  productos: Producto[]
}

export default function RitualVideoCliente({ video }: { video: Video }) {
  const isMobile = useIsMobile()
  const [acordeonAbierto, setAcordeonAbierto] = useState(true)
  // TikTok: el reproductor se carga solo al tocar la miniatura (la página no descarga nada de TikTok antes)
  const [tiktokCargado, setTiktokCargado] = useState(false)
  const tiktok = esTiktok(video) && video.tiktok_id ? video.tiktok_id : null

  function getImagen(p: Producto): string {
    const imgs = p.producto_imagenes?.slice().sort((a, b) => a.posicion - b.posicion)
    return imgs?.[0] ? miniatura(imgs[0]) : ''  // miniatura: tarjeta y carrito la muestran chica
  }

  function urlProducto(p: Producto): string {
    return p.tipo === 'suplemento'
      ? `/suplementos/producto/${p.slug}`
      : `/cosmeticos/producto/${p.slug}`
  }

  return (
    <main>
      <RitualHeader />

      <div style={{ background: '#0E0E0E' }}>
        <div style={{ maxWidth: '900px', margin: '0 auto', padding: isMobile ? '28px 16px 48px' : '48px 40px 80px' }}>

          {/* Breadcrumb */}
          <Link href="/ritual" style={{ fontSize: '12px', letterSpacing: '0.1em', textTransform: 'uppercase', color: SAGE, textDecoration: 'none' }}>← Ritual</Link>

          {/* Tema */}
          {video.ritual_temas?.nombre && (
            <div style={{ fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase', color: SAGE, marginTop: '24px', marginBottom: '8px' }}>{video.ritual_temas.nombre}</div>
          )}

          {/* Titulo grande */}
          <h1 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '42px', lineHeight: 1.15, color: '#E8E4DA', margin: '0 0 20px' }}>{video.titulo}</h1>

          {/* Descripcion breve */}
          {video.descripcion && (
            <p style={{ fontSize: '16px', lineHeight: 1.7, color: '#B4B2A9', marginBottom: '32px' }}>{video.descripcion}</p>
          )}

          {/* Video embebido */}
          {tiktok ? (
            // TikTok (vertical): miniatura propia con play; al tocarla se carga el reproductor de TikTok
            <div style={{ position: 'relative', width: isMobile ? 'min(100%, calc(78svh * 9 / 16))' : 'min(100%, 380px)', margin: '0 auto 40px', aspectRatio: '9/16', borderRadius: '8px', overflow: 'hidden', background: '#000', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>
              {tiktokCargado ? (
                <iframe
                  src={reproductorTiktok(tiktok)}
                  title={video.titulo}
                  allow={PERMISOS_TIKTOK}
                  allowFullScreen
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none' }}
                />
              ) : (
                <button type="button" onClick={() => setTiktokCargado(true)} aria-label={`Reproducir el video: ${video.titulo}`}
                  style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', padding: 0, border: 'none', background: '#000', cursor: 'pointer' }}>
                  {video.miniatura_url && (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={video.miniatura_url} alt="" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                  )}
                  <span aria-hidden="true" style={{ position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(0,0,0,0.18)' }}>
                    <span style={{ width: '68px', height: '68px', borderRadius: '50%', background: 'rgba(232,228,218,0.92)', display: 'flex', alignItems: 'center', justifyContent: 'center', boxShadow: '0 8px 30px rgba(0,0,0,0.35)' }}>
                      <svg width="24" height="24" viewBox="0 0 24 24" fill="#0E0E0E"><path d="M8 5v14l11-7z" /></svg>
                    </span>
                  </span>
                  {video.credito && (
                    <span aria-hidden="true" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, padding: '28px 16px 14px', background: 'linear-gradient(transparent, rgba(0,0,0,0.65))', color: '#E8E4DA', fontSize: '13px', textAlign: 'left' }}>
                      Por <i>{video.credito}</i>
                    </span>
                  )}
                </button>
              )}
            </div>
          ) : (
            <div style={{ position: 'relative', width: '100%', aspectRatio: '16/9', borderRadius: '8px', overflow: 'hidden', background: '#000', marginBottom: '40px', boxShadow: '0 20px 60px rgba(0,0,0,0.5)' }}>
              <iframe
                src={`https://www.youtube.com/embed/${video.youtube_id}`}
                title={video.titulo}
                allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                allowFullScreen
                style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 'none' }}
              />
            </div>
          )}

          {/* Acordeon de productos relacionados */}
          {video.productos && video.productos.length > 0 && (
            <div style={{ background: '#161616', border: '1px solid rgba(168,181,160,0.15)', borderRadius: '8px', overflow: 'hidden', marginBottom: '56px' }}>
              <button onClick={() => setAcordeonAbierto(!acordeonAbierto)} style={{ width: '100%', display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '20px 24px', background: 'none', border: 'none', cursor: 'pointer', fontFamily: 'inherit' }}>
                <span style={{ fontSize: '13px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#E8E4DA', fontWeight: 600 }}>Productos en este video ({video.productos.length})</span>
                <span style={{ fontSize: '12px', color: SAGE }}>{acordeonAbierto ? '▲' : '▼'}</span>
              </button>
              {acordeonAbierto && (
                <div style={{ borderTop: '1px solid rgba(168,181,160,0.15)' }}>
                  {video.productos.map((p, i) => (
                    <div key={p.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '16px', padding: '16px 24px', borderTop: i === 0 ? 'none' : '1px solid rgba(168,181,160,0.1)', flexWrap: 'wrap' }}>
                      <div>
                        <div style={{ fontSize: '10px', letterSpacing: '0.2em', textTransform: 'uppercase', color: SAGE, marginBottom: '4px' }}>{p.marca}</div>
                        <div style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '17px', color: '#E8E4DA' }}>{p.nombre}</div>
                        <div style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '16px', fontWeight: 600, color: '#E8E4DA', marginTop: '2px' }}>${p.precio.toLocaleString()} MXN{stockDe(p) <= 0 && <span style={{ marginLeft: '10px', fontFamily: 'inherit', fontSize: '10px', letterSpacing: '0.12em', textTransform: 'uppercase', fontWeight: 700, color: '#E8A598' }}>Agotado</span>}</div>
                      </div>
                      <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flex: isMobile ? '1 1 100%' : '0 0 auto' }}>
                        <Link href={urlProducto(p)} style={{ minHeight: '44px', boxSizing: 'border-box', display: 'inline-flex', alignItems: 'center', padding: '10px 18px', border: '1px solid #E8E4DA', borderRadius: '100px', color: '#E8E4DA', textDecoration: 'none', fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', whiteSpace: 'nowrap' }}>Ver detalle</Link>
                        <div style={{ flex: isMobile ? 1 : undefined, width: isMobile ? undefined : '230px' }}>
                          <BotonesTarjeta producto={p} tema="oscuro" compacto={isMobile} apilado={false} />
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Grid de productos con imagenes */}
          {video.productos && video.productos.length > 0 && (
            <>
              <div style={{ fontSize: '11px', letterSpacing: '0.3em', textTransform: 'uppercase', color: SAGE, textAlign: 'center', marginBottom: '8px' }}>Mencionados en el video</div>
              <h2 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '28px', color: '#E8E4DA', textAlign: 'center', margin: '0 0 32px' }}>Productos</h2>
              <div style={{ display: 'grid', gridTemplateColumns: isMobile ? '1fr 1fr' : 'repeat(3, 1fr)', gap: isMobile ? '12px' : '24px' }}>
                {video.productos.map(p => (
                    <div key={p.id} style={{ display: 'flex', flexDirection: 'column', background: '#161616', borderRadius: '4px', overflow: 'hidden', border: '1px solid rgba(168,181,160,0.15)', transition: 'transform 0.3s, box-shadow 0.3s' }}
                      onPointerEnter={soloMouse(e => { e.currentTarget.style.transform = 'translateY(-4px)'; e.currentTarget.style.boxShadow = '0 12px 40px rgba(0,0,0,0.5)' })}
                      onPointerLeave={soloMouse(e => { e.currentTarget.style.transform = 'translateY(0)'; e.currentTarget.style.boxShadow = 'none' })}>
                      <Link href={urlProducto(p)} style={{ textDecoration: 'none', display: 'block', flex: 1 }}>
                      <div style={{ aspectRatio: '1', background: '#F5F0E8', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden', position: 'relative' }}>
                        {stockDe(p) <= 0 && <div style={{ position: 'absolute', top: '10px', left: '10px', padding: '4px 10px', background: '#C0392B', color: 'white', fontSize: '10px', letterSpacing: '0.1em', borderRadius: '2px', zIndex: 2, fontWeight: 700, textTransform: 'uppercase' }}>Agotado</div>}
                        {getImagen(p) ? (
                          <img src={getImagen(p)} alt={p.nombre} loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain', opacity: stockDe(p) <= 0 ? 0.45 : 1, filter: stockDe(p) <= 0 ? 'grayscale(60%)' : 'none' }} />
                        ) : (
                          <div style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '32px', color: 'rgba(0,0,0,0.2)' }}>V</div>
                        )}
                      </div>
                      <div style={{ padding: '16px' }}>
                        <div style={{ fontSize: '10px', letterSpacing: '0.2em', textTransform: 'uppercase', color: SAGE, marginBottom: '6px' }}>{p.marca}</div>
                        <h3 style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '16px', fontWeight: 500, color: '#E8E4DA', marginBottom: '8px', lineHeight: 1.4 }}>{p.nombre}</h3>
                        <span style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '18px', fontWeight: 600, color: '#E8E4DA' }}>${p.precio.toLocaleString()} MXN</span>
                      </div>
                      </Link>
                      <div style={{ padding: isMobile ? '0 12px 12px' : '0 16px 16px', marginTop: 'auto' }}>
                        <BotonesTarjeta producto={p} tema="oscuro" compacto={isMobile} />
                      </div>
                    </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      <Footer />
      <LoraChat />
    </main>
  )
}