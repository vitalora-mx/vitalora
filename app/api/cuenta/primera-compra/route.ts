import { NextRequest, NextResponse } from 'next/server'
import { requireCliente } from '@/lib/cliente-auth'
import { consultarPrimeraCompra } from '@/lib/primera-compra-checkout'

// GET — ¿la cuenta puede usar su descuento de primera compra en un pedido nuevo?
// { disponible, apartadaEn }: apartadaEn es el número del pedido sin pagar que lo tiene.
export async function GET(req: NextRequest) {
  const auth = await requireCliente(req)
  if (!auth.ok) return auth.response
  try {
    return NextResponse.json(await consultarPrimeraCompra(auth.cliente.id))
  } catch (e) {
    console.error('Error consultando la primera compra:', e)
    return NextResponse.json({ error: 'No pudimos consultar tu descuento.' }, { status: 500 })
  }
}
