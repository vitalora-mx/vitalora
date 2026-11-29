// ============================================================
// Eliminar cuentas de clientes (Rewards, Parte 6B). SOLO SERVIDOR.
// Revisar y eliminar lo hace la base en un solo cambio (cuenta_revisar, cuenta_eliminar),
// con candados y revisando ahí también que sea el dueño. Aquí solo se borran después
// las fotos de reseñas del almacenamiento; si falla, quedan anotadas para reintentar.
// ============================================================
import { createServiceClient } from '@/lib/supabase/service'

export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const ERRORES: Record<string, { status: number; error: string }> = {
  CUENTA_SIN_PERMISO: { status: 403, error: 'Solo el dueño puede eliminar cuentas.' },
  CUENTA_NO_EXISTE: { status: 404, error: 'La cuenta no existe o ya se eliminó.' },
  CUENTA_DATOS_INVALIDOS: { status: 400, error: 'Datos no válidos. La fecha de la solicitud no puede ser futura ni de hace más de un año.' },
  CUENTA_CORREO_NO_COINCIDE: { status: 400, error: 'El correo que escribiste no es el de esta cuenta.' },
  CUENTA_BLOQUEADA: { status: 409, error: 'La cuenta tiene pendientes que impiden eliminarla. No se cambió nada.' },
  CUENTA_CON_DEUDA: { status: 409, error: 'La cuenta tiene deuda de puntos y no se marcó condonarla. No se cambió nada.' },
  CUENTA_CAMBIO: { status: 409, error: 'Algo cambió en la cuenta desde que la revisaste. No se cambió nada: revisa otra vez.' },
}

export type FalloCuenta = { ok: false; status: number; error: string; codigo?: string }

function fallo(error: { message?: string } | null, que: string): FalloCuenta {
  const codigo = Object.keys(ERRORES).find(c => error?.message === c)
  if (codigo) return { ok: false, codigo, ...ERRORES[codigo] }
  console.error(`Cuentas: ${que}:`, error)
  return { ok: false, status: 500, error: 'Error interno: no se sabe si se completó. Puedes reintentar sin recargar; no se duplica.' }
}

export async function revisarCuenta(userId: string, adminId: string) {
  const db = createServiceClient()
  const { data, error } = await db.rpc('cuenta_revisar', { p_user: userId, p_admin_id: adminId })
  if (error) return fallo(error, 'revisión')
  const resenas = await db.from('resenas').select('id, titulo, comentario, estrellas').eq('user_id', userId).order('id', { ascending: true }).limit(100)
  if (resenas.error) return fallo(resenas.error, 'reseñas')
  return { ok: true as const, revision: data, resenas: resenas.data ?? [] }
}

export interface CuentaEliminada {
  folio: number; repetido: boolean
  // Solo la primera vez; sirven para la confirmación y no se guardan
  email?: string; nombre?: string | null; pedidos?: number; resenas?: number; archivos?: number; miembro?: boolean
}

export async function eliminarCuenta(p: {
  userId: string; adminId: string; correo: string; fecha: string; huella: string; clave: string; condonar: boolean; borrarResenas: boolean
}): Promise<{ ok: true; cuenta: CuentaEliminada } | FalloCuenta> {
  const { data, error } = await createServiceClient().rpc('cuenta_eliminar', {
    p_user: p.userId, p_admin_id: p.adminId, p_correo: p.correo, p_fecha_solicitud: p.fecha, p_huella: p.huella,
    p_clave: p.clave, p_condonar: p.condonar, p_borrar_resenas: p.borrarResenas,
  })
  if (error) return fallo(error, 'eliminación')
  return { ok: true, cuenta: data as CuentaEliminada }
}

// Borra del almacenamiento las fotos anotadas de un folio. Regresa cuántas quedan pendientes.
export async function borrarFotosPendientes(folio: number): Promise<number> {
  const db = createServiceClient()
  for (let vuelta = 0; vuelta < 20; vuelta++) {
    const { data, error } = await db.from('cuentas_eliminadas_archivos').select('id, ruta').eq('cuenta_id', folio).order('id', { ascending: true }).limit(100)
    if (error) throw error
    if (!data?.length) return 0
    // Las que ya no existen no dan error: borrar dos veces es seguro
    const quitar = await db.storage.from('resenas').remove(data.map(f => f.ruta))
    if (quitar.error) {
      console.error('Cuentas: no se borraron las fotos del folio', folio, quitar.error)
      break
    }
    const limpiar = await db.from('cuentas_eliminadas_archivos').delete().in('id', data.map(f => f.id))
    if (limpiar.error) throw limpiar.error
  }
  const { count, error } = await db.from('cuentas_eliminadas_archivos').select('id', { count: 'exact', head: true }).eq('cuenta_id', folio)
  if (error) throw error
  return count ?? 0
}

export async function listaEliminadas() {
  const db = createServiceClient()
  const [cuentas, archivos] = await Promise.all([
    db.from('cuentas_eliminadas').select('id, fecha_solicitud, eliminada_at, admin_email, rewards_miembro_id, pedidos_conservados, resenas_conservadas, resenas_borradas, direcciones_borradas, puntos_perdidos, pendientes_cancelados, deuda_condonada').order('id', { ascending: false }).limit(200),
    db.from('cuentas_eliminadas_archivos').select('cuenta_id').limit(1000),
  ])
  if (cuentas.error) throw cuentas.error
  if (archivos.error) throw archivos.error
  const fotos: Record<number, number> = {}
  for (const a of archivos.data ?? []) fotos[a.cuenta_id] = (fotos[a.cuenta_id] ?? 0) + 1
  return (cuentas.data ?? []).map(c => ({ ...c, fotosPendientes: fotos[c.id] ?? 0 }))
}

// Para quitar a un admin o embajadora: borra su acceso solo si no es también cliente.
// 'error' = no se pudo; la cuenta queda como estaba.
export type ResultadoAcceso = 'borrada' | 'conservada' | 'no_existe' | 'error'

export async function borrarAccesoSiVacio(p: { userId: string } | { email: string }): Promise<ResultadoAcceso> {
  try {
    const { data, error } = await createServiceClient().rpc('cuenta_borrar_si_vacia', {
      p_user: 'userId' in p ? p.userId : null, p_email: 'email' in p ? p.email : null,
    })
    if (error) throw error
    return data as ResultadoAcceso
  } catch (e) {
    console.error('Cuentas: no se pudo quitar el acceso:', e)
    return 'error'
  }
}
