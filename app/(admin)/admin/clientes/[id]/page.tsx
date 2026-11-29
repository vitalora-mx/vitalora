'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useParams } from 'next/navigation'
import { formatearNumeroPedido } from '@/lib/utils'
import { entero, puntosTexto } from '@/components/admin/rewards-textos'

interface Nota { tipo: string; pedidos: number[] }
interface Revision {
  email: string; nombre: string | null; huella: string; bloqueos: Nota[]; avisos: Nota[]
  conteos: { pedidos: number; pedidos_invitado: number; facturas: number; resenas: number; direcciones: number; fotos: number }
  miembro: { id: number; codigo: string; estado: string; disponibles: number; pendientes: number } | null
}
interface Resena { id: number; titulo: string | null; comentario: string | null; estrellas: number }
interface Hecho { folio: number; repetido: boolean; correo: 'enviado' | 'fallo' | 'desconocido'; fotosPendientes: number | null }

const BLOQUEOS: Record<string, string> = {
  admin: 'Es usuario del admin. Primero quítale el acceso en Usuarios.',
  embajadora: 'Está registrada como embajadora. Primero elimínala en Influencers.',
  en_curso: 'Tiene pedidos en curso:',
  parcial_sin_entrega: 'Tiene pedidos con reembolso parcial sin entrega registrada:',
  reembolso: 'Tiene un reembolso o cancelación en proceso:',
  factura: 'Tiene facturas solicitadas sin emitir:',
  puntos_apartados: 'Tiene puntos apartados en pedidos sin pagar:',
}
const AVISOS: Record<string, string> = {
  entrega_reciente: 'Entregas de menos de 30 días: todavía podría pedir una devolución:',
  sin_factura_este_mes: 'Compras de este mes sin factura emitida:',
  sin_pago_reciente: 'Pedidos sin pagar de los últimos 7 días: si llega un pago tardío, podría quedar en revisión:',
}

const tarjeta: React.CSSProperties = { background: '#fff', border: '1px solid #E8E4DA', borderRadius: '8px', overflow: 'hidden', marginBottom: '20px' }
const cabecera: React.CSSProperties = { padding: '14px 18px', borderBottom: '1px solid #E8E4DA', background: '#FAFAF7', fontSize: '10px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#6B6B6B', fontWeight: 600 }
const cuerpo: React.CSSProperties = { padding: '16px 18px', fontSize: '13px', color: '#2C2C2C', lineHeight: 1.7, overflowWrap: 'anywhere' }
const campo: React.CSSProperties = { width: '100%', padding: '9px 10px', border: '1px solid #E8E4DA', borderRadius: '5px', fontSize: '13px', fontFamily: 'inherit', boxSizing: 'border-box', background: '#fff' }
const casilla: React.CSSProperties = { display: 'flex', gap: '8px', alignItems: 'flex-start', cursor: 'pointer', lineHeight: 1.5 }
const plural = (n: number, uno: string, varios: string) => `${entero(n)} ${n === 1 ? uno : varios}`
const hoyMx = () => new Date().toLocaleDateString('en-CA', { timeZone: 'America/Mexico_City' })

function Pedidos({ ids }: { ids: number[] }) {
  return <>{ids.map(id => <span key={id}>{' '}<Link href={`/admin/pedidos/${id}`} style={{ color: '#8B6914', fontWeight: 600 }}>{formatearNumeroPedido(id)}</Link></span>)}</>
}

export default function RevisarEliminacionPage() {
  const { id } = useParams<{ id: string }>()
  const [rev, setRev] = useState<Revision | null>(null)
  const [resenas, setResenas] = useState<Resena[]>([])
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const enCurso = useRef(false) // candado inmediato contra doble clic
  const [hecho, setHecho] = useState<Hecho | null>(null)
  const [fecha, setFecha] = useState('')
  const [correo, setCorreo] = useState('')
  const [identidad, setIdentidad] = useState(false)
  const [condonar, setCondonar] = useState(false)
  const [borrarResenas, setBorrarResenas] = useState(false)
  // Si no se sabe si se completó, el reintento manda exactamente lo mismo con la misma clave
  const [pendiente, setPendiente] = useState<object | null>(null)

  const cargar = useCallback(async () => {
    try {
      const r = await fetch(`/api/admin/clientes/${id}`, { cache: 'no-store' })
      const d = await r.json().catch(() => ({}))
      if (r.ok) { setRev(d.revision); setResenas(d.resenas ?? []) }
      else { setRev(null); setError(d.error || 'No se pudo revisar la cuenta.') }
    } catch { setRev(null); setError('Error de conexión al revisar la cuenta.') }
  }, [id])

  useEffect(() => {
    const t = setTimeout(cargar, 0)
    return () => clearTimeout(t)
  }, [cargar])

  const deuda = rev?.miembro && rev.miembro.disponibles < 0 ? -rev.miembro.disponibles : 0
  const listo = !!rev && rev.bloqueos.length === 0 && fecha !== '' && fecha <= hoyMx() && identidad
    && correo.trim().toLowerCase() === rev.email && (deuda === 0 || condonar)

  async function eliminar() {
    if (enCurso.current || (!pendiente && (!listo || !rev))) return
    let datos = pendiente
    if (!datos) {
      if (!window.confirm(`¿Eliminar definitivamente la cuenta ${rev!.email}?\n\nNO SE PUEDE DESHACER. Se le enviará un correo de confirmación.${deuda > 0 ? `\nSe condonará una deuda de ${puntosTexto(deuda)}.` : ''}${borrarResenas ? '\nSus reseñas se borrarán.' : ''}`)) return
      datos = { correo: correo.trim(), fecha, huella: rev!.huella, clave: crypto.randomUUID(), identidad: true, condonar, borrarResenas }
    }
    enCurso.current = true; setOcupado(true); setError('')
    try {
      const r = await fetch(`/api/admin/clientes/${id}/eliminar`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(datos) })
      const d = await r.json().catch(() => null)
      if (r.ok && d?.ok) { setHecho(d); setPendiente(null); setRev(null) }
      else if (r.status >= 500 || !d) { setPendiente(datos); setError(d?.error || 'No se sabe si se completó. Puedes reintentar sin recargar; no se duplica.') }
      else {
        setPendiente(null)
        setError(d.error || 'No se pudo eliminar la cuenta.')
        if (d.codigo === 'CUENTA_CAMBIO' || d.codigo === 'CUENTA_BLOQUEADA' || d.codigo === 'CUENTA_CON_DEUDA') { setIdentidad(false); setCondonar(false); await cargar() }
      }
    } catch {
      setPendiente(datos)
      setError('Error de conexión: no se sabe si se completó. Puedes reintentar sin recargar; no se duplica.')
    }
    enCurso.current = false; setOcupado(false)
  }

  const boton = (activo: boolean): React.CSSProperties => ({ width: '100%', padding: '12px', border: 'none', borderRadius: '5px', fontSize: '13px', fontWeight: 600, fontFamily: 'inherit', background: activo ? '#A33' : '#E8E4DA', color: activo ? '#fff' : '#8A8A8A', cursor: activo ? 'pointer' : 'not-allowed' })

  return (
    <div style={{ padding: '32px', maxWidth: '760px' }}>
      <Link href="/admin/clientes" style={{ fontSize: '12px', color: '#8B7530', textDecoration: 'none' }}>← Clientes</Link>
      <h1 style={{ fontFamily: "'Italiana', serif", fontSize: '32px', color: '#0E0E0E', lineHeight: 1.1, margin: '10px 0 24px' }}>Revisar eliminación</h1>

      {error && <div role="alert" style={{ padding: '12px 16px', borderRadius: '6px', marginBottom: '20px', fontSize: '13px', background: '#FFF5F5', border: '1px solid #E8B4B4', color: '#B91C1C' }}>{error}</div>}

      {hecho && (
        <div style={tarjeta}>
          <div style={cabecera}>Cuenta eliminada</div>
          <div style={cuerpo}>
            <p><strong>Folio {hecho.folio}.</strong> {hecho.repetido ? 'La cuenta ya se había eliminado en el intento anterior; no se duplicó.' : 'La cuenta se eliminó.'}</p>
            <p>{hecho.correo === 'enviado' ? 'El correo de confirmación se envió.' : hecho.correo === 'fallo'
              ? <strong style={{ color: '#B91C1C' }}>El correo de confirmación NO se pudo enviar. Escríbele tú a la persona: la dirección ya no está guardada.</strong>
              : 'No se sabe si el correo de confirmación del intento anterior se envió: revísalo en Resend.'}</p>
            <p>{hecho.fotosPendientes === 0 ? 'No quedan fotos de reseñas por borrar.' : 'Quedan fotos de reseñas por borrar. '}
              {hecho.fotosPendientes !== 0 && <Link href="/admin/clientes/eliminadas" style={{ color: '#8B7530', fontWeight: 600 }}>Reintentar en Cuentas eliminadas</Link>}</p>
          </div>
        </div>
      )}

      {pendiente && (
        <button onClick={eliminar} disabled={ocupado} style={boton(!ocupado)}>{ocupado ? 'Procesando…' : 'Reintentar la misma eliminación'}</button>
      )}

      {!rev && !hecho && !error && <p style={{ fontSize: '13px', color: '#8A8A8A' }}>Cargando…</p>}

      {rev && !pendiente && (
        <>
          <div style={tarjeta}>
            <div style={cabecera}>Cuenta</div>
            <div style={cuerpo}>
              <strong>{rev.nombre ?? 'Sin nombre'}</strong><br />{rev.email}
              {rev.miembro && <><br />Rewards: <Link href={`/admin/rewards/${rev.miembro.id}`} style={{ color: '#8B7530', fontWeight: 600 }}>{rev.miembro.codigo}</Link> ({rev.miembro.estado})</>}
            </div>
          </div>

          {rev.bloqueos.length > 0 && (
            <div style={{ ...tarjeta, border: '1px solid #E8B4B4' }}>
              <div style={{ ...cabecera, background: '#FFF5F5', color: '#B91C1C' }}>No se puede eliminar todavía</div>
              <div style={cuerpo}>{rev.bloqueos.map(b => <div key={b.tipo}>• {BLOQUEOS[b.tipo] ?? b.tipo}<Pedidos ids={b.pedidos} /></div>)}</div>
            </div>
          )}
          {rev.avisos.length > 0 && (
            <div style={{ ...tarjeta, border: '1px solid #E8D5B0' }}>
              <div style={{ ...cabecera, background: '#FFF9F0', color: '#8B6914' }}>Ten en cuenta</div>
              <div style={cuerpo}>{rev.avisos.map(a => <div key={a.tipo}>• {AVISOS[a.tipo] ?? a.tipo}<Pedidos ids={a.pedidos} /></div>)}</div>
            </div>
          )}

          <div style={tarjeta}>
            <div style={cabecera}>Se borra</div>
            <div style={cuerpo}>
              • Acceso, perfil y {plural(rev.conteos.direcciones, 'dirección guardada', 'direcciones guardadas')}.<br />
              {rev.conteos.fotos > 0 && <>• {plural(rev.conteos.fotos, 'archivo de fotos', 'archivos de fotos')} de reseñas.<br /></>}
              {rev.miembro && <>• Monedero: se cierra en 0 y el código queda reservado.
                {rev.miembro.disponibles > 0 && <> <strong>Pierde {puntosTexto(rev.miembro.disponibles)}.</strong></>}
                {rev.miembro.pendientes > 0 && <> <strong>Se cancelan {puntosTexto(rev.miembro.pendientes)} pendientes.</strong></>}
                {deuda > 0 && <> <strong style={{ color: '#B91C1C' }}>Debe {puntosTexto(deuda)}.</strong></>}</>}
            </div>
          </div>
          <div style={tarjeta}>
            <div style={cabecera}>Se conserva</div>
            <div style={cuerpo}>
              • {plural(rev.conteos.pedidos, 'pedido de la cuenta', 'pedidos de la cuenta')} y {plural(rev.conteos.pedidos_invitado, 'de invitado', 'de invitado')} con su correo, sin liga a la cuenta ni token de acceso. Incluyen {plural(rev.conteos.facturas, 'factura emitida', 'facturas emitidas')}.<br />
              • {plural(rev.conteos.resenas, 'reseña', 'reseñas')}{rev.conteos.resenas > 0 ? ' como “Cliente de Vitalora”, salvo que marques borrarlas. Lee que el texto no tenga datos personales:' : '.'}
              {resenas.map(r => <div key={r.id} style={{ margin: '8px 0 0', padding: '8px 12px', background: '#FAFAF7', borderRadius: '5px' }}>{r.estrellas} ★ {r.titulo && <strong>{r.titulo} · </strong>}{r.comentario}</div>)}
            </div>
          </div>

          {rev.bloqueos.length === 0 && (
            <div style={tarjeta}>
              <div style={cabecera}>Eliminar la cuenta</div>
              <div style={{ ...cuerpo, display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label htmlFor="cta-fecha" style={{ fontWeight: 600 }}>Fecha en que la persona lo pidió</label>
                  <input id="cta-fecha" type="date" value={fecha} max={hoyMx()} onChange={e => setFecha(e.target.value)} disabled={ocupado} style={campo} />
                </div>
                <label style={casilla}><input id="cta-identidad" type="checkbox" checked={identidad} disabled={ocupado} onChange={e => setIdentidad(e.target.checked)} /> Verifiqué la identidad de la persona y que la solicitud es suya.</label>
                {rev.conteos.resenas > 0 && <label style={casilla}><input id="cta-resenas" type="checkbox" checked={borrarResenas} disabled={ocupado} onChange={e => setBorrarResenas(e.target.checked)} /> La persona pidió borrar también sus reseñas.</label>}
                {deuda > 0 && <label style={{ ...casilla, color: '#B91C1C' }}><input id="cta-condonar" type="checkbox" checked={condonar} disabled={ocupado} onChange={e => setCondonar(e.target.checked)} /> Condonar la deuda de {puntosTexto(deuda)}. Queda registrado.</label>}
                <div>
                  <label htmlFor="cta-correo" style={{ fontWeight: 600 }}>Escribe el correo de la cuenta para confirmar</label>
                  <input id="cta-correo" value={correo} onChange={e => setCorreo(e.target.value)} disabled={ocupado} autoComplete="off" spellCheck={false} style={campo} />
                </div>
                <button onClick={eliminar} disabled={!listo || ocupado} style={boton(listo && !ocupado)}>{ocupado ? 'Eliminando…' : 'Eliminar cuenta definitivamente'}</button>
              </div>
            </div>
          )}
        </>
      )}
    </div>
  )
}
