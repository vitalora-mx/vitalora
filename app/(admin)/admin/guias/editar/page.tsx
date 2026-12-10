'use client'

import { useState, useEffect, useRef, useMemo, Suspense } from 'react'
import Link from 'next/link'
import { useRouter, useSearchParams } from 'next/navigation'
import CamposGoogle from '@/components/admin/CamposGoogle'
import ContenidoGuia from '@/components/store/guias/ContenidoGuia'
import { prepararFoto, motivoDeFalla } from '@/lib/reducir-imagen-cliente'
import { miniatura } from '@/lib/imagenes'
import { miniaturaVideo } from '@/lib/ritual-video'
import { descripcionAutomatica, limpiarTexto } from '@/lib/seo-producto'
import {
  AUTOR_DEFECTO, LIMITES_GUIA, MAX_PRODUCTOS_GUIA, MAX_VIDEOS_GUIA, slugDeGuia, slugValido, minutosLectura,
} from '@/lib/guias-articulos-comun'

// Admin → Guías → editor (nueva guía sin ?id, o ?id=N).
// Guardar deja el estado como está; Publicar / Quitar de publicación lo cambian.

interface OpcionProducto {
  id: number; nombre: string; marca: string; tipo: string; activo: boolean; stock: number
  producto_imagenes: { url: string; url_miniatura?: string | null; posicion: number }[]
}
interface OpcionVideo {
  id: number; slug: string; titulo: string; activo: boolean; tipo: string | null
  plataforma: string | null; youtube_id: string | null; tiktok_id: string | null; miniatura_url: string | null
}

const vacio = {
  titulo: '', slug: '', resumen: '', autor: AUTOR_DEFECTO, contenido: '',
  portada_url: '', portada_miniatura_url: '', portada_alt: '',
  seo_title: '', seo_description: '',
  productos: [] as number[], videos: [] as number[],
}
type Form = typeof vacio

interface Info {
  estado: 'borrador' | 'publicada'; publicada_at: string | null; slugs_anteriores: string[]
  slug_publicado: string; updated_at: string | null; updated_by: string | null
}

function aForm(d: Record<string, unknown>): Form {
  const t = (k: string) => (typeof d[k] === 'string' ? d[k] as string : '')
  return {
    titulo: t('titulo'), slug: t('slug'), resumen: t('resumen'), autor: t('autor') || AUTOR_DEFECTO, contenido: t('contenido'),
    portada_url: t('portada_url'), portada_miniatura_url: t('portada_miniatura_url'), portada_alt: t('portada_alt'),
    seo_title: t('seo_title'), seo_description: t('seo_description'),
    productos: (d.productos as number[]) || [], videos: (d.videos as number[]) || [],
  }
}

function aInfo(d: Record<string, unknown>): Info {
  return {
    estado: d.estado === 'publicada' ? 'publicada' : 'borrador',
    publicada_at: (d.publicada_at as string) || null,
    slugs_anteriores: (d.slugs_anteriores as string[]) || [],
    slug_publicado: (d.slug as string) || '',
    updated_at: (d.updated_at as string) || null,
    updated_by: (d.updated_by as string) || null,
  }
}

function EditorGuia() {
  const router = useRouter()
  const params = useSearchParams()
  const id = Number(params.get('id')) || null

  const [form, setForm] = useState<Form>(vacio)
  const [guardado, setGuardado] = useState<Form>(vacio)
  const [info, setInfo] = useState<Info | null>(null)
  const [slugTocado, setSlugTocado] = useState(false)
  const [opProductos, setOpProductos] = useState<OpcionProducto[]>([])
  const [opVideos, setOpVideos] = useState<OpcionVideo[]>([])
  const [loading, setLoading] = useState(true)
  const [trabajando, setTrabajando] = useState<string | null>(null)
  const [subiendo, setSubiendo] = useState<'portada' | 'texto' | null>(null)
  const [mensaje, setMensaje] = useState<{ texto: string; error: boolean } | null>(null)
  const [verPrevia, setVerPrevia] = useState(false)
  const [buscaProducto, setBuscaProducto] = useState('')
  const [buscaVideo, setBuscaVideo] = useState('')
  const textoRef = useRef<HTMLTextAreaElement>(null)
  const inputPortada = useRef<HTMLInputElement>(null)
  const inputImagenTexto = useRef<HTMLInputElement>(null)

  useEffect(() => {
    async function cargar() {
      try {
        const [rOp, rG] = await Promise.all([
          fetch('/api/admin/guias?opciones=1'),
          id ? fetch(`/api/admin/guias?id=${id}`) : Promise.resolve(null),
        ])
        const op = await rOp.json().catch(() => null)
        if (!rOp.ok) throw new Error(op?.error || 'No se pudieron cargar los productos y videos')
        setOpProductos(op.productos || []); setOpVideos(op.videos || [])
        if (rG) {
          const g = await rG.json().catch(() => null)
          if (!rG.ok) throw new Error(g?.error || 'No se pudo cargar la guía')
          const f = aForm(g)
          setForm(f); setGuardado(f); setInfo(aInfo(g)); setSlugTocado(true)
        }
      } catch (e) {
        setMensaje({ texto: 'Error: ' + (e instanceof Error ? e.message : 'no se pudo cargar'), error: true })
      }
      setLoading(false)
    }
    cargar()
  }, [id])

  const cambios = JSON.stringify(form) !== JSON.stringify(guardado)
  const publicada = info?.estado === 'publicada'
  const yaSePublico = !!info?.publicada_at

  useEffect(() => {
    if (!cambios) return
    const aviso = (e: BeforeUnloadEvent) => { e.preventDefault() }
    window.addEventListener('beforeunload', aviso)
    return () => window.removeEventListener('beforeunload', aviso)
  }, [cambios])

  function cambiar<K extends keyof Form>(k: K, v: Form[K]) {
    setForm(f => {
      const n = { ...f, [k]: v }
      // La dirección sigue al título mientras no se escriba a mano ni se haya publicado
      if (k === 'titulo' && !slugTocado && !yaSePublico) n.slug = slugDeGuia(v as string)
      return n
    })
  }

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) {
    cambiar(e.target.name as keyof Form, e.target.value as never)
  }

  async function subirImagen(file: File): Promise<{ url: string; url_miniatura: string } | null> {
    const prep = await prepararFoto(file)
    if (!prep.ok) { setMensaje({ texto: prep.error, error: true }); return null }
    const fd = new FormData()
    fd.append('file', prep.file)
    const res = await fetch('/api/admin/guias/imagen', { method: 'POST', body: fd })
    if (!res.ok) { setMensaje({ texto: 'Error: ' + await motivoDeFalla(res), error: true }); return null }
    return res.json()
  }

  async function subirPortada(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setSubiendo('portada'); setMensaje(null)
    const r = await subirImagen(file)
    if (r) setForm(f => ({ ...f, portada_url: r.url, portada_miniatura_url: r.url_miniatura }))
    setSubiendo(null)
  }

  async function insertarImagen(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    const ta = textoRef.current
    const inicio = ta ? ta.selectionStart : form.contenido.length
    setSubiendo('texto'); setMensaje(null)
    const r = await subirImagen(file)
    if (r) {
      const alt = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').replace(/[[\]]/g, '').trim()
      const md = `\n\n![${alt}](${r.url})\n\n`
      setForm(f => ({ ...f, contenido: (f.contenido.slice(0, inicio) + md + f.contenido.slice(inicio)).replace(/^\n+/, '') }))
      setMensaje({ texto: 'Imagen insertada. Cambia el texto entre [corchetes] por una descripción de la imagen (ayuda a Google y a la accesibilidad).', error: false })
    }
    setSubiendo(null)
  }

  async function enviar(accion?: 'publicar' | 'despublicar') {
    if (accion === 'despublicar' && !confirm('¿Quitar la guía de la tienda? Su dirección dará "no encontrada" hasta que la vuelvas a publicar.')) return
    setTrabajando(accion || 'guardar'); setMensaje(null)
    try {
      const res = await fetch('/api/admin/guias', {
        method: id ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, id, accion }),
      })
      const data = await res.json().catch(() => null)
      if (!res.ok || !data) throw new Error(data?.error || 'No se pudo guardar')
      if (!id) {
        setGuardado(form)
        router.replace(`/admin/guias/editar?id=${data.id}`)
        setMensaje({ texto: '✓ Borrador creado. Cuando esté listo, publícalo.', error: false })
      } else {
        const f = aForm(data)
        setForm(f); setGuardado(f); setInfo(aInfo(data))
        setMensaje({
          texto: accion === 'publicar' ? '✓ Publicada. Ya se ve en vitalora.com.mx/guias.'
            : accion === 'despublicar' ? '✓ Quitada de la tienda. Quedó como borrador.'
            : data.estado === 'publicada' ? '✓ Guardado. La tienda ya muestra los cambios.' : '✓ Borrador guardado.',
          error: false,
        })
      }
    } catch (e) {
      setMensaje({ texto: 'Error: ' + (e instanceof Error ? e.message : 'no se pudo guardar'), error: true })
    }
    setTrabajando(null)
  }

  async function borrar() {
    if (!id || !confirm('¿Borrar este borrador? No se puede deshacer.')) return
    setTrabajando('borrar')
    const res = await fetch(`/api/admin/guias?id=${id}`, { method: 'DELETE' })
    const data = await res.json().catch(() => null)
    if (!res.ok) { setMensaje({ texto: 'Error: ' + (data?.error || 'no se pudo borrar'), error: true }); setTrabajando(null); return }
    setGuardado(form)
    router.push('/admin/guias')
  }

  function mover(lista: 'productos' | 'videos', i: number, d: -1 | 1) {
    setForm(f => {
      const arr = [...f[lista]]; const j = i + d
      if (j < 0 || j >= arr.length) return f
      ;[arr[i], arr[j]] = [arr[j], arr[i]]
      return { ...f, [lista]: arr }
    })
  }

  const productosPorId = useMemo(() => new Map(opProductos.map(p => [p.id, p])), [opProductos])
  const videosPorId = useMemo(() => new Map(opVideos.map(v => [v.id, v])), [opVideos])
  const normal = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '')
  const resultadosP = buscaProducto.trim().length < 2 ? [] : opProductos
    .filter(p => !form.productos.includes(p.id) && normal(`${p.marca} ${p.nombre}`).includes(normal(buscaProducto.trim())))
    .slice(0, 8)
  const resultadosV = buscaVideo.trim().length < 2 ? [] : opVideos
    .filter(v => !form.videos.includes(v.id) && normal(v.titulo).includes(normal(buscaVideo.trim())))
    .slice(0, 8)

  const S: React.CSSProperties = { width: '100%', padding: '10px 14px', border: '1px solid #DDD', borderRadius: '6px', fontSize: '14px', fontFamily: 'inherit', outline: 'none', background: 'white', boxSizing: 'border-box' }
  const L: React.CSSProperties = { display: 'block', fontSize: '12px', fontWeight: 600, color: '#555', marginBottom: '6px', letterSpacing: '0.05em' }
  const nota: React.CSSProperties = { fontSize: '11px', color: '#888', margin: '4px 0 0', lineHeight: 1.5 }
  const caja: React.CSSProperties = { background: 'white', border: '1px solid #E5E5E5', borderRadius: '12px', padding: '28px', boxShadow: '0 2px 12px rgba(0,0,0,0.06)', marginBottom: '20px' }
  const subtitulo: React.CSSProperties = { fontSize: '16px', fontWeight: 700, color: '#111', margin: '0 0 16px' }
  const botonChico: React.CSSProperties = { padding: '4px 10px', background: 'white', color: '#111', border: '1px solid #CCC', borderRadius: '6px', fontSize: '12px', cursor: 'pointer', fontFamily: 'inherit' }
  const contador = (n: number, max: number): React.CSSProperties => ({ fontSize: '11px', fontWeight: 600, color: n >= max ? '#B3261E' : n >= max * 0.9 ? '#B26A00' : '#888' })
  const boton = (oscuro: boolean, apagado: boolean): React.CSSProperties => ({
    padding: '12px 24px', background: apagado ? '#BBB' : oscuro ? '#111' : 'white', color: oscuro || apagado ? 'white' : '#111',
    border: oscuro || apagado ? 'none' : '1px solid #111', borderRadius: '8px', fontSize: '14px', fontWeight: 600,
    cursor: apagado ? 'not-allowed' : 'pointer', fontFamily: 'inherit',
  })

  function etiquetaCampo(htmlFor: string, texto: string, n?: number, max?: number) {
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }}>
        <label htmlFor={htmlFor} style={{ ...L, marginBottom: 0 }}>{texto}</label>
        {max !== undefined && <span style={contador(n || 0, max)}>{n} / {max}</span>}
      </div>
    )
  }

  if (loading) return <main style={{ padding: '60px', textAlign: 'center', color: '#888', fontFamily: 'system-ui, sans-serif' }}>Cargando...</main>

  const slugOk = slugValido(form.slug)
  const slugCambiado = yaSePublico && info && form.slug !== info.slug_publicado
  const ocupado = !!trabajando || !!subiendo
  const puedeGuardar = !ocupado && cambios && !!form.titulo.trim() && slugOk
  const puedePublicar = !ocupado && !!form.titulo.trim() && slugOk && !!form.contenido.trim()
  const descripcionAuto = limpiarTexto(form.resumen) || descripcionAutomatica(
    form.contenido.replace(/^\s*#.*$/gm, '').replace(/!\[[^\]]*\]\([^)]*\)/g, '').replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'),
    form.titulo || 'Título de la guía',
    { cierre: null, respaldo: `${form.titulo.replace(/\s+/g, ' ').trim() || 'Título de la guía'}. Guía de K-Beauty de Vitalora.` },
  )

  return (
    <main style={{ padding: '32px', maxWidth: '1000px', margin: '0 auto', fontFamily: 'system-ui, sans-serif' }}>
      <Link href="/admin/guias" style={{ fontSize: '13px', color: '#888', textDecoration: 'none' }}>← Guías</Link>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', flexWrap: 'wrap', margin: '12px 0 24px' }}>
        <div>
          <h1 style={{ fontSize: '28px', fontWeight: 700, color: '#111', margin: '0 0 6px' }}>{id ? 'Editar guía' : 'Nueva guía'}</h1>
          <div style={{ fontSize: '13px', color: '#888' }}>
            <span style={{ display: 'inline-block', padding: '2px 10px', borderRadius: '100px', fontSize: '11px', fontWeight: 600, marginRight: '8px', background: publicada ? '#E8F5E9' : '#F3F3F3', color: publicada ? '#2E7D32' : '#666' }}>{publicada ? 'Publicada' : 'Borrador'}</span>
            {info?.updated_at && <>Última edición: {new Date(info.updated_at).toLocaleString('es-MX', { dateStyle: 'medium', timeStyle: 'short' })}{info.updated_by ? ` por ${info.updated_by}` : ''}</>}
          </div>
        </div>
        {publicada && info && <a href={`/guias/${info.slug_publicado}`} target="_blank" rel="noopener noreferrer" style={{ fontSize: '13px', color: '#111' }}>Ver en la tienda ↗</a>}
      </div>

      {/* Datos principales */}
      <div style={caja}>
        <div style={{ marginBottom: '18px' }}>
          {etiquetaCampo('titulo', 'Título (H1)', form.titulo.length, LIMITES_GUIA.titulo)}
          <input id="titulo" name="titulo" value={form.titulo} onChange={handleChange} maxLength={LIMITES_GUIA.titulo} placeholder="Ej.: Rutina coreana de 5 pasos para piel grasa" style={S} />
        </div>

        <div style={{ marginBottom: '18px' }}>
          {etiquetaCampo('slug', 'Dirección (slug)', form.slug.length, LIMITES_GUIA.slug)}
          <div style={{ display: 'flex', alignItems: 'center', border: '1px solid #DDD', borderRadius: '6px', background: '#FAFAFA', overflow: 'hidden' }}>
            <span style={{ padding: '10px 0 10px 14px', fontSize: '14px', color: '#888', whiteSpace: 'nowrap' }}>vitalora.com.mx/guias/</span>
            <input id="slug" name="slug" value={form.slug} maxLength={LIMITES_GUIA.slug}
              onChange={e => { setSlugTocado(true); cambiar('slug', e.target.value.toLowerCase().replace(/\s+/g, '-')) }}
              onBlur={() => cambiar('slug', slugDeGuia(form.slug))}
              style={{ ...S, border: 'none', borderRadius: 0, paddingLeft: '2px' }} />
          </div>
          {!slugOk && form.slug && <p style={{ ...nota, color: '#B3261E' }}>Solo minúsculas, números y guiones (sin acentos ni espacios).</p>}
          {slugCambiado
            ? <p style={{ ...nota, color: '#B26A00' }}>La guía ya se publicó con /guias/{info!.slug_publicado}: al guardar, esa dirección redirigirá a la nueva (Google y los enlaces siguen funcionando).</p>
            : <p style={nota}>{yaSePublico ? 'Si la cambias, la dirección anterior redirigirá a la nueva.' : 'Se arma sola con el título; puedes cambiarla mientras sea borrador sin problema.'}</p>}
          {info && info.slugs_anteriores.length > 0 && <p style={nota}>Direcciones anteriores que redirigen aquí: {info.slugs_anteriores.map(s => `/guias/${s}`).join(', ')}</p>}
        </div>

        <div style={{ marginBottom: '18px' }}>
          {etiquetaCampo('resumen', 'Resumen', form.resumen.length, LIMITES_GUIA.resumen)}
          <textarea id="resumen" name="resumen" value={form.resumen} onChange={handleChange} maxLength={LIMITES_GUIA.resumen} rows={3} style={{ ...S, resize: 'vertical', lineHeight: 1.5 }}
            placeholder="Una o dos frases: qué va a aprender quien la lea." />
          <p style={nota}>Se ve debajo del título y en la tarjeta de /guias. Si no escribes descripción para Google, se usa esta.</p>
        </div>

        <div>
          {etiquetaCampo('autor', 'Autor', form.autor.length, LIMITES_GUIA.autor)}
          <input id="autor" name="autor" value={form.autor} onChange={handleChange} maxLength={LIMITES_GUIA.autor} style={S} />
          <p style={nota}>Vacío = &quot;{AUTOR_DEFECTO}&quot; (para Google cuenta como la tienda). Con un nombre propio, Google lo toma como persona.</p>
        </div>
      </div>

      {/* Portada */}
      <div style={caja}>
        <h2 style={subtitulo}>Portada</h2>
        <div style={{ display: 'flex', gap: '20px', alignItems: 'flex-start', flexWrap: 'wrap' }}>
          <div style={{ width: '240px', aspectRatio: '16 / 10', background: '#F5F0E8', borderRadius: '6px', overflow: 'hidden', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#AAA', fontSize: '12px' }}>
            {/* eslint-disable-next-line @next/next/no-img-element */}
            {form.portada_url ? <img src={form.portada_miniatura_url || form.portada_url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : 'Sin portada'}
          </div>
          <div style={{ flex: 1, minWidth: '240px' }}>
            <div style={{ display: 'flex', gap: '8px', marginBottom: '14px' }}>
              <button type="button" onClick={() => inputPortada.current?.click()} disabled={ocupado} style={botonChico}>{subiendo === 'portada' ? 'Subiendo...' : form.portada_url ? 'Cambiar portada' : 'Subir portada'}</button>
              {form.portada_url && <button type="button" onClick={() => setForm(f => ({ ...f, portada_url: '', portada_miniatura_url: '' }))} disabled={ocupado} style={{ ...botonChico, color: '#B3261E' }}>Quitar</button>}
              <input ref={inputPortada} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={subirPortada} hidden />
            </div>
            {etiquetaCampo('portada_alt', 'Descripción de la imagen (texto alternativo)', form.portada_alt.length, LIMITES_GUIA.portadaAlt)}
            <input id="portada_alt" name="portada_alt" value={form.portada_alt} onChange={handleChange} maxLength={LIMITES_GUIA.portadaAlt} placeholder="Ej.: Sérums coreanos sobre un lavabo de mármol" style={S} />
            <p style={nota}>Horizontal, idealmente 1600 × 1000 px. También es la imagen al compartir en redes y la que ve Google.</p>
          </div>
        </div>
      </div>

      {/* Texto */}
      <div style={caja}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '10px' }}>
          <h2 style={{ ...subtitulo, margin: 0 }}>Texto</h2>
          <div style={{ display: 'flex', gap: '8px' }}>
            {!verPrevia && <button type="button" onClick={() => inputImagenTexto.current?.click()} disabled={ocupado} style={botonChico}>{subiendo === 'texto' ? 'Subiendo...' : '🖼 Insertar imagen'}</button>}
            <input ref={inputImagenTexto} type="file" accept="image/jpeg,image/png,image/webp,image/avif" onChange={insertarImagen} hidden />
            <button type="button" onClick={() => setVerPrevia(v => !v)} style={{ ...botonChico, background: verPrevia ? '#111' : 'white', color: verPrevia ? 'white' : '#111', borderColor: '#111' }}>{verPrevia ? 'Editar' : 'Vista previa'}</button>
          </div>
        </div>
        {verPrevia ? (
          <div style={{ border: '1px solid #DDD', borderRadius: '6px', background: 'var(--bg-cream, #F9F5F0)', padding: '32px 24px', maxHeight: '70vh', overflowY: 'auto' }}>
            {/* Mismas clases que la tienda (globals.css) */}
            <div style={{ maxWidth: '680px', margin: '0 auto' }}>
              {form.contenido.trim() ? <ContenidoGuia markdown={form.contenido} /> : <p style={{ color: '#888' }}>Sin texto todavía.</p>}
            </div>
          </div>
        ) : (
          <textarea ref={textoRef} id="contenido" name="contenido" value={form.contenido} onChange={handleChange} maxLength={LIMITES_GUIA.contenido} rows={22}
            placeholder={'Escribe aquí la guía. Formato:\n\n## Subtítulo\nPárrafo con **negritas** y *cursivas*.\n\n- lista\n1. lista numerada\n\n> cita destacada\n\n[enlace](https://vitalora.com.mx/cosmeticos/producto/...)'}
            style={{ ...S, resize: 'vertical', lineHeight: 1.6, fontFamily: 'ui-monospace, Consolas, monospace', fontSize: '13px' }} />
        )}
        <p style={nota}>
          Markdown: <code>## Subtítulo</code>, <code>### Sub-subtítulo</code>, <code>**negritas**</code>, <code>- lista</code>, <code>&gt; cita</code>, <code>[texto](enlace)</code>. Línea en blanco entre párrafos.
          {' '}{form.contenido.length.toLocaleString('es-MX')} / {LIMITES_GUIA.contenido.toLocaleString('es-MX')} caracteres · ≈ {minutosLectura(form.contenido)} min de lectura.
        </p>
      </div>

      {/* Productos */}
      <div style={caja}>
        <h2 style={subtitulo}>Productos de esta guía <span style={{ fontWeight: 400, color: '#888', fontSize: '13px' }}>({form.productos.length} / {MAX_PRODUCTOS_GUIA})</span></h2>
        <p style={{ ...nota, margin: '-8px 0 14px' }}>Se muestran al final con las mismas tarjetas de la tienda (Agregar / Comprar). Los inactivos o archivados no se muestran.</p>
        {form.productos.map((pid, i) => {
          const p = productosPorId.get(pid)
          const img = p?.producto_imagenes?.slice().sort((a, b) => a.posicion - b.posicion)[0]
          return (
            <div key={pid} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '8px 0', borderTop: i === 0 ? 'none' : '1px solid #EEE' }}>
              <div style={{ width: '40px', height: '40px', background: '#F5F0E8', borderRadius: '4px', overflow: 'hidden', flexShrink: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {img && <img src={miniatura(img)} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />}
              </div>
              <div style={{ flex: 1, minWidth: 0, fontSize: '14px' }}>
                {p ? <><span style={{ color: '#888', fontSize: '12px' }}>{p.marca}</span> · {p.nombre}</> : <span style={{ color: '#B3261E' }}>Producto que ya no existe o está archivado</span>}
                {p && !p.activo && <span style={{ marginLeft: '8px', fontSize: '11px', color: '#B26A00' }}>(inactivo: no se muestra)</span>}
                {p && p.activo && p.stock <= 0 && <span style={{ marginLeft: '8px', fontSize: '11px', color: '#888' }}>(agotado)</span>}
              </div>
              <button type="button" onClick={() => mover('productos', i, -1)} disabled={i === 0} style={botonChico} aria-label="Subir">↑</button>
              <button type="button" onClick={() => mover('productos', i, 1)} disabled={i === form.productos.length - 1} style={botonChico} aria-label="Bajar">↓</button>
              <button type="button" onClick={() => setForm(f => ({ ...f, productos: f.productos.filter(x => x !== pid) }))} style={{ ...botonChico, color: '#B3261E' }}>Quitar</button>
            </div>
          )
        })}
        {form.productos.length < MAX_PRODUCTOS_GUIA && (
          <div style={{ marginTop: '12px', position: 'relative' }}>
            <input value={buscaProducto} onChange={e => setBuscaProducto(e.target.value)} placeholder="Buscar producto por nombre o marca para agregarlo…" style={S} aria-label="Buscar producto" />
            {resultadosP.length > 0 && (
              <div style={{ border: '1px solid #DDD', borderRadius: '6px', marginTop: '4px', background: 'white' }}>
                {resultadosP.map(p => (
                  <button key={p.id} type="button" onClick={() => { setForm(f => ({ ...f, productos: [...f.productos, p.id] })); setBuscaProducto('') }}
                    style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', borderTop: '1px solid #F0F0F0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '14px' }}>
                    <span style={{ color: '#888', fontSize: '12px' }}>{p.marca}</span> · {p.nombre}
                    {!p.activo && <span style={{ marginLeft: '8px', fontSize: '11px', color: '#B26A00' }}>(inactivo)</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Videos de Ritual */}
      <div style={caja}>
        <h2 style={subtitulo}>Videos de Ritual <span style={{ fontWeight: 400, color: '#888', fontSize: '13px' }}>({form.videos.length} / {MAX_VIDEOS_GUIA})</span></h2>
        <p style={{ ...nota, margin: '-8px 0 14px' }}>Tarjetas con la miniatura que llevan a la página del video en /ritual. Los inactivos no se muestran.</p>
        {form.videos.map((vid, i) => {
          const v = videosPorId.get(vid)
          const img = v ? miniaturaVideo(v) : undefined
          return (
            <div key={vid} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '8px 0', borderTop: i === 0 ? 'none' : '1px solid #EEE' }}>
              <div style={{ width: '64px', height: '36px', background: '#111', borderRadius: '4px', overflow: 'hidden', flexShrink: 0 }}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                {img && <img src={img} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}
              </div>
              <div style={{ flex: 1, minWidth: 0, fontSize: '14px' }}>
                {v ? v.titulo : <span style={{ color: '#B3261E' }}>Video que ya no existe</span>}
                {v && !v.activo && <span style={{ marginLeft: '8px', fontSize: '11px', color: '#B26A00' }}>(inactivo: no se muestra)</span>}
              </div>
              <button type="button" onClick={() => mover('videos', i, -1)} disabled={i === 0} style={botonChico} aria-label="Subir">↑</button>
              <button type="button" onClick={() => mover('videos', i, 1)} disabled={i === form.videos.length - 1} style={botonChico} aria-label="Bajar">↓</button>
              <button type="button" onClick={() => setForm(f => ({ ...f, videos: f.videos.filter(x => x !== vid) }))} style={{ ...botonChico, color: '#B3261E' }}>Quitar</button>
            </div>
          )
        })}
        {form.videos.length < MAX_VIDEOS_GUIA && (
          <div style={{ marginTop: '12px' }}>
            <input value={buscaVideo} onChange={e => setBuscaVideo(e.target.value)} placeholder="Buscar video de Ritual por título para agregarlo…" style={S} aria-label="Buscar video" />
            {resultadosV.length > 0 && (
              <div style={{ border: '1px solid #DDD', borderRadius: '6px', marginTop: '4px', background: 'white' }}>
                {resultadosV.map(v => (
                  <button key={v.id} type="button" onClick={() => { setForm(f => ({ ...f, videos: [...f.videos, v.id] })); setBuscaVideo('') }}
                    style={{ display: 'block', width: '100%', textAlign: 'left', padding: '10px 14px', background: 'none', border: 'none', borderTop: '1px solid #F0F0F0', cursor: 'pointer', fontFamily: 'inherit', fontSize: '14px' }}>
                    {v.titulo}{!v.activo && <span style={{ marginLeft: '8px', fontSize: '11px', color: '#B26A00' }}>(inactivo)</span>}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Google */}
      <div style={caja}>
        <CamposGoogle
          titulo={form.seo_title}
          descripcion={form.seo_description}
          tituloAuto={`${form.titulo.replace(/\s+/g, ' ').trim() || 'Título de la guía'} | Vitalora`}
          descripcionAuto={descripcionAuto}
          notaTitulo='Vacío = el título de la guía + " | Vitalora". Se publica tal cual.'
          notaDescripcion="Vacío = el resumen o, si no hay, el inicio del texto."
          ruta={`guias/${form.slug || 'direccion-de-la-guia'}`}
          onChange={handleChange}
          estiloCampo={S}
          estiloEtiqueta={L}
        />
      </div>

      {/* Acciones */}
      <div style={{ ...caja, position: 'sticky', bottom: '12px', padding: '18px 24px', zIndex: 5 }}>
        {mensaje && (
          <div role={mensaje.error ? 'alert' : 'status'} style={{ padding: '12px 16px', background: mensaje.error ? '#FEE' : '#EFE', border: `1px solid ${mensaje.error ? '#E99' : '#ADA'}`, borderRadius: '6px', marginBottom: '14px', fontSize: '14px', color: mensaje.error ? '#A33' : '#2E7D32' }}>
            {mensaje.texto}
          </div>
        )}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button onClick={() => enviar()} disabled={!puedeGuardar} style={boton(true, !puedeGuardar)}>
            {trabajando === 'guardar' ? 'Guardando...' : !id ? 'Crear borrador' : publicada ? 'Guardar cambios' : 'Guardar borrador'}
          </button>
          {id && !publicada && (
            <button onClick={() => enviar('publicar')} disabled={!puedePublicar} title={!form.contenido.trim() ? 'Escribe el texto para poder publicar' : undefined} style={boton(false, !puedePublicar)}>
              {trabajando === 'publicar' ? 'Publicando...' : cambios ? 'Guardar y publicar' : 'Publicar'}
            </button>
          )}
          {id && publicada && (
            <button onClick={() => enviar('despublicar')} disabled={ocupado || !slugOk} style={boton(false, ocupado || !slugOk)}>
              {trabajando === 'despublicar' ? 'Quitando...' : 'Quitar de publicación'}
            </button>
          )}
          {cambios && !ocupado && <span style={{ fontSize: '13px', color: '#B26A00' }}>Hay cambios sin guardar</span>}
          {id && !yaSePublico && (
            <button onClick={borrar} disabled={ocupado} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: '#B3261E', fontSize: '13px', cursor: 'pointer', fontFamily: 'inherit' }}>Borrar borrador</button>
          )}
        </div>
        {!id && <p style={{ ...nota, marginTop: '10px' }}>Primero se crea como borrador; después aparece el botón Publicar.</p>}
      </div>
    </main>
  )
}

export default function EditarGuiaPage() {
  return (
    <Suspense fallback={<main style={{ padding: '60px', textAlign: 'center', color: '#888' }}>Cargando...</main>}>
      <EditorGuia />
    </Suspense>
  )
}
