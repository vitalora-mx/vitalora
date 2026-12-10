'use client'
import { useRef } from 'react'
import Link from 'next/link'
import { useIsMobile } from '@/hooks/useIsMobile'
import { CATEGORIAS_COSMETICOS, TODAS, rutaCategoriaCosmetico } from '@/lib/categorias-cosmeticos'

// Lista, fotos y direcciones: lib/categorias-cosmeticos.ts
const CATEGORIAS = CATEGORIAS_COSMETICOS

interface Props {
  rutinaActiva: string
  setRutinaActiva: (r: string) => void
}

export default function CosmeticosRutinas({ rutinaActiva, setRutinaActiva }: Props) {
  const isMobile = useIsMobile()

  // Las tarjetas son enlaces (Google encuentra las subcategorías desde aquí), pero un clic normal
  // filtra al instante sin recargar, como antes. Ctrl/Cmd/Mayús o clic central: el navegador la abre aparte.
  function elegir(e: React.MouseEvent<HTMLAnchorElement>, nombre: string) {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
    e.preventDefault()
    setRutinaActiva(nombre)
  }
  const scrollRef = useRef<HTMLDivElement>(null)

  function scroll(dir: 'izq' | 'der') {
    if (!scrollRef.current) return
    const cantidad = isMobile ? 200 : 360
    scrollRef.current.scrollBy({ left: dir === 'izq' ? -cantidad : cantidad, behavior: 'smooth' })
  }

  const cardW = isMobile ? 140 : 200
  const cardH = isMobile ? 180 : 260

  return (
    <div style={{
      background: 'white',
      borderBottom: '1px solid #E8E0D5',
      padding: isMobile ? '24px 0' : '40px 0',
    }}>
      {/* Encabezado + boton Todas */}
      <div style={{ textAlign: 'center', marginBottom: isMobile ? '18px' : '24px', padding: '0 20px' }}>
        <div style={{
          fontSize: '10px',
          letterSpacing: '0.4em',
          textTransform: 'uppercase',
          color: 'var(--gold)',
          marginBottom: '14px',
        }}>
          Explora por categoría
        </div>
        <Link
          href={rutaCategoriaCosmetico(TODAS)}
          prefetch={false}
          onClick={e => elegir(e, TODAS)}
          aria-current={rutinaActiva === TODAS ? 'page' : undefined}
          className="rutina-enlace"
          style={{
            display: 'inline-block',
            textDecoration: 'none',
            padding: isMobile ? '8px 20px' : '10px 28px',
            border: '1px solid',
            borderColor: rutinaActiva === 'Todas' ? 'var(--gold)' : '#E8E0D5',
            borderRadius: '100px',
            background: rutinaActiva === 'Todas' ? 'var(--gold)' : 'white',
            color: rutinaActiva === 'Todas' ? 'white' : '#2C2C2C',
            fontSize: isMobile ? '12px' : '13px',
            letterSpacing: '0.08em',
            cursor: 'pointer',
            fontFamily: 'inherit',
            fontWeight: rutinaActiva === 'Todas' ? 500 : 400,
            transition: 'background-color 0.2s ease, border-color 0.2s ease, color 0.2s ease, scale 160ms var(--ease-out)',
          }}
        >
          ✦ Ver todas
        </Link>
      </div>

      {/* Carrusel de categorias con foto */}
      <div style={{ position: 'relative', maxWidth: '1400px', margin: '0 auto' }}>
        {!isMobile && (
          <button onClick={() => scroll('izq')} aria-label="Anterior" style={flechaStyle('izq')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--black)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M15 18l-6-6 6-6"/></svg>
          </button>
        )}

        <div
          ref={scrollRef}
          style={{
            display: 'flex',
            gap: isMobile ? '12px' : '18px',
            overflowX: 'auto',
            scrollbarWidth: 'none',
            msOverflowStyle: 'none',
            padding: isMobile ? '0 16px' : '0 50px',
            scrollSnapType: 'x mandatory',
          }}
          className="rutinas-scroll"
        >
          {CATEGORIAS.map((cat) => {
            const activa = rutinaActiva === cat.nombre
            const arriba = cat.etiquetaArriba === true
            return (
              <Link
                key={cat.nombre}
                href={rutaCategoriaCosmetico(cat.nombre)}
                prefetch={false}
                onClick={e => elegir(e, cat.nombre)}
                aria-current={activa ? 'page' : undefined}
                className="rutina-card rutina-enlace"
                style={{
                  display: 'inline-block',
                  textDecoration: 'none',
                  color: 'inherit',
                  textAlign: 'center',
                  flexShrink: 0,
                  width: cardW,
                  border: 'none',
                  background: 'none',
                  padding: 0,
                  cursor: 'pointer',
                  fontFamily: 'inherit',
                  scrollSnapAlign: 'start',
                }}
              >
                <div style={{
                  width: cardW,
                  height: cardH,
                  borderRadius: '14px',
                  overflow: 'hidden',
                  position: 'relative',
                  boxShadow: activa ? '0 0 0 3px var(--gold), 0 4px 20px rgba(0,0,0,0.1)' : '0 4px 20px rgba(0,0,0,0.06)',
                  transition: 'box-shadow 0.2s',
                }}>
                  <img
                    src={cat.img}
                    alt={cat.nombre}
                    className="rutina-img"
                    style={{
                      width: '100%',
                      height: '100%',
                      objectFit: 'cover',
                      display: 'block',
                      transition: 'transform 0.6s ease',
                    }}
                  />
                  <div style={{
                    position: 'absolute',
                    inset: 0,
                    background: activa
                      ? `linear-gradient(to ${arriba ? 'bottom' : 'top'}, rgba(201,169,97,0.55) 0%, rgba(0,0,0,0) 55%)`
                      : `linear-gradient(to ${arriba ? 'bottom' : 'top'}, rgba(0,0,0,0.45) 0%, rgba(0,0,0,0) ${arriba ? 35 : 50}%)`,
                  }} />
                  <div style={{
                    position: 'absolute',
                    ...(arriba ? { top: '14px' } : { bottom: '14px' }),
                    left: '14px',
                    right: '14px',
                    color: '#fff',
                    fontFamily: 'var(--font-cormorant), serif',
                    fontSize: isMobile ? '15px' : '18px',
                    fontWeight: 600,
                    lineHeight: 1.2,
                    textShadow: '0 1px 4px rgba(0,0,0,0.4)',
                    textAlign: 'left',
                  }}>
                    {cat.nombre}
                  </div>
                </div>
              </Link>
            )
          })}
        </div>

        {!isMobile && (
          <button onClick={() => scroll('der')} aria-label="Siguiente" style={flechaStyle('der')}>
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="var(--black)" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"><path d="M9 18l6-6-6-6"/></svg>
          </button>
        )}
      </div>

      <style>{`
        .rutinas-scroll::-webkit-scrollbar { display: none; }
        .rutina-card:hover .rutina-img { transform: scale(1.08); }
        /* Enlaces que se comportan como los botones de antes (globals.css): sin seleccionar texto,
           sin la vista previa del enlace al mantener presionado en iPhone, sin arrastrar la foto,
           y se encogen un poco al presionar */
        .rutina-enlace {
          -webkit-touch-callout: none;
          -webkit-user-select: none;
          user-select: none;
          -webkit-user-drag: none;
        }
        .rutina-enlace img { -webkit-user-drag: none; }
        .rutina-card { transition: scale 160ms cubic-bezier(0.23, 1, 0.32, 1); }
        .rutina-enlace:active { scale: 0.97; }
      `}</style>
    </div>
  )
}

function flechaStyle(lado: 'izq' | 'der'): React.CSSProperties {
  return {
    position: 'absolute',
    top: '50%',
    transform: 'translateY(-50%)',
    [lado === 'izq' ? 'left' : 'right']: '8px',
    zIndex: 5,
    width: '40px',
    height: '40px',
    borderRadius: '50%',
    background: 'white',
    border: '1px solid #E8E0D5',
    boxShadow: '0 2px 10px rgba(0,0,0,0.1)',
    cursor: 'pointer',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
  }
}
