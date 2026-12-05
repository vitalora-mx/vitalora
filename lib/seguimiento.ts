// ============================================================
// Seguimiento del envío para invitados (SOLO SERVIDOR).
//
//  - Clave propia de solo lectura (no es acceso_token, que permite subir comprobantes):
//    32 bytes al azar en base64url. En la base solo se guarda su hash (seguimiento_claves).
//  - Se crea al mandar el correo de guía y al pedir un reenvío ("¿No encuentras tu correo?").
//    Un pedido puede tener varias; todas sirven hasta que caduca el seguimiento.
//  - Caduca 60 días después de la entrega. Pedido cancelado o reembolsado: no disponible.
//  - La página solo recibe: número de pedido, paquetería, guía, enlace de rastreo y pasos.
// ============================================================
import { createHash, randomBytes } from 'crypto'
import { createServiceClient } from '@/lib/supabase/service'
import { permitirClave } from '@/lib/limites'
import { formatearNumeroPedido } from '@/lib/utils'
import { envioCliente } from '@/lib/estado-cliente'
import { lineaTiempo, ESTADOS_LINEA_TIEMPO, type LineaTiempo, type EventoEnvio } from '@/lib/linea-tiempo'

export const URL_SEGUIMIENTO = 'https://vitalora.com.mx/seguimiento'
export const DIAS_VIGENCIA = 60
const DIA_MS = 24 * 60 * 60 * 1000
const FORMATO_CLAVE = /^[A-Za-z0-9_-]{43}$/
// Estados del pedido en los que el seguimiento se puede ver
const VISIBLES = ['pagado', 'preparando', 'enviado', 'entregado', 'reembolso_parcial']

export const hashSeguimiento = (clave: string) => createHash('sha256').update(clave).digest('hex')

interface PedidoSeguimiento {
  id: number; estado: string; numero_guia: string | null; paqueteria: string | null
  guia_url_rastreo: string | null; skydropx_shipment_id: string | null; guia_creada_at: string | null
  enviado_at: string | null; entregado_at: string | null; envio_estado: string | null
}
const CAMPOS = 'id, estado, numero_guia, paqueteria, guia_url_rastreo, skydropx_shipment_id, guia_creada_at, enviado_at, entregado_at, envio_estado'

// ¿Se puede ver el seguimiento? Con guía, en un estado visible y hasta 60 días después de la entrega.
export function seguimientoVigente(p: { estado: string; numero_guia: string | null; entregado_at: string | null }, ahora = Date.now()): boolean {
  if (!(p.numero_guia || '').trim() || !VISIBLES.includes(p.estado)) return false
  if (p.entregado_at && ahora > Date.parse(p.entregado_at) + DIAS_VIGENCIA * DIA_MS) return false
  return true
}

// Crea una clave nueva para el pedido. Regresa el enlace completo, o null si no se pudo (nunca lanza).
export async function crearEnlaceSeguimiento(pedidoId: number, origen: 'correo_guia' | 'reenvio'): Promise<string | null> {
  try {
    const clave = randomBytes(32).toString('base64url')
    const { error } = await createServiceClient()
      .from('seguimiento_claves')
      .insert({ pedido_id: pedidoId, clave_hash: hashSeguimiento(clave), origen })
    if (error) {
      console.error('Seguimiento: no se pudo crear la clave', error.message)
      return null
    }
    return `${URL_SEGUIMIENTO}/${clave}`
  } catch (e) {
    console.error('Seguimiento: no se pudo crear la clave', e)
    return null
  }
}

// Eventos de la línea de tiempo (solo estado, guía y fecha: nunca descripción, ubicación ni payload)
export async function eventosDePedidos(ids: number[]): Promise<Map<number, EventoEnvio[]>> {
  const mapa = new Map<number, EventoEnvio[]>()
  if (ids.length === 0) return mapa
  const { data, error } = await createServiceClient()
    .from('envio_eventos')
    .select('pedido_id, numero_guia, estado, ocurrido_at')
    .in('pedido_id', ids)
    .in('estado', ESTADOS_LINEA_TIEMPO)
  if (error) console.error('Seguimiento: no se pudieron leer los eventos', error.message)
  for (const e of data || []) {
    const lista = mapa.get(e.pedido_id) || []
    lista.push({ numero_guia: e.numero_guia, estado: e.estado, ocurrido_at: e.ocurrido_at })
    mapa.set(e.pedido_id, lista)
  }
  return mapa
}

export function lineaDePedido(p: PedidoSeguimiento, eventos: EventoEnvio[]): LineaTiempo | null {
  return lineaTiempo({
    estado: p.estado, numero_guia: p.numero_guia, esSkydropx: !!p.skydropx_shipment_id,
    guia_creada_at: p.guia_creada_at, enviado_at: p.enviado_at, entregado_at: p.entregado_at, envio_estado: p.envio_estado,
  }, eventos)
}

export interface VistaSeguimiento {
  numeroPedido: string
  paqueteria: string | null
  guia: string
  enlace: string | null
  linea: LineaTiempo
}

// Lo que ve la página de un enlace. null = no existe, caducó o el pedido ya no se puede seguir
// (la página muestra el mismo mensaje en todos los casos).
export async function vistaPorClave(clave: string): Promise<VistaSeguimiento | null> {
  if (!FORMATO_CLAVE.test(clave)) return null
  const db = createServiceClient()
  const { data: fila } = await db.from('seguimiento_claves').select('pedido_id').eq('clave_hash', hashSeguimiento(clave)).maybeSingle()
  if (!fila) return null
  const { data: p } = await db.from('pedidos').select(CAMPOS).eq('id', fila.pedido_id).maybeSingle<PedidoSeguimiento>()
  if (!p || !seguimientoVigente(p)) return null
  const envio = envioCliente(p)
  const linea = lineaDePedido(p, (await eventosDePedidos([p.id])).get(p.id) || [])
  if (!envio || !linea) return null
  return { numeroPedido: formatearNumeroPedido(p.id), paqueteria: envio.paqueteria, guia: envio.guia, enlace: envio.enlace, linea }
}

// "VIT-10055", "vit 10055", "#10055" o "10055" → 55. null si no tiene forma de número de pedido.
export function idDeNumeroPedido(texto: string): number | null {
  const m = String(texto ?? '').trim().match(/^(?:vit[-\s]?)?#?(\d{5,9})$/i)
  if (!m) return null
  const id = Number(m[1]) - 10000
  return id > 0 ? id : null
}

// Reenvío del enlace (se llama DESPUÉS de responder, con after()). Solo manda el correo si el
// correo coincide con el de la compra y el seguimiento está vigente. Nunca lanza.
export async function reenviarEnlace(correo: string, numeroPedido: string, avisar: (pedidoId: number, email: string, enlace: string) => Promise<boolean>): Promise<'enviado' | 'sin_coincidencia' | 'limite' | 'error'> {
  try {
    const id = idDeNumeroPedido(numeroPedido)
    if (!id) return 'sin_coincidencia'
    const { data: p } = await createServiceClient()
      .from('pedidos').select('id, email, estado, numero_guia, entregado_at').eq('id', id).maybeSingle()
    if (!p || (p.email || '').trim().toLowerCase() !== correo.trim().toLowerCase() || !seguimientoVigente(p)) return 'sin_coincidencia'
    // Máximo 3 reenvíos por pedido al día (además de los límites por IP y por correo de la ruta)
    if (!(await permitirClave(`seguimiento-pedido:${p.id}`, 3, 3))) return 'limite'
    const enlace = await crearEnlaceSeguimiento(p.id, 'reenvio')
    if (!enlace) return 'error'
    return (await avisar(p.id, p.email, enlace)) ? 'enviado' : 'error'
  } catch (e) {
    console.error('Seguimiento: reenvío falló', e)
    return 'error'
  }
}
