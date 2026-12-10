'use client'

// Editor de producto: "Título para Google" y "Descripción para Google", con contador y
// una vista previa del resultado de búsqueda. Si un campo queda vacío se publica el
// texto automático (lib/seo-producto.ts), y la vista previa muestra justo ese texto.

import { LIMITE_TITULO_SEO, LIMITE_DESCRIPCION_SEO, tituloAutomatico, descripcionAutomatica } from '@/lib/seo-producto'

interface Props {
  titulo: string
  descripcion: string
  nombre: string
  textoDescripcion: string
  ruta: string
  onChange: (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => void
  estiloCampo: React.CSSProperties
  estiloEtiqueta: React.CSSProperties
}

function Contador({ usado, limite }: { usado: number; limite: number }) {
  const lleno = usado >= limite
  return (
    <span style={{ fontSize: '11px', fontWeight: 600, color: lleno ? '#B3261E' : usado >= limite - 10 ? '#B26A00' : '#888' }}>
      {usado} / {limite}
    </span>
  )
}

export default function CamposGoogle({ titulo, descripcion, nombre, textoDescripcion, ruta, onChange, estiloCampo, estiloEtiqueta }: Props) {
  const tituloAuto = tituloAutomatico(nombre || 'Nombre del producto')
  const descripcionAuto = descripcionAutomatica(textoDescripcion, nombre || 'Nombre del producto')
  const tituloFinal = titulo.trim() || tituloAuto
  const descripcionFinal = descripcion.trim() || descripcionAuto
  const tituloLargo = tituloFinal.length > LIMITE_TITULO_SEO

  const nota: React.CSSProperties = { fontSize: '11px', color: '#888', margin: '4px 0 0', lineHeight: 1.5 }
  const etiquetaFila: React.CSSProperties = { display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: '6px' }

  return (
    <div style={{ marginBottom: '16px', padding: '20px', background: '#F7F9FC', borderRadius: '8px', border: '1px solid #DDE3EC' }}>
      <div style={{ ...estiloEtiqueta, marginBottom: '14px' }}>🔍 Cómo se ve en Google</div>

      <div style={{ marginBottom: '14px' }}>
        <div style={etiquetaFila}>
          <label htmlFor="seo_title" style={{ ...estiloEtiqueta, marginBottom: 0 }}>Título para Google</label>
          <Contador usado={titulo.length} limite={LIMITE_TITULO_SEO} />
        </div>
        <input id="seo_title" name="seo_title" value={titulo} onChange={onChange} maxLength={LIMITE_TITULO_SEO}
          placeholder={tituloAuto} style={estiloCampo} />
        <p style={nota}>Vacío = automático (el nombre + &quot;| Vitalora&quot;). Se publica tal cual: si quieres la marca de la tienda al final, escríbela.</p>
      </div>

      <div style={{ marginBottom: '18px' }}>
        <div style={etiquetaFila}>
          <label htmlFor="seo_description" style={{ ...estiloEtiqueta, marginBottom: 0 }}>Descripción para Google</label>
          <Contador usado={descripcion.length} limite={LIMITE_DESCRIPCION_SEO} />
        </div>
        <textarea id="seo_description" name="seo_description" value={descripcion} onChange={onChange} maxLength={LIMITE_DESCRIPCION_SEO}
          rows={3} placeholder={descripcionAuto} style={{ ...estiloCampo, resize: 'vertical' }} />
        <p style={nota}>Vacío = automático: se arma con la descripción del producto y siempre termina en una frase completa.</p>
      </div>

      {/* Vista previa: aproximada, Google decide el corte final según el ancho de la pantalla */}
      <div style={{ background: 'white', border: '1px solid #E3E3E3', borderRadius: '8px', padding: '16px 18px', fontFamily: 'Arial, sans-serif' }}>
        <div style={{ fontSize: '11px', color: '#888', marginBottom: '10px', letterSpacing: '0.04em' }}>VISTA PREVIA</div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '6px' }}>
          <img src="/favicon.ico" alt="" width={26} height={26} style={{ borderRadius: '50%', border: '1px solid #ECECEC', padding: '3px', background: '#F1F3F4' }} />
          <div style={{ lineHeight: 1.3, minWidth: 0 }}>
            <div style={{ fontSize: '14px', color: '#202124' }}>Vitalora</div>
            <div style={{ fontSize: '12px', color: '#4D5156', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              https://vitalora.com.mx › {ruta.split('/').join(' › ')}
            </div>
          </div>
        </div>
        <div style={{ fontSize: '20px', lineHeight: 1.3, color: '#1A0DAB', maxWidth: '600px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', marginBottom: '4px' }}>
          {tituloFinal}
        </div>
        <div style={{ fontSize: '14px', lineHeight: 1.58, color: '#4D5156', maxWidth: '600px', display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden' }}>
          {descripcionFinal}
        </div>
        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '12px' }}>
          <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '10px', background: titulo.trim() ? '#E8F5E9' : '#F1F3F4', color: titulo.trim() ? '#2E7D32' : '#666' }}>
            Título: {titulo.trim() ? 'escrito a mano' : 'automático'}
          </span>
          <span style={{ fontSize: '11px', padding: '2px 8px', borderRadius: '10px', background: descripcion.trim() ? '#E8F5E9' : '#F1F3F4', color: descripcion.trim() ? '#2E7D32' : '#666' }}>
            Descripción: {descripcion.trim() ? 'escrita a mano' : 'automática'}
          </span>
        </div>
        {tituloLargo && (
          <p style={{ fontSize: '12px', color: '#B26A00', margin: '10px 0 0', lineHeight: 1.5 }}>
            El título automático tiene {tituloFinal.length} caracteres: Google probablemente lo cortará. Escribe uno de hasta {LIMITE_TITULO_SEO}.
          </p>
        )}
      </div>
    </div>
  )
}
