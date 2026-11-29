import { NextResponse } from 'next/server'
import { REWARDS_VISIBLE } from '@/lib/rewards-config'
import { leerInterruptores } from '@/lib/rewards-interruptores'

export const dynamic = 'force-dynamic'

// GET — qué partes de Rewards funcionan ahora (página pública /rewards). Nada personal.
export async function GET() {
  if (!REWARDS_VISIBLE) return NextResponse.json({ error: 'No encontrado' }, { status: 404 })
  return NextResponse.json(await leerInterruptores(), { headers: { 'Cache-Control': 'no-store' } })
}
