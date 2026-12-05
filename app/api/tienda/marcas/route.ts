import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'
import { compararNombre } from '@/lib/orden'

// GET /api/tienda/marcas — marcas de cosméticos con al menos un producto activo, A → Z.
// La usa el menú "Marcas" del encabezado de Cosméticos. Se guarda en caché una hora,
// igual que la lista de /cosmeticos.
export const dynamic = 'force-static'
export const revalidate = 3600

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)

export async function GET() {
  const { data, error } = await supabase
    .from('productos')
    .select('marca')
    .eq('activo', true)
    .eq('tipo', 'cosmetico')
  if (error) return NextResponse.json({ error: 'No se pudieron cargar las marcas' }, { status: 500 })

  // Una sola entrada por marca aunque cambien mayúsculas o espacios en algún producto
  const marcas: string[] = []
  for (const { marca } of data || []) {
    const limpia = String(marca || '').trim()
    if (limpia && !marcas.some(m => compararNombre(m, limpia) === 0)) marcas.push(limpia)
  }
  return NextResponse.json(marcas.sort(compararNombre))
}
