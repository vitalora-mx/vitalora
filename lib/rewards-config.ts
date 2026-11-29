// ============================================================
// Vitalora Rewards — interruptor y textos compartidos.
// Sin nada secreto: lo pueden importar el navegador (footer, Mi cuenta),
// proxy.ts y el servidor. La lógica con la base está en lib/rewards.ts.
// ============================================================

// Lanzamiento. Lo ÚNICO que enciende Rewards en producción. Después del lanzamiento NO se apaga:
// de él dependen los términos, los textos legales, el Monedero y los puntos apartados.
export const REWARDS_ACTIVO = false

// Freno "visible": en false, el programa se oculta (footer, /rewards, sitemap, FAQ, Lora) y además
// quedan en pausa inscripciones, códigos y uso de puntos. Lo demás sigue. Los otros tres frenos
// están en la base (lib/rewards-interruptores.ts) y se mueven en /admin/rewards.
const INTERRUPTOR_VISIBLE = true

// Para probar en localhost sin encenderlo: NEXT_PUBLIC_REWARDS_PRUEBA=1 en .env.local
// y `npm run dev`. En `next build` / Vercel NODE_ENV es 'production', así que la
// variable no tiene efecto ahí aunque alguien la ponga.
// (NEXT_PUBLIC_REWARDS_OCULTO=1, también solo en desarrollo, prueba "visible" apagado.)
export const REWARDS_LANZADO =
  REWARDS_ACTIVO ||
  (process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_REWARDS_PRUEBA === '1')

export const REWARDS_VISIBLE =
  REWARDS_LANZADO && INTERRUPTOR_VISIBLE &&
  !(process.env.NODE_ENV === 'development' && process.env.NEXT_PUBLIC_REWARDS_OCULTO === '1')

export const SITIO_REWARDS = 'https://vitalora.com.mx'

// Días después de la entrega (pedidos.entregado_at) para acreditar una ganancia
export const DIAS_ACREDITACION = 15

// Enlace que aplica el código solo en el checkout (components/store/CodigoDesdeEnlace.tsx)
export function enlaceCodigo(codigo: string): string {
  return `${SITIO_REWARDS}/?codigo=${encodeURIComponent(codigo)}`
}

// Mensaje para compartir el código (WhatsApp y menú de compartir del celular)
export function mensajeCompartir(codigo: string): string {
  return `Usa mi código ${codigo} y obtén 5% de descuento en cosméticos coreanos ✨ ${enlaceCodigo(codigo)}`
}
