// /seguimiento — "¿No encuentras tu correo?": pide correo y número de pedido y reenvía el
// enlace de seguimiento solo al correo de la compra (app/api/seguimiento/reenviar).
import Header from '@/components/store/Header'
import Footer from '@/components/store/Footer'
import { metadatosPagina } from '@/lib/compartir'
import FormReenvio from './FormReenvio'

export const metadata = metadatosPagina({ titulo: 'Seguimiento de tu envío', ruta: '/seguimiento' })

export default function SeguimientoReenvioPage() {
  return (
    <main style={{ background: 'var(--bg-cream)' }}>
      <Header />
      <div style={{ maxWidth: '520px', margin: '0 auto', padding: 'clamp(32px, 6vw, 60px) 16px' }}>
        <div style={{ textAlign: 'center', marginBottom: '28px' }}>
          <div style={{ fontSize: '11px', letterSpacing: '0.3em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: '12px' }}>Envío</div>
          <h1 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: 'clamp(30px, 6vw, 40px)', color: 'var(--black)', margin: '0 0 12px' }}>¿No encuentras tu correo?</h1>
          <p style={{ fontSize: '14px', color: 'var(--text-muted)', lineHeight: 1.7, margin: 0 }}>
            Te reenviamos el enlace de seguimiento al correo con el que hiciste tu compra.
          </p>
        </div>
        <FormReenvio />
        <p style={{ textAlign: 'center', fontSize: '13px', color: 'var(--text-muted)', marginTop: '24px', lineHeight: 1.7 }}>
          ¿Tienes cuenta? Tu envío también aparece en <a href="/cuenta?tab=pedidos" style={{ color: 'var(--gold)' }}>Mi cuenta → Mis pedidos</a>.
        </p>
      </div>
      <Footer />
    </main>
  )
}
