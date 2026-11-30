import { NextRequest, NextResponse } from 'next/server'
import { efectosPagoAprobado } from '@/lib/pedido-pagado'
import { asegurarCanje, liberarPuntosSinPago } from '@/lib/rewards-canje'
import { asegurarPrimeraCompra, liberarPrimeraCompra, usaPrimeraCompra } from '@/lib/primera-compra'
import { createClient } from '@supabase/supabase-js'
import { MercadoPagoConfig, Payment } from 'mercadopago'
import { enviarCorreo } from '@/lib/enviar-correo'
import { formatearNumeroPedido } from '@/lib/utils'
import { resumenInternoHTML } from '@/lib/correoPedido'
import { sincronizarReembolsosMP, reembolsarPagoEnCancelado } from '@/lib/reembolsos'

const supabaseAdmin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!)
const mpClient = new MercadoPagoConfig({ accessToken: process.env.MP_ACCESS_TOKEN! })

export async function POST(req: NextRequest) {
  try {
    const body = await req.json()

    // MP envia notificaciones de tipo "payment"
    if (body.type === 'payment' || body.action === 'payment.updated' || body.action === 'payment.created') {
      const paymentId = body.data?.id
      if (!paymentId) return NextResponse.json({ ok: true })

      // Obtener detalles del pago de MP
      const payment = new Payment(mpClient)
      let paymentData
      try {
        paymentData = await payment.get({ id: paymentId })
      } catch (e) {
        // El pago no existe (p. ej. aviso de prueba): reintentar no sirve
        const estado = Number((e as { status?: unknown })?.status)
        if (estado === 400 || estado === 404) {
          console.error('Webhook MP: el pago no existe', paymentId, e)
          return NextResponse.json({ ok: true })
        }
        throw new ErrorReintentable('no se pudo consultar el pago ' + paymentId, e)
      }

      const status = paymentData.status // approved, rejected, pending, in_process, cancelled, refunded
    const statusDetail = paymentData.status_detail // puede ser 'partially_refunded'
    // Monto reembolsado reportado por MP (suma de refunds), si existe
    const mpRefunded = typeof paymentData.transaction_amount_refunded === 'number' ? paymentData.transaction_amount_refunded : 0
      const preferenceId = (paymentData as any).preference_id
      const externalRef = (paymentData as any).external_reference
      const tipoPagoMP = (paymentData as any).payment_type_id || ''
      const mapaFormaPago: Record<string, string> = { credit_card: 'Tarjeta de credito', debit_card: 'Tarjeta de debito', prepaid_card: 'Tarjeta prepagada', bank_transfer: 'Transferencia SPEI', account_money: 'Dinero en cuenta Mercado Pago', ticket: 'Efectivo (OXXO/tiendas)', atm: 'Cajero / deposito' }
      const formaPagoTexto = mapaFormaPago[tipoPagoMP] || (tipoPagoMP ? tipoPagoMP : 'No especificada')

      // Buscar pedido en DB
      const idPedido = parseInt(externalRef || '0')
      if (!Number.isSafeInteger(idPedido) || idPedido <= 0) {
        console.log('Pago sin pedido de la tienda, preference:', preferenceId)
        return NextResponse.json({ ok: true })
      }
      const { data: pedido, error: errPedido } = await supabaseAdmin
        .from('pedidos')
        .select('*, pedido_items(*)')
        .eq('id', idPedido)
        .maybeSingle()
      if (errPedido) throw new ErrorReintentable('no se pudo leer el pedido ' + idPedido, errPedido)

      if (!pedido) {
        console.log('Pedido no encontrado para preference:', preferenceId)
        return NextResponse.json({ ok: true })
      }

      const datosPago = { mp_payment_id: String(paymentId), forma_pago: formaPagoTexto }
      const estadoAnterior: string = pedido.estado

      // ── Reembolsos (hechos desde el admin o desde el panel de MP) ──
      // Se registran en `reembolsos` y se ajusta el monto; NUNCA se devuelve stock.
      // Respeta los pedidos cancelados (no les cambia el estado).
      if (status === 'refunded' || statusDetail === 'partially_refunded' || mpRefunded > 0) {
        await sincronizarReembolsosMP(pedido.id, paymentData, 'webhook')
        return NextResponse.json({ ok: true })
      }

      // ── Pedido cancelado desde el admin: no se revive ──
      // Si llega un pago aprobado (p. ej. ficha OXXO pagada después), se reembolsa solo y se avisa.
      if (pedido.cancelado_at) {
        if (status === 'approved') await reembolsarPagoEnCancelado(pedido.id, paymentData)
        return NextResponse.json({ ok: true })
      }

      // ── Rechazado / cancelado: solo si el pedido aún no se pagó ──
      // (un 'rejected' tardío de un intento anterior no debe pisar un pedido pagado)
      if (status === 'rejected' || status === 'cancelled') {
        const cambio = await cambiarEstadoSi(pedido.id, ['pendiente'], 'cancelado', datosPago)
        // Vitalora Rewards: se liberan los puntos apartados (si después paga, se vuelven a apartar).
        // La base revisa, con el pedido bloqueado, que un "aprobado" no se haya adelantado.
        if (cambio && Number(pedido.puntos_usados || 0) > 0) {
          await liberarPuntosSinPago(pedido.id, 'Pago rechazado o cancelado: puntos liberados')
        }
        if (cambio && usaPrimeraCompra(pedido)) await liberarPrimeraCompra(pedido.id)
        return NextResponse.json({ ok: true })
      }

      // ── Pendiente / en proceso (p. ej. ficha OXXO generada tras un rechazo) ──
      if (status === 'pending' || status === 'in_process') {
        const cambio = await cambiarEstadoSi(pedido.id, ESTADOS_ANTES_DEL_PAGO, 'pendiente', datosPago)
        // Ficha OXXO u otro pago en proceso: los puntos quedan apartados (si se habían liberado, se intenta de nuevo).
        // Solo si el pedido sigue sin pagar: un aviso tardío no debe volver a cobrar puntos ya devueltos.
        if (cambio && Number(pedido.puntos_usados || 0) > 0) await asegurarCanje(pedido)
        // Igual con la primera compra; si ya es de otro pedido, se sabrá al aprobarse (revision_monto)
        if (cambio) await asegurarPrimeraCompra(pedido)
        return NextResponse.json({ ok: true })
      }

      if (status !== 'approved') return NextResponse.json({ ok: true })

      // ── Aprobado: los efectos ocurren UNA sola vez ──
      // Verificación de monto: lo cobrado por MP (productos - descuento + envío)
      // debe coincidir con pedido.total. MP reporta el envío aparte en shipping_amount.
      const montoCobrado = Number(paymentData.transaction_amount ?? 0) + Number((paymentData as any).shipping_amount ?? 0)
      const montoEsperado = Number(pedido.total ?? 0)
      const montoCoincide = Math.round(montoCobrado * 100) === Math.round(montoEsperado * 100)
      let destino = montoCoincide ? 'pagado' : 'revision_monto'

      // Cambio atómico: solo la notificación que logra mover el pedido desde
      // 'pendiente'/'cancelado' ejecuta los efectos. Si ya está pagado, preparando,
      // enviado, entregado, revision_monto o reembolsado, no cambia ni repite nada.
      const gano = await cambiarEstadoSi(pedido.id, ESTADOS_ANTES_DEL_PAGO, destino, datosPago)
      if (!gano) return NextResponse.json({ ok: true })

      // Vitalora Rewards: los puntos del pedido deben seguir apartados (si se liberaron porque
      // tardó el pago, se apartan de nuevo). Si el saldo ya no alcanza, el pedido va a revisión.
      // Va DESPUÉS del cambio de estado: solo la notificación que ganó puede apartar puntos; un
      // aviso repetido no vuelve a cobrar puntos que ya se devolvieron en un reembolso.
      const puntosApartados = destino === 'pagado' ? await asegurarCanje(pedido) : true
      // Primera compra: si el pago llegó tarde y el descuento ya es de otro pedido, también va a revisión
      const primeraCompraSuya = destino === 'pagado' ? await asegurarPrimeraCompra(pedido) : true
      if (!puntosApartados || !primeraCompraSuya) {
        destino = 'revision_monto'
        // Sin reintento: el pedido ya está en 'pagado' y otro aviso no volvería a pasar por aquí
        const aRevision = await cambiarEstadoSi(pedido.id, ['pagado'], 'revision_monto').catch(() => false)
        if (!aRevision) console.error(`Rewards: el pedido ${pedido.id} no pudo pasar a revision_monto (puntos o primera compra sin apartar)`)
      }

      // Monto distinto, puntos o primera compra sin apartar: no descontar stock, no confirmar al cliente, no contar el código.
      // Solo avisar al admin para revisarlo a mano.
      if (destino === 'revision_monto') {
        await avisarRevisionMonto(pedido, {
          paymentId: String(paymentId),
          transactionAmount: Number(paymentData.transaction_amount ?? 0),
          shippingAmount: Number((paymentData as any).shipping_amount ?? 0),
          totalPaidAmount: (paymentData as any).transaction_details?.total_paid_amount ?? null,
          montoCobrado,
          montoEsperado,
          estadoAnterior,
          puntosSinApartar: !puntosApartados,
          primeraCompraDeOtro: !primeraCompraSuya,
        })
        return NextResponse.json({ ok: true })
      }

      // Pago aprobado en un pedido que estaba cancelado: efectos normales + aviso al admin
      if (estadoAnterior === 'cancelado') {
        await avisarPagoEnCancelado(pedido, { paymentId: String(paymentId), montoCobrado })
      }

      // Efectos del pago aprobado (solo llega aquí la notificación que hizo el cambio).
      // 'cancelado' aquí es un pago rechazado que después se aprobó (venta normal): sí hay
      // ganancia Rewards. Los cancelados por el admin se atendieron arriba y no llegan aquí.
      await efectosPagoAprobado(pedido, { conGanancia: true })
    }

    return NextResponse.json({ ok: true })
  } catch (error) {
    // Todavía no se aplicó nada: con 500, Mercado Pago vuelve a mandar el aviso
    if (error instanceof ErrorReintentable) {
      console.error('Webhook MP, se pide reintento:', error.message, error.cause)
      return NextResponse.json({ error: 'reintentar' }, { status: 500 })
    }
    console.error('Error webhook MP:', error)
    return NextResponse.json({ ok: true }) // Lo demás responde 200 a MP
  }
}

// Falla al consultar el pago, leer el pedido o cambiar su estado
class ErrorReintentable extends Error {
  constructor(mensaje: string, causa: unknown) { super(mensaje, { cause: causa }) }
}

// GET para verificacion de MP
export async function GET() {
  return NextResponse.json({ ok: true })
}

// Estados desde los que un pago aprobado se procesa (una sola vez).
// 'cancelado' cubre el reintento con otra tarjeta tras un rechazo en la misma preferencia
// (los cancelados por el admin, con cancelado_at, se atienden antes y no llegan aquí).
// 'abandonado': el cliente sí pagó después, se procesa normal.
const ESTADOS_ANTES_DEL_PAGO = ['pendiente', 'cancelado', 'abandonado']

// Cambia el estado solo si el pedido sigue en uno de `desde` (update condicional, atómico).
// Devuelve true si ESTA notificación hizo el cambio. Si la base falla, pide el reintento.
async function cambiarEstadoSi(pedidoId: number, desde: string[], a: string, extra: Record<string, unknown> = {}): Promise<boolean> {
  const { data, error } = await supabaseAdmin
    .from('pedidos')
    .update({ estado: a, ...extra })
    .eq('id', pedidoId)
    .in('estado', desde)
    .select('id')
  if (error) {
    throw new ErrorReintentable('no se pudo cambiar el estado del pedido ' + pedidoId, error)
  }
  return (data?.length ?? 0) > 0
}

// ============================================================
// Aviso al admin: pago aprobado en un pedido que estaba cancelado
// ============================================================
async function avisarPagoEnCancelado(pedido: any, info: { paymentId: string; montoCobrado: number }) {
  const numero = formatearNumeroPedido(pedido.id)
  const monto = `$${Number(info.montoCobrado).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`
  try {
    await enviarCorreo({
      from: 'Vitalora Ventas <hola@vitalora.com.mx>',
      to: 'gabomaciel7@gmail.com',
      subject: `Pago aprobado en un pedido que estaba cancelado - revisar - Pedido ${numero}`,
      html: `<html><body style="margin:0;padding:0;background:#F5F0E8;font-family:Arial,sans-serif;"><div style="max-width:600px;margin:0 auto;background:white;padding:32px;">
<h2 style="font-size:20px;color:#B45309;margin:0 0 8px;">Pago aprobado en un pedido que estaba cancelado</h2>
<p style="font-size:14px;color:#333;line-height:1.6;margin:0 0 20px;">El pedido <strong>${numero}</strong> estaba en <strong>cancelado</strong> y Mercado Pago aprobó un pago. Se marcó como <strong>pagado</strong> y se aplicaron los efectos normales (stock, correo al cliente, código, comisión). Decide si lo envías o lo reembolsas.</p>
<table style="width:100%;border-collapse:collapse;background:#FAFAF5;">
<tr><td style="padding:6px 12px;color:#666;font-size:13px;">Pedido</td><td style="padding:6px 12px;font-size:13px;text-align:right;"><strong>${numero}</strong></td></tr>
<tr><td style="padding:6px 12px;color:#666;font-size:13px;">Monto cobrado</td><td style="padding:6px 12px;font-size:13px;text-align:right;"><strong>${monto}</strong></td></tr>
<tr><td style="padding:6px 12px;color:#666;font-size:13px;">ID de pago MP</td><td style="padding:6px 12px;font-size:13px;text-align:right;"><strong>${info.paymentId}</strong></td></tr>
</table>
<p style="font-size:13px;color:#666;line-height:1.6;margin:20px 0 0;">Cliente: ${pedido.nombre} ${pedido.apellido} · ${pedido.email}</p>
</div></body></html>`,
    }, `pago en pedido cancelado (admin), pedido ${pedido.id}`)
  } catch (e) {
    console.error('Error enviando aviso de pago en pedido cancelado:', e)
  }
}

// ============================================================
// Aviso al admin: el monto cobrado por MP no coincide con pedido.total
// ============================================================
async function avisarRevisionMonto(pedido: any, info: {
  paymentId: string
  transactionAmount: number
  shippingAmount: number
  totalPaidAmount: number | null
  montoCobrado: number
  montoEsperado: number
  estadoAnterior: string
  puntosSinApartar?: boolean
  primeraCompraDeOtro?: boolean
}) {
  const fmt = (n: number | null) => n == null ? '—' : `$${Number(n).toLocaleString('es-MX', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} MXN`
  const numero = formatearNumeroPedido(pedido.id)
  const fila = (k: string, v: string) => `<tr><td style="padding:6px 12px;color:#666;font-size:13px;">${k}</td><td style="padding:6px 12px;font-size:13px;color:#222;text-align:right;"><strong>${v}</strong></td></tr>`
  try {
    await enviarCorreo({
      from: 'Vitalora Ventas <hola@vitalora.com.mx>',
      to: 'gabomaciel7@gmail.com',
      subject: info.puntosSinApartar
        ? `⚠️ Revisar puntos Rewards - Pedido ${numero} - pagado pero sin puntos apartados`
        : info.primeraCompraDeOtro
        ? `⚠️ Revisar primera compra - Pedido ${numero} - pagado, pero el descuento ya no es de este pedido`
        : `⚠️ Revisar monto - Pedido ${numero} - cobrado ${fmt(info.montoCobrado)} vs esperado ${fmt(info.montoEsperado)}`,
      html: `<html><body style="margin:0;padding:0;background:#F5F0E8;font-family:Arial,sans-serif;"><div style="max-width:600px;margin:0 auto;background:white;padding:32px;">
<h2 style="font-size:20px;color:#B33;margin:0 0 8px;">${info.primeraCompraDeOtro ? 'Pago con un descuento de primera compra que ya no es de este pedido' : 'Pago con monto distinto al pedido'}</h2>
<p style="font-size:14px;color:#333;line-height:1.6;margin:0 0 20px;">El pedido <strong>${numero}</strong> quedó en estado <strong>revision_monto</strong>. No se descontó stock, no se envió confirmación al cliente y no se contó el uso del código. Revísalo en Mercado Pago antes de enviarlo.</p>
<table style="width:100%;border-collapse:collapse;background:#FAFAF5;">
${fila('Total del pedido (esperado)', fmt(info.montoEsperado))}
${fila('Cobrado: transaction_amount + shipping_amount', fmt(info.montoCobrado))}
${fila('transaction_amount', fmt(info.transactionAmount))}
${fila('shipping_amount', fmt(info.shippingAmount))}
${fila('total_paid_amount', fmt(info.totalPaidAmount))}
${fila('Diferencia', fmt(Math.round((info.montoCobrado - info.montoEsperado) * 100) / 100))}
${fila('ID de pago MP', info.paymentId)}
${fila('Estado anterior del pedido', info.estadoAnterior)}${info.puntosSinApartar ? fila('Puntos Rewards', 'Los puntos del pedido (' + Number(pedido.puntos_usados || 0) + ') se habían liberado y el saldo del cliente ya no alcanza. El cobro de Mercado Pago no los incluye.') : ''}${info.primeraCompraDeOtro ? fila('Primera compra', 'El descuento de ' + fmt(Number(pedido.descuento || 0)) + ' ya se usó en otro pedido de la misma cuenta, se perdió por un código de embajadora o no se pudo comprobar.') : ''}
</table>
<p style="font-size:13px;color:#666;line-height:1.6;margin:20px 0 0;">Cliente: ${pedido.nombre} ${pedido.apellido} · ${pedido.email}<br>Subtotal ${fmt(pedido.subtotal)} · Descuento ${fmt(pedido.descuento || 0)} · Envío ${fmt(pedido.costo_envio || 0)}${pedido.codigo_descuento ? ` · Código ${pedido.codigo_descuento}` : ''}</p>
</div></body></html>`,
    }, `revisión de pago (admin), pedido ${pedido.id}`)
  } catch (e) {
    console.error('Error enviando aviso de revision_monto:', e)
  }
}
