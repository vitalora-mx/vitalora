// Secciones de la página de inicio que no necesitan JavaScript (se generan en el servidor).
// Estilos y movimiento: ./inicio.css. Datos en vivo: lib/inicio.ts.

import Image from 'next/image'
import Link from 'next/link'
import BotonLora from './BotonLora'
import { PORCENTAJE_PRIMERA_COMPRA } from '@/lib/descuentos'
import type { CategoriaInicio } from '@/lib/inicio'

// ── Portada ─────────────────────────────────────────────────────────────────
export function Portada() {
  return (
    <section className="in-portada">
      <div className="in-portada-texto">
        <div className="in-ojo in-carga">K-Beauty original en México</div>
        <h1>
          <span className="in-carga in-d1">Belleza coreana,</span>
          <span className="in-carga in-d2 in-it">original,</span>
          <span className="in-carga in-d3">a tu puerta.</span>
        </h1>
        <p className="in-carga in-d3">
          Elegimos una a una las marcas de skincare coreano más reconocidas. Todo lo que encuentras aquí es 100% original e importado.
        </p>
        <div className="in-portada-botones in-carga in-d3">
          <Link href="/cosmeticos" className="in-boton in-boton-oro">Ver cosméticos</Link>
          <BotonLora className="in-boton in-boton-linea">✦ Arma tu rutina con Lora</BotonLora>
        </div>
      </div>
      <figure>
        <div className="in-portada-foto">
          <div className="in-portada-foto-mov">
            <Image
              src="/images/filosofia-poster.webp"
              alt="Productos de Skin1004, Celimax, Centellian24, Jumiso, Anua, Eqqual Berry y Nineless"
              fill priority sizes="(max-width: 768px) 100vw, 56vw"
            />
          </div>
        </div>
        <figcaption className="in-pie-foto"><span>Fig. 01 — Selección Vitalora</span><span>Skin1004 · Anua · Jumiso · Nineless</span></figcaption>
      </figure>
    </section>
  )
}

// ── Franja en movimiento ────────────────────────────────────────────────────
export function Franja({ marcas }: { marcas: number }) {
  const frases = ['K-Beauty original', 'Importado de Corea', 'Envío a todo México', ...(marcas > 0 ? [`${marcas} marcas coreanas`] : [])]
  const tira = (oculta: boolean) => (
    <span aria-hidden={oculta || undefined}>
      {frases.map(f => <span key={f}>{f}<i aria-hidden="true">✦</i></span>)}
    </span>
  )
  return (
    <div className="in-franja">
      <div className="in-franja-pista">{tira(false)}{tira(true)}</div>
    </div>
  )
}

// ── 02 Categorías ───────────────────────────────────────────────────────────
export function Categorias({ categorias }: { categorias: CategoriaInicio[] }) {
  if (categorias.length === 0) return null
  return (
    <section className="in-cats" aria-labelledby="in-categorias" style={{ '--in-n': categorias.length } as React.CSSProperties}>
      <div className="in-cats-fijo">
        <div className="in-cats-cabeza">
          <div>
            <div className="in-ojo">02 / Colecciones</div>
            <h2 id="in-categorias" className="in-titulo">Compra por <span className="in-it">categoría</span></h2>
          </div>
          <Link href="/cosmeticos" className="in-enlace">Ver todos los cosméticos →</Link>
        </div>
        <div className="in-carril">
          <div className="in-carril-pista">
            {categorias.map(c => (
              <Link key={c.nombre} href={`/cosmeticos?categoria=${encodeURIComponent(c.nombre)}`} className="in-cat">
                <div className="in-cat-foto">
                  <Image src={c.img} alt="" fill sizes="(max-width: 768px) 230px, 300px" />
                </div>
                <div className="in-cat-nombre">
                  <span>{c.nombre}</span>
                  <span>{c.productos} {c.productos === 1 ? 'producto' : 'productos'}</span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}

// ── 03 De Seúl a tu rutina ──────────────────────────────────────────────────
const PASOS = [
  { titulo: 'Elegimos las marcas', texto: 'Buscamos, comparamos y elegimos una a una las firmas coreanas que realmente funcionan.' },
  { titulo: 'Originales', texto: 'Productos originales, importados de Corea.' },
  { titulo: 'Te lo enviamos', texto: 'A todo México en 3 a 7 días hábiles; gratis desde $1,000 MXN.' },
  { titulo: 'Armas tu rutina', texto: 'Lora te ayuda a elegir y combinar tus productos.' },
]
// Fotos con productos de marcas que sí vende Vitalora o sin marca visible (cat-kits muestra MERIT: no usar)
const FOTOS_PASOS = ['cat-serum', 'cat-mascarillas', 'cat-mini-kits', 'cat-crema']

export function Origen() {
  return (
    <section className="in-origen" aria-labelledby="in-origen">
      <div className="in-gigante" aria-hidden="true"><div>De Seúl a tu rutina · De Seúl a tu rutina</div></div>
      <div className="in-origen-grid">
        <div className="in-origen-foto-caja">
          <div className="in-origen-foto">
            {FOTOS_PASOS.map((f, i) => (
              <Image key={f} src={`/images/categorias/${f}.webp`} alt="" fill sizes="(max-width: 768px) 100vw, 50vw"
                className={i === 0 ? undefined : `in-capa in-c${i + 1}`} />
            ))}
          </div>
          <div className="in-pie-foto"><span>03 / El origen</span><span>Fig. 03</span></div>
        </div>
        <div className="in-pasos">
          <h2 id="in-origen" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>De Seúl a tu rutina</h2>
          <div className="in-pasos-linea" aria-hidden="true"><div /></div>
          {PASOS.map((p, i) => (
            <div key={p.titulo} className={`in-paso${i > 0 ? ` in-s${i + 1}` : ''}`}>
              <div className="in-paso-num" data-rv>{String(i + 1).padStart(2, '0')}</div>
              <h3 data-rv>{p.titulo}</h3>
              <p data-rv>{p.texto}</p>
              {i === PASOS.length - 1 && <BotonLora className="in-boton in-boton-negro">✦ Habla con Lora</BotonLora>}
            </div>
          ))}
        </div>
      </div>
    </section>
  )
}

// ── 04 Cifras (en vivo) ─────────────────────────────────────────────────────
export function Cifras({ marcas, productos }: { marcas: number; productos: number }) {
  if (marcas === 0 || productos === 0) return null
  return (
    <section className="in-cifras in-oscuro" aria-label="Vitalora en cifras">
      <div className="in-gigante" aria-hidden="true"><div>Vitalora en cifras · Vitalora en cifras</div></div>
      <div className="in-cifras-interior">
        <div className="in-ojo" data-rv>04 / En cifras</div>
        <div className="in-cifras-grid">
          <div className="in-cifra" data-rv><div className="in-cifra-num" data-cifra={marcas}>{marcas}</div><div className="in-cifra-txt">marcas coreanas</div></div>
          <div className="in-cifra" data-rv style={{ '--rv-i': 1 } as React.CSSProperties}><div className="in-cifra-num" data-cifra={productos}>{productos}</div><div className="in-cifra-txt">productos en el catálogo</div></div>
          <div className="in-cifra" data-rv style={{ '--rv-i': 2 } as React.CSSProperties}><div className="in-cifra-num">3–7</div><div className="in-cifra-txt">días hábiles de entrega</div></div>
        </div>
      </div>
    </section>
  )
}

// ── 05 Promociones ──────────────────────────────────────────────────────────
export function Promociones() {
  return (
    <section className="in-sec" aria-labelledby="in-promos">
      <div className="in-cabeza" style={{ borderBottom: 'none', paddingBottom: 0 }}>
        <div>
          <div className="in-ojo" data-rv>05 / Promociones</div>
          <h2 id="in-promos" className="in-titulo" data-rv="titulo">Para <span className="in-it">ti</span></h2>
        </div>
      </div>
      <Link href="/cosmeticos" className="in-promo" data-rv="foto">
        <div className="in-promo-mov">
          <picture>
            <source media="(max-width: 768px)" srcSet="/images/hero/slide-5-mobile.webp" />
            <img src="/images/hero/slide-5-desktop.webp" alt="Clienta feliz con una bolsa de regalo" loading="lazy" decoding="async"
              style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }} />
          </picture>
        </div>
        <div className="in-promo-texto">
          <div className="in-ojo">Primera compra</div>
          <div className="in-promo-num">{PORCENTAJE_PRIMERA_COMPRA}%</div>
          <div className="in-promo-txt">de descuento en tu primera compra con tu cuenta Vitalora</div>
          <span className="in-boton in-boton-negro">Ver cosméticos</span>
        </div>
      </Link>
    </section>
  )
}
