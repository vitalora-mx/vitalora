'use client'

import { useEffect, useState } from 'react'

// Caja del checkout "Usar puntos de mi Monedero Rewards".
// Solo calcula en pantalla; el servidor vuelve a revisar saldo y tope al crear el pedido.
// maximo = min(saldo, total de productos después del descuento). El envío nunca se paga con puntos.
// reutilizables = puntos apartados en un pedido propio sin pagar (ya incluidos en maximo).
export default function CajaPuntos({ disponibles, reutilizables = 0, maximo, aplicados, onAplicar, aviso }: {
  disponibles: number
  reutilizables?: number
  maximo: number
  aplicados: number
  onAplicar: (puntos: number) => void
  aviso?: string
}) {
  const [texto, setTexto] = useState('')
  const [error, setError] = useState('')
  const [editando, setEditando] = useState(false)

  useEffect(() => { if (aplicados === 0) setEditando(false) }, [aplicados])

  function aplicar(valor: number) {
    if (!Number.isInteger(valor) || valor <= 0) { setError('Escribe cuántos puntos quieres usar.'); return }
    if (valor > maximo) { setError(`Puedes usar hasta ${maximo.toLocaleString('es-MX')} puntos en este pedido.`); return }
    setError(''); setTexto(''); setEditando(false)
    onAplicar(valor)
  }

  const fmt = (n: number) => n.toLocaleString('es-MX')
  const boton: React.CSSProperties = { padding: '10px 14px', border: 'none', borderRadius: '2px', fontSize: '12px', fontWeight: 600, cursor: 'pointer', fontFamily: 'inherit', whiteSpace: 'nowrap' }

  return (
    <div style={{ marginTop: '16px', background: 'white', padding: '20px', borderRadius: '4px', border: '1px solid #EAD9B0' }}>
      <div style={{ fontSize: '11px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#8A6D2B', marginBottom: '4px', fontWeight: 600 }}>✦ Usar puntos de mi Monedero Rewards</div>
      <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginBottom: '12px', lineHeight: 1.5 }}>
        Tienes <strong style={{ color: 'var(--black)' }}>{fmt(disponibles + reutilizables)} puntos</strong>
        {reutilizables > 0 && <> para usar ({fmt(disponibles)} disponibles + {fmt(reutilizables)} apartados en tu pedido pendiente)</>}
        {maximo < disponibles + reutilizables && <> · en este pedido puedes usar hasta {fmt(maximo)}</>}
      </div>

      {aplicados > 0 && !editando ? (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
          <span style={{ fontSize: '13px', color: '#8A6D2B', fontWeight: 600 }}>{fmt(aplicados)} puntos = −${fmt(aplicados)}</span>
          <span style={{ display: 'flex', gap: '12px' }}>
            <button onClick={() => { setTexto(String(aplicados)); setEditando(true) }} style={{ background: 'none', border: 'none', fontSize: '12px', color: 'var(--text-muted)', cursor: 'pointer', fontFamily: 'inherit', padding: 0 }}>Cambiar</button>
            <button onClick={() => onAplicar(0)} style={{ background: 'none', border: 'none', fontSize: '12px', color: '#A33', cursor: 'pointer', fontFamily: 'inherit', padding: 0 }}>Quitar</button>
          </span>
        </div>
      ) : maximo <= 0 ? (
        <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0 }}>Este pedido ya no tiene productos por pagar con puntos.</p>
      ) : (
        <>
          <div style={{ display: 'flex', gap: '8px' }}>
            <input
              type="number" inputMode="numeric" min={1} max={maximo} step={1}
              value={texto} onChange={e => { setTexto(e.target.value.replace(/[^0-9]/g, '')); setError('') }}
              onKeyDown={e => e.key === 'Enter' && aplicar(Number(texto))}
              placeholder="¿Cuántos?" aria-label="Puntos a usar"
              style={{ flex: 1, minWidth: 0, padding: '10px 12px', border: '1px solid var(--line)', borderRadius: '2px', fontSize: '13px', fontFamily: 'inherit', outline: 'none' }}
            />
            <button onClick={() => aplicar(Number(texto))} disabled={!texto} style={{ ...boton, background: texto ? 'var(--black)' : 'var(--line)', color: texto ? 'white' : 'var(--text-muted)', cursor: texto ? 'pointer' : 'not-allowed' }}>Aplicar</button>
          </div>
          <button onClick={() => aplicar(maximo)} style={{ ...boton, width: '100%', marginTop: '8px', background: '#F6EEDC', color: '#8A6D2B', border: '1px solid #EAD9B0' }}>
            Usar todos ({fmt(maximo)} puntos)
          </button>
        </>
      )}

      {(error || aviso) && <p style={{ fontSize: '11px', color: '#A33', marginTop: '8px', marginBottom: 0, lineHeight: 1.5 }}>{error || aviso}</p>}
      <p style={{ fontSize: '11px', color: '#999', marginTop: '10px', marginBottom: 0, lineHeight: 1.5 }}>1 punto = $1 de descuento en productos. El envío, cuando aplica, se paga aparte.</p>
    </div>
  )
}
