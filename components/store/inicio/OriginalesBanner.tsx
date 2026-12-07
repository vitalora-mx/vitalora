'use client'

// Encima del banner "originales" del carrusel (slide-originales): un mensaje en 3 tiempos sobre la zona lisa
// de la imagen (izquierda en computadora, arriba en celular).
//   1. "Tus marcas coreanas favoritas, en un solo lugar" + marcas reales (las que más productos tienen, de la base) y al final "y muchas más…"
//   2. "¿Un precio demasiado bueno para ser verdad?" + la frase de las imitaciones
//   3. "En Vitalora, cada producto es original." + botón (se queda)
// Se monta solo mientras el banner está a la vista, así la secuencia empieza cada vez que aparece.
// Con "reducir movimiento" no hay animación: un solo cuadro quieto con las marcas, la frase final y el botón.
// Regla del usuario: no nombrar ni dar a entender plataformas, ni decir que todo lo de otros lados es falso.

import Link from 'next/link'

export default function OriginalesBanner({ marcas }: { marcas: string[] }) {
  return (
    <div className="or-texto">
      <div className="or-tiempo or-t1">
        <p className="or-titulo or-entra" style={{ animationDelay: '.2s' }}>
          Tus marcas coreanas favoritas, <em>en un solo lugar</em>
        </p>
        {marcas.length > 0 && (
          <ul className="or-marcas" aria-label="Algunas de nuestras marcas">
            {marcas.map((m, i) => (
              <li key={m} className="or-entra" style={{ animationDelay: `${1 + i * 0.2}s` }}>{m}</li>
            ))}
            <li className="or-entra" style={{ animationDelay: `${1 + marcas.length * 0.2}s` }}>y muchas más…</li>
          </ul>
        )}
      </div>

      <div className="or-tiempo or-t2">
        <p className="or-titulo or-entra" style={{ animationDelay: '5.4s' }}>
          ¿Un precio demasiado bueno <em>para ser verdad?</em>
        </p>
        <p className="or-sub or-entra" style={{ animationDelay: '6s' }}>
          En internet abundan las imitaciones que se ven idénticas al original.
        </p>
      </div>

      <div className="or-tiempo or-t3">
        <p className="or-titulo or-final or-entra" style={{ animationDelay: '10.1s' }}>
          En Vitalora, cada producto es <em>original.</em>
        </p>
        <span className="or-linea" aria-hidden="true" />
        <div className="or-entra" style={{ animationDelay: '10.7s' }}>
          <Link href="/cosmeticos" className="in-boton in-boton-oro or-boton">✦ Ver cosméticos</Link>
        </div>
      </div>
    </div>
  )
}
