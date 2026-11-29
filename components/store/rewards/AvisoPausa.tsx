// Aviso de partes de Rewards en pausa (freno de emergencia): página /rewards y Mi cuenta → Rewards.
// Las inscripciones solo importan en /rewards (centrado).
export default function AvisoPausa({ partes, centrado = false }: {
  partes?: { inscripciones: boolean; codigos: boolean; puntos: boolean }
  centrado?: boolean
}) {
  if (!partes) return null
  const pausadas = [
    ...(centrado && !partes.inscripciones ? ['las inscripciones'] : []),
    ...(!partes.codigos ? ['el uso de códigos Rewards'] : []),
    ...(!partes.puntos ? ['el uso de puntos'] : []),
  ]
  if (!pausadas.length) return null
  const lista = pausadas.length === 1 ? pausadas[0] : `${pausadas.slice(0, -1).join(', ')} y ${pausadas[pausadas.length - 1]}`
  return (
    <div role="status" style={{ padding: '14px 16px', background: '#FFF7E6', border: '1px solid #F0D9A0', borderRadius: centrado ? 0 : '8px', fontSize: '14px', color: '#7A5A10', lineHeight: 1.6, textAlign: centrado ? 'center' : 'left' }}>
      Por ahora {pausadas.length === 1 && pausadas[0] !== 'las inscripciones' ? 'está' : 'están'} en pausa {lista}. Tus puntos y tus pedidos ya creados no cambian.
    </div>
  )
}
