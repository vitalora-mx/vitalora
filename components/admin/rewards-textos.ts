// Textos y formatos de Admin › Rewards (sin nada secreto: los usan las páginas).

export const entero = (n: number) => Number(n || 0).toLocaleString('es-MX')
export const puntosTexto = (n: number) => `${entero(n)} ${Math.abs(n) === 1 ? 'punto' : 'puntos'}`
export const fechaRewards = (iso: string | null, hora = false) => iso
  ? new Date(iso).toLocaleString('es-MX', { day: 'numeric', month: 'short', year: 'numeric', ...(hora ? { hour: '2-digit', minute: '2-digit' } : {}), timeZone: 'America/Mexico_City' })
  : '—'

export const ESTADOS_MIEMBRO: Record<string, { nombre: string; color: string; bg: string }> = {
  activo: { nombre: 'Activo', color: '#3A7A3A', bg: 'rgba(58,138,58,0.12)' },
  suspendido: { nombre: 'Suspendido', color: '#B45309', bg: 'rgba(180,83,9,0.12)' },
  eliminado: { nombre: 'Eliminado', color: '#6B6B6B', bg: '#F0EDE5' },
}

export const TIPOS_MOVIMIENTO: Record<string, string> = {
  ganancia: 'Ganancia', canje: 'Uso de puntos', devolucion_canje: 'Devolución de puntos',
  ajuste: 'Ajuste por reembolso', ajuste_manual: 'Ajuste manual', cierre: 'Cierre de cuenta',
}

export const ALERTAS_REWARDS: Record<string, (n: number) => string> = {
  saldo_negativo: n => `saldo negativo: debe ${puntosTexto(n)}`,
  misma_direccion: n => `${entero(n)} pedidos a la misma dirección con correos distintos:`,
  mismo_telefono: n => `${entero(n)} pedidos con el mismo teléfono y correos distintos:`,
  telefono_del_miembro: n => `su teléfono aparece en ${n === 1 ? '1 pedido' : `${entero(n)} pedidos`} con su código que no ${n === 1 ? 'es' : 'son'} de su cuenta:`,
  reembolsos: n => `${entero(n)} pedidos con su código cancelados o reembolsados:`,
  compras_propias: n => `${entero(n)} compras propias, la mayoría de sus pedidos (está permitido, solo informa):`,
}
