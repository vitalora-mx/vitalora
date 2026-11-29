import { NextRequest, NextResponse } from 'next/server'
import { requireCliente } from '@/lib/cliente-auth'
import { REWARDS_LANZADO, miembroPorUsuario, saldoDe, historialDe } from '@/lib/rewards'
import { liberarPuntosDePedidosSinPago } from '@/lib/rewards-canje'
import { abandonarPendientesConPuntosDelUsuario, vencerTransferenciasConPuntosDelUsuario } from '@/lib/abandonados'
import { leerInterruptores } from '@/lib/rewards-interruptores'
import { apartadosDe, apartadoVisible } from '@/lib/rewards-apartados'

// GET — Monedero Rewards del cliente de la sesión.
// { miembro: null } si no está inscrito; si lo está: código, estado, saldo e historial.
// ?solo=miembro responde { miembro: true | false } sin nada más (¿se muestra la pestaña en Mi cuenta?).
// ?antesDe=<id> pide la siguiente página del historial (solo movimientos).
export async function GET(req: NextRequest) {
  if (!REWARDS_LANZADO) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })

  const auth = await requireCliente(req)
  if (!auth.ok) return auth.response

  try {
    const miembro = await miembroPorUsuario(auth.cliente.id)
    if (req.nextUrl.searchParams.get('solo') === 'miembro') return NextResponse.json({ miembro: !!miembro })
    if (!miembro) return NextResponse.json({ miembro: null })

    const antesDe = Number(req.nextUrl.searchParams.get('antesDe')) || null
    // Puntos apartados en pedidos propios que ya no se van a pagar: regresan antes de mostrar el saldo
    if (!antesDe) {
      await abandonarPendientesConPuntosDelUsuario(auth.cliente.id)
      await vencerTransferenciasConPuntosDelUsuario(auth.cliente.id)
      await liberarPuntosDePedidosSinPago(auth.cliente.id)
    }
    const historial = await historialDe(miembro.id, auth.cliente.id, { antesDe })
    if (antesDe) return NextResponse.json(historial)

    const [saldo, apartados, partes] = await Promise.all([saldoDe(miembro.id), apartadosDe(auth.cliente.id), leerInterruptores()])
    return NextResponse.json({
      miembro: { codigo: miembro.codigo, estado: miembro.estado },
      saldo,
      partes,
      apartados: apartados.map(apartadoVisible),
      ...historial,
    })
  } catch (e) {
    console.error('Error cargando Monedero Rewards:', e)
    return NextResponse.json({ error: 'No pudimos cargar tu Monedero. Intenta de nuevo.' }, { status: 500 })
  }
}
