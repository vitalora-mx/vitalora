// Fecha de expiración de los códigos de descuento (/admin/codigos).
// El admin elige un día (input date, "AAAA-MM-DD") y ese día es el ÚLTIMO en que el código sirve:
// vence al terminar ese día en hora de la Ciudad de México (23:59:59.999), no a medianoche UTC
// (que en México es a las 6 p. m. del día anterior).

export const ZONA_MX = 'America/Mexico_City'

const SOLO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/

// Minutos que la hora de México va detrás de UTC en ese instante (hoy 360: UTC−6 sin horario de verano).
function desfaseMexico(instante: number): number {
  const partes = Object.fromEntries(
    new Intl.DateTimeFormat('en-US', {
      timeZone: ZONA_MX, hourCycle: 'h23',
      year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }).formatToParts(new Date(instante)).map(p => [p.type, p.value]),
  )
  const comoUTC = Date.UTC(+partes.year, +partes.month - 1, +partes.day, +partes.hour, +partes.minute, +partes.second)
  return Math.round((Math.floor(instante / 1000) * 1000 - comoUTC) / 60000)
}

// "2026-12-04" → "2026-12-05T05:59:59.999Z". null si no es una fecha válida.
export function finDelDiaMexico(fecha: string): string | null {
  const m = SOLO_FECHA.exec(fecha)
  if (!m) return null
  const [a, mes, dia] = [+m[1], +m[2], +m[3]]
  const base = Date.UTC(a, mes - 1, dia, 23, 59, 59, 999)
  const d = new Date(base)
  if (d.getUTCFullYear() !== a || d.getUTCMonth() !== mes - 1 || d.getUTCDate() !== dia) return null
  return new Date(base + desfaseMexico(base) * 60000).toISOString()
}

// Lo que manda el formulario: vacío = sin expiración; "AAAA-MM-DD" = fin de ese día en México.
// Cualquier otra cosa es un error (no se guarda una hora a ciegas).
export function fechaFinDesdeFormulario(valor: unknown): { ok: true; fecha: string | null } | { ok: false } {
  if (valor === undefined || valor === null || valor === '') return { ok: true, fecha: null }
  if (typeof valor !== 'string') return { ok: false }
  const fecha = finDelDiaMexico(valor.trim())
  return fecha ? { ok: true, fecha } : { ok: false }
}

// Día que se muestra en el admin, en hora de México (no la del navegador).
export function diaMexico(iso: string): string {
  return new Date(iso).toLocaleDateString('es-MX', { timeZone: ZONA_MX, day: 'numeric', month: 'short', year: 'numeric' })
}
