import { NextResponse } from 'next/server'
import { cronAutorizado } from '@/lib/cron-auth'
import { createServiceClient } from '@/lib/supabase/service'
import { cerrarFichasVencidasConPuntos, limpiarPendientesViejos } from '@/lib/abandonados'
import { sincronizarPendientes } from '@/lib/rastreo'
import { recordarEntregasPendientes } from '@/lib/recordatorio-entrega'
import { acreditarGananciasVencidas } from '@/lib/rewards-ganancias'
import { liberarPuntosDePedidosSinPago } from '@/lib/rewards-canje'
import { liberarPrimeraCompra } from '@/lib/primera-compra'
import { iniciarCorrida, terminarCorrida, textoError } from '@/lib/cron-corridas'

// Hasta 40 consultas de rastreo, una tras otra (límite de Skydropx: 2 por segundo)
export const maxDuration = 300

// Limpieza diaria de pedidos sin pago (cron de Vercel, una vez al día):
//  1. Transferencias sin comprobante válido cuyo plazo venció -> 'cancelado_sin_pago'
//     - 'esperando_comprobante': 2 horas desde que se creó el pedido
//     - 'comprobante_rechazado': 24 horas desde el rechazo
//  2. Pedidos de Mercado Pago en 'pendiente', sin pago y con más de 2 horas -> 'abandonado'
//     (se caduca su preferencia; si MP tiene un pago, p. ej. ficha OXXO, no se tocan)
// Ninguno de los dos manda correo ni toca el inventario.
export async function GET(request: Request) {
  // Verificar el secreto del cron (se rechaza si CRON_SECRET no existe)
  if (!cronAutorizado(request)) {
    return NextResponse.json({ error: 'No autorizado' }, { status: 401 })
  }

  // Deja constancia de la corrida en cron_corridas (si falla, el cron sigue igual)
  const corrida = await iniciarCorrida('cancelar-transferencias')

  try {
    const supabaseAdmin = createServiceClient()

    // 1) Transferencias vencidas (solo si siguen esperando comprobante o con el comprobante rechazado)
    const { data: cancelados } = await supabaseAdmin
      .from('pedidos')
      .update({ estado: 'cancelado_sin_pago' })
      .eq('metodo_pago', 'transferencia')
      .in('estado', ['esperando_comprobante', 'comprobante_rechazado'])
      .lt('limite_transferencia_at', new Date().toISOString())
      .select('id, descuento_tipo')
    for (const p of cancelados || []) if (p.descuento_tipo === 'primera_compra') await liberarPrimeraCompra(p.id)

    // 2) Pedidos de Mercado Pago abandonados
    const { abandonados, conPago } = await limpiarPendientesViejos()

    // 2b) Vitalora Rewards: fichas vencidas o canceladas cuyo aviso no llegó (respaldo del webhook).
    //     Un fallo aquí no detiene lo demás.
    let fichasCerradas: number[] | { error: string }
    try {
      fichasCerradas = await cerrarFichasVencidasConPuntos()
    } catch (e) {
      console.error('Cron: revisión de fichas con puntos falló', e)
      fichasCerradas = { error: 'revisión de fichas falló' }
    }

    // 3) Rastreo de guías de Skydropx (respaldo si no llegó el aviso). Un fallo aquí no detiene lo anterior.
    let rastreo: Awaited<ReturnType<typeof sincronizarPendientes>> | { error: string }
    try {
      rastreo = await sincronizarPendientes(40)
    } catch (e) {
      console.error('Cron: rastreo de guías falló', e)
      rastreo = { error: 'rastreo falló' }
    }

    // 3b) Recordatorio al admin: pedidos con más de 10 días en "enviado" (después del rastreo, que
    //     puede marcar entregas nuevas). Un fallo aquí no detiene lo demás.
    let recordatorios: Awaited<ReturnType<typeof recordarEntregasPendientes>> | { error: string }
    try {
      recordatorios = await recordarEntregasPendientes()
    } catch (e) {
      console.error('Cron: recordatorio de entregas falló', e)
      recordatorios = { error: 'recordatorio de entregas falló' }
    }

    // 4a) Vitalora Rewards: liberar puntos de pedidos que ya no se van a pagar
    //     (transferencias vencidas arriba, abandonados, pagos rechazados). Respaldo.
    let puntosLiberados: number[] | { error: string }
    try {
      puntosLiberados = await liberarPuntosDePedidosSinPago()
    } catch (e) {
      console.error('Cron: liberación de puntos Rewards falló', e)
      puntosLiberados = { error: 'liberación de puntos falló' }
    }

    // 4) Vitalora Rewards: acreditar ganancias vencidas (después del rastreo, que puede
    //    marcar entregas nuevas). Un fallo aquí no detiene lo anterior.
    let rewards: Awaited<ReturnType<typeof acreditarGananciasVencidas>> | { error: string }
    try {
      rewards = await acreditarGananciasVencidas()
    } catch (e) {
      console.error('Cron: acreditación de Rewards falló', e)
      rewards = { error: 'acreditación de Rewards falló' }
    }

    const resumen = {
      rastreo,
      recordatorios,
      rewards,
      puntosLiberados,
      fichasCerradas,
      ok: true,
      cancelados: cancelados?.length ?? 0,
      idsCancelados: (cancelados || []).map(p => p.id),
      abandonados: abandonados.length,
      idsAbandonados: abandonados,
      pendientesConPagoEnMP: conPago,
    }
    await terminarCorrida(corrida, { ok: true, resumen })
    return NextResponse.json(resumen)
  } catch (err) {
    console.error('Error en cron de limpieza de pedidos:', err)
    await terminarCorrida(corrida, { ok: false, error: textoError(err) })
    return NextResponse.json({ error: 'Error interno' }, { status: 500 })
  }
}
