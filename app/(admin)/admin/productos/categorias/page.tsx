'use client'

import { useState, useEffect } from 'react'
import Link from 'next/link'
import ReactMarkdown from 'react-markdown'
import CamposGoogle from '@/components/admin/CamposGoogle'
import { LIMITE_TITULO_PAGINA, LIMITE_TEXTO_CATEGORIA, textosPaginaCategoria } from '@/lib/categoria-textos'
import { TODAS } from '@/lib/categorias-cosmeticos'

// Textos de las páginas de categoría de la tienda (tabla categoria_textos): la página general de
// cosméticos (/cosmeticos, 'Todas') y cada subcategoría (/cosmeticos/serum…): título principal (H1),
// texto debajo de los productos y título/descripción para Google.

interface Fila {
  titulo: string | null; contenido: string; seo_title: string | null; seo_description: string | null
  activo: boolean; updated_at: string | null; updated_by: string | null
}
interface Resumen { categoria: string; ruta: string; productos: number; editada: string | null }

const vacio = { titulo: '', contenido: '', seo_title: '', seo_description: '', activo: true }

function aForm(d: Fila | null) {
  if (!d) return vacio
  return {
    titulo: d.titulo || '', contenido: d.contenido || '',
    seo_title: d.seo_title || '', seo_description: d.seo_description || '', activo: d.activo,
  }
}

export default function AdminCategoriasPage() {
  const [lista, setLista] = useState<Resumen[]>([])
  const [categoria, setCategoria] = useState(TODAS)
  const [form, setForm] = useState(vacio)
  const [guardado, setGuardado] = useState(vacio)
  const [info, setInfo] = useState<{ updated_at: string | null; updated_by: string | null } | null>(null)
  const [loading, setLoading] = useState(true)
  const [guardando, setGuardando] = useState(false)
  const [mensaje, setMensaje] = useState<{ texto: string; error: boolean } | null>(null)
  const [verPrevia, setVerPrevia] = useState(false)

  // Lista del selector (dirección, productos activos, si tiene textos propios); se vuelve a pedir al guardar
  const [versionLista, setVersionLista] = useState(0)
  useEffect(() => {
    let vigente = true
    fetch('/api/admin/categorias?resumen=1')
      .then(res => (res.ok ? res.json() : null))
      .then(data => { if (vigente && Array.isArray(data)) setLista(data) })
      .catch(() => {})
    return () => { vigente = false }
  }, [versionLista])

  useEffect(() => {
    let vigente = true
    async function cargar() {
      try {
        const res = await fetch(`/api/admin/categorias?tipo=cosmetico&categoria=${encodeURIComponent(categoria)}`)
        const data = (await res.json().catch(() => null)) as (Fila & { error?: string }) | null
        if (!res.ok) throw new Error(data?.error || 'No se pudo cargar')
        if (!vigente) return
        const f = aForm(data)
        setForm(f); setGuardado(f)
        setInfo(data ? { updated_at: data.updated_at, updated_by: data.updated_by } : null)
      } catch (e) {
        if (vigente) setMensaje({ texto: 'Error: ' + (e instanceof Error ? e.message : 'no se pudo cargar'), error: true })
      }
      if (vigente) setLoading(false)
    }
    cargar()
    return () => { vigente = false }
  }, [categoria])

  const cambios = JSON.stringify(form) !== JSON.stringify(guardado)

  // Avisa antes de salir con cambios sin guardar
  useEffect(() => {
    if (!cambios) return
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [cambios])

  function elegir(nueva: string) {
    if (nueva === categoria) return
    if (cambios && !confirm('Hay cambios sin guardar en esta categoría. ¿Cambiar de todos modos y perderlos?')) return
    setMensaje(null); setVerPrevia(false); setLoading(true)
    setCategoria(nueva)
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    setForm(f => ({ ...f, [e.target.name]: e.target.value }))
  }

  async function guardar() {
    setGuardando(true); setMensaje(null)
    try {
      const res = await fetch('/api/admin/categorias', {
        method: 'PUT', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ tipo: 'cosmetico', categoria, ...form }),
      })
      const data = (await res.json().catch(() => null)) as (Fila & { error?: string }) | null
      if (!res.ok || !data) throw new Error(data?.error || 'No se pudo guardar')
      const f = aForm(data)
      setForm(f); setGuardado(f)
      setInfo({ updated_at: data.updated_at, updated_by: data.updated_by })
      setMensaje({ texto: '✓ Guardado. La página ya muestra los cambios.', error: false })
      setVersionLista(v => v + 1)
    } catch (e) {
      setMensaje({ texto: 'Error: ' + (e instanceof Error ? e.message : 'no se pudo guardar'), error: true })
    }
    setGuardando(false)
  }

  const actual = lista.find(l => l.categoria === categoria)
  const ruta = actual?.ruta || '/cosmeticos'
  const esTodas = categoria === TODAS
  const defecto = textosPaginaCategoria(categoria, null)
  const vacia = !esTodas && actual && actual.productos === 0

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
          Título principal, texto debajo de los productos y textos para Google de la página general de cosméticos
          y de cada subcategoría. Los campos vacíos usan un texto automático.
        </p>
      </div>

      {/* Selector de página */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', marginBottom: '20px' }}>
        {(lista.length ? lista : [{ categoria: TODAS, ruta: '/cosmeticos', productos: 0, editada: null }]).map(l => {
          const activa = l.categoria === categoria
          return (
            <button key={l.categoria} type="button" onClick={() => elegir(l.categoria)}
              style={{ padding: '8px 14px', borderRadius: '100px', border: `1px solid ${activa ? '#111' : '#DDD'}`, background: activa ? '#111' : 'white', color: activa ? 'white' : l.productos === 0 && l.categoria !== TODAS ? '#999' : '#111', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' }}>
              {l.categoria === TODAS ? 'Todas (página general)' : l.categoria}
              <span style={{ marginLeft: '6px', fontSize: '11px', opacity: 0.7 }}>{l.productos}</span>
              {l.editada && <span title="Tiene textos propios" style={{ marginLeft: '4px' }}>✎</span>}
            </button>
          )
        })}
      </div>

      {loading ? (
        <p style={{ color: '#888' }}>Cargando...</p>
      ) : (
        <div style={{ background: 'white', border: '1px solid #E5E5E5', borderRadius: '12px', padding: '32px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap', marginBottom: '24px' }}>
            <div>
              <div style={{ fontSize: '18px', fontWeight: 700, color: '#111' }}>{esTodas ? 'Cosméticos — página general' : categoria}</div>
              <div style={{ fontSize: '13px', color: '#888', marginTop: '4px' }}>
                vitalora.com.mx{ruta}
                {actual && <> · {actual.productos} producto{actual.productos === 1 ? '' : 's'} activo{actual.productos === 1 ? '' : 's'}</>}
                {info?.updated_at && <> · Última edición: {new Date(info.updated_at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}{info.updated_by ? ` por ${info.updated_by}` : ''}</>}
              </div>
              {vacia && <div style={{ fontSize: '12px', color: '#B26A00', marginTop: '6px' }}>Sin productos activos: la página existe pero Google no la indexa ni está en el sitemap hasta que tenga al menos uno.</div>}
            </div>
            <a href={ruta} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px', color: '#111' }}>Ver página ↗</a>
          </div>

          {/* H1 */}
          <div style={{ marginBottom: '20px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
              <label htmlFor="titulo" style={{ ...L, marginBottom: 0 }}>Título de la página (H1)</label>
              <span style={contador(form.titulo.length, LIMITE_TITULO_PAGINA)}>{form.titulo.length} / {LIMITE_TITULO_PAGINA}</span>
            </div>
            <input id="titulo" name="titulo" value={form.titulo} onChange={handleChange} maxLength={LIMITE_TITULO_PAGINA} placeholder={defecto.h1} style={S} />
            <p style={nota}>Va debajo de los productos, arriba del texto. Vacío = &quot;{defecto.h1}&quot;. Siempre se muestra, aunque el texto esté apagado.</p>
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
                {/* Mismas clases que la tienda (globals.css): se ve como en la página */}
                <section className="texto-categoria" style={{ padding: '0 24px 32px', opacity: form.activo ? 1 : 0.5 }}>
                  <div className="texto-categoria-caja" style={{ borderTop: 'none', paddingTop: '24px' }}>
                    <div className="texto-categoria-h1">{form.titulo.trim() || defecto.h1}</div>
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
            tituloAuto={defecto.title}
            descripcionAuto={defecto.description}
            notaTitulo={esTodas ? 'Vacío = el título de siempre. Se publica tal cual: si quieres la marca de la tienda al final, escríbela.' : 'Vacío = el título automático de arriba. Se publica tal cual: si quieres la marca de la tienda al final, escríbela.'}
            notaDescripcion={esTodas ? 'Vacío = la descripción de siempre.' : 'Vacío = la descripción automática.'}
            ruta={ruta.replace(/^\//, '')}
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
