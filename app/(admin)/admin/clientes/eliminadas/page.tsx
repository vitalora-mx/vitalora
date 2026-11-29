'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { entero, fechaRewards } from '@/components/admin/rewards-textos'

interface Cuenta {
  id: number; fecha_solicitud: string; eliminada_at: string; admin_email: string; rewards_miembro_id: number | null
  pedidos_conservados: number; resenas_conservadas: number; resenas_borradas: number; direcciones_borradas: number
  puntos_perdidos: number; pendientes_cancelados: number; deuda_condonada: number; fotosPendientes: number
}

// La fecha de solicitud es un día sin hora: se muestra tal cual, sin convertir de zona horaria
const dia = (f: string) => f.split('-').reverse().join('/')

export default function CuentasEliminadasPage() {
  const [cuentas, setCuentas] = useState<Cuenta[] | null>(null)
  const [aviso, setAviso] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const enCurso = useRef(false)

  const cargar = useCallback(async () => {
    try {
      const r = await fetch('/api/admin/clientes/eliminadas', { cache: 'no-store' })
      const d = await r.json().catch(() => ({}))
      if (r.ok) setCuentas(d.cuentas)
      else setAviso(d.error || 'No se pudo cargar la lista.')
    } catch { setAviso('Error de conexión.') }
  }, [])

  useEffect(() => {
    const t = setTimeout(cargar, 0)
    return () => clearTimeout(t)
  }, [cargar])

  async function reintentar(folio: number) {
    if (enCurso.current) return
    enCurso.current = true; setOcupado(true); setAviso('')
    try {
      const r = await fetch('/api/admin/clientes/eliminadas', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ folio }) })
      const d = await r.json().catch(() => ({}))
      setAviso(!r.ok ? d.error || 'No se pudieron borrar las fotos.' : d.fotosPendientes === 0 ? `Folio ${folio}: fotos borradas.` : `Folio ${folio}: quedan ${entero(d.fotosPendientes)} por borrar.`)
    } catch { setAviso('Error de conexión.') }
    await cargar()
    enCurso.current = false; setOcupado(false)
  }

  return (
    <div style={{ padding: '32px', maxWidth: '900px' }}>
      <Link href="/admin/clientes" style={{ fontSize: '12px', color: '#8B7530', textDecoration: 'none' }}>← Clientes</Link>
      <h1 style={{ fontFamily: "'Italiana', serif", fontSize: '32px', color: '#0E0E0E', lineHeight: 1.1, margin: '10px 0 8px' }}>Cuentas eliminadas</h1>
      <p style={{ fontSize: '13px', color: '#6B6B6B', marginBottom: '24px' }}>Registro sin nombre, correo ni teléfono. No se puede editar ni borrar.</p>
      {aviso && <p role="status" style={{ fontSize: '13px', marginBottom: '16px', color: '#8B6914' }}>{aviso}</p>}
      <div style={{ background: '#fff', border: '1px solid #E8E4DA', borderRadius: '8px' }}>
        {cuentas === null && !aviso && <p style={{ padding: '40px', textAlign: 'center', fontSize: '13px', color: '#8A8A8A' }}>Cargando…</p>}
        {cuentas?.length === 0 && <p style={{ padding: '40px', textAlign: 'center', fontSize: '13px', color: '#8A8A8A' }}>Todavía no se ha eliminado ninguna cuenta.</p>}
        {cuentas?.map(c => (
          <div key={c.id} style={{ padding: '16px 20px', borderBottom: '1px solid #F0EDE5', fontSize: '13px', color: '#2C2C2C', lineHeight: 1.7, overflowWrap: 'anywhere' }}>
            <strong>Folio {c.id}</strong> · solicitada el {dia(c.fecha_solicitud)} · eliminada el {fechaRewards(c.eliminada_at, true)} por {c.admin_email}
            <div style={{ color: '#6B6B6B' }}>
              Pedidos conservados: {entero(c.pedidos_conservados)} · direcciones borradas: {entero(c.direcciones_borradas)} · reseñas conservadas: {entero(c.resenas_conservadas)}, borradas: {entero(c.resenas_borradas)}
            </div>
            {c.rewards_miembro_id && (
              <div style={{ color: '#6B6B6B' }}>
                <Link href={`/admin/rewards/${c.rewards_miembro_id}`} style={{ color: '#8B7530' }}>Monedero cerrado</Link>
                {' · '}puntos perdidos: {entero(c.puntos_perdidos)} · pendientes cancelados: {entero(c.pendientes_cancelados)} · deuda condonada: {entero(c.deuda_condonada)}
              </div>
            )}
            {c.fotosPendientes > 0 && (
              <div style={{ marginTop: '6px', color: '#B45309' }}>
                Fotos por borrar: {entero(c.fotosPendientes)}{' '}
                <button onClick={() => reintentar(c.id)} disabled={ocupado} style={{ marginLeft: '8px', padding: '4px 12px', border: '1px solid #E8D5B0', borderRadius: '5px', background: '#FFF9F0', color: '#8B6914', cursor: 'pointer', fontFamily: 'inherit', fontSize: '12px', fontWeight: 600 }}>{ocupado ? 'Borrando…' : 'Reintentar'}</button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
