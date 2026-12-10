'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import CamposGoogle from '@/components/admin/CamposGoogle'
import { DEFECTO_COSMETICOS, LIMITE_TITULO_PAGINA, LIMITE_TEXTO_CATEGORIA } from '@/lib/categoria-textos'

// Textos de las páginas de categoría de la tienda (tabla categoria_textos).
// Por ahora solo la página general de cosméticos (/cosmeticos, categoría 'Todas'):
// título principal (H1), texto debajo de los productos y título/descripción para Google.

interface Fila {
  titulo: string | null; contenido: string; seo_title: string | null; seo_description: string | null
  activo: boolean; updated_at: string | null; updated_by: string | null
}

const vacio = { titulo: '', contenido: '', seo_title: '', seo_description: '', activo: true }

export default function AdminCategoriasPage() {
  const [form, setForm] = useState(vacio)
  const [guardado, setGuardado] = useState(vacio)
  const [info, setInfo] = useState<{ updated_at: string | null; updated_by: string | null } | null>(null)
  const [loading, setLoading] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<{ texto: string; error: boolean } | null>(null)
  const [verPrevia, setVerPrevia] = useState(false)

  useEffect(() => {
    async function cargar() {
      try {
        const res = await fetch('/api/admin/categorias?tipo=cosmetico&categoria=Todas')
        const data = (await res.json().catch(() => null)) as (Fila & { error?: string }) | null
        if (!res.ok) throw new Error(data?.error || 'No se pudo cargar')
        if (data) {
          const f = {
            titulo: data.titulo || '', contenido: data.contenido || '',
            seo_title: data.seo_title || '', seo_description: data.seo_description || '', activo: data.activo,
          }
          setForm(f); setGuardado(f)
          setInfo({ updated_at: data.updated_at, updated_by: data.updated_by })
        }
      } catch (e) {
        setMensaje({ texto: 'Error: ' + (e instanceof Error ? e.message : 'no se pudo cargar'), error: true })
      }
      setLoading(false)
    }
    cargar()
  }, [])

  const cambios = JSON.stringify(form) !== JSON.stringify(guardado)

  // Avisa antes de salir con cambios sin guardar
  useEffect(() => {
    if (!cambios) return
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [cambios])

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  }

  async function guardar() {
    setGuardando(true); setMensaje(null)
    try {
      const res = await fetch('/api/admin/categorias', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: 'cosmetico', categoria: 'Todas', ...form }),
      })
      const data = (await res.json().catch(() => null)) as (Fila & { error?: string }) | null
      if (!res.ok || !data) throw new Error(data?.error || 'No se pudo guardar')
      const f = {
        titulo: data.titulo || '', contenido: data.contenido || '',
        seo_title: data.seo_title || '', seo_description: data.seo_description || '', activo: data.activo,
      }
      setForm(f); setGuardado(f)
      setInfo({ updated_at: data.updated_at, updated_by: data.updated_by })
      setMensaje({ texto: '✓ Guardado. La página de cosméticos ya muestra los cambios.', error: false })
    } catch (e) {
      setMensaje({ texto: 'Error: ' + (e instanceof Error ? e.message : 'no se pudo guardar'), error: true })
    }
    setGuardando(false)
  }

  const S: React.CSSProperties = { width: '100%', padding: '10px 14px', border: '1px solid #DDD', borderRadius: '6px', fontSize: '14px', fontFamily: 'inherit', outline: 'none', background: 'white', boxSizing: 'border-box' }
  const L: React.CSSProperties = { display: 'block', fontSize: '12px', fontWeight: 600, color: '#555', marginBottom: '6px', letterSpacing: '0.05em' }
  const nota: React.CSSProperties = { fontSize: '11px', color: '#888', margin: '4px 0 0', lineHeight: 1.5 }
  const contador = (n: number, max: number): React.CSSProperties => ({ fontSize: '11px', fontWeight: 600, color: n >= max ? '#B3261E' : n >= max * 0.9 ? '#B26A00' : '#888' })

  return (
    <main style={{ padding: '32px', maxWidth: '1000px', margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <Link href="/admin/productos" style={{ fontSize: '13px', color: '#888', textDecoration: 'none' }}>← Productos</Link>
      <div style={{ margin: '12px 0 24px' }}>
        <h1 style={{ fontSize: '28px', fontWeight: 700, color: '#111', margin: '0 0 6px' }}>Categorías</h1>
        <p style={{ fontSize: '14px', color: '#666', margin: 0, lineHeight: 1.5 }}>
          Título principal, texto debajo de los productos y textos para Google de las páginas de categoría.
          Por ahora solo la página general de cosméticos; las subcategorías (Sérum, Protector Solar…) llegarán con sus propias páginas.
        </p>
      </div>

      {loading ? (
        <p style={{ color: '#888' }}>Cargando...</p>
      ) : (
        <div style={{ background: 'white', border: '1px solid #E5E5E5', borderRadius: '12px', padding: '32px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap', marginBottom: '24px' }}>
            <div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#111' }}>Cosméticos — página general</div>
              <div style={{ fontSize: '13px', color: '#888', marginTop: '4px' }}>
                vitalora.com.mx/cosmeticos
                {info?.updated_at && <> · Última edición: {new Date(info.updated_at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}{info.updated_by ? ` por ${info.updated_by}` : ''}</>}
              </div>
            </div>
            <a href="/cosmeticos" target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px', color: '#111' }}>Ver página ↗</a>
          </div>

          {/* H1 */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
              <label htmlFor="titulo" style={{ ...L, marginBottom: 0 }}>Título de la página (H1)</label>
              <span style={contador(form.titulo.length, LIMITE_TITULO_PAGINA)}>{form.titulo.length} / {LIMITE_TITULO_PAGINA}</span>
            </div>
            <input id="titulo" name="titulo" value={form.titulo} onChange={handleChange} maxLength={LIMITE_TITULO_PAGINA} placeholder={DEFECTO_COSMETICOS.h1} style={S} />
            <p style={nota}>Va debajo de los productos, arriba del texto. Vacío = &quot;{DEFECTO_COSMETICOS.h1}&quot;. Siempre se muestra, aunque el texto esté apagado.</p>
          </div>

          {/* Texto */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '6px' }}>
              <label htmlFor="contenido" style={{ ...L, marginBottom: 0 }}>Texto debajo de los productos</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '13px', color: '#333', cursor: 'pointer' }}>
                  <input type="checkbox" checked={form.activo} onChange={e => setForm(f => ({ ...f, activo: e.target.checked }))} />
                  Mostrar texto
                </label>
                <button type="button" onClick={() => setVerPrevia(v => !v)} style={{ padding: '4px 12px', background: verPrevia ? '#111' : 'white', color: verPrevia ? 'white' : '#111', border: '1px solid #111', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit' }}>
                  {verPrevia ? 'Editar' : 'Vista previa'}
                </button>
              </div>
            </div>
            {verPrevia ? (
              <div style={{ border: '1px solid #DDD', borderRadius: '6px', overflow: 'hidden' }}>
                {/* Mismas clases que la tienda (globals.css): se ve como en /cosmeticos */}
                <section className="texto-categoria" style={{ padding: '0 24px 32px', opacity: form.activo ? 1 : 0.5 }}>
                  <div className="texto-categoria-caja" style={{ borderTop: 'none', paddingTop: '24px' }}>
                    <div className="texto-categoria-h1">{form.titulo.trim() || DEFECTO_COSMETICOS.h1}</div>
                    {form.contenido.trim() && form.activo && <div className="texto-categoria-cuerpo"><ReactMarkdown>{form.contenido}</ReactMarkdown></div>}
                    {!form.activo && <p style={{ fontSize: '13px', color: '#B26A00', margin: '8px 0 0' }}>Texto apagado: en la tienda solo se ve el título.</p>}
                    {form.activo && !form.contenido.trim() && <p style={{ fontSize: '13px', color: '#888', margin: '8px 0 0' }}>Sin texto: en la tienda solo se ve el título.</p>}
                  </div>
                </section>
              </div>
            ) : (
              <textarea id="contenido" name="contenido" value={form.contenido} onChange={handleChange} maxLength={LIMITE_TEXTO_CATEGORIA} rows={14}
                placeholder={'Escribe aquí el texto. Formato:\n\n## Subtítulo\n**negritas**, *cursivas*\n- lista\n[enlace](https://vitalora.com.mx/...)'}
                style={{ ...S, resize: 'vertical', lineHeight: 1.6, fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '13px' }} />
            )}
            <p style={nota}>
              Formato Markdown: <code>## Subtítulo</code>, <code>**negritas**</code>, <code>- lista</code>, <code>[texto](enlace)</code>. Deja una línea en blanco entre párrafos.
              {' '}{form.contenido.length.toLocaleString('es-MX')} / {LIMITE_TEXTO_CATEGORIA.toLocaleString('es-MX')} caracteres.
            </p>
          </div>

          <CamposGoogle
            titulo={form.seo_title}
            descripcion={form.seo_description}
            tituloAuto={DEFECTO_COSMETICOS.seoTitle}
            descripcionAuto={DEFECTO_COSMETICOS.seoDescription}
            notaTitulo="Vacío = el título de siempre. Se publica tal cual: si quieres la marca de la tienda al final, escríbela."
            notaDescripcion="Vacío = la descripción de siempre."
            ruta={DEFECTO_COSMETICOS.ruta}
            onChange={handleChange}
            estiloCampo={S}
            estiloEtiqueta={L}
          />

          {mensaje && (
            <div role={mensaje.error ? 'alert' : 'status'} style={{ padding: '12px 16px', background: mensaje.error ? '#FEE' : '#EFE', border: `1px solid ${mensaje.error ? '#E99' : '#ADA'}`, borderRadius: '6px', marginBottom: '16px', fontSize: '14px', color: mensaje.error ? '#A33' : '#2E7D32' }}>
              {mensaje.texto}
            </div>
          )}
          <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            <button onClick={guardar} disabled={guardando || !cambios} style={{ padding: '12px 28px', background: guardando || !cambios ? '#888' : '#111', color: 'white', border: 'none', borderRadius: '8px', fontSize: '14px', fontWeight: 600, cursor: guardando || !cambios ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>
              {guardando ? 'Guardando...' : 'Guardar'}
            </button>
            {cambios && !guardando && <span style={{ fontSize: '13px', color: '#B26A00' }}>Hay cambios sin guardar</span>}
          </div>
        </div>
      )}
    </main>
  )
}
