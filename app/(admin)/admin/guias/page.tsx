'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'

// Admin → Guías: lista de artículos de /guias (borradores y publicadas).

interface FilaGuia {
  id: number; slug: string; titulo: string; estado: 'borrador' | 'publicada'
  publicada_at: string | null; updated_at: string; updated_by: string | null
  portada_miniatura_url: string | null; portada_url: string | null
}

function fecha(iso: string | null) {
  return iso ? new Date(iso).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' }) : '—'
}

export default function AdminGuiasPage() {
  const [guias, setGuias] = useState<FilaGuia[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetch('/api/admin/guias')
      .then(async res => {
        const data = await res.json().catch(() => null)
        if (!res.ok) throw new Error(data?.error || 'No se pudieron cargar las guías')
        setGuias(data || [])
      })
      .catch(e => setError(e instanceof Error ? e.message : 'No se pudieron cargar las guías'))
      .finally(() => setLoading(false))
  }, [])

  const etiqueta = (publicada: boolean): React.CSSProperties => ({
    display: 'inline-block', padding: '3px 10px', borderRadius: '100px', fontSize: '11px', fontWeight: 600,
    background: publicada ? '#E8F5E9' : '#F3F3F3', color: publicada ? '#2E7D32' : '#666',
  })

  return (
    <main style={{ padding: '32px', maxWidth: '1100px', margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '16px', flexWrap: 'wrap', marginBottom: '24px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 700, color: '#111', margin: '0 0 6px' }}>Guías</h1>
          <p style={{ fontSize: '14px', color: '#666', margin: 0, lineHeight: 1.5 }}>
            Artículos de <a href="/guias" target="_blank" rel="noopener noreferrer" style={{ color: '#111' }}>vitalora.com.mx/guias ↗</a>.
            Los borradores no se ven en la tienda ni en Google.
          </p>
        </div>
        <Link href="/admin/guias/editar" style={{ padding: '12px 22px', background: '#111', color: 'white', borderRadius: '8px', textDecoration: 'none', fontSize: '14px', fontWeight: 600 }}>+ Nueva guía</Link>
      </div>

      {loading ? (
        <p style={{ color: '#888' }}>Cargando...</p>
      ) : error ? (
        <div role="alert" style={{ padding: '12px 16px', background: '#FEE', border: '1px solid #E99', borderRadius: '6px', color: '#A33', fontSize: '14px' }}>Error: {error}</div>
      ) : guias.length === 0 ? (
        <div style={{ background: 'white', border: '1px solid #E5E5E5', borderRadius: '12px', padding: '48px', textAlign: 'center', color: '#666' }}>
          Todavía no hay guías. <Link href="/admin/guias/editar" style={{ color: '#111' }}>Escribe la primera</Link>.
        </div>
      ) : (
        <div style={{ background: 'white', border: '1px solid #E5E5E5', borderRadius: '12px', overflow: 'hidden' }}>
          {guias.map((g, i) => {
            const img = g.portada_miniatura_url || g.portada_url
            const publicada = g.estado === 'publicada'
            return (
              <Link key={g.id} href={`/admin/guias/editar?id=${g.id}`}
                style={{ display: 'flex', alignItems: 'center', gap: '16px', padding: '16px 20px', borderTop: i === 0 ? 'none' : '1px solid #EEE', textDecoration: 'none', color: 'inherit' }}>
                <div style={{ width: '72px', height: '48px', borderRadius: '4px', background: '#F5F0E8', overflow: 'hidden', flexShrink: 0 }}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  {img && <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: '15px', fontWeight: 600, color: '#111', marginBottom: '4px' }}>{g.titulo}</div>
                  <div style={{ fontSize: '12px', color: '#888', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    /guias/{g.slug} · Editada {fecha(g.updated_at)}{g.updated_by ? ` por ${g.updated_by}` : ''}
                  </div>
                </div>
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <span style={etiqueta(publicada)}>{publicada ? 'Publicada' : 'Borrador'}</span>
                  {publicada && <div style={{ fontSize: '11px', color: '#888', marginTop: '6px' }}>desde {fecha(g.publicada_at)}</div>}
                </div>
              </Link>
            )
          })}
        </div>
      )}
    </main>
  )
}
