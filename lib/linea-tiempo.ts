// ============================================================
// Línea de tiempo del envío (Mis pedidos y página de seguimiento para invitados).
// Cálculo puro, sin secretos: lo corre el servidor y al navegador solo le llegan los pasos.
//
// Reglas:
//  - Solo cuenta los eventos de la guía ACTUAL del pedido (las guías canceladas se quedan en
//    envio_eventos) y solo los estados de la lista permitida. Nunca usa descripcion, ubicacion
//    ni payload (pueden traer correos del admin o direcciones).
//  - Guía de Skydropx: Pago confirmado → Guía generada → En camino → En reparto → Entregado,
//    con "En sucursal, listo para recoger" antes de Entregado si la paquetería lo dejó en sucursal.
//  - Guía manual (sin Skydropx): solo Pago confirmado → Enviado → Entregado (no hay más datos).
//  - Un paso que el envío se saltó (p. ej. entregado sin "en reparto") se marca hecho, sin fecha.
//  - Intento de entrega / incidencia: aviso sobre el paso actual, mientras no llegue un avance.
//  - Pedidos cancelados, reembolsados o sin pagar: sin línea de tiempo (null).
// ============================================================

export type EstadoPaso = 'hecho' | 'actual' | 'pendiente'
export interface Paso { clave: string; texto: string; fecha: string | null; estado: EstadoPaso }
export interface AvisoEnvio { tipo: 'intento' | 'incidencia'; titulo: string; texto: string }
export interface LineaTiempo { pasos: Paso[]; aviso: AvisoEnvio | null; manual: boolean }

export interface EventoEnvio { numero_guia: string | null; estado: string; ocurrido_at: string | null }
export interface PedidoEnvio {
  estado: string
  numero_guia: string | null
  esSkydropx: boolean            // tiene skydropx_shipment_id (el id nunca sale del servidor)
  guia_creada_at?: string | null
  enviado_at?: string | null
  entregado_at?: string | null
  envio_estado?: string | null
}

const AVANCE = ['created', 'picked_up', 'in_transit', 'last_mile', 'delivered_to_branch', 'delivered']
const INCIDENCIA = ['delivery_attempt', 'exception', 'error', 'in_return']
// Estados de Skydropx que la línea de tiempo puede leer (lo demás se ignora)
export const ESTADOS_LINEA_TIEMPO = [...AVANCE, ...INCIDENCIA]

// Estados del pedido con línea de tiempo
const CON_LINEA = ['pagado', 'preparando', 'enviado', 'entregado', 'reembolso_parcial']

const AVISOS: Record<AvisoEnvio['tipo'], Omit<AvisoEnvio, 'tipo'>> = {
  intento: { titulo: 'Intento de entrega fallido.', texto: 'La paquetería volverá a intentarlo o te contactará.' },
  incidencia: { titulo: 'Incidencia con el envío.', texto: 'Ya lo estamos revisando y te contactaremos.' },
}

const ms = (f: string | null | undefined) => (f ? Date.parse(f) : NaN)

export function lineaTiempo(p: PedidoEnvio, eventosTodos: EventoEnvio[]): LineaTiempo | null {
  if (!CON_LINEA.includes(p.estado)) return null
  const guia = (p.numero_guia || '').trim()
  // Sin guía solo tiene sentido mientras se prepara (pedidos viejos entregados sin guía: nada)
  if (!guia && !['pagado', 'preparando'].includes(p.estado)) return null

  const eventos = guia
    ? eventosTodos
        .filter(e => (e.numero_guia || '').trim() === guia && ESTADOS_LINEA_TIEMPO.includes(e.estado) && !isNaN(ms(e.ocurrido_at)))
        .sort((a, b) => ms(a.ocurrido_at) - ms(b.ocurrido_at))
    : []
  const primero = (...estados: string[]) => eventos.find(e => estados.includes(e.estado))?.ocurrido_at ?? null

  const entregadoPorEstado = p.estado === 'entregado' || (p.estado === 'reembolso_parcial' && !!p.entregado_at)
  const tieneEntregado = eventos.some(e => e.estado === 'delivered')
  const tieneSucursal = eventos.some(e => e.estado === 'delivered_to_branch') || p.envio_estado === 'delivered_to_branch'
  // En la base, "en sucursal" ya cuenta como entregado: para el cliente falta recogerlo
  const entregado = tieneEntregado || (entregadoPorEstado && p.envio_estado !== 'delivered_to_branch')
  const enSucursal = tieneSucursal && !entregado

  // ── Guía manual: solo lo que sabemos ──
  if (guia && !p.esSkydropx) {
    const pasos = marcar([
      { clave: 'pago', texto: 'Pago confirmado', fecha: null, alcanzado: true },
      { clave: 'enviado', texto: 'Enviado', fecha: p.enviado_at ?? null, alcanzado: true },
      { clave: 'entregado', texto: 'Entregado', fecha: entregadoPorEstado ? p.entregado_at ?? null : null, alcanzado: entregadoPorEstado },
    ], entregadoPorEstado)
    return { pasos, aviso: null, manual: true }
  }

  // ── Guía de Skydropx (o todavía sin guía) ──
  const fechaGuia = guia ? (p.guia_creada_at ?? primero('created')) : null
  const fechaCamino = primero('picked_up', 'in_transit')
  const fechaReparto = primero('last_mile')
  const fechaSucursal = primero('delivered_to_branch')
  const fechaEntrega = primero('delivered') ?? (entregado ? p.entregado_at ?? null : null)

  // "enviado" sin evento de recolección: lo marcó así el sistema o el admin. Los pasos
  // posteriores (reparto, sucursal, entrega) ya marcan "En camino" como hecho en marcar().
  const enCamino = !!fechaCamino || (p.estado === 'enviado' && !!guia)
  const lista: (Omit<Paso, 'estado'> & { alcanzado: boolean })[] = [
    { clave: 'pago', texto: 'Pago confirmado', fecha: null, alcanzado: true },
    { clave: 'guia', texto: 'Guía generada', fecha: fechaGuia, alcanzado: !!guia },
    { clave: 'camino', texto: 'En camino', fecha: fechaCamino, alcanzado: enCamino },
    { clave: 'reparto', texto: 'En reparto', fecha: fechaReparto, alcanzado: !!fechaReparto },
  ]
  if (tieneSucursal) lista.push({ clave: 'sucursal', texto: 'En sucursal, listo para recoger', fecha: fechaSucursal ?? (enSucursal ? p.entregado_at ?? null : null), alcanzado: true })
  lista.push({ clave: 'entregado', texto: 'Entregado', fecha: fechaEntrega, alcanzado: entregado })

  // Aviso: la última incidencia, si no hubo un avance después
  let aviso: AvisoEnvio | null = null
  if (!entregado && guia) {
    const ultimaIncidencia = [...eventos].reverse().find(e => INCIDENCIA.includes(e.estado))
    const ultimoAvance = [...eventos].reverse().find(e => AVANCE.includes(e.estado))
    const estadoIncidencia = ultimaIncidencia && (!ultimoAvance || ms(ultimaIncidencia.ocurrido_at) > ms(ultimoAvance.ocurrido_at))
      ? ultimaIncidencia.estado
      : eventos.length === 0 && p.envio_estado && INCIDENCIA.includes(p.envio_estado) ? p.envio_estado : null
    if (estadoIncidencia) {
      const tipo = estadoIncidencia === 'delivery_attempt' ? 'intento' : 'incidencia'
      aviso = { tipo, ...AVISOS[tipo] }
    }
  }

  return { pasos: marcar(lista, entregado), aviso, manual: false }
}

// Todo lo anterior al último paso alcanzado queda hecho (aunque no haya llegado su evento);
// el último alcanzado es el actual, salvo que el envío ya terminó.
function marcar(lista: (Omit<Paso, 'estado'> & { alcanzado: boolean })[], terminado: boolean): Paso[] {
  let ultimo = 0
  lista.forEach((x, i) => { if (x.alcanzado) ultimo = i })
  return lista.map(({ alcanzado: _a, ...x }, i) => ({
    ...x,
    fecha: i <= ultimo ? x.fecha : null,
    estado: i < ultimo || (i === ultimo && terminado) ? 'hecho' : i === ultimo ? 'actual' : 'pendiente',
  }))
}

// "13 dic, 9:40" en hora de México
export function fechaPaso(iso: string): string {
  const d = new Date(iso)
  const dia = d.toLocaleDateString('es-MX', { day: 'numeric', month: 'short', timeZone: 'America/Mexico_City' }).replace('.', '')
  const hora = d.toLocaleTimeString('es-MX', { hour: 'numeric', minute: '2-digit', hour12: false, timeZone: 'America/Mexico_City' })
  return `${dia}, ${hora}`
}
