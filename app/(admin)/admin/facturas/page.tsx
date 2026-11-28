'use client'

import { useState, useEffect, useCallback } from 'react'
import { formatearNumeroPedido } from '@/lib/utils'

interface Factura {
  id: number
  created_at: string
  total: number
  puntos_usados?: number | null
  estado: string
  factura_estado: string | null
  nombre: string | null
  apellido: string | null
  email: string | null
  factura_solicitada_at: string | null
  rfc: string | null
  razon_social: string | null
  regimen_fiscal: string | null
  cp_fiscal: string | null
  uso_cfdi: string | null
  email_facturacion: string | null
  factura_pdf_path: string | null
  factura_xml_path: string | null
  factura_enviada_at: string | null
  factura_enviada_a: string | null
  factura_envios: number | null
  vence: string
  diasRestantes: number
}

interface Stats {
  pendientes: number
  emitidas: number
  total: number
  vencenProximo: number
}

type Filtro = 'pendientes' | 'emitidas' | 'todas'

function fechaRelativa(iso: string): string {
  const d = new Date(iso)
  const ahora = new Date()
  const diffMs = ahora.getTime() - d.getTime()
  const diffDias = Math.floor(diffMs / (1000 * 60 * 60 * 24))
  const h = d.toLocaleTimeString('es-MX', { hour: '2-digit', minute: '2-digit' })
  if (diffDias === 0) return `Hoy ${h}`
  if (diffDias === 1) return `Ayer ${h}`
  return `Hace ${diffDias} días`
}

function etiquetaVencimiento(dias: number, estado: string | null): { texto: string; color: string } {
  if (estado === 'emitida') return { texto: '✓ Emitida', color: '#6A8A62' }
  if (dias < 0) return { texto: 'Vencida', color: '#EF4444' }
  if (dias === 0) return { texto: 'Hoy vence', color: '#EF4444' }
  if (dias === 1) return { texto: 'Mañana', color: '#EF4444' }
  if (dias <= 5) return { texto: `${dias} días`, color: '#F59E0B' }
  return { texto: `${dias} días`, color: '#6B6B6B' }
}

function iniciales(nombre: string): string {
  return nombre.split(' ').slice(0, 2).map(n => n[0]).join('').toUpperCase() || '?'
}

// ─── Modal detalle de factura ─────────────────────────────────────────────────
function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })
}

function ModalDetalle({ factura, onClose, onActualizado }: {
  factura: Factura
  onClose: () => void
  onActualizado: () => Promise<void>
}) {
  const nombreCliente = [factura.nombre, factura.apellido].filter(Boolean).join(' ') || 'Cliente'
  const esPendiente = !factura.factura_estado || factura.factura_estado === 'pendiente'
  const enviada = !!factura.factura_enviada_at
  const tieneArchivos = !!factura.factura_pdf_path && !!factura.factura_xml_path

  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')
  const [subiendo, setSubiendo] = useState<'pdf' | 'xml' | null>(null)
  const [enviando, setEnviando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [editandoCorreo, setEditandoCorreo] = useState(false)
  const [correo, setCorreo] = useState(factura.email_facturacion ?? factura.email ?? '')
  const ocupado = !!subiendo || enviando || guardando

  async function subir(tipo: 'pdf' | 'xml', file: File) {
    setError(''); setAviso(''); setSubiendo(tipo)
    try {
      const form = new FormData()
      form.append('pedidoId', String(factura.id))
      form.append('tipo', tipo)
      form.append('file', file)
      const res = await fetch('/api/admin/facturas/archivo', { method: 'POST', body: form })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || 'No se pudo subir el archivo')
      else { if (data.aviso) setAviso(data.aviso); await onActualizado() }
    } catch { setError('No se pudo subir el archivo') }
    setSubiendo(null)
  }

  async function ver(tipo: 'pdf' | 'xml') {
    setError('')
    const ventana = window.open('', '_blank')
    const res = await fetch(`/api/admin/facturas/archivo?pedidoId=${factura.id}&tipo=${tipo}`)
    const data = await res.json().catch(() => ({}))
    if (res.ok && data.url && ventana) ventana.location.href = data.url
    else { ventana?.close(); setError(data.error || 'No se pudo abrir el archivo') }
  }

  async function enviar(reenviar: boolean) {
    if (enviando) return
    const destino = factura.email_facturacion ?? ''
    if (reenviar && !confirm(`¿Reenviar la factura a ${destino}?`)) return
    setError(''); setAviso(''); setEnviando(true)
    try {
      const res = await fetch('/api/admin/facturas/enviar', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pedidoId: factura.id, reenviar }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) setError(data.error || 'No se pudo enviar la factura')
      else {
        setAviso(reenviar ? `Factura reenviada a ${data.enviadaA}` : `Factura enviada a ${data.enviadaA}`)
        await onActualizado()
        window.dispatchEvent(new Event('vitalora:actualizar-badges'))
      }
    } catch { setError('No se pudo enviar la factura') }
    setEnviando(false)
  }

  async function guardarCorreo() {
    const limpio = correo.trim().toLowerCase()
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(limpio) || limpio.length > 200) { setError('El correo no es válido'); return }
    setError(''); setGuardando(true)
    const res = await fetch('/api/admin/facturas', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pedidoId: factura.id, emailFacturacion: limpio }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) setError(data.error || 'No se pudo guardar el correo')
    else { setEditandoCorreo(false); setAviso('Correo de envío actualizado'); await onActualizado() }
    setGuardando(false)
  }

  async function regresarAPendiente() {
    if (!confirm('¿Regresar a pendiente? Podrás reemplazar el PDF y el XML y enviarla de nuevo.')) return
    setError(''); setGuardando(true)
    const res = await fetch('/api/admin/facturas', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ pedidoId: factura.id, estado: 'pendiente' }),
    })
    const data = await res.json().catch(() => ({}))
    if (!res.ok) setError(data.error || 'No se pudo regresar a pendiente')
    else { await onActualizado(); window.dispatchEvent(new Event('vitalora:actualizar-badges')) }
    setGuardando(false)
  }

  const etiqueta: React.CSSProperties = { fontSize: '12px', color: '#6B6B6B', flexShrink: 0, marginRight: '16px' }
  const botonChico: React.CSSProperties = { padding: '5px 10px', border: '1px solid #E8E4DA', borderRadius: '5px', background: '#fff', fontSize: '12px', cursor: 'pointer', color: '#2C2C2C', fontFamily: 'inherit' }

  // Se llama como función (no como <Componente/>) para que el input no se vuelva a montar en cada render
  function archivo(tipo: 'pdf' | 'xml') {
    const ruta = tipo === 'pdf' ? factura.factura_pdf_path : factura.factura_xml_path
    const nombre = `${formatearNumeroPedido(factura.id)}.${tipo}`
    return (
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 12px', border: `1px ${ruta ? 'solid' : 'dashed'} ${ruta ? 'rgba(168,181,160,0.5)' : '#E8E4DA'}`, borderRadius: '6px', background: ruta ? 'rgba(168,181,160,0.08)' : '#FAFAF7' }}>
        <span style={{ fontSize: '13px', color: ruta ? '#3A5A3A' : '#A8A8A8', fontWeight: 500 }}>
          {ruta ? `✓ ${nombre}` : `${tipo.toUpperCase()} sin adjuntar`}
        </span>
        <span style={{ display: 'flex', gap: '6px' }}>
          {ruta && <button style={botonChico} onClick={() => ver(tipo)}>Ver</button>}
          {!enviada && (
            <label style={{ ...botonChico, opacity: ocupado ? 0.5 : 1, cursor: ocupado ? 'not-allowed' : 'pointer' }}>
              {subiendo === tipo ? 'Subiendo…' : ruta ? 'Reemplazar' : `Subir ${tipo.toUpperCase()}`}
              <input type="file" accept={tipo === 'pdf' ? '.pdf,application/pdf' : '.xml,application/xml,text/xml'} disabled={ocupado} style={{ display: 'none' }}
                onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) subir(tipo, f) }} />
            </label>
          )}
        </span>
      </div>
    )
  }

  return (
    <div style={{ position: 'fixed', inset: 0, zIndex: 200, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(14,14,14,0.55)', backdropFilter: 'blur(4px)' }}>
      <div style={{ background: '#fff', borderRadius: '12px', width: '100%', maxWidth: '520px', margin: '0 16px', overflow: 'hidden', boxShadow: '0 20px 60px rgba(0,0,0,0.2)', maxHeight: '92vh', overflowY: 'auto' }}>

        {/* Header */}
        <div style={{ padding: '24px 24px 20px', borderBottom: '1px solid #E8E4DA', background: '#FAFAF7' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <p style={{ fontSize: '10px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#6B6B6B', marginBottom: '4px' }}>Solicitud de factura</p>
              <h2 style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: '22px', fontWeight: 600, color: '#0E0E0E' }}>
                Pedido {formatearNumeroPedido(factura.id)}
              </h2>
              <p style={{ fontSize: '12px', color: '#A8A8A8', marginTop: '4px' }}>Solicitada {fechaRelativa(factura.factura_solicitada_at ?? factura.created_at).toLowerCase()}</p>
            </div>
            <button onClick={onClose} style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#A8A8A8', fontSize: '20px', padding: '2px' }}>✕</button>
          </div>
        </div>

        {/* Datos fiscales */}
        <div style={{ padding: '20px 24px 8px' }}>
          <p style={{ fontSize: '10px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#A8B5A0', marginBottom: '14px', fontWeight: 600 }}>Datos fiscales del cliente</p>

          {[
            { label: 'Cliente', valor: nombreCliente },
            { label: 'Correo del pedido', valor: factura.email ?? '—' },
            { label: 'RFC', valor: factura.rfc ?? '—', mono: true },
            { label: 'Razón social', valor: factura.razon_social ?? '—' },
            { label: 'Uso CFDI', valor: factura.uso_cfdi ?? '—' },
            { label: 'Régimen fiscal', valor: factura.regimen_fiscal ?? '—' },
            { label: 'Código postal', valor: factura.cp_fiscal ?? '—' },
            ...(Number(factura.puntos_usados || 0) > 0 ? [{ label: 'Pagado con puntos Rewards (no se factura)', valor: new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(Number(factura.puntos_usados)) }] : []),
            { label: 'Total a facturar', valor: new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN' }).format(factura.total), destacado: true },
          ].map((f, i) => (
            <div key={i} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '9px 0', borderBottom: '1px solid #F0EDE5' }}>
              <span style={etiqueta}>{f.label}</span>
              <span style={{
                fontSize: f.destacado ? '16px' : '13px',
                fontFamily: f.mono ? 'monospace' : f.destacado ? "'Cormorant Garamond', serif" : 'inherit',
                fontWeight: f.destacado ? 600 : f.mono ? 400 : 500,
                color: f.destacado ? '#C9A961' : '#0E0E0E',
                textAlign: 'right',
              }}>{f.valor}</span>
            </div>
          ))}

          {/* Correo de envío (editable) */}
          <div style={{ padding: '9px 0' }}>
            {editandoCorreo ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                <span style={etiqueta}>Correo de envío</span>
                <input type="email" value={correo} onChange={e => setCorreo(e.target.value)} maxLength={200} autoFocus
                  style={{ padding: '8px 10px', border: '1px solid #E8E4DA', borderRadius: '6px', fontSize: '13px', fontFamily: 'inherit' }} />
                <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
                  <button style={botonChico} disabled={guardando} onClick={() => { setEditandoCorreo(false); setCorreo(factura.email_facturacion ?? ''); setError('') }}>Cancelar</button>
                  <button style={{ ...botonChico, background: '#0E0E0E', color: '#C9A961', border: 'none' }} disabled={guardando} onClick={guardarCorreo}>{guardando ? 'Guardando…' : 'Guardar'}</button>
                </div>
              </div>
            ) : (
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <span style={etiqueta}>Correo de envío</span>
                <span style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                  <span style={{ fontSize: '13px', fontWeight: 500, color: '#0E0E0E' }}>{factura.email_facturacion ?? '—'}</span>
                  <button style={botonChico} disabled={ocupado} onClick={() => { setCorreo(factura.email_facturacion ?? ''); setEditandoCorreo(true) }}>Editar</button>
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Alerta vencimiento */}
        {esPendiente && factura.diasRestantes <= 5 && factura.diasRestantes >= 0 && (
          <div style={{ margin: '0 24px 12px', padding: '10px 14px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: '6px', fontSize: '12px', color: '#D97706', display: 'flex', gap: '8px', alignItems: 'center' }}>
            <span>⚠️</span>
            <span>Esta factura {factura.diasRestantes === 0 ? 'vence hoy' : factura.diasRestantes === 1 ? 'vence mañana' : `vence en ${factura.diasRestantes} días`}. El SAT permite hasta el último día del mes siguiente a la compra.</span>
          </div>
        )}

        {/* Archivos y envío */}
        <div style={{ padding: '8px 24px 0' }}>
          <p style={{ fontSize: '10px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#A8B5A0', marginBottom: '10px', fontWeight: 600 }}>Factura</p>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
            {archivo('pdf')}
            {archivo('xml')}
          </div>
          {enviada && (
            <p style={{ fontSize: '11px', color: '#A8A8A8', marginTop: '8px' }}>Los archivos quedan bloqueados después de enviar. Usa “Regresar a pendiente” para corregirlos.</p>
          )}

          {error && <div style={{ marginTop: '12px', padding: '10px 12px', background: '#FFF5F5', border: '1px solid #F0C0C0', borderRadius: '6px', fontSize: '12px', color: '#C0392B' }}>{error}</div>}
          {aviso && <div style={{ marginTop: '12px', padding: '10px 12px', background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.3)', borderRadius: '6px', fontSize: '12px', color: '#8A5A00' }}>{aviso}</div>}

          <div style={{ marginTop: '16px' }}>
            {enviada ? (
              <button disabled style={{ width: '100%', padding: '12px', border: 'none', borderRadius: '6px', background: '#6A8A62', color: '#fff', fontSize: '13px', fontFamily: 'inherit', fontWeight: 600, cursor: 'default' }}>
                ✓ Enviada
              </button>
            ) : (
              <button onClick={() => enviar(false)} disabled={!tieneArchivos || ocupado}
                style={{ width: '100%', padding: '12px', border: 'none', borderRadius: '6px', background: !tieneArchivos || ocupado ? '#A8A8A8' : '#0E0E0E', color: '#C9A961', fontSize: '13px', fontFamily: 'inherit', fontWeight: 600, cursor: !tieneArchivos || ocupado ? 'not-allowed' : 'pointer' }}>
                {enviando ? 'Enviando…' : tieneArchivos ? 'Enviar factura' : 'Adjunta el PDF y el XML para enviar'}
              </button>
            )}
            {enviada && (
              <div style={{ textAlign: 'center', marginTop: '8px' }}>
                <p style={{ fontSize: '12px', color: '#6B6B6B' }}>
                  Enviada el {fechaHora(factura.factura_enviada_at!)} a {factura.factura_enviada_a ?? factura.email_facturacion}
                  {(factura.factura_envios ?? 0) > 1 ? ` · ${factura.factura_envios} envíos` : ''}
                </p>
                <button onClick={() => enviar(true)} disabled={ocupado}
                  style={{ marginTop: '4px', background: 'none', border: 'none', padding: 0, fontSize: '12px', color: ocupado ? '#A8A8A8' : '#C9A961', textDecoration: 'underline', cursor: ocupado ? 'not-allowed' : 'pointer', fontFamily: 'inherit' }}>
                  {enviando ? 'Reenviando…' : 'Reenviar'}
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Acciones */}
        <div style={{ padding: '20px 24px 24px', display: 'flex', gap: '8px' }}>
          <button onClick={onClose} disabled={enviando}
            style={{ flex: 1, padding: '10px', border: '1px solid #E8E4DA', borderRadius: '6px', background: '#FAFAF7', fontSize: '13px', cursor: 'pointer', color: '#6B6B6B', fontFamily: 'inherit', fontWeight: 500 }}>
            Cerrar
          </button>
          {(enviada || !esPendiente) && (
            <button onClick={regresarAPendiente} disabled={ocupado}
              style={{ flex: 2, padding: '10px', border: '1px solid #E8E4DA', borderRadius: '6px', background: '#fff', color: '#6B6B6B', fontSize: '13px', cursor: ocupado ? 'not-allowed' : 'pointer', fontFamily: 'inherit', fontWeight: 500 }}>
              {guardando ? 'Guardando…' : 'Regresar a pendiente'}
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

// ─── Página principal ─────────────────────────────────────────────────────────
export default function FacturasPage() {
  const [facturas, setFacturas] = useState<Factura[]>([])
  const [stats, setStats] = useState<Stats | null>(null)
  const [filtro, setFiltro] = useState<Filtro>('pendientes')
  const [busqueda, setBusqueda] = useState('')
  const [cargando, setCargando] = useState(true)
  const [detalleId, setDetalleId] = useState<number | null>(null)

  const cargar = useCallback(async () => {
    setCargando(true)
    try {
      const res = await fetch('/api/admin/facturas')
      const data = await res.json()
      setFacturas(data.facturas ?? [])
      setStats(data.stats ?? null)
    } catch { /* silencioso */ }
    finally { setCargando(false) }
  }, [])

  useEffect(() => { cargar() }, [cargar])

  const recargar = useCallback(async () => {
    try {
      const res = await fetch('/api/admin/facturas')
      const data = await res.json()
      setFacturas(data.facturas ?? [])
      setStats(data.stats ?? null)
    } catch { /* silencioso */ }
  }, [])

  // El modal lee siempre la versión más reciente de la solicitud
  const detalle = detalleId != null ? facturas.find(f => f.id === detalleId) ?? null : null

  const lista = facturas.filter(f => {
    const esPendiente = !f.factura_estado || f.factura_estado === 'pendiente'
    if (filtro === 'pendientes' && !esPendiente) return false
    if (filtro === 'emitidas' && f.factura_estado !== 'emitida') return false
    if (busqueda) {
      const q = busqueda.toLowerCase()
      const nombre = [f.nombre, f.apellido, f.email].filter(Boolean).join(' ')
      return (
        nombre.toLowerCase().includes(q) ||
        (f.rfc ?? '').toLowerCase().includes(q) ||
        (f.razon_social ?? '').toLowerCase().includes(q) ||
        formatearNumeroPedido(f.id).toLowerCase().includes(q)
      )
    }
    return true
  })

  const fmt = (n: number) => new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', minimumFractionDigits: 0 }).format(n)

  return (
    <>
      <style>{`
        @import url('https://fonts.googleapis.com/css2?family=Cormorant+Garamond:ital,wght@0,400;0,600;1,400;1,600&family=Italiana&display=swap');
        .fac-row:hover { background: #FAFAF7 !important; cursor: pointer; }
        .fac-filtro { padding: 6px 14px; font-size: 12px; border: none; background: none; cursor: pointer; border-radius: 4px; color: #6B6B6B; font-weight: 500; transition: all 0.15s; font-family: inherit; }
        .fac-filtro.activo { background: #0E0E0E; color: #C9A961; }
        .fac-filtro:not(.activo):hover { background: #F0EDE5; }
        .fac-btn { padding: 6px 14px; font-size: 11px; border: 1px solid #E8E4DA; background: white; border-radius: 4px; cursor: pointer; color: #6B6B6B; font-weight: 500; transition: all 0.15s; font-family: inherit; }
        .fac-btn:hover { border-color: #C9A961; color: #C9A961; }
        .fac-btn-primary { padding: 6px 14px; font-size: 11px; border: none; background: #0E0E0E; border-radius: 4px; cursor: pointer; color: #C9A961; font-weight: 600; transition: all 0.15s; font-family: inherit; }
        .fac-btn-primary:hover { background: #C9A961; color: #0E0E0E; }
      `}</style>

      <div style={{ padding: '32px', maxWidth: '1200px' }}>

        {/* ── Encabezado ── */}
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', marginBottom: '28px', flexWrap: 'wrap', gap: '16px' }}>
          <div>
            <p style={{ fontSize: '11px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#6B6B6B', marginBottom: '4px' }}>Operación · Facturas</p>
            <h1 style={{ fontFamily: "'Italiana', serif", fontSize: '32px', letterSpacing: '0.02em', color: '#0E0E0E', lineHeight: 1 }}>
              Facturas <em style={{ fontFamily: "'Cormorant Garamond', serif", fontStyle: 'italic', color: '#C9A961' }}>CFDI</em>
            </h1>
          </div>
        </div>

        {/* ── Alertas ── */}
        {stats && (
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '28px' }}>
            <div style={{ background: '#fff', border: '1px solid #E8E4DA', borderLeft: `3px solid ${stats.vencenProximo > 0 ? '#F59E0B' : '#8A9882'}`, borderRadius: '8px', padding: '18px', display: 'flex', gap: '14px', alignItems: 'center' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: stats.vencenProximo > 0 ? 'rgba(245,158,11,0.1)' : 'rgba(168,181,160,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>
                {stats.vencenProximo > 0 ? '⏰' : '✓'}
              </div>
              <div>
                <p style={{ fontSize: '13px', fontWeight: 600, color: '#0E0E0E', marginBottom: '2px' }}>
                  {stats.vencenProximo > 0 ? `${stats.vencenProximo} factura${stats.vencenProximo > 1 ? 's' : ''} vencen pronto` : 'Sin vencimientos urgentes'}
                </p>
                <p style={{ fontSize: '12px', color: '#6B6B6B' }}>El SAT permite hasta el último día del mes siguiente.</p>
              </div>
            </div>

            <div style={{ background: '#fff', border: '1px solid #E8E4DA', borderLeft: '3px solid #8A9882', borderRadius: '8px', padding: '18px', display: 'flex', gap: '14px', alignItems: 'center' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '50%', background: 'rgba(168,181,160,0.15)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '18px', flexShrink: 0 }}>📄</div>
              <div>
                <p style={{ fontSize: '13px', fontWeight: 600, color: '#0E0E0E', marginBottom: '2px' }}>{stats.emitidas} factura{stats.emitidas !== 1 ? 's' : ''} emitida{stats.emitidas !== 1 ? 's' : ''}</p>
                <p style={{ fontSize: '12px', color: '#6B6B6B' }}>{stats.pendientes} pendiente{stats.pendientes !== 1 ? 's' : ''} de procesar</p>
              </div>
            </div>
          </div>
        )}

        {/* ── Filtros + búsqueda ── */}
        <div style={{ display: 'flex', gap: '12px', marginBottom: '20px', flexWrap: 'wrap', alignItems: 'center' }}>
          <div style={{ display: 'flex', gap: '4px', background: '#fff', padding: '4px', borderRadius: '6px', border: '1px solid #E8E4DA' }}>
            {([
              { key: 'pendientes', label: 'Pendientes', count: stats?.pendientes ?? 0 },
              { key: 'emitidas', label: 'Emitidas', count: stats?.emitidas ?? 0 },
              { key: 'todas', label: 'Todas', count: stats?.total ?? 0 },
            ] as const).map(f => (
              <button key={f.key} onClick={() => setFiltro(f.key)}
                className={`fac-filtro${filtro === f.key ? ' activo' : ''}`}>
                {f.label}
                <span style={{ marginLeft: '6px', padding: '1px 6px', borderRadius: '100px', fontSize: '10px', background: filtro === f.key ? 'rgba(201,169,97,0.2)' : 'rgba(0,0,0,0.06)', color: filtro === f.key ? '#C9A961' : '#6B6B6B' }}>{f.count}</span>
              </button>
            ))}
          </div>
          <div style={{ marginLeft: 'auto' }}>
            <input type="text" placeholder="Buscar por RFC, cliente o pedido…" value={busqueda}
              onChange={e => setBusqueda(e.target.value)}
              style={{ padding: '7px 12px', border: '1px solid #E8E4DA', background: '#fff', borderRadius: '6px', fontFamily: 'inherit', fontSize: '12px', color: '#2C2C2C', outline: 'none', width: '260px' }} />
          </div>
        </div>

        {/* ── Tabla ── */}
        <div style={{ background: '#fff', border: '1px solid #E8E4DA', borderRadius: '8px', overflow: 'hidden' }}>
          {cargando ? (
            <div style={{ padding: '60px', textAlign: 'center', color: '#A8A8A8', fontSize: '13px' }}>Cargando facturas…</div>
          ) : lista.length === 0 ? (
            <div style={{ padding: '60px', textAlign: 'center' }}>
              <p style={{ fontSize: '32px', marginBottom: '8px' }}>🧾</p>
              <p style={{ fontSize: '13px', color: '#A8A8A8' }}>
                {filtro === 'pendientes' ? 'No hay solicitudes de factura pendientes. ¡Todo al día!' : 'Sin facturas en esta categoría.'}
              </p>
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse' }}>
              <thead style={{ background: '#FAFAF7', borderBottom: '1px solid #E8E4DA' }}>
                <tr>
                  {['Pedido', 'Cliente', 'RFC', 'Solicitada', 'Vence en', 'Total', 'Estado', ''].map((h, i) => (
                    <th key={i} style={{ textAlign: 'left', padding: '12px 16px', fontSize: '10px', letterSpacing: '0.1em', textTransform: 'uppercase', color: '#6B6B6B', fontWeight: 600, whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lista.map(f => {
                  const esPendiente = !f.factura_estado || f.factura_estado === 'pendiente'
                  const nombreCliente = [f.nombre, f.apellido].filter(Boolean).join(' ') || 'Cliente'
                  const venc = etiquetaVencimiento(f.diasRestantes, f.factura_estado)
                  const init = iniciales(nombreCliente)

                  return (
                    <tr key={f.id} className="fac-row" onClick={() => setDetalleId(f.id)}
                      style={{ borderBottom: '1px solid #F0EDE5', transition: 'background 0.15s' }}>

                      {/* Pedido */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          {esPendiente && f.diasRestantes <= 5 && f.diasRestantes >= 0 && (
                            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: f.diasRestantes <= 1 ? '#EF4444' : '#F59E0B', flexShrink: 0, display: 'inline-block' }} />
                          )}
                          <span style={{ fontFamily: "'Cormorant Garamond', serif", fontWeight: 600, fontSize: '15px', color: '#0E0E0E' }}>
                            {formatearNumeroPedido(f.id)}
                          </span>
                        </div>
                      </td>

                      {/* Cliente */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <div style={{ width: '28px', height: '28px', borderRadius: '50%', background: '#F5F0E8', border: '1px solid #E8C9C0', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: "'Italiana', serif", fontSize: '11px', color: '#C9A961', flexShrink: 0 }}>
                            {init}
                          </div>
                          <div>
                            <p style={{ fontWeight: 500, color: '#0E0E0E', fontSize: '13px', lineHeight: 1.2 }}>{nombreCliente}</p>
                            <p style={{ fontSize: '11px', color: '#6B6B6B', marginTop: '1px' }}>{f.email_facturacion ?? f.email ?? '—'}</p>
                          </div>
                        </div>
                      </td>

                      {/* RFC */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <span style={{ fontFamily: 'monospace', fontSize: '12px', color: '#2C2C2C', background: '#F0EDE5', padding: '3px 7px', borderRadius: '4px' }}>
                          {f.rfc}
                        </span>
                      </td>

                      {/* Solicitada */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle', fontSize: '12px', color: '#6B6B6B', whiteSpace: 'nowrap' }}>
                        {fechaRelativa(f.factura_solicitada_at ?? f.created_at)}
                      </td>

                      {/* Vence */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <span style={{ fontSize: '12px', fontWeight: 500, color: venc.color }}>{venc.texto}</span>
                      </td>

                      {/* Total */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        <span style={{ fontFamily: "'Cormorant Garamond', serif", fontSize: '15px', fontWeight: 600, color: '#0E0E0E' }}>{fmt(f.total)}</span>
                      </td>

                      {/* Estado */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }}>
                        {esPendiente && f.factura_pdf_path && f.factura_xml_path ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '100px', fontSize: '11px', fontWeight: 500, background: 'rgba(91,124,153,0.1)', color: '#5B7C99' }}>
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#5B7C99' }} />
                            Lista para enviar
                          </span>
                        ) : esPendiente ? (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '100px', fontSize: '11px', fontWeight: 500, background: 'rgba(245,158,11,0.1)', color: '#D97706' }}>
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#F59E0B' }} />
                            Pendiente
                          </span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '4px 10px', borderRadius: '100px', fontSize: '11px', fontWeight: 500, background: 'rgba(168,181,160,0.18)', color: '#6A8A62' }}>
                            <span style={{ width: '6px', height: '6px', borderRadius: '50%', background: '#8A9882' }} />
                            Enviada
                          </span>
                        )}
                      </td>

                      {/* Acción */}
                      <td style={{ padding: '14px 16px', verticalAlign: 'middle' }} onClick={e => e.stopPropagation()}>
                        {esPendiente ? (
                          <button className="fac-btn-primary" onClick={() => setDetalleId(f.id)}>Ver datos</button>
                        ) : (
                          <button className="fac-btn" onClick={() => setDetalleId(f.id)}>Ver</button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
        </div>

        {!cargando && (
          <p style={{ fontSize: '11px', color: '#A8A8A8', marginTop: '12px', textAlign: 'right' }}>
            {lista.length} de {facturas.length} solicitudes
          </p>
        )}
      </div>

      {detalle && (
        <ModalDetalle
          factura={detalle}
          onClose={() => setDetalleId(null)}
          onActualizado={recargar}
        />
      )}
    </>
  )
}
