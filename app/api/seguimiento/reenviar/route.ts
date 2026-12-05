import { NextResponse, after } from 'next/server'
import { correoValido } from '@/lib/correo-valido'
import { permitirIp, permitirClave, hashClave } from '@/lib/limites'
import { idDeNumeroPedido, reenviarEnlace } from '@/lib/seguimiento'
import { enviarCorreoSeguimiento } from '@/lib/correo-seguimiento'

// POST — "¿No encuentras tu correo?": reenvía el enlace de seguimiento al correo de la compra.
// Siempre responde lo mismo (exista o no el pedido, coincida o no el correo, se pase o no del
// límite) y la búsqueda y el correo van DESPUÉS de responder (after), para que ni la respuesta
// ni el tiempo sirvan para adivinar pedidos. Solo los datos mal escritos reciben otro mensaje.
const MENSAJE = 'Si los datos coinciden con un pedido enviado, te mandamos el enlace al correo de la compra. Revisa también tu carpeta de spam.'

export async function POST(req: Request) {
  const body = await req.json().catch(() => null)
  const correo = typeof body?.correo === 'string' ? body.correo.trim().toLowerCase() : ''
  const pedido = typeof body?.pedido === 'string' ? body.pedido.trim() : ''
  if (!correo || correo.length > 254 || !correoValido(correo)) {
    return NextResponse.json({ error: 'Escribe el correo con el que hiciste tu compra.' }, { status: 400 })
  }
  if (!idDeNumeroPedido(pedido)) {
    return NextResponse.json({ error: 'Escribe tu número de pedido como aparece en tu correo, por ejemplo VIT-10055.' }, { status: 400 })
  }

  // Límites: por IP (5 por hora, 20 por día) y por correo (3 por hora, 6 por día).
  // Se revisan igual para todos, antes de saber si el pedido existe.
  const porIp = await permitirIp(req, 'seguimiento', 5, 20)
  const porCorreo = porIp && await permitirClave(`seguimiento-correo:${hashClave(correo)}`, 3, 6)

  if (porIp && porCorreo) {
    after(async () => {
      const r = await reenviarEnlace(correo, pedido, enviarCorreoSeguimiento)
      if (r === 'error') console.error('Seguimiento: no se pudo reenviar el enlace')
    })
  }
  return NextResponse.json({ ok: true, mensaje: MENSAJE })
}
