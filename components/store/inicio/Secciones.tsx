// Secciones de la página de inicio que no necesitan JavaScript (se generan en el servidor).
// Estilos y movimiento: ./inicio.css. Datos en vivo: lib/inicio.ts.

import Image from 'next/image'
import Link from 'next/link'
import BotonLora from './BotonLora'
import CarrilCategorias from './CarrilCategorias'
import type { CategoriaInicio } from '@/lib/inicio'
import { rutaCategoriaCosmetico } from '@/lib/categorias-cosmeticos'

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
    <section className="in-cats" aria-labelledby="in-categorias">
      <CarrilCategorias
        cabeza={
          <div>
            <div className="in-ojo" data-rv>02 / Colecciones</div>
            <h2 id="in-categorias" className="in-titulo" data-rv="titulo">Compra por <span className="in-it">categoría</span></h2>
          </div>
        }
        enlace={<Link href="/cosmeticos" className="in-enlace">Ver todos los cosméticos →</Link>}
      >
        {categorias.map(c => (
          <Link key={c.nombre} href={rutaCategoriaCosmetico(c.nombre)} className="in-cat">
            <div className="in-cat-foto">
              <Image src={c.img} alt="" fill sizes="(max-width: 768px) 230px, 300px" style={c.encuadre ? { objectPosition: c.encuadre } : undefined} />
            </div>
            <div className="in-cat-nombre">
              <span>{c.nombre}</span>
              <span>{c.productos} {c.productos === 1 ? 'producto' : 'productos'}</span>
            </div>
          </Link>
        ))}
      </CarrilCategorias>
    </section>
  )
}

// ── 04 De Seúl a tu rutina (03 es Ritual: RitualInicio.tsx; sin Ritual, esta es la 03 y Cifras la 04) ──────────────────────────────────────────────────
const PASOS = [
  { titulo: 'Elegimos las marcas', texto: 'Buscamos, comparamos y elegimos una a una las firmas coreanas que realmente funcionan.' },
  { titulo: 'Originales', texto: 'Productos originales, importados de Corea.' },
  { titulo: 'Te lo enviamos', texto: 'A todo México en 3 a 7 días hábiles; gratis desde $1,000 MXN.' },
  { titulo: 'Armas tu rutina', texto: 'Lora te ayuda a elegir y combinar tus productos.' },
]
// Una foto por paso (public/images/inicio/paso-0N.webp, 1200×1500): 01 selección en escalones, 02 cerezo y cerámica,
// 03 caja con moño, 04 tocador con la rutina
const FOTOS_PASOS = [1, 2, 3, 4].map(n => `/images/inicio/paso-0${n}.webp`)

const num = (n: number) => String(n).padStart(2, '0')

export function Origen({ numero = 4 }: { numero?: number }) {
  return (
    <section className="in-origen" aria-labelledby="in-origen">
      <div className="in-origen-cabeza">
        <div className="in-ojo" data-rv>{num(numero)} / El origen</div>
        <h2 id="in-origen" className="in-titulo" data-rv="titulo">De Seúl a <span className="in-it">tu rutina</span></h2>
      </div>
      <div className="in-origen-grid">
        <div className="in-origen-foto-caja">
          <div className="in-origen-foto">
            {FOTOS_PASOS.map((f, i) => (
              <Image key={f} src={f} alt="" fill sizes="(max-width: 768px) 100vw, 50vw"
                className={i === 0 ? undefined : `in-capa in-c${i + 1}`} />
            ))}
          </div>
        </div>
        <div className="in-pasos">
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

// ── 05 Cifras (en vivo) ─────────────────────────────────────────────────────
export function Cifras({ marcas, productos, numero = 5 }: { marcas: number; productos: number; numero?: number }) {
  if (marcas === 0 || productos === 0) return null
  return (
    <section className="in-cifras in-oscuro" aria-label="Vitalora en cifras">
      <div className="in-cifras-interior">
        <div className="in-ojo" data-rv>{num(numero)} / En cifras</div>
        <div className="in-cifras-grid">
          <div className="in-cifra" data-rv><div className="in-cifra-num" data-cifra={marcas}>{marcas}</div><div className="in-cifra-txt">marcas coreanas</div></div>
          <div className="in-cifra" data-rv style={{ '--rv-i': 1 } as React.CSSProperties}><div className="in-cifra-num" data-cifra={productos}>{productos}</div><div className="in-cifra-txt">productos en el catálogo</div></div>
          <div className="in-cifra" data-rv style={{ '--rv-i': 2 } as React.CSSProperties}><div className="in-cifra-num">3–7</div><div className="in-cifra-txt">días hábiles de entrega</div></div>
        </div>
      </div>
    </section>
  )
}
