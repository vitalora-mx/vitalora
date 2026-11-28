import { NextRequest, NextResponse } from 'next/server'
import { requireCliente } from '@/lib/cliente-auth'
import { REWARDS_VISIBLE } from '@/lib/rewards'
import { permitirClave } from '@/lib/limites'
import { formatearNumeroPedido } from '@/lib/utils'
import { apartadosDe, vencido } from '@/lib/rewards-apartados'
import { cerrarPedidoSinPago, pagosDelPedido, mensajeNoCerrado } from '@/lib/abandonados'

// POST — botones del aviso de puntos apartados (Mi cuenta → Rewards y checkout).
// Body: { pedidoId, accion: 'completar' | 'cancelar' }. El pedido debe ser de la sesión.
//  - completar: { url } para seguir con el pago de ese pedido
//  - cancelar:  cancela el pedido sin pago y regresa los puntos al instante (sin correo)
export async function POST(req: NextRequest) {
  if (!REWARDS_VISIBLE) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  const auth = await requireCliente(req)
  if (!auth.ok) return auth.response

  try {
    const body = await req.json().catch(() => ({}))
    const pedidoId = Number(body?.pedidoId)
    const accion = body?.accion
    if (!Number.isInteger(pedidoId) || !['completar', 'cancelar'].includes(accion)) {
      return NextResponse.json({ error: 'Solicitud no válida.' }, { status: 400 })
    }
    if (!(await permitirClave(`rewards-apartados:${auth.cliente.id}`, 30, 100))) {
      return NextResponse.json({ error: 'Demasiados intentos. Espera unos minutos.' }, { status: 429 })
    }

    const pedido = (await apartadosDe(auth.cliente.id)).find(p => p.id === pedidoId)
    const numero = formatearNumeroPedido(pedidoId)
    if (!pedido) return NextResponse.json({ error: 'Este pedido ya no tiene puntos apartados.', actualizar: true }, { status: 409 })
    if (pedido.situacion !== 'pagar') {
      return NextResponse.json({ error: mensajeNoCerrado('conPago', pedidoId), actualizar: true }, { status: 409 })
    }

    if (accion === 'completar') {
      if (vencido(pedido)) return NextResponse.json({ error: `El plazo para pagar tu pedido ${numero} ya venció.`, actualizar: true }, { status: 409 })
      if (pedido.metodo === 'transferencia') {
        if (!pedido.token) return NextResponse.json({ error: 'No pudimos abrir tu pedido. Escríbenos a hola@vitalora.com.mx' }, { status: 409 })
        return NextResponse.json({ url: `/transferencia/${pedidoId}?t=${encodeURIComponent(pedido.token)}` })
      }
      // No abrir de nuevo el pago si Mercado Pago ya tiene uno (el aviso puede tardar en llegar)
      const pagos = await pagosDelPedido(pedidoId)
      if (pagos !== 'sinPago') return NextResponse.json({ error: mensajeNoCerrado(pagos, pedidoId), actualizar: true }, { status: 409 })
      if (!pedido.initPoint) return NextResponse.json({ error: 'No encontramos el enlace de pago. Cancela el pedido y vuelve a intentarlo.' }, { status: 409 })
      return NextResponse.json({ url: pedido.initPoint })
    }

    const r = await cerrarPedidoSinPago(pedidoId, 'cliente', auth.cliente.id)
    if (r.resultado !== 'cerrado') return NextResponse.json({ error: mensajeNoCerrado(r.resultado, pedidoId), actualizar: true }, { status: 409 })
    if (r.puntos <= 0) {
      return NextResponse.json({ error: `Cancelamos tu pedido ${numero}. Tus puntos tardarán un poco en regresar; si no los ves, escríbenos a hola@vitalora.com.mx`, actualizar: true }, { status: 409 })
    }
    return NextResponse.json({ ok: true, mensaje: `Cancelamos tu pedido ${numero} y regresamos ${r.puntos.toLocaleString('es-MX')} puntos a tu Monedero.` })
  } catch (e) {
    console.error('Error en puntos apartados:', e)
    return NextResponse.json({ error: 'No pudimos completar la acción. Intenta de nuevo.' }, { status: 500 })
  }
}
