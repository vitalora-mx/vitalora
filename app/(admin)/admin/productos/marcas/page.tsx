'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

// Alias de marcas para el buscador de la tienda.
// Un alias es otra forma en que la gente escribe una marca: con él, buscar "klairs"
// o "equal berry" encuentra DEAR KLAIRS o Eqqual Berry sin aviso de corrección.
// No hace falta agregar la marca junta o separada ("roundlab", "axis y"): eso ya se reconoce solo.

interface Marca { id: number; nombre: string; tipo: string }
interface Alias { id: number; marca_id: number; alias: string }

export default function AdminAliasMarcasPage() {
  const [marcas, setMarcas] = useState<Marca[]>([])
  const [alias, setAlias] = useState<Alias[]>([])
  const [loading, setLoading] = useState(true)
  const [nuevo, setNuevo] = useState<Record<number, string>>({})
  const [guardando, setGuardando] = useState<number | null>(null)
  const [mensaje, setMensaje] = useState('')
  const [filtro, setFiltro] = useState('')

  useEffect(() => { cargar() }, [])

  async function cargar() {
    setLoading(true)
    try {
      const res = await fetch('/api/admin/marcas/alias')
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || 'Error al cargar')
      setMarcas(data.marcas || [])
      setAlias(data.alias || [])
    } catch (e) {
      avisar('Error: ' + (e instanceof Error ? e.message : 'no se pudo cargar'))
    }
    setLoading(false)
  }

  function avisar(texto: string) {
    setMensaje(texto)
    setTimeout(() => setMensaje(''), 4000)
  }

  async function agregar(marcaId: number) {
    const texto = (nuevo[marcaId] || '').trim()
    if (texto.length < 2) { avisar('Error: el alias debe tener al menos 2 caracteres'); return }
    setGuardando(marcaId)
    const res = await fetch('/api/admin/marcas/alias', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ marca_id: marcaId, alias: texto }),
    })
    const data = await res.json().catch(() => ({}))
    setGuardando(null)
    if (!res.ok) { avisar('Error: ' + (data.error || 'no se pudo guardar')); return }
    setAlias(a => [...a, data].sort((x, y) => x.alias.localeCompare(y.alias)))
    setNuevo(n => ({ ...n, [marcaId]: '' }))
    avisar('Alias agregado')
  }

  async function quitar(a: Alias) {
    if (!confirm(`¿Quitar el alias "${a.alias}"?`)) return
    const res = await fetch(`/api/admin/marcas/alias?id=${a.id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) { avisar('Error: ' + (data.error || 'no se pudo quitar')); return }
    setAlias(lista => lista.filter(x => x.id !== a.id))
    avisar('Alias quitado')
  }

  const visibles = marcas.filter(m => {
    const f = filtro.trim().toLowerCase()
    if (!f) return true
    return m.nombre.toLowerCase().includes(f) || alias.some(a => a.marca_id === m.id && a.alias.includes(f))
  })

  return (
    <main style={{ padding: '32px', maxWidth: '900px', margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <Link href="/admin/productos" style={{ fontSize: '13px', color: '#888', textDecoration: 'none' }}>← Productos</Link>
      <div style={{ margin: '12px 0 24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 700, color: '#111', margin: '0 0 6px' }}>Alias de marcas</h1>
        <p style={{ fontSize: '14px', color: '#666', margin: 0, lineHeight: 1.5 }}>
          Otras formas en que los clientes escriben una marca en el buscador de la tienda (por ejemplo &quot;klairs&quot; para DEAR KLAIRS).
          No hace falta agregar la marca junta o separada (&quot;roundlab&quot;, &quot;axis y&quot;) ni errores de una o dos letras: eso ya lo reconoce el buscador.
        </p>
      </div>

      {mensaje && <div style={{ padding: '12px 16px', background: mensaje.startsWith('Error') ? '#FEE' : '#EFE', border: `1px solid ${mensaje.startsWith('Error') ? '#FAA' : '#ADA'}`, borderRadius: '6px', marginBottom: '20px', fontSize: '14px', color: mensaje.startsWith('Error') ? '#A33' : '#3A3' }}>{mensaje}</div>}

      <input value={filtro} onChange={e => setFiltro(e.target.value)} placeholder="Filtrar marcas..." style={{ width: '100%', padding: '10px 14px', border: '1px solid #DDD', borderRadius: '8px', fontSize: '14px', fontFamily: 'inherit', outline: 'none', marginBottom: '16px', boxSizing: 'border-box' }} />

      {loading ? (
        <p style={{ color: '#888' }}>Cargando...</p>
      ) : (
        <div style={{ background: 'white', border: '1px solid #E5E5E5', borderRadius: '12px', overflow: 'hidden' }}>
          {visibles.map((m, i) => {
            const suyos = alias.filter(a => a.marca_id === m.id)
            return (
              <div key={m.id} style={{ padding: '16px 20px', borderTop: i ? '1px solid #F0F0F0' : 'none', display: 'flex', gap: '16px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ flex: '0 0 180px', fontWeight: 600, fontSize: '14px', color: '#111' }}>{m.nombre}</div>
                <div style={{ flex: '1 1 200px', display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  {suyos.length === 0 && <span style={{ fontSize: '13px', color: '#BBB' }}>Sin alias</span>}
                  {suyos.map(a => (
                    <span key={a.id} style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 6px 4px 10px', background: '#F5F0E8', borderRadius: '100px', fontSize: '13px', color: '#333' }}>
                      {a.alias}
                      <button onClick={() => quitar(a)} aria-label={`Quitar ${a.alias}`} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#999', fontSize: '14px', padding: '0 4px', lineHeight: 1 }}>✕</button>
                    </span>
                  ))}
                </div>
                <form onSubmit={e => { e.preventDefault(); agregar(m.id) }} style={{ display: 'flex', gap: '6px' }}>
                  <input value={nuevo[m.id] || ''} onChange={e => setNuevo(n => ({ ...n, [m.id]: e.target.value }))} placeholder="Nuevo alias" maxLength={40} style={{ width: '140px', padding: '7px 10px', border: '1px solid #DDD', borderRadius: '6px', fontSize: '13px', fontFamily: 'inherit', outline: 'none' }} />
                  <button type="submit" disabled={guardando === m.id} style={{ padding: '7px 12px', background: '#111', color: 'white', border: 'none', borderRadius: '6px', fontSize: '13px', fontWeight: 600, cursor: 'pointer', opacity: guardando === m.id ? 0.5 : 1 }}>Agregar</button>
                </form>
              </div>
            )
          })}
          {visibles.length === 0 && <p style={{ padding: '20px', color: '#888', margin: 0 }}>No hay marcas que coincidan.</p>}
        </div>
      )}
    </main>
  )
}
