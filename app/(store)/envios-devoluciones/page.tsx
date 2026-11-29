'use client'

import Header from '@/components/store/Header'
import Footer from '@/components/store/Footer'
import Link from 'next/link'
import { useIsMobile } from '@/hooks/useIsMobile'
import { REWARDS_LANZADO } from '@/lib/rewards-config'

const secciones = [
  { titulo: '1. Cobertura de envíos', contenido: 'Realizamos envíos a cualquier dirección dentro de la República Mexicana a través de paqueterías nacionales (Estafeta, DHL, FedEx o Paquetexpress), según la zona de entrega. No realizamos envíos internacionales.' },
  { titulo: '2. Costos de envío', contenido: 'Compras menores a $1,000 MXN: costo de envío de $99 MXN. Compras iguales o mayores a $1,000 MXN: envío gratuito a cualquier parte de México, excepto zonas extendidas, que tienen un cargo adicional de $200 MXN (ver «Envíos a zonas extendidas»).' },
  { titulo: 'Envíos a zonas extendidas', contenido: 'Algunas localidades están fuera de las rutas habituales de las paqueterías (por ejemplo, comunidades rurales, rancherías o zonas de difícil acceso). A esto se le llama zona extendida, y la paquetería cobra un recargo por llegar ahí. Si tu código postal está en zona extendida, se agrega un cargo adicional de $200 MXN, incluso en compras con envío gratis, y la entrega puede tardar algunos días más. El cargo se muestra en el checkout antes de pagar y se incluye en el total de tu compra.' },
  { titulo: '3. Tiempos de entrega', contenido: 'El tiempo estimado de entrega es de 3 a 7 días hábiles a partir de la confirmación del pago. Los tiempos pueden variar en zonas rurales o extendidas. Los días hábiles no incluyen sábados, domingos ni días festivos.' },
  { titulo: '4. Seguimiento del pedido', contenido: 'Una vez enviado el pedido, el comprador recibirá un correo electrónico con el número de guía de rastreo. El estado del pedido y número de guía también estarán disponibles en la sección "Mis Pedidos" de la cuenta del usuario.' },
  { titulo: '5. Cambio de dirección', contenido: 'No es posible modificar la dirección de envío una vez generada la guía. Antes de eso, escríbenos a hola@vitalora.com.mx con tu número de pedido y la dirección correcta. Si necesitas cancelar tu pedido, escríbenos antes de que sea enviado; si el pedido ya fue entregado a la paquetería, los costos de envío no serán reembolsables.' },
  { titulo: '6. Paquete no entregado', contenido: 'Si la paquetería no puede entregar el paquete por datos incorrectos o incompletos: el costo de envío no será reembolsable. Se realizará el reembolso del producto una vez que la paquetería autorice la devolución.' },
  { titulo: '7. Paquete marcado como entregado pero no recibido', contenido: 'Cuando la paquetería marca un pedido como entregado, en la mayoría de los casos otra persona lo recibió en tu nombre. Antes que nada, te pedimos verificar: si vives en privada, fraccionamiento o edificio, con el guardia, la caseta, la recepción o la administración; con familiares, vecinos o compañeros de trabajo que pudieron recibirlo por ti; alrededor de tu domicilio (puerta, cochera, buzón o algún lugar protegido donde pudieron dejarlo), y en el rastreo de tu guía: si indica que se entregó en sucursal, deberás recogerlo ahí. Si aun así no lo localizas, comunícate directamente con la paquetería con tu número de guía y levanta un reporte; como destinatario, solo tú puedes hacerlo. Con gusto te compartimos los datos del envío que necesites; escríbenos a hola@vitalora.com.mx. Si aun así no aparece, escríbenos a hola@vitalora.com.mx con tu número de pedido y lo revisaremos contigo y con la paquetería.' + '\n\nLo anterior no limita los derechos que te otorga la Ley Federal de Protección al Consumidor.' },
  { titulo: '8. Política de devoluciones', contenido: 'Aceptamos devoluciones dentro de los 30 días naturales posteriores a la fecha de entrega, bajo las siguientes condiciones: el producto debe estar sin abrir y sin usar; debe estar en su empaque original y en perfectas condiciones; se debe contactar previamente a hola@vitalora.com.mx indicando el número de pedido y motivo de la devolución.' + '\n\nAdemás, conforme a la Ley Federal de Protección al Consumidor, puedes revocar tu compra sin responsabilidad dentro de los 5 días hábiles siguientes a la entrega, avisándonos a hola@vitalora.com.mx; te reintegramos el precio pagado, incluido el costo de envío original, sin descontarlo; el envío de retorno corre por tu cuenta.' },
  { titulo: '9. Proceso de devolución', contenido: 'Contactar a hola@vitalora.com.mx con tu número de pedido, fotos del producto (si aplica) y motivo de la devolución. Nuestro equipo evaluará la solicitud y te proporcionará instrucciones para el envío de retorno. Una vez recibido y verificado el producto, se procesará el reembolso.' },
  { titulo: '10. Reembolsos', contenido: 'Los reembolsos se procesan en un plazo de 5 a 10 días hábiles después de aprobada la devolución. Si pagaste con Mercado Pago, el reembolso se realiza al mismo método de pago; si pagaste por transferencia bancaria, se hace por transferencia a la cuenta (CLABE) que nos indiques. Producto dañado o incorrecto: reembolso completo incluyendo envío, o envío de producto de reemplazo sin costo. Revocación dentro de los 5 días hábiles siguientes a la entrega: reembolso completo incluyendo el envío original; el envío de retorno corre por cuenta del comprador. Devolución por arrepentimiento después de ese plazo: reembolso del producto, el costo de envío de retorno corre por cuenta del comprador. Paquete perdido en tránsito (antes de que la paquetería lo marque como entregado): reembolso completo incluyendo envío.' + (REWARDS_LANZADO ? ' Si usaste puntos Rewards, esa parte se devuelve en puntos a tu Monedero.' : '') },
  { titulo: '11. Productos no elegibles para devolución', contenido: 'No se aceptan devoluciones de: productos que hayan sido abiertos o usados; productos sin empaque original; productos dañados por mal uso del comprador; solicitudes realizadas después de 30 días naturales de la entrega.' + ' Estas condiciones aplican a devoluciones por arrepentimiento después del plazo de revocación de 5 días hábiles; no limitan tus derechos cuando el producto sea defectuoso o no corresponda a lo ofrecido.' },
]

export default function EnviosDevolucionesPage() {
  const isMobile = useIsMobile()
  return (
    <main style={{ background: 'var(--bg-cream)' }}>
      <Header />
      <div style={{ maxWidth: '800px', margin: '0 auto', padding: isMobile ? '32px 16px' : '60px 40px' }}>
        <div style={{ textAlign: 'center', marginBottom: '48px' }}>
          <div style={{ fontSize: '11px', letterSpacing: '0.3em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: '16px' }}>Legal</div>
          <h1 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: 'clamp(32px, 4vw, 48px)', color: 'var(--black)', marginBottom: '16px' }}>Política de Envíos y Devoluciones</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Última actualización: 29 de noviembre de 2026</p>
        </div>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginBottom: '48px', flexWrap: 'wrap' }}>
          <Link href="/terminos" style={{ padding: '8px 20px', border: '1px solid var(--line)', borderRadius: '100px', fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'none' }}>Términos y Condiciones</Link>
          <Link href="/privacidad" style={{ padding: '8px 20px', border: '1px solid var(--line)', borderRadius: '100px', fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'none' }}>Aviso de Privacidad</Link>
        </div>
        {secciones.map((s, i) => (
          <div key={i} style={{ marginBottom: '32px' }}>
            <h2 style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '22px', fontWeight: 600, color: 'var(--black)', marginBottom: '12px' }}>{s.titulo}</h2>
            <p style={{ fontSize: '15px', lineHeight: 1.9, color: 'var(--text-muted)', whiteSpace: 'pre-line', overflowWrap: 'anywhere' }}>{s.contenido}</p>
          </div>
        ))}
      </div>
      <Footer />
    </main>
  )
}
