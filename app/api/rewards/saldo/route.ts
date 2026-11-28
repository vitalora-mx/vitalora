import { NextRequest, NextResponse } from 'next/server'
import { requireCliente } from '@/lib/cliente-auth'
import { REWARDS_VISIBLE, miembroPorUsuario, saldoDe } from '@/lib/rewards'
import { liberarPuntosDePedidosSinPago } from '@/lib/rewards-canje'
import { abandonarPendientesConPuntosDelUsuario } from '@/lib/abandonados'

// GET — saldo del Monedero Rewards para la caja de puntos del checkout.
// Antes de responder libera los puntos de pedidos propios que ya no se van a pagar.
// { miembro: false } | { miembro: true, activo, disponibles }
export async function GET(req: NextRequest) {
  if (!REWARDS_VISIBLE) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  const auth = await requireCliente(req)
  if (!auth.ok) return auth.response

  try {
    const miembro = await miembroPorUsuario(auth.cliente.id)
    if (!miembro) return NextResponse.json({ miembro: false })
    await abandonarPendientesConPuntosDelUsuario(auth.cliente.id)
    await liberarPuntosDePedidosSinPago(auth.cliente.id)
    const saldo = await saldoDe(miembro.id)
    return NextResponse.json({ miembro: true, activo: miembro.estado === 'activo', disponibles: saldo.disponibles })
  } catch (e) {
    console.error('Error consultando saldo Rewards:', e)
    return NextResponse.json({ error: 'No pudimos consultar tus puntos.' }, { status: 500 })
  }
}
