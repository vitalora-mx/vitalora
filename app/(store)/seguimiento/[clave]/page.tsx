// /seguimiento/[clave] — seguimiento del envío sin cuenta (enlace del correo de guía).
// Solo muestra número de pedido, paquetería, guía y pasos: nunca nombre, dirección, productos ni montos.
// Sin indexar y sin Referer (la clave no viaja a la página de la paquetería).
import type { Metadata } from 'next'
import Link from 'next/link'
import Header from '@/components/store/Header'
import Footer from '@/components/store/Footer'
import LineaTiempoEnvio from '@/components/LineaTiempoEnvio'
import { metadatosPagina } from '@/lib/compartir'
import { vistaPorClave } from '@/lib/seguimiento'

export const metadata: Metadata = { ...metadatosPagina({ titulo: 'Seguimiento de tu envío', ruta: '/seguimiento' }), referrer: 'no-referrer' }

const etiqueta: React.CSSProperties = { fontSize: '11px', letterSpacing: '0.15em', textTransform: 'uppercase', color: '#888', marginBottom: '4px' }

export default async function SeguimientoPage({ params }: { params: Promise<{ clave: string }> }) {
  const { clave } = await params
  const vista = await vistaPorClave(clave)

  return (
    <main style={{ background: 'var(--bg-cream)' }}>
      <Header />
      <div style={{ maxWidth: '520px', margin: '0 auto', padding: 'clamp(32px, 6vw, 60px) 16px' }}>
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{ fontSize: '11px', letterSpacing: '0.3em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: '12px' }}>Envío</div>
          <h1 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: 'clamp(30px, 6vw, 40px)', color: 'var(--black)', margin: 0 }}>Seguimiento de tu envío</h1>
        </div>

        {vista ? (
          <div style={{ background: 'white', border: '1px solid #E5E5E5', borderRadius: '12px', padding: 'clamp(20px, 5vw, 32px)' }}>
            <div style={{ display: 'grid', gap: '16px', marginBottom: '20px' }}>
              <div>
                <div style={etiqueta}>Pedido</div>
                <div style={{ fontSize: '16px', fontWeight: 600, color: '#111' }}>{vista.numeroPedido}</div>
              </div>
              <div>
                <div style={etiqueta}>Paquetería</div>
                <div style={{ fontSize: '16px', fontWeight: 600, color: '#111' }}>{vista.paqueteria || '—'}</div>
              </div>
              <div>
                <div style={etiqueta}>Número de guía</div>
                <div style={{ fontSize: '18px', fontWeight: 700, color: '#111', fontFamily: 'monospace', letterSpacing: '0.04em', overflowWrap: 'anywhere' }}>{vista.guia}</div>
              </div>
            </div>
            {vista.enlace && (
              <a href={vista.enlace} target="_blank" rel="noopener noreferrer" style={{ display: 'block', textAlign: 'center', background: 'var(--black)', color: 'var(--gold)', textDecoration: 'none', padding: '14px 20px', borderRadius: '4px', fontSize: '14px', fontWeight: 600, letterSpacing: '0.04em', marginBottom: '28px' }}>
                Rastrear en {vista.paqueteria || 'la paquetería'}
              </a>
            )}
            <div style={{ borderTop: '1px solid #EEE', paddingTop: '24px' }}>
              <LineaTiempoEnvio linea={vista.linea} paqueteria={vista.paqueteria} orientacion="vertical" />
            </div>
          </div>
        ) : (
          <div style={{ background: 'white', border: '1px solid #E5E5E5', borderRadius: '12px', padding: 'clamp(20px, 5vw, 32px)', textAlign: 'center' }}>
            <p style={{ fontSize: '16px', fontWeight: 600, color: '#111', margin: '0 0 8px' }}>Este enlace no está disponible</p>
            <p style={{ fontSize: '14px', color: 'var(--text-muted)', lineHeight: 1.7, margin: '0 0 20px' }}>
              Puede que esté mal copiado o que ya haya caducado. Te podemos mandar uno nuevo al correo de tu compra.
            </p>
            <Link href="/seguimiento" style={{ display: 'inline-block', background: 'var(--black)', color: 'var(--gold)', textDecoration: 'none', padding: '12px 24px', borderRadius: '4px', fontSize: '14px', fontWeight: 600 }}>
              Pedir un enlace nuevo
            </Link>
          </div>
        )}

        <p style={{ textAlign: 'center', fontSize: '13px', color: 'var(--text-muted)', marginTop: '24px' }}>
          ¿Dudas? <a href="mailto:hola@vitalora.com.mx" style={{ color: 'var(--gold)' }}>hola@vitalora.com.mx</a>
        </p>
      </div>
      <Footer />
    </main>
  )
}
