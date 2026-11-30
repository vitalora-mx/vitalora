// ============================================================
// Cómo ve el cliente su pedido en Mi cuenta → Mis pedidos (sin secretos: corre en el navegador).
// Los nombres internos de los estados nunca se muestran.
// ============================================================
import { linkRastreo } from '@/lib/guia-cliente'

export interface PedidoCliente {
  estado: string
  canceladoPorCliente?: boolean   // lo canceló con su botón (el servidor nunca manda quién fue)
  numero_guia?: string | null
  paqueteria?: string | null
  guia_url_rastreo?: string | null
  envio_estado?: string | null
  entregado_at?: string | null
}

const ESTADOS: Record<string, { texto: string; color: string }> = {
  pendiente: { texto: 'Pendiente de pago', color: '#B45309' },
  esperando_comprobante: { texto: 'Esperando tu comprobante', color: '#B45309' },
  comprobante_en_revision: { texto: 'Comprobante en revisión', color: '#B45309' },
  comprobante_rechazado: { texto: 'Necesitamos otro comprobante', color: '#B91C1C' },
  revision_monto: { texto: 'Pago en revisión', color: '#B45309' },
  pagado: { texto: 'Pago confirmado', color: '#1D63A8' },
  preparando: { texto: 'En preparación', color: '#1D63A8' },
  enviado: { texto: 'Enviado', color: '#4A6B4A' },
  entregado: { texto: 'Entregado', color: '#237A23' },
  cancelado: { texto: 'Cancelado', color: '#B91C1C' },
  cancelado_sin_pago: { texto: 'Cancelado: no recibimos el pago', color: '#B91C1C' },
  reembolso_parcial: { texto: 'Reembolso parcial', color: '#666666' },
  reembolsado: { texto: 'Reembolsado', color: '#666666' },
}
const CANCELADOS = ['cancelado', 'cancelado_sin_pago']

// Llegó a la sucursal y falta recogerlo (el pedido ya está como 'entregado' en la base)
const enSucursal = (p: PedidoCliente) => p.envio_estado === 'delivered_to_branch'

export function estadoPedidoCliente(p: PedidoCliente): { texto: string; color: string } {
  if (p.estado === 'cancelado_sin_pago' && p.canceladoPorCliente) return ESTADOS.cancelado
  if (p.estado === 'entregado' && enSucursal(p)) return { texto: 'En sucursal', color: ESTADOS.enviado.color }
  return Object.hasOwn(ESTADOS, p.estado) ? ESTADOS[p.estado] : { texto: 'En proceso', color: '#666666' }
}

// Botón "Escribir reseña": solo con el pedido ya entregado (también si después tuvo un reembolso
// parcial), no mientras espera en la sucursal.
export function puedeResenar(p: PedidoCliente): boolean {
  if (enSucursal(p)) return false
  return p.estado === 'entregado' || (p.estado === 'reembolso_parcial' && !!p.entregado_at)
}

// Datos del envío; null si no hay guía o el pedido se canceló (aunque conserve una guía vieja)
export function envioCliente(p: PedidoCliente): { guia: string; paqueteria: string | null; texto: string | null; enlace: string | null } | null {
  const guia = (p.numero_guia || '').trim()
  if (!guia || CANCELADOS.includes(p.estado)) return null
  const paqueteria = (p.paqueteria || '').trim() || null
  const enlace = p.guia_url_rastreo && /^https:\/\//.test(p.guia_url_rastreo) ? p.guia_url_rastreo
    : paqueteria ? linkRastreo(paqueteria, guia) // guía manual: el mismo enlace del correo
    : null
  return { guia, paqueteria, texto: textoEnvio(p), enlace }
}

function textoEnvio(p: PedidoCliente): string {
  if (enSucursal(p)) return 'En sucursal, listo para recoger'
  if (p.estado === 'entregado' || p.envio_estado === 'delivered') {
    return p.entregado_at
      ? 'Entregado el ' + new Date(p.entregado_at).toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' }).replace('.', '')
      : 'Entregado'
  }
  if (p.envio_estado === 'delivery_attempt') return 'Intento de entrega'
  if (p.estado === 'enviado') return 'En camino'
  return 'Guía generada'
}
