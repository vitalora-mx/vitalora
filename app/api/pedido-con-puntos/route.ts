import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { calcularPedido, desglose, guardarPedido, totalCambio } from '@/lib/checkout'
import { permitirIp } from '@/lib/limites'
import { huellaPedido, revisarPedidoPrevio, abandonarPedido, prepararPuntos } from '@/lib/abandonados'
import { tomarPrimeraCompra, PRIMERA_COMPRA_CAMBIO } from '@/lib/primera-compra-checkout'
import { apartarPuntos } from '@/lib/rewards-canje'
import { efectosPagoAprobado } from '@/lib/pedido-pagado'

// "Confirmar pedido con puntos": pedido cuyo TOTAL es $0 porque los puntos del Monedero
// Rewards cubren todos los productos y el envío es gratis (sin cargo de zona extendida).
// Se crea, se apartan los puntos y pasa directo a 'pagado' con los mismos efectos que un
// pago de Mercado Pago (stock, correos, primera compra, cupón y flujo normal de envío).
// No es facturable (pedidos.total = 0) y no genera puntos (más del 50% pagado con puntos).
// Body: igual que /api/crear-preferencia, con conSesion: true, puntosUsar y totalEsperado: 0.
export async function POST(req: NextRequest) {
  try {
    if (!(await permitirIp(req, 'pedido', 10, 30))) {
      return NextResponse.json({ error: 'Demasiados intentos de compra. Espera unos minutos o escríbenos a hola@vitalora.com.mx' }, { status: 429 })
    }
    const body = await req.json().catch(() => ({}))
    if (body?.conSesion !== true) return NextResponse.json({ error: 'Inicia sesión para usar tus puntos Rewards.' }, { status: 401 })

    // 1. Calcular todo en el servidor
    const calculo = await calcularPedido(req, body)
    if (!calculo.ok) return NextResponse.json(calculo.body, { status: calculo.status })
    const p = calculo.pedido
    if (!p.userId || p.puntosUsados <= 0 || !p.miembroCanjeId) {
      return NextResponse.json({ error: 'Este pedido no se paga con puntos.' }, { status: 400 })
    }

    // 2. Solo con total exactamente $0 (si cambió, se muestra el desglose correcto)
    if (p.total !== 0 || totalCambio(p, body?.totalEsperado)) {
      return NextResponse.json({ totalCambio: true, desglose: desglose(p) }, { status: 409 })
    }

    // Pedidos anteriores con puntos apartados: se cierran y sus puntos regresan antes de apartar
    const puntos = await prepararPuntos(p, false)
    if (!puntos.ok) return NextResponse.json({ error: puntos.error, puntosCambio: true }, { status: 409 })
    // Un pedido de MP que este navegador dejó pendiente se abandona (y libera sus puntos)
    await revisarPedidoPrevio(body?.pedidoPrevio, huellaPedido(p), 'transferencia')

    // 3. Guardar el pedido
    const accesoToken = randomBytes(24).toString('base64url')
    const pedido = await guardarPedido(p, {
      estado: 'pendiente',
      metodo_pago: 'puntos',
      forma_pago: 'Puntos Rewards',
      acceso_token: accesoToken,
      huella: huellaPedido(p),
    })
    if (!pedido) return NextResponse.json({ error: 'Error guardando pedido' }, { status: 500 })

    // 4. Apartar los puntos (si el saldo cambió, el pedido no sigue)
    const apartado = await apartarPuntos(pedido.id, p.miembroCanjeId, p.puntosUsados)
    if (!apartado.ok) {
      await abandonarPedido(pedido.id)
      return NextResponse.json({ error: apartado.error, puntosCambio: true }, { status: 409 })
    }

    // 4b. Primera compra: apartarla para este pedido (si ya es de otro, el pedido no sigue)
    if (!(await tomarPrimeraCompra(p, pedido.id))) {
      await abandonarPedido(pedido.id)
      return NextResponse.json(PRIMERA_COMPRA_CAMBIO, { status: 409 })
    }

    // 5. Pagado (atómico) y efectos de un pago aprobado
    const { data: pagado, error } = await createServiceClient()
      .from('pedidos')
      .update({ estado: 'pagado' })
      .eq('id', pedido.id)
      .eq('estado', 'pendiente')
      .select('*, pedido_items(*)')
      .maybeSingle()
    if (error || !pagado) {
      console.error('Pedido con puntos: no se pudo marcar pagado', pedido.id, error)
      return NextResponse.json({ error: 'No pudimos confirmar tu pedido. Escríbenos a hola@vitalora.com.mx' }, { status: 500 })
    }
    await efectosPagoAprobado(pagado, { conGanancia: true })

    return NextResponse.json({ ok: true, pedidoId: pedido.id })
  } catch (e) {
    console.error('Error en pedido con puntos:', e)
    return NextResponse.json({ error: 'No pudimos confirmar tu pedido. Intenta de nuevo.' }, { status: 500 })
  }
}
