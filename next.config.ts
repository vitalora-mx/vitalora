import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Solo desarrollo: permite abrir `npm run dev` desde el celular en la red local.
  allowedDevOrigins: ['192.168.1.74'],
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