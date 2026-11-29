import { NextRequest, NextResponse } from 'next/server'
import { requireCliente } from '@/lib/cliente-auth'
import { REWARDS_LANZADO, miembroPorUsuario, saldoDe } from '@/lib/rewards'
import { liberarPuntosDePedidosSinPago } from '@/lib/rewards-canje'
import { abandonarPendientesConPuntosDelUsuario, vencerTransferenciasConPuntosDelUsuario } from '@/lib/abandonados'
import { leerInterruptores } from '@/lib/rewards-interruptores'
import { apartadosDe, apartadoVisible, esReemplazable } from '@/lib/rewards-apartados'

// GET — saldo del Monedero Rewards para la caja de puntos del checkout.
// Antes de responder libera los puntos de pedidos propios que ya no se van a pagar.
// { miembro: false } | { miembro: true, activo, disponibles, reutilizables, apartados }
// reutilizables: puntos apartados en pedidos propios sin pagar que un pedido nuevo puede volver a usar
export async function GET(req: NextRequest) {
  if (!REWARDS_LANZADO) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  const auth = await requireCliente(req)
  if (!auth.ok) return auth.response

  try {
    const miembro = await miembroPorUsuario(auth.cliente.id)
    if (!miembro) return NextResponse.json({ miembro: false })
    await abandonarPendientesConPuntosDelUsuario(auth.cliente.id)
    await vencerTransferenciasConPuntosDelUsuario(auth.cliente.id)
    await liberarPuntosDePedidosSinPago(auth.cliente.id)
    const [saldo, apartados, partes] = await Promise.all([saldoDe(miembro.id), apartadosDe(auth.cliente.id), leerInterruptores()])
    return NextResponse.json({
      miembro: true, activo: miembro.estado === 'activo', disponibles: saldo.disponibles,
      usoPausado: !partes.puntos,
      reutilizables: apartados.filter(esReemplazable).reduce((s, a) => s + a.puntos, 0),
      apartados: apartados.map(apartadoVisible),
    })
  } catch (e) {
    console.error('Error consultando saldo Rewards:', e)
    return NextResponse.json({ error: 'No pudimos consultar tus puntos.' }, { status: 500 })
  }
}
