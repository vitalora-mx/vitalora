import { NextRequest, NextResponse } from 'next/server'
import { randomBytes } from 'crypto'
import { MercadoPagoConfig, Preference } from 'mercadopago'
import { createServiceClient } from '@/lib/supabase/service'
import { calcularPedido, desglose, guardarPedido, totalCambio } from '@/lib/checkout'
import { permitirIp } from '@/lib/limites'
import { huellaPedido, revisarPedidoPrevio, abandonarPedido, prepararPuntos } from '@/lib/abandonados'
import { apartarPuntos } from '@/lib/rewards-canje'
import { tomarPrimeraCompra, PRIMERA_COMPRA_CAMBIO } from '@/lib/primera-compra-checkout'
import { caducarPreferenciaMP } from '@/lib/reembolsos'
import { HORAS_PAGO_CON_PUNTOS } from '@/lib/rewards-apartados'

// Fecha en el formato de los ejemplos de Mercado Pago, con la zona de la Ciudad de México
// (UTC-6 todo el año desde 2022): 2026-11-28T14:30:00.000-06:00
function fechaMP(d: Date): string {
  return new Date(d.getTime() - 6 * 60 * 60 * 1000).toISOString().replace('Z', '-06:00')
}

const client = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN! })

// Body: { items:[{productoId,varianteId,cantidad}], comprador, direccion, codigoDescuento, totalEsperado }
// Body conSesion: true para comprar con la cuenta (sesión en cookie httpOnly)
// Body pedidoPrevio: { id, token } del pedido de MP que este navegador creó antes:
//   mismo pedido (huella igual) -> se reutiliza con su enlace de pago; distinto -> el anterior pasa a 'abandonado'
// Respuesta: { init_point, pedidoId, token }
export async function POST(req: NextRequest) {
  try {
    // Límite suave por IP (compartido con transferencia/crear): 10 pedidos por hora, 30 al día
    if (!(await permitirIp(req, 'pedido', 10, 30))) {
      return NextResponse.json({ error: 'Demasiados intentos de compra. Espera unos minutos o escríbenos a hola@vitalora.com.mx' }, { status: 429 })
    }

    const body = await req.json()

    // 1. Calcular todo en el servidor
    const calculo = await calcularPedido(req, body)
    if (!calculo.ok) return NextResponse.json(calculo.body, { status: calculo.status })
    const p = calculo.pedido

    // 2. Si el total cambió respecto al que vio el cliente, no crear el pedido
    if (totalCambio(p, body?.totalEsperado)) {
      return NextResponse.json({ totalCambio: true, desglose: desglose(p) }, { status: 409 })
    }

    // Pedido de $0 (todo con puntos): no pasa por Mercado Pago
    if (p.total <= 0) {
      return NextResponse.json({ error: 'Este pedido se paga completo con tus puntos: usa "Confirmar pedido con puntos".', usarConfirmarConPuntos: true }, { status: 400 })
    }

    // 3. ¿Es el mismo pedido que dejó pendiente? Reutilizarlo. Si no, abandonar el anterior.
    //    Con puntos se busca por la cuenta (no por el navegador): mismo pedido → se reutiliza con sus
    //    puntos apartados; distinto → se cierra y sus puntos regresan antes de apartar los nuevos.
    const huella = huellaPedido(p)
    const puntos = await prepararPuntos(p, true)
    if (!puntos.ok) return NextResponse.json({ error: puntos.error, puntosCambio: true }, { status: 409 })
    if (puntos.reutilizar) {
      if (!(await tomarPrimeraCompra(p, puntos.reutilizar.id))) return NextResponse.json(PRIMERA_COMPRA_CAMBIO, { status: 409 })
      return NextResponse.json({ init_point: puntos.reutilizar.initPoint, pedidoId: puntos.reutilizar.id, token: puntos.reutilizar.token, reutilizado: true })
    }
    const previo = await revisarPedidoPrevio(body?.pedidoPrevio, huella, p.puntosUsados > 0 ? 'transferencia' : 'mercadopago')
    if (previo) {
      if (!(await tomarPrimeraCompra(p, previo.reutilizar.id))) return NextResponse.json(PRIMERA_COMPRA_CAMBIO, { status: 409 })
      return NextResponse.json({ init_point: previo.reutilizar.initPoint, pedidoId: previo.reutilizar.id, token: previo.reutilizar.token, reutilizado: true })
    }

    // 4. Guardar pedido + items (con su token para poder reutilizarlo después)
    const accesoToken = randomBytes(24).toString('base64url')
    const pedido = await guardarPedido(p, { estado: 'pendiente', metodo_pago: 'mercadopago', acceso_token: accesoToken, huella })
    if (!pedido) return NextResponse.json({ error: 'Error guardando pedido' }, { status: 500 })

    // 4b. Vitalora Rewards: apartar los puntos (si el saldo cambió, el pedido no sigue)
    if (p.puntosUsados > 0 && p.miembroCanjeId) {
      const apartado = await apartarPuntos(pedido.id, p.miembroCanjeId, p.puntosUsados)
      if (!apartado.ok) {
        await abandonarPedido(pedido.id)
        return NextResponse.json({ error: apartado.error, puntosCambio: true }, { status: 409 })
      }
    }

    // 4c. Primera compra: apartarla para este pedido (si ya es de otro, el pedido no sigue)
    if (!(await tomarPrimeraCompra(p, pedido.id))) {
      await abandonarPedido(pedido.id)
      return NextResponse.json(PRIMERA_COMPRA_CAMBIO, { status: 409 })
    }

    // 5. Items para MP (descuento como item negativo)
    const mpItems = p.lineas.map(l => ({
      id: String(l.productoId),
      title: l.varianteNombre ? `${l.nombre} (${l.varianteNombre})` : l.nombre,
      quantity: l.cantidad,
      unit_price: l.precio,
      currency_id: 'MXN',
    }))
    if (p.descuento > 0) {
      mpItems.push({
        id: 'descuento',
        title: p.descuentoTitulo || 'Descuento',
        quantity: 1,
        unit_price: -p.descuento,
        currency_id: 'MXN',
      })
    }
    // Vitalora Rewards: los puntos como renglón negativo. Si cubren TODOS los productos,
    // Mercado Pago recibe un solo renglón con lo que falta (envío y, si aplica, zona extendida)
    // y el envío aparte en 0: así lo cobrado sigue siendo exactamente pedidos.total.
    const productosEnCero = p.puntosUsados > 0 && Math.round((p.subtotal - p.descuento - p.puntosUsados) * 100) <= 0
    if (p.puntosUsados > 0 && !productosEnCero) {
      mpItems.push({ id: 'puntos-rewards', title: 'Puntos Rewards', quantity: 1, unit_price: -p.puntosUsados, currency_id: 'MXN' })
    }
    const itemsMP = productosEnCero
      ? [{ id: 'envio', title: p.cargoZonaExtendida > 0 ? 'Envío y zona extendida' : 'Envío', quantity: 1, unit_price: p.total, currency_id: 'MXN' }]
      : mpItems
    const venceEn = p.puntosUsados > 0 ? new Date(Date.now() + HORAS_PAGO_CON_PUNTOS * 60 * 60 * 1000) : null

    // 6. Crear preferencia en MP
    const preference = new Preference(client)
    const result = await preference.create({
      body: {
        items: itemsMP,
        payer: {
          name: p.comprador.nombre,
          surname: p.comprador.apellido,
          email: p.comprador.email,
          phone: { number: p.comprador.telefono },
        },
        shipments: {
          mode: 'not_specified',
          cost: productosEnCero ? 0 : p.costoEnvio,
          receiver_address: {
            zip_code: p.direccion.cp,
            street_name: p.direccion.calle.normalize('NFD').replace(/[̀-ͯ]/g, ''),
            street_number: p.direccion.numero,
            floor: p.direccion.interior || '',
            apartment: p.direccion.referencia || '',
          },
        },
        back_urls: {
          success: 'https://vitalora.com.mx/gracias',
          failure: 'https://vitalora.com.mx/checkout',
          // Ficha OXXO o pago en revisión: aviso en lugar de regresar al checkout
          pending: 'https://vitalora.com.mx/pago-pendiente',
        },
        auto_return: 'approved',
        statement_descriptor: 'VITALORA',
        notification_url: 'https://vitalora.com.mx/api/webhooks/mercadopago',
        external_reference: String(pedido.id),
        ...(venceEn ? { expires: true, expiration_date_from: fechaMP(new Date()), expiration_date_to: fechaMP(venceEn) } : {}),
        payment_methods: {
          // Excluir transferencia bancaria SPEI: las transferencias van por el sistema manual de Vitalora.
          // Se mantienen tarjetas, efectivo (OXXO) y dinero en cuenta de Mercado Pago.
          excluded_payment_types: [
            { id: 'bank_transfer' },
          ],
        },
      },
    })

    // 7. Guardar preference_id y el enlace de pago (para reutilizarlo)
    const { data: guardada } = await createServiceClient()
      .from('pedidos')
      .update({ mp_preference_id: result.id, mp_init_point: result.init_point })
      .eq('id', pedido.id)
      .select('estado')

    // Con puntos o primera compra: si otra pestaña cerró este pedido mientras se creaba su enlace, no se manda a pagar
    if ((p.puntosUsados > 0 || p.descuentoTipo === 'primera_compra') && guardada?.[0]?.estado !== 'pendiente') {
      if (result.id) await caducarPreferenciaMP(result.id)
      return NextResponse.json(p.puntosUsados > 0
        ? { error: 'Este pedido se reemplazó desde otra ventana. Revisa tus puntos e intenta de nuevo.', puntosCambio: true }
        : { error: 'Este pedido se reemplazó desde otra ventana. Intenta de nuevo.' }, { status: 409 })
    }

    return NextResponse.json({ init_point: result.init_point, pedidoId: pedido.id, token: accesoToken })
  } catch (error) {
    console.error('Error Mercado Pago:', JSON.stringify(error, null, 2))
    return NextResponse.json({ error: 'Error al crear preferencia' }, { status: 500 })
  }
}
