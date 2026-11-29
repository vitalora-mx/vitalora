// Aviso de privacidad simplificado (LFPDPPP art. 16 fr. II: identidad y domicilio, datos, finalidades
// y cómo limitar su uso) y aceptación de términos. Se muestra al crear cuenta y en el checkout.
// Los enlaces abren en otra pestaña para no perder el formulario.
const enlace: React.CSSProperties = { color: '#8B7530', fontWeight: 600, textDecoration: 'underline' }

const TEXTO = {
  cuenta: {
    accion: 'Al crear tu cuenta',
    datos: 'Trataremos tu nombre, tu correo, tus datos de acceso y los que agregues a tu cuenta y a tus pedidos (teléfono, direcciones, datos de facturación y de pago por transferencia).',
    uso: 'Los usamos para crear y administrar tu cuenta, procesar tus pedidos, pagos, envíos, facturas y devoluciones, y atenderte.',
  },
  compra: {
    accion: 'Al continuar con tu compra',
    datos: 'Trataremos tu nombre, tu correo, tu teléfono, tu dirección de envío, los datos de tu pedido y, en su caso, tus datos de facturación y tu comprobante de transferencia. No recibimos los datos de tu tarjeta.',
    uso: 'Los usamos para procesar tu pedido, pago, envío, factura y devoluciones, y atenderte.',
  },
}

export default function AvisoPrivacidadCorto({ para }: { para: keyof typeof TEXTO }) {
  const t = TEXTO[para]
  return (
    <div style={{ marginTop: '16px', fontSize: '12px', color: '#6B6B6B', lineHeight: 1.6, textAlign: 'center' }}>
      <p style={{ margin: 0 }}>
        {t.accion} aceptas los{' '}
        <a href="/terminos" target="_blank" rel="noopener" style={enlace}>Términos y Condiciones</a>
        {' '}y confirmas que leíste el{' '}
        <a href="/privacidad" target="_blank" rel="noopener" style={enlace}>Aviso de Privacidad</a>.
      </p>
      <details style={{ marginTop: '8px', textAlign: 'left' }}>
        <summary style={{ cursor: 'pointer', textAlign: 'center' }}>Aviso de privacidad simplificado</summary>
        <p style={{ margin: '8px 0 0' }}>
          VANGUARDIA IMPORTACIONES Y LOGISTICA DE MEXICO SA DE CV, con domicilio en Circuito Luna 103, Zirándaro, San Miguel de Allende, Guanajuato 37749, México, es responsable de tus datos personales. {t.datos} No solicitamos datos sensibles. {t.uso} De forma adicional, y solo si no te opones, para enviarte promociones y hacer estadísticas. Puedes oponerte o limitar su uso en cualquier momento escribiendo a hola@vitalora.com.mx. Consulta el aviso integral en vitalora.com.mx/privacidad.
        </p>
      </details>
    </div>
  )
}
