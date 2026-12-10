// Texto de una guía (Markdown), armado en el servidor: llega completo en el HTML inicial.
// Un "# Título" dentro del texto se muestra como subtítulo (h2): la página tiene un solo H1.
// Los enlaces a otros sitios abren en otra pestaña; las imágenes cargan al acercarse.
import ReactMarkdown, { type Components } from 'react-markdown'

const componentes: Components = {
  h1: ({ children }) => <h2>{children}</h2>,
  a: ({ href, children }) => {
    const externo = !!href && /^https?:\/\//.test(href) && !href.startsWith('https://vitalora.com.mx')
    return externo
      ? <a href={href} target="_blank" rel="noopener noreferrer">{children}</a>
      : <a href={href}>{children}</a>
  },
  // eslint-disable-next-line @next/next/no-img-element
  img: ({ src, alt }) => <img src={typeof src === 'string' ? src : undefined} alt={alt || ''} loading="lazy" decoding="async" />,
}

export default function ContenidoGuia({ markdown, className = 'guia-contenido' }: { markdown: string; className?: string }) {
  return (
    <div className={className}>
      <ReactMarkdown components={componentes}>{markdown}</ReactMarkdown>
    </div>
  )
}
