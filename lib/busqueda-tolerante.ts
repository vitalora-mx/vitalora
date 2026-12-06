// ============================================================
// Búsqueda de la tienda, tolerante a errores (solo servidor).
//
// 1) Nombres de marca escritos de otra forma (sin aviso):
//    - juntos o separados: "axisy" = AXIS-Y, "roundlab" = Round Lab, "skin 1004" = Skin1004
//    - alias de la tabla marca_alias: "equal berry" = Eqqual Berry, "doctor althea" = Dr Althea
// 2) Si así no hay resultados, cada palabra que no aparece en NINGÚN producto
//    (ni en descripción ni en ingredientes) se cambia por la palabra más parecida
//    del catálogo: "anau" → "anua", "hartleaf" → "heartleaf", "madagscar" → "madagascar".
//    La tienda muestra los productos corregidos con "¿Quisiste decir …?" arriba.
//
// Una palabra de 1 a 3 letras nunca se corrige; de 4 a 7 admite 1 error
// (letra de más, de menos, cambiada o dos letras volteadas) y de 8 o más, 2.
// ============================================================
import { palabrasDe, normalizar, textoDe, coincideTodas } from './busqueda'
import { expandirSinonimos, GRUPOS_SINONIMOS } from './sinonimos'

export interface ProductoBuscable {
  id: number
  nombre: unknown
  marca: unknown
  sku: unknown
  categoria: unknown
  descripcion?: unknown
  ingredientes?: unknown
}

export interface MarcaBuscable {
  nombre: string        // como aparece en productos.marca
  alias: string[]       // de la tabla marca_alias
}

export interface ResultadoBusqueda {
  rango: Map<number, number>   // id del producto → 0 (mejor) a 3
  correccion: string | null    // texto corregido, si hubo que corregir
}

// Un "término" de la búsqueda: una palabra o un nombre de marca (que puede ser de varias palabras)
interface Termino {
  texto: string          // como se muestra en "¿Quisiste decir …?"
  exactas: string[]      // lo que cuenta como coincidencia directa
  alternativas: string[] // exactas + sinónimos
  esMarca: boolean
}

// Solo letras y números: "AXIS-Y" → "axisy", "Round Lab" → "roundlab"
export function compacto(texto: unknown): string {
  return normalizar(texto).replace(/[^a-z0-9]/g, '')
}

// ---------- 1) Marcas ----------

interface FormaMarca { compacto: string; marca: string }

function formasDeMarcas(marcas: MarcaBuscable[]): FormaMarca[] {
  const formas: FormaMarca[] = []
  for (const m of marcas) {
    for (const forma of [m.nombre, ...m.alias]) {
      const c = compacto(forma)
      if (c.length >= 3) formas.push({ compacto: c, marca: m.nombre })
    }
  }
  return formas
}

// Junta de 3 en 3, de 2 en 2 o de 1 en 1 las palabras que forman el nombre de una marca
function terminosDe(palabras: string[], formas: FormaMarca[]): Termino[] {
  const terminos: Termino[] = []
  let i = 0
  while (i < palabras.length) {
    let marca: string | null = null
    let largo = 0
    for (let n = Math.min(3, palabras.length - i); n >= 1 && !marca; n--) {
      const junto = compacto(palabras.slice(i, i + n).join(''))
      const forma = formas.find(f => f.compacto === junto)
      if (forma) { marca = forma.marca; largo = n }
    }
    if (marca) {
      const escrito = palabras.slice(i, i + largo).join(' ')
      const exactas = Array.from(new Set([normalizar(marca), escrito]))
      terminos.push({ texto: marca, exactas, alternativas: exactas, esMarca: true })
      i += largo
    } else {
      const p = palabras[i]
      terminos.push({ texto: p, exactas: [p], alternativas: expandirSinonimos(p), esMarca: false })
      i++
    }
  }
  return terminos
}

// ---------- Búsqueda con rango (igual que antes) ----------

interface Textos { id: number; nombre: string; principal: string; completo: string }

function textosDe(productos: ProductoBuscable[]): Textos[] {
  return productos.map(p => {
    const principal = textoDe(p.nombre, p.marca, p.sku, p.categoria)
    return {
      id: p.id,
      nombre: textoDe(p.nombre),
      principal,
      completo: textoDe(principal, p.descripcion, p.ingredientes),
    }
  })
}

// Orden: 1) las palabras tal cual en el nombre, 2) tal cual en nombre/marca/SKU/categoría,
// 3) con sinónimos en esos campos, 4) usando también descripción e ingredientes.
function rangoDe(terminos: Termino[], textos: Textos[]): Map<number, number> {
  const exactas = terminos.map(t => t.exactas)
  const alternativas = terminos.map(t => t.alternativas)
  const rango = new Map<number, number>()
  for (const t of textos) {
    if (coincideTodas(exactas, t.nombre)) rango.set(t.id, 0)
    else if (coincideTodas(exactas, t.principal)) rango.set(t.id, 1)
    else if (coincideTodas(alternativas, t.principal)) rango.set(t.id, 2)
    else if (coincideTodas(alternativas, t.completo)) rango.set(t.id, 3)
  }
  return rango
}

// ---------- 2) Corrección de palabras ----------

// Distancia de edición con trasposición de dos letras vecinas (Damerau, versión OSA)
export function distancia(a: string, b: string, maximo: number): number {
  if (Math.abs(a.length - b.length) > maximo) return maximo + 1
  const filas: number[][] = []
  for (let i = 0; i <= a.length; i++) {
    filas.push([i])
    for (let j = 1; j <= b.length; j++) filas[i][j] = i === 0 ? j : 0
  }
  for (let i = 1; i <= a.length; i++) {
    let menorDeLaFila = Infinity
    for (let j = 1; j <= b.length; j++) {
      const costo = a[i - 1] === b[j - 1] ? 0 : 1
      let d = Math.min(filas[i - 1][j] + 1, filas[i][j - 1] + 1, filas[i - 1][j - 1] + costo)
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d = Math.min(d, filas[i - 2][j - 2] + 1)
      filas[i][j] = d
      if (d < menorDeLaFila) menorDeLaFila = d
    }
    if (menorDeLaFila > maximo) return maximo + 1
  }
  return filas[a.length][b.length]
}

export function erroresPermitidos(palabra: string): number {
  if (palabra.length < 4) return 0
  return palabra.length < 8 ? 1 : 2
}

interface Palabra { texto: string; marca: string | null }

// Vocabulario: palabras de nombre, marca y categoría de los productos visibles (y la forma
// compacta de las que llevan guion), palabras del diccionario de sinónimos (lo que la gente
// escribe en español: "vitamina", "mascarilla") y las marcas con sus alias, juntas.
function vocabularioDe(productos: ProductoBuscable[], formas: FormaMarca[]): Palabra[] {
  const palabras = new Set<string>()
  const agregar = (w: string) => { if (w.length >= 3 && /[a-z]/.test(w)) palabras.add(w) }
  for (const p of productos) {
    for (const campo of [p.nombre, p.marca, p.categoria]) {
      for (const trozo of normalizar(campo).split(/\s+/)) {
        const partes = trozo.split(/[^a-z0-9]+/).filter(Boolean)
        partes.forEach(agregar)
        if (partes.length > 1) agregar(partes.join(''))
      }
    }
  }
  for (const grupo of GRUPOS_SINONIMOS) {
    for (const termino of grupo) normalizar(termino).split(/\s+/).forEach(agregar)
  }
  const vocab: Palabra[] = Array.from(palabras, texto => ({ texto, marca: null }))
  for (const f of formas) vocab.push({ texto: f.compacto, marca: f.marca })
  return vocab
}

// La palabra del vocabulario más parecida, o null si ninguna está lo bastante cerca.
// Desempate: misma primera letra, luego marca, luego la que encuentra más productos.
function masParecida(palabra: string, vocab: Palabra[], productosDe: (v: Palabra) => number): Palabra | null {
  const maximo = erroresPermitidos(palabra)
  if (maximo === 0) return null
  let mejor: Palabra | null = null
  let mejorPuntaje: number[] = []
  for (const v of vocab) {
    const d = distancia(palabra, v.texto, maximo)
    if (d === 0 || d > maximo) continue
    const puntaje = [d, v.texto[0] === palabra[0] ? 0 : 1, v.marca ? 0 : 1]
    const comparado = mejor ? compararPuntajes(puntaje, mejorPuntaje) : -1
    if (comparado < 0 || (comparado === 0 && productosDe(v) > productosDe(mejor!))) { mejor = v; mejorPuntaje = puntaje }
  }
  return mejor
}

function compararPuntajes(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] - b[i]
  return 0
}

// ---------- Entrada principal ----------

export function buscarProductos(
  busqueda: string,
  productos: ProductoBuscable[],
  marcas: MarcaBuscable[],
): ResultadoBusqueda {
  const palabras = palabrasDe(busqueda)
  if (palabras.length === 0) return { rango: new Map(), correccion: null }

  const formas = formasDeMarcas(marcas)
  const textos = textosDe(productos)
  const terminos = terminosDe(palabras, formas)
  const rango = rangoDe(terminos, textos)
  if (rango.size > 0) return { rango, correccion: null }

  // Sin resultados: corregir
  const vocab = vocabularioDe(productos, formas)
  const formasComoPalabras: Palabra[] = formas.map(f => ({ texto: f.compacto, marca: f.marca }))
  // Cuántos productos encuentra cada opción (para desempatar), calculado solo cuando hace falta
  const cuenta = new Map<string, number>()
  const productosDe = (v: Palabra): number => {
    const clave = (v.marca ?? '') + '|' + v.texto
    let n = cuenta.get(clave)
    if (n === undefined) {
      const alts = v.marca ? [normalizar(v.marca)] : expandirSinonimos(v.texto)
      n = textos.filter(x => alts.some(a => (v.marca ? x.principal : x.completo).includes(a))).length
      cuenta.set(clave, n)
    }
    return n
  }
  const terminoMarca = (marca: string): Termino => {
    const exactas = [normalizar(marca)]
    return { texto: marca, exactas, alternativas: exactas, esMarca: true }
  }
  let corrigio = false
  const corregidos: Termino[] = []
  for (let i = 0; i < terminos.length; ) {
    const t = terminos[i]
    if (t.esMarca) { corregidos.push(t); i++; continue }

    // a) 3 o 2 palabras seguidas que, juntas, son una marca con algún error ("round lap", "dear clairs")
    let unidas = 0
    for (let n = Math.min(3, terminos.length - i); n >= 2 && !unidas; n--) {
      const grupo = terminos.slice(i, i + n)
      if (grupo.some(g => g.esMarca)) continue
      const v = masParecida(compacto(grupo.map(g => g.texto).join('')), formasComoPalabras, productosDe)
      if (v?.marca) { corregidos.push(terminoMarca(v.marca)); unidas = n }
    }
    if (unidas) { corrigio = true; i += unidas; continue }

    // b) una palabra que no aparece en ningún producto (ni en descripción ni en ingredientes)
    i++
    if (textos.some(x => t.alternativas.some(a => x.completo.includes(a)))) { corregidos.push(t); continue }
    const v = masParecida(t.texto, vocab, productosDe)
    if (!v) { corregidos.push(t); continue }
    corrigio = true
    corregidos.push(v.marca
      ? terminoMarca(v.marca)
      : { texto: v.texto, exactas: [v.texto], alternativas: expandirSinonimos(v.texto), esMarca: false })
  }
  if (!corrigio) return { rango, correccion: null }

  const rangoCorregido = rangoDe(corregidos, textos)
  if (rangoCorregido.size === 0) return { rango, correccion: null }
  return { rango: rangoCorregido, correccion: corregidos.map(t => t.texto).join(' ') }
}
