import { NextRequest, NextResponse } from 'next/server'
import { createServiceClient } from '@/lib/supabase/service'
import { requireCliente } from '@/lib/cliente-auth'
import { eventosDePedidos, lineaDePedido } from '@/lib/seguimiento'

const supabaseAdmin = createServiceClient()

// GET — pedidos del cliente de la sesión.
// No se devuelven rutas internas de archivos: solo tiene_factura (PDF y XML listos y enviados).
// La línea de tiempo del envío se calcula aquí: al navegador solo le llegan los pasos (nunca los eventos).
export async function GET(req: NextRequest) {
  const auth = await requireCliente(req)
  if (!auth.ok) return auth.response

  const { data, error } = await supabaseAdmin
    .from('pedidos')
    .select(`
      id, estado, total, subtotal, descuento, costo_envio, created_at,
      nombre, apellido, calle, numero, ciudad, estado_dir, cp, numero_guia, paqueteria, guia_url_rastreo, envio_estado, enviado_at, entregado_at, cancelado_por,
      skydropx_shipment_id, guia_creada_at,
      factura_pdf_path, factura_xml_path, factura_enviada_at,
      pedido_items (producto_id, nombre, marca, precio, cantidad, variante_nombre)
    `)
    .eq('user_id', auth.cliente.id)
    .neq('estado', 'abandonado') // pedidos que nunca se pagaron: no se le muestran al cliente
    .order('created_at', { ascending: false })

  if (error) return NextResponse.json({ error: 'No se pudieron cargar los pedidos' }, { status: 500 })

  const eventos = await eventosDePedidos((data ?? []).filter(p => p.numero_guia).map(p => p.id))

  // cancelado_por puede traer el correo de un admin: al navegador solo le llega si fue el cliente
  const pedidos = (data ?? []).map(({ factura_pdf_path, factura_xml_path, factura_enviada_at, cancelado_por, skydropx_shipment_id, guia_creada_at, ...p }) => ({
    ...p,
    seguimiento: lineaDePedido({ ...p, skydropx_shipment_id, guia_creada_at }, eventos.get(p.id) || []),
    canceladoPorCliente: cancelado_por === 'cliente',
    tiene_factura: !!(factura_pdf_path && factura_xml_path && factura_enviada_at),
  }))
  return NextResponse.json(pedidos)
}
