// Línea con enlace al Aviso de Privacidad para formularios que reciben datos (contacto, ayuda,
// facturación, chat con Lora y reseñas). Abre en otra pestaña para no perder lo escrito.
export default function EnlaceAviso({ estilo }: { estilo?: React.CSSProperties }) {
  return (
    <p style={{ margin: '14px 0 0', fontSize: '12px', color: '#6B6B6B', lineHeight: 1.6, textAlign: 'center', ...estilo }}>
      Usamos tus datos conforme a nuestro{' '}
      <a href="/privacidad" target="_blank" rel="noopener" style={{ color: '#8B7530', fontWeight: 600, textDecoration: 'underline' }}>Aviso de Privacidad</a>.
    </p>
  )
}
