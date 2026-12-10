import type { NextConfig } from "next";
import { HTML_LIMITED_BOT_UA_RE } from "next/dist/shared/lib/router/utils/html-bots";

// Servidor de Supabase (de .env.local / variables de Vercel): miniaturas propias de los TikTok de Ritual
const SUPABASE_HOST = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : null

const nextConfig: NextConfig = {
  // Googlebot no está en la lista de Next que recibe los metadatos sin "streaming": se los podía mandar
  // al final del <body>, donde Google no toma en cuenta el canonical. Con esto siempre van en el <head>
  // (Search Console: "Duplicate without user-selected canonical"). Lista de Next + Googlebot.
  htmlLimitedBots: new RegExp(`${HTML_LIMITED_BOT_UA_RE.source}|Googlebot`, 'i'),
  // Solo desarrollo: permite abrir `npm run dev` desde el celular en la red local.
  allowedDevOrigins: ['192.168.1.74'],
  images: {
    // Miniaturas de "03 / Ritual" en el inicio (YouTube y la copia propia de los TikTok en el bucket ritual):
    // se sirven reducidas a la medida de la tarjeta
    remotePatterns: [
      { protocol: 'https', hostname: 'i.ytimg.com', pathname: '/vi/**', search: '' },
      ...(SUPABASE_HOST ? [{ protocol: 'https' as const, hostname: SUPABASE_HOST, pathname: '/storage/v1/object/public/ritual/**', search: '' }] : []),
    ],
  },
  async redirects() {
    return [
      {
        source: '/cosmeticos/kits',
        destination: '/cosmeticos?categoria=Kits',
        permanent: true,
      },
      {
        // Temporal mientras los suplementos estén pausados (lib/tienda.ts)
        source: '/suplementos/kits',
        destination: '/cosmeticos',
        permanent: false,
      },
    ]
  },
};

export default nextConfig;