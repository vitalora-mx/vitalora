// Bloque debajo de la cuadrícula de productos de una página de listado (/cosmeticos):
// el título principal (H1) de la página y el texto editable en Admin → Productos → Categorías.
// Componente de servidor: llega armado en el HTML inicial.
import ReactMarkdown from 'react-markdown'

export default function TextoCategoria({ titulo, contenido }: { titulo: string; contenido: string }) {
  const texto = contenido.trim()
  return (
    <section className="texto-categoria" aria-labelledby="titulo-pagina">
      <div className="texto-categoria-caja">
        <h1 id="titulo-pagina" className="texto-categoria-h1">{titulo}</h1>
        {texto && (
          <div className="texto-categoria-cuerpo">
            <ReactMarkdown>{texto}</ReactMarkdown>
          </div>
        )}
      </div>
    </section>
  )
}
