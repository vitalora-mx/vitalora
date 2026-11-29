'use client'

import Link from 'next/link'
import Header from '@/components/store/Header'
import Footer from '@/components/store/Footer'
import { useIsMobile } from '@/hooks/useIsMobile'

const secciones = [
  { titulo: '1. Qué es Vitalora Rewards', contenido: 'Vitalora Rewards es un programa de recompensas de vitalora.com.mx, operado por VANGUARDIA IMPORTACIONES Y LOGISTICA DE MEXICO SA DE CV (en adelante "Vitalora"), con domicilio en Circuito Luna 103, Zirándaro, San Miguel de Allende, Guanajuato 37749, México. Cada participante recibe un código personal y un Monedero Rewards donde acumula puntos. Los puntos no son dinero: no tienen valor en efectivo, no se cambian por dinero, no se transfieren a otra persona y no son reembolsables en efectivo. Participar es gratuito.' },
  { titulo: '2. Quién puede participar', contenido: 'Pueden participar personas mayores de 18 años con una cuenta en vitalora.com.mx. Se permite un registro por persona y por número de teléfono (10 dígitos). Al inscribirse, el participante confirma que es mayor de edad y que sus datos son verdaderos, y acepta estos términos. Vitalora puede rechazar o suspender una inscripción con datos falsos o duplicados.' },
  { titulo: '3. Código personal', contenido: 'El código se asigna automáticamente al inscribirse y no se puede cambiar. Mientras la participación esté activa, cualquier persona puede usarlo, sin límite de usos y sin compra mínima, y obtiene 5% de descuento sobre el precio de los productos, redondeado al peso más cercano. El descuento no aplica al envío ni a cargos adicionales. El código no se combina con el descuento de primera compra ni con otros códigos o cupones. Usar un código Rewards no consume el descuento de primera compra.' },
  { titulo: '4. Cómo se ganan puntos', contenido: 'Por cada pedido pagado con su código, el participante recibe en puntos el 10% de lo pagado en productos, después del 5% de descuento y de los puntos usados en ese pedido, sin contar el envío ni cargos adicionales. El resultado se redondea hacia abajo al punto entero. El participante también gana puntos cuando usa su propio código. Un pedido no genera puntos si más del 50% del monto de productos, después del descuento, se paga con puntos.' },
  { titulo: '5. Puntos pendientes y acreditación', contenido: 'Los puntos de un pedido aparecen como pendientes cuando el pedido se paga y pasan a disponibles 15 días naturales después de que se registra la entrega del pedido. La entrega se registra con la información de la paquetería o, cuando esta no se recibe automáticamente, cuando Vitalora la confirma. Si el pedido se cancela o se reembolsa total o parcialmente antes de la acreditación, los puntos pendientes se cancelan o se reducen en proporción. Si ocurre después, se registra un ajuste que descuenta los puntos correspondientes y el saldo puede quedar en negativo. Con saldo en cero o negativo no se pueden usar puntos, y los que se ganen después cubren primero ese saldo. Un saldo negativo no obliga al participante a pagar dinero.' },
  { titulo: '6. Uso de los puntos', contenido: 'Cada punto equivale a $1 MXN de descuento sobre el precio de los productos, y con puntos se puede pagar hasta el total de los productos. Los puntos se pueden usar junto con el descuento de primera compra o con un cupón. No aplican al envío ni a cargos adicionales, como el de zona extendida, que se pagan aparte. Al crear un pedido, los puntos elegidos quedan apartados; si el pedido no se paga en el plazo de su método de pago, regresan al Monedero Rewards. Si el total del pedido queda en $0 MXN, se confirma sin pago adicional; un pedido pagado en su totalidad con puntos no genera puntos y no es facturable. En los demás pedidos, la factura cubre solo lo pagado con dinero.' },
  { titulo: '7. Cancelaciones y reembolsos', contenido: 'Si un pedido en el que se usaron puntos se cancela o se reembolsa, los puntos usados regresan al Monedero Rewards; en un reembolso parcial regresan en proporción a las piezas reembolsadas. La parte pagada con puntos se devuelve en puntos y la pagada con dinero, en dinero, conforme a los Términos y Condiciones de Vitalora.' },
  { titulo: '8. Vigencia de los puntos', contenido: 'Los puntos no vencen. Permanecen en el Monedero Rewards mientras exista la cuenta del participante y el programa siga vigente, conforme a la sección 12.' },
  { titulo: '9. Reglas para compartir el código', contenido: 'El participante puede compartir su código con personas que conoce y en sus propias redes sociales. No está permitido: a) hacerse pasar por Vitalora, por su personal o por un representante oficial; b) usar el nombre, el logotipo o las imágenes de marca de Vitalora en publicidad pagada sin permiso por escrito; c) enviar mensajes masivos o no solicitados (spam); d) publicar el código en sitios, aplicaciones o listas de cupones; e) prometer resultados médicos, o atribuir a los productos propiedades para curar, tratar o prevenir enfermedades; f) publicar información falsa o engañosa sobre los productos, los precios o el programa; g) simular compras o crear cuentas para obtener puntos. Mencionar a Vitalora y mostrar sus productos en publicaciones propias no pagadas está permitido.' },
  { titulo: '10. Suspensión', contenido: 'Vitalora puede suspender la participación cuando haya indicios de datos falsos, cuentas duplicadas, compras simuladas, fraude o incumplimiento de estos términos. Durante la suspensión el código no funciona, no se pueden usar los puntos, los puntos pendientes no se acreditan y los pedidos que se paguen con el código no generan puntos. Si la participación se reactiva, los puntos disponibles y pendientes que ya existían se conservan. Vitalora puede cancelar los puntos obtenidos de forma indebida. El participante puede pedir la revisión de su caso en hola@vitalora.com.mx.' },
  { titulo: '11. Eliminación de la cuenta', contenido: 'El participante puede pedir la eliminación de su cuenta en hola@vitalora.com.mx. Al eliminarse, su Monedero Rewards se cierra, los puntos disponibles se pierden y los pendientes se cancelan; su código queda fuera de uso y no se asigna a otra persona. Las devoluciones o reembolsos posteriores no reactivan el Monedero ni restituyen puntos. Los pedidos en curso y otros asuntos pendientes deben resolverse antes. Un saldo negativo no impide ejercer los derechos sobre sus datos personales.' },
  { titulo: '12. Terminación del programa', contenido: 'Vitalora puede terminar el programa avisando con al menos 30 días naturales de anticipación, por correo electrónico a los participantes y en vitalora.com.mx/rewards. Durante ese plazo los participantes podrán usar sus puntos disponibles, incluidos los pendientes que se acrediten antes de la fecha de terminación. Desde la fecha del aviso dejan de aceptarse inscripciones y los pedidos nuevos dejan de generar puntos. En la fecha de terminación, los puntos no usados se cancelan sin valor en efectivo.' },
  { titulo: '13. Cambios a estos términos', contenido: 'Vitalora puede modificar estos términos. Los cambios se publicarán en esta página con su fecha y, si afectan la forma de ganar o usar puntos, se avisarán por correo electrónico con al menos 15 días naturales de anticipación. Los cambios no reducen los puntos que ya estén disponibles ni se aplican a pedidos pagados antes de su entrada en vigor.' },
  { titulo: '14. Datos personales', contenido: 'Para administrar el programa, Vitalora trata el teléfono del participante, su confirmación de mayoría de edad, cómo se enteró del programa, la fecha en que aceptó estos términos, su código y el historial de su Monedero Rewards, conforme al Aviso de Privacidad. El participante no recibe los datos de quienes compran con su código.' },
  { titulo: '15. Legislación y contacto', contenido: 'Estos términos se rigen por las leyes de los Estados Unidos Mexicanos, sin perjuicio de los derechos del consumidor. Para cualquier duda, escribe a hola@vitalora.com.mx, de lunes a viernes de 9:00 AM a 6:00 PM (hora del centro de México).' },
]

export default function TerminosRewardsPage() {
  const isMobile = useIsMobile()
  return (
    <main style={{ background: 'var(--bg-cream)' }}>
      <Header />
      <div style={{ maxWidth: '800px', margin: '0 auto', padding: isMobile ? '32px 16px' : '60px 40px' }}>
        <div style={{ textAlign: 'center', marginBottom: '48px' }}>
          <div style={{ fontSize: '11px', letterSpacing: '0.3em', textTransform: 'uppercase', color: 'var(--gold)', marginBottom: '16px' }}>Vitalora Rewards</div>
          <h1 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: 'clamp(32px, 4vw, 48px)', color: 'var(--black)', marginBottom: '16px' }}>Términos del programa</h1>
          <p style={{ fontSize: '13px', color: 'var(--text-muted)' }}>Última actualización: 29 de noviembre de 2026</p>
        </div>
        <div style={{ display: 'flex', gap: '12px', justifyContent: 'center', marginBottom: '48px', flexWrap: 'wrap' }}>
          <Link href="/rewards" style={{ padding: '8px 20px', border: '1px solid var(--line)', borderRadius: '100px', fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'none' }}>Vitalora Rewards</Link>
          <Link href="/terminos" style={{ padding: '8px 20px', border: '1px solid var(--line)', borderRadius: '100px', fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'none' }}>Términos y Condiciones</Link>
          <Link href="/privacidad" style={{ padding: '8px 20px', border: '1px solid var(--line)', borderRadius: '100px', fontSize: '12px', color: 'var(--text-muted)', textDecoration: 'none' }}>Aviso de Privacidad</Link>
        </div>
        {secciones.map((s, i) => (
          <div key={i} style={{ marginBottom: '32px' }}>
            <h2 style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '22px', fontWeight: 600, color: 'var(--black)', marginBottom: '12px' }}>{s.titulo}</h2>
            <p style={{ fontSize: '15px', lineHeight: 1.9, color: 'var(--text-muted)' }}>{s.contenido}</p>
          </div>
        ))}
      </div>
      <Footer />
    </main>
  )
}
