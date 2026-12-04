// Validación del correo del comprador (checkout). Sin secretos: la usan el navegador y el servidor.
// La regla anterior (/^[^\s@]+@[^\s@]+\.[^\s@]+$/) aceptaba "nombre@gmail.com." (punto al final),
// y los correos del pedido se iban a una dirección que no existe.

const LOCAL = /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*$/i
const ETIQUETA = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?$/i
const TLD = /^[a-z]{2,}$/i

// true si el correo tiene forma válida: parte local sin puntos al inicio, al final ni seguidos;
// dominio con al menos dos partes, sin punto al final, y terminación de letras (com, mx, com.mx…).
export function correoValido(valor: string): boolean {
  const correo = valor.trim()
  if (correo.length === 0 || correo.length > 254) return false
  const arroba = correo.lastIndexOf('@')
  if (arroba <= 0 || correo.indexOf('@') !== arroba) return false
  const local = correo.slice(0, arroba), dominio = correo.slice(arroba + 1)
  if (local.length > 64 || !LOCAL.test(local)) return false
  const partes = dominio.split('.')
  if (partes.length < 2 || dominio.length > 253) return false
  if (!partes.every(p => p.length <= 63 && ETIQUETA.test(p))) return false
  return TLD.test(partes[partes.length - 1])
}

export const MENSAJE_CORREO_INVALIDO = 'Revisa tu correo electrónico: parece mal escrito (por ejemplo, termina en punto o le falta una parte).'
