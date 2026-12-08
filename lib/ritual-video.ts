// Videos de Ritual de YouTube o de TikTok: qué miniatura y qué reproductor usar según la plataforma.
// Lo usan la tienda (inicio, /ritual, /ritual/videos, /ritual/[slug]) y el admin. Seguro para el navegador.
//  - YouTube: miniaturas de i.ytimg.com (no se guarda copia).
//  - TikTok: miniatura = copia propia en el bucket "ritual" (miniatura_url; la de TikTok caduca).
//    Reproductor oficial de TikTok (player/v1), que se carga solo al tocar la tarjeta o la miniatura.

export interface MedioVideo {
  plataforma?: string | null
  youtube_id?: string | null
  tiktok_id?: string | null
  miniatura_url?: string | null
}

export function esTiktok(v: MedioVideo): boolean {
  return v.plataforma === 'tiktok' && !!v.tiktok_id
}

// Miniatura normal (listas, vista previa al compartir, datos para Google)
export function miniaturaVideo(v: MedioVideo): string | undefined {
  if (esTiktok(v)) return v.miniatura_url || undefined
  return v.youtube_id ? `https://i.ytimg.com/vi/${v.youtube_id}/hqdefault.jpg` : undefined
}

// Reproductor de TikTok. rel=0: al terminar sugiere videos del mismo creador, no recomendaciones al azar.
// Sin descripción ni música: la página ya muestra título y crédito.
export function reproductorTiktok(id: string, autoplay = true): string {
  return `https://www.tiktok.com/player/v1/${id}?autoplay=${autoplay ? 1 : 0}&rel=0&description=0&music_info=0&native_context_menu=0`
}

export const PERMISOS_TIKTOK = 'autoplay; encrypted-media; fullscreen; picture-in-picture'
