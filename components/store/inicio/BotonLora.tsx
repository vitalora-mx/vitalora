'use client'

// Abre el chat de Lora (el botón flotante #loraFab de LoraChat).
export default function BotonLora({ className, children }: { className: string; children: React.ReactNode }) {
  return (
    <button type="button" className={className} onClick={() => document.getElementById('loraFab')?.click()}>
      {children}
    </button>
  )
}
