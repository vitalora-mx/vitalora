'use client'

import { useState, useEffect, useRef } from 'react'
import Link from 'next/link'
import { useCartStore } from '@/store/cartStore'
import { useAuthStore, fetchCliente } from '@/store/authStore'
import { useIsMobile } from '@/hooks/useIsMobile'
import { leerPedidoPendiente, guardarPedidoPendiente, borrarPedidoPendiente } from '@/lib/pedido-pendiente'
import { leerBorradorCheckout, guardarBorradorCheckout, borrarBorradorCheckout, cuentaDelBorradorCoincide, type BorradorCheckout } from '@/lib/checkout-borrador'
import { leerCodigoEnlace, borrarCodigoEnlace } from '@/lib/codigo-guardado'
import { REWARDS_LANZADO, REWARDS_VISIBLE } from '@/lib/rewards-config'
import AvisoPrivacidadCorto from '@/components/store/AvisoPrivacidadCorto'
import CajaPuntos from '@/components/store/rewards/CajaPuntos'
import AvisoApartados, { type Apartado } from '@/components/store/rewards/AvisoApartados'
import { correoValido, MENSAJE_CORREO_INVALIDO } from '@/lib/correo-valido'

const ENVIO_GRATIS = 1000
const COSTO_ENVIO = 99

interface Direccion {
  id: number; nombre_etiqueta: string; calle: string; numero: string; interior: string
  colonia: string; ciudad: string; estado: string; cp: string; referencia: string; es_principal: boolean
}


function normalizarCiudadCheckout(txt: string): string {
  return (txt || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/\s+/g, ' ').trim()
}

export default function CheckoutPage() {
  const { items, total, vaciarCarrito } = useCartStore()
  const { user, isLoggedIn, cerrarSesion } = useAuthStore()
  const isMobile = useIsMobile()
  const [intentoPaso1, setIntentoPaso1] = useState(false)
  const [intentoPaso2, setIntentoPaso2] = useState(false)
  const [mounted, setMounted] = useState(false)
  const [paso, setPaso] = useState(1)
  const [enviando, setEnviando] = useState(false)

  // Al ir a Mercado Pago (o a la página de transferencia) la página se queda en "Procesando...".
  // Si el cliente regresa con "atrás", el navegador puede restaurarla desde su caché (bfcache)
  // con ese estado congelado. `saliendo` marca que ya se redirigió: al volver (pageshow, foco o
  // pestaña visible) se reactiva el botón. Mientras una petición sigue en curso NO se reactiva,
  // para no permitir un doble pedido.
  const saliendo = useRef(false)
  const respaldoSalida = useRef<ReturnType<typeof setTimeout> | null>(null)

  function irA(url: string) {
    saliendo.current = true
    window.location.href = url
    // Respaldo: si en 15 s la página sigue visible (la redirección no ocurrió), se reactiva
    if (respaldoSalida.current) clearTimeout(respaldoSalida.current)
    respaldoSalida.current = setTimeout(() => {
      if (saliendo.current && document.visibilityState === 'visible') { saliendo.current = false; setEnviando(false) }
    }, 15000)
  }

  useEffect(() => {
    const reactivar = () => {
      if (!saliendo.current) return
      saliendo.current = false
      if (respaldoSalida.current) clearTimeout(respaldoSalida.current)
      setEnviando(false)
    }
    const alMostrar = (e: PageTransitionEvent) => {
      // persisted = la página vino de la caché del navegador ("atrás"/"adelante")
      if (e.persisted) { saliendo.current = true; reactivar() }
    }
    const alCambiarVisibilidad = () => { if (document.visibilityState === 'visible') reactivar() }
    window.addEventListener('pageshow', alMostrar)
    window.addEventListener('focus', reactivar)
    document.addEventListener('visibilitychange', alCambiarVisibilidad)
    return () => {
      window.removeEventListener('pageshow', alMostrar)
      window.removeEventListener('focus', reactivar)
      document.removeEventListener('visibilitychange', alCambiarVisibilidad)
      if (respaldoSalida.current) clearTimeout(respaldoSalida.current)
    }
  }, [])
  const [datosConfirmados, setDatosConfirmados] = useState(false)
  const [metodoPago, setMetodoPago] = useState('mercadopago')
  const [direcciones, setDirecciones] = useState<Direccion[]>([])
  const [direccionSeleccionada, setDireccionSeleccionada] = useState<number | null>(null)
  const [usarNuevaDireccion, setUsarNuevaDireccion] = useState(false)
  const [perfilCargado, setPerfilCargado] = useState(false)
  const [descuentoPrimeraCompra, setDescuentoPrimeraCompra] = useState(false)
  // La cuenta todavía tiene su primera compra (aunque ahora la sustituya un código)
  const [primeraCompraDisponible, setPrimeraCompraDisponible] = useState(false)
  // Pedido sin pagar que tiene apartado el descuento (por eso no se aplica aquí)
  const [primeraCompraApartada, setPrimeraCompraApartada] = useState<string | null>(null)
  // Al pagar, el servidor dijo que el descuento ya no es para este pedido: se sigue sin él
  const [sinPrimeraCompra, setSinPrimeraCompra] = useState(false)
  const [codigoInput, setCodigoInput] = useState('')
  const [codigoAplicado, setCodigoAplicado] = useState<{ codigo: string; tipo: string; valor: number; montoDescuento: number; descripcion: string; descuentoEnvio?: string; envioPrecioFijo?: number; ciudadRestringida?: string | null; ciudadCoincide?: boolean; esRewards?: boolean; desdeEnlace?: boolean } | null>(null)
  const [codigoError, setCodigoError] = useState('')
  // Vitalora Rewards: saldo del Monedero y puntos que el cliente quiere usar
  const [rewards, setRewards] = useState<{ miembro: boolean; activo?: boolean; usoPausado?: boolean; disponibles: number; reutilizables: number; apartados: Apartado[] } | null>(null)
  const [puntosUsar, setPuntosUsar] = useState(0)
  const [avisoPuntos, setAvisoPuntos] = useState('')
  const [validandoCodigo, setValidandoCodigo] = useState(false)
  // Zona extendida: el servidor cotiza en Skydropx al llegar al paso 3 (/api/envio/cotizar)
  const [envioZona, setEnvioZona] = useState<{ estado: 'cargando' | 'ok' | 'sin_cobertura' | 'cp_invalido' | 'sin_verificar'; cargo: number; clave: string }>({ estado: 'cargando', cargo: 0, clave: '' })
  // Respuestas del servidor al pagar
  const [avisoPausa, setAvisoPausa] = useState('') // Rewards en pausa: se quitó el código o los puntos
  const [avisoTotal, setAvisoTotal] = useState<{ subtotal: number; descuento: number; descuentoTipo: string | null; codigo: string | null; puntosUsados?: number; costoEnvio: number; cargoZonaExtendida?: number; total: number } | null>(null)
  const [errorPago, setErrorPago] = useState('')
  const [sesionExpirada, setSesionExpirada] = useState(false)
  // Transferencia creada: el carrito ya se vació y se está abriendo la página del pedido
  const [enlaceTransferencia, setEnlaceTransferencia] = useState('')
  const [compraComoInvitado, setCompraComoInvitado] = useState(false)

  const [form, setForm] = useState({
    nombre: '', apellido: '', email: '', telefono: '',
    calle: '', numero: '', interior: '', colonia: '',
    ciudad: '', estado: '', cp: '', referencia: '',
  })

  useEffect(() => { setMounted(true) }, [])

  // (la primera compra no está en la lista: al actualizarla con el total del servidor, el aviso debe quedarse)
  // Si cambia algo que afecta el total, el aviso anterior del servidor ya no aplica
  useEffect(() => { setAvisoTotal(null); setErrorPago('') }, [items, codigoAplicado, form.ciudad, form.cp, form.colonia, form.estado, metodoPago, puntosUsar])

  // ── Zona extendida: cotizar cuando el cliente llega al paso 3 o cambia la dirección o el carrito ──
  const itemsEnvio = items.map(i => `${i.id}x${i.cantidad}`).join(',')
  const claveEnvio = [form.cp, form.colonia, form.ciudad, form.estado, itemsEnvio].join('|')
  useEffect(() => {
    if (!mounted || paso !== 3 || items.length === 0) return
    if (!/^\d{5}$/.test(form.cp) || !form.colonia.trim() || !form.ciudad.trim() || !form.estado.trim()) return
    const control = new AbortController()
    let vigente = true // false cuando cambió la dirección o el carrito: la respuesta vieja se ignora
    // Si el servidor tarda más de esto, se sigue sin cargo ("sin verificar"); el servidor vuelve a revisar al pagar
    const reloj = setTimeout(() => control.abort(), 12000)
    setEnvioZona({ estado: 'cargando', cargo: 0, clave: claveEnvio })
    fetch('/api/envio/cotizar', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        direccion: { cp: form.cp, colonia: form.colonia, ciudad: form.ciudad, estado: form.estado },
        items: items.map(i => ({ productoId: i.id, cantidad: i.cantidad })),
      }),
      signal: control.signal,
    })
      .then(r => r.json())
      .then(d => {
        if (!vigente) return
        const estado = ['ok', 'sin_cobertura', 'cp_invalido', 'sin_verificar'].includes(d?.estado) ? d.estado : 'sin_verificar'
        setEnvioZona({ estado, cargo: estado === 'ok' ? Number(d.cargo) || 0 : 0, clave: claveEnvio })
      })
      .catch(() => { if (vigente) setEnvioZona({ estado: 'sin_verificar', cargo: 0, clave: claveEnvio }) })
      .finally(() => clearTimeout(reloj))
    return () => { vigente = false; clearTimeout(reloj); control.abort() }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mounted, paso, claveEnvio])

  // ── Avance guardado (localStorage, caduca a las 2 h): se recupera al volver, p. ej. desde "Editar carrito" o la app de Mercado Pago ──
  // Va ANTES de la carga del perfil para que el perfil solo llene lo que esté vacío.
  const borradorRestaurado = useRef(false)
  const borrador = useRef<BorradorCheckout | null>(null)
  useEffect(() => {
    if (!mounted || borradorRestaurado.current) return
    borradorRestaurado.current = true
    let b = leerBorradorCheckout()
    // Avance de otra cuenta (o de una cuenta cuya sesión ya no está): no se usa ningún dato
    if (b && !cuentaDelBorradorCoincide(b, useAuthStore.getState().user?.id ?? null)) {
      borrarBorradorCheckout()
      b = null
    }
    // Código de un enlace ?codigo= (lib/codigo-guardado.ts): se aplica solo si el avance
    // guardado no trae un código escrito por el cliente, que siempre gana
    const enlace = b?.codigo ? null : leerCodigoEnlace()
    if (enlace) {
      setCodigoInput(enlace)
      validarCodigo({ codigo: enlace, email: b?.form?.email || '', ciudad: b?.form?.ciudad || '', desdeEnlace: true })
    }
    if (!b) return
    borrador.current = b
    setForm(prev => ({ ...prev, ...b.form }))
    setMetodoPago(b.metodoPago)
    setDireccionSeleccionada(b.direccionSeleccionada)
    setUsarNuevaDireccion(b.usarNuevaDireccion)
    setCompraComoInvitado(b.compraComoInvitado)
    // El paso se recupera solo si los anteriores siguen completos.
    // La casilla "confirmo mis datos" queda sin marcar para que los revise.
    const f = b.form
    const p1 = !!(f.nombre && f.apellido && f.email && f.telefono)
    const p2 = !!(f.calle && f.numero && f.colonia && f.ciudad && f.estado && (f.cp || '').length === 5)
    setPaso(b.paso >= 3 && p1 && p2 ? 3 : b.paso >= 2 && p1 ? 2 : 1)
    // El código se vuelve a validar con el carrito actual (el monto depende del subtotal)
    if (b.codigo) {
      setCodigoInput(b.codigo)
      validarCodigo({ codigo: b.codigo, email: f.email || '', ciudad: f.ciudad || '' })
    }
  }, [mounted])

  useEffect(() => {
    if (!mounted || !borradorRestaurado.current) return
    const t = setTimeout(() => guardarBorradorCheckout({
      form, paso, metodoPago, direccionSeleccionada, usarNuevaDireccion, compraComoInvitado,
      // Solo se guarda un código escrito por el cliente; el de un enlace se vuelve a leer de
      // lib/codigo-guardado.ts (así respeta sus 30 días y que un enlace nuevo reemplace al anterior)
      codigo: codigoAplicado && !codigoAplicado.desdeEnlace ? codigoAplicado.codigo : '',
      cuenta: user?.id ?? null,
    }), 300)
    return () => clearTimeout(t)
  }, [mounted, form, paso, metodoPago, direccionSeleccionada, usarNuevaDireccion, compraComoInvitado, codigoAplicado, user?.id])

  // Vitalora Rewards: saldo del Monedero (con sesión). El servidor libera antes los puntos
  // de pedidos propios que ya no se van a pagar.
  async function cargarSaldoRewards() {
    if (!REWARDS_LANZADO || !user) { setRewards(null); return }
    try {
      const res = await fetchCliente('/api/rewards/saldo')
      const data = await res.json().catch(() => ({}))
      setRewards(res.ok ? { miembro: !!data.miembro, activo: !!data.activo, usoPausado: !!data.usoPausado, disponibles: Number(data.disponibles || 0), reutilizables: Number(data.reutilizables || 0), apartados: data.apartados || [] } : null)
    } catch { setRewards(null) }
  }
  useEffect(() => { if (mounted) cargarSaldoRewards() }, [mounted, user?.id])
  // Al volver de Mercado Pago (atrás, otra pestaña o app): los puntos apartados se muestran al momento
  useEffect(() => {
    if (!REWARDS_LANZADO || !mounted || !user) return
    const alVolver = () => { if (document.visibilityState === 'visible') cargarSaldoRewards() }
    window.addEventListener('pageshow', alVolver)
    document.addEventListener('visibilitychange', alVolver)
    return () => { window.removeEventListener('pageshow', alVolver); document.removeEventListener('visibilitychange', alVolver) }
  }, [mounted, user?.id])

  useEffect(() => {
    if (mounted && isLoggedIn() && user && !perfilCargado) {
      cargarDatosUsuario()
    }
  }, [mounted, user])

  // Descuento de primera compra: el servidor dice si se puede usar o qué pedido lo tiene apartado
  async function cargarPrimeraCompra(omitir = sinPrimeraCompra) {
    try {
      const res = await fetchCliente('/api/cuenta/primera-compra')
      if (!res.ok) return
      const d = await res.json()
      const disponible = !!d.disponible && !omitir
      setPrimeraCompraDisponible(disponible)
      setDescuentoPrimeraCompra(disponible)
      setPrimeraCompraApartada(typeof d.apartadaEn === 'string' ? d.apartadaEn : null)
    } catch { /* sin respuesta: el servidor vuelve a revisar al pagar */ }
  }

  // Con sesión: los datos del perfil y la dirección principal solo llenan lo que esté VACÍO
  // (lo que el cliente ya escribió y se recuperó del avance guardado tiene prioridad).
  async function cargarDatosUsuario() {
    if (!user) return
    try {
      const perfilRes = await fetchCliente('/api/cuenta/perfil')
      if (perfilRes.ok) {
        const perfil = await perfilRes.json()
        setForm(prev => ({
          ...prev,
          nombre: prev.nombre || perfil.nombre || '', apellido: prev.apellido || perfil.apellido || '',
          email: prev.email || user.email || '', telefono: prev.telefono || perfil.telefono || '',
        }))
        await cargarPrimeraCompra()
      }

      const dirRes = await fetchCliente('/api/cuenta/direcciones')
      if (dirRes.ok) {
        const dirs = await dirRes.json()
        const guardado = borrador.current
        const habiaDireccion = !!guardado?.form?.calle
        if (Array.isArray(dirs) && dirs.length > 0) {
          setDirecciones(dirs)
          if (!habiaDireccion) {
            const principal = dirs.find((d: Direccion) => d.es_principal) || dirs[0]
            setDireccionSeleccionada(principal.id)
            aplicarDireccion(principal)
          } else if (guardado?.direccionSeleccionada && dirs.some((d: Direccion) => d.id === guardado.direccionSeleccionada)) {
            // Había elegido una dirección guardada: se deja seleccionada con los datos recuperados
            setDireccionSeleccionada(guardado.direccionSeleccionada)
            setUsarNuevaDireccion(false)
          } else {
            // Había escrito una dirección nueva: se muestra el formulario con lo que escribió
            setDireccionSeleccionada(null)
            setUsarNuevaDireccion(true)
          }
        } else {
          setUsarNuevaDireccion(true)
        }
      }
      setPerfilCargado(true)
    } catch (e) { console.error(e) }
  }

  function aplicarDireccion(d: Direccion) {
    setForm(prev => ({
      ...prev,
      calle: d.calle, numero: d.numero, interior: d.interior || '',
      colonia: d.colonia || '', ciudad: d.ciudad || '', estado: d.estado || '',
      cp: d.cp, referencia: d.referencia || '',
    }))
  }

  function seleccionarDireccion(id: number) {
    const dir = direcciones.find(d => d.id === id)
    if (dir) {
      setDireccionSeleccionada(id)
      setUsarNuevaDireccion(false)
      aplicarDireccion(dir)
    }
  }

  function activarNuevaDireccion() {
    setUsarNuevaDireccion(true)
    setDireccionSeleccionada(null)
    setForm(prev => ({ ...prev, calle: '', numero: '', interior: '', colonia: '', ciudad: '', estado: '', cp: '', referencia: '' }))
  }

  // datos: al recuperar el avance guardado se pasan directo (el estado aún no se actualizó)
  async function validarCodigo(datos?: { codigo: string; email: string; ciudad: string; desdeEnlace?: boolean }) {
    const codigo = (datos?.codigo ?? codigoInput).trim()
    if (!codigo) return
    setValidandoCodigo(true); setCodigoError('')
    try {
      const res = await fetch('/api/validar-codigo', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ codigo, subtotal: total(), email: datos?.email ?? form.email, ciudad: datos?.ciudad ?? form.ciudad }),
      })
      const data = await res.json()
      if (data.error) {
        if (datos?.desdeEnlace) {
          // Código de un enlace que ya no es válido: se olvida sin mostrar error
          // (si fue un límite de intentos, 429, se conserva para la próxima vez)
          if (res.status === 400) borrarCodigoEnlace()
          setCodigoInput('')
        } else setCodigoError(data.error)
      }
      else { setCodigoAplicado({ ...data, desdeEnlace: !!datos?.desdeEnlace }); setDescuentoPrimeraCompra(false) }
    } catch { if (!datos?.desdeEnlace) setCodigoError('Error validando código') }
    setValidandoCodigo(false)
  }

  // porPausa: el código del enlace se conserva para cuando se reanude
  function quitarCodigo(porPausa = false) {
    // Si el cliente quita el código que llegó por enlace, ya no se vuelve a aplicar solo
    if (!porPausa && codigoAplicado && leerCodigoEnlace() === codigoAplicado.codigo) borrarCodigoEnlace()
    setCodigoAplicado(null); setCodigoInput('')
    // Restaurar descuento primera compra si aplica
    if (isLoggedIn() && user && !compraComoInvitado) cargarPrimeraCompra()
  }

  if (!mounted) return null

  const subtotal = total()
  // Regla sagrada: compra >= 1000 => envio gratis siempre, sin importar codigo ni ciudad
  let costoEnvio = subtotal >= ENVIO_GRATIS ? 0 : COSTO_ENVIO
  // Descuento de envio por codigo (solo si NO aplica ya el gratis por monto)
  let envioBloqueadoPorCiudad = false
  if (costoEnvio > 0 && codigoAplicado && codigoAplicado.descuentoEnvio && codigoAplicado.descuentoEnvio !== 'ninguno') {
    const ciudadOk = !codigoAplicado.ciudadRestringida ||
      normalizarCiudadCheckout(form.ciudad) === normalizarCiudadCheckout(codigoAplicado.ciudadRestringida)
    if (ciudadOk) {
      if (codigoAplicado.descuentoEnvio === 'gratis') costoEnvio = 0
      else if (codigoAplicado.descuentoEnvio === 'fijo') costoEnvio = codigoAplicado.envioPrecioFijo || 0
    } else if (form.ciudad.trim() !== '') {
      // El codigo tiene envio pero la ciudad no coincide: envio normal + aviso
      envioBloqueadoPorCiudad = true
    }
  }
  const montoDescuento = codigoAplicado ? codigoAplicado.montoDescuento : (descuentoPrimeraCompra ? Math.round(subtotal * 0.05) : 0)
  // Cargo de zona extendida: solo si la cotización es de la dirección y el carrito actuales
  const zonaActual = envioZona.clave === claveEnvio ? envioZona : { estado: 'cargando' as const, cargo: 0, clave: claveEnvio }
  const cargoZona = zonaActual.estado === 'ok' ? zonaActual.cargo : 0
  const envioListo = zonaActual.estado === 'ok' || zonaActual.estado === 'sin_verificar'
  const logueado = isLoggedIn()
  // Vitalora Rewards: hasta el total de los productos después del descuento (nunca el envío)
  const usaSesion = logueado && !compraComoInvitado
  const puedeUsarPuntos = REWARDS_LANZADO && usaSesion && !!rewards?.miembro && !!rewards?.activo && !rewards.usoPausado && (rewards.disponibles + rewards.reutilizables) > 0
  const maxPuntos = puedeUsarPuntos ? Math.max(0, Math.min(Math.floor(rewards!.disponibles + rewards!.reutilizables), Math.floor(subtotal - montoDescuento))) : 0
  const puntosAplicados = Math.min(puntosUsar, maxPuntos)
  const totalFinal = subtotal - montoDescuento - puntosAplicados + costoEnvio + cargoZona
  // Todo cubierto con puntos (envío gratis y sin zona extendida): se confirma sin pagar
  const pagoConPuntos = puntosAplicados > 0 && totalFinal <= 0

  function handleChange(e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) {
    setForm({ ...form, [e.target.name]: e.target.value })
  }

  function estiloCampo(nombre: string, intento: boolean) {
    const vacio = !(form as any)[nombre] || String((form as any)[nombre]).trim() === ''
    const correoMal = nombre === 'email' && !vacio && !correoValido(form.email)
    if (intento && (vacio || correoMal)) return { ...inputStyle, border: '1px solid #D33', background: '#FFF5F5' }
    return inputStyle
  }
  function validarPaso1() { return form.nombre && form.apellido && correoValido(form.email) && form.telefono }
  function validarPaso2() { return form.calle && form.numero && form.colonia && form.ciudad && form.estado && form.cp.length === 5 }
  function validarPaso3() { return datosConfirmados }

  // El servidor recalcula todo: aquí solo se manda {productoId, varianteId, cantidad},
  // los datos del cliente, el código y el total que vio el cliente.
  async function handlePagar(opciones: { sinToken?: boolean; totalEsperado?: number } = {}) {
    setEnviando(true)
    setErrorPago('')
    setAvisoPausa('')
    setSesionExpirada(false)

    // La sesión va en una cookie httpOnly; conSesion indica si se compra con la cuenta
    const sinToken = opciones.sinToken || compraComoInvitado
    const conSesion = !sinToken && logueado
    const headers: Record<string, string> = { 'Content-Type': 'application/json' }

    const totalEsperado = opciones.totalEsperado ?? (avisoTotal ? avisoTotal.total : totalFinal)
    const conPuntos = conSesion && !opciones.sinToken ? puntosAplicados : 0
    const soloPuntos = conPuntos > 0 && totalEsperado <= 0
    const esTransferencia = !soloPuntos && metodoPago === 'transferencia'

    try {
      const res = await fetch(soloPuntos ? '/api/pedido-con-puntos' : esTransferencia ? '/api/transferencia/crear' : '/api/crear-preferencia', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          items: items.map(i => ({ productoId: i.id, varianteId: i.varianteId ?? null, cantidad: i.cantidad })),
          comprador: { nombre: form.nombre, apellido: form.apellido, email: form.email, telefono: form.telefono },
          direccion: { cp: form.cp, calle: form.calle, numero: form.numero, interior: form.interior, colonia: form.colonia, ciudad: form.ciudad, estado: form.estado, referencia: form.referencia },
          codigoDescuento: codigoAplicado?.codigo || null,
          puntosUsar: conPuntos,
          sinPrimeraCompra,
          totalEsperado,
          conSesion,
          // Pedido de MP que este navegador dejó pendiente: se reutiliza si es el mismo, o se abandona
          pedidoPrevio: leerPedidoPendiente(),
        }),
      })
      const data = await res.json().catch(() => ({}))

      // Sesión vencida: no se creó el pedido, el cliente elige qué hacer
      if (res.status === 401 && data.sesionExpirada) {
        setSesionExpirada(true)
        setEnviando(false)
        return
      }
      // El descuento de primera compra ya es de otro pedido: se quita y el cliente ve el total nuevo antes de pagar
      if (data.primeraCompraCambio) {
        setSinPrimeraCompra(true)
        setDescuentoPrimeraCompra(false)
        setAvisoTotal(null)
        setAvisoPausa(data.error)
        await cargarPrimeraCompra(true)
        setEnviando(false)
        return
      }
      // Vitalora Rewards: el saldo cambió (o no se pudieron apartar los puntos)
      if (data.puntosCambio) {
        setAvisoPuntos(data.error || 'Tu saldo de puntos cambió.')
        if (data.puntosPausados) setAvisoPausa('El uso de puntos está en pausa por ahora. Los quitamos de tu pedido y siguen en tu Monedero: revisa el total y vuelve a intentarlo.')
        if (typeof data.maxPuntos === 'number') setPuntosUsar(p => Math.min(p, data.maxPuntos))
        await cargarSaldoRewards()
        setEnviando(false)
        return
      }
      // Códigos Rewards en pausa: se quita el código y el cliente ve el total nuevo antes de pagar
      if (data.codigoPausado) {
        quitarCodigo(true)
        setAvisoTotal(null)
        setAvisoPausa('Los códigos Rewards están en pausa por ahora. Quitamos el código de tu pedido: revisa el total y vuelve a intentarlo.')
        setEnviando(false)
        return
      }
      // Pedido pagado completo con puntos: listo, sin pasar por ningún pago
      if (soloPuntos && data.ok && data.pedidoId) {
        borrarPedidoPendiente()
        borrarBorradorCheckout()
        irA('/gracias')
        return
      }
      // El total del servidor es distinto al que vio el cliente: mostrar el correcto
      if (res.status === 409 && data.totalCambio) {
        setAvisoTotal(data.desglose)
        if (conSesion) await cargarPrimeraCompra()
        setEnviando(false)
        return
      }
      // Al pagar, el servidor encontró que no hay cobertura o que el C.P. no existe
      if (res.status === 400 && (data.sinCobertura || data.cpInvalido)) {
        setEnvioZona({ estado: data.sinCobertura ? 'sin_cobertura' : 'cp_invalido', cargo: 0, clave: claveEnvio })
        setEnviando(false)
        return
      }
      if (esTransferencia && data.pedidoId) {
        borrarPedidoPendiente()
        borrarBorradorCheckout() // compra creada: ya no se necesita el avance guardado
        const enlace = '/transferencia/' + data.pedidoId + '?t=' + encodeURIComponent(data.token || '')
        // El pedido ya existe: se vacía el carrito para no crearlo dos veces (si vuelve, ve el enlace a su pedido)
        setEnlaceTransferencia(enlace)
        vaciarCarrito()
        irA(enlace)
        return
      }
      if (!esTransferencia && data.init_point) {
        guardarPedidoPendiente(data.pedidoId, data.token)
        irA(data.init_point)
        return
      }
      setErrorPago(data.error || (esTransferencia ? 'Error al crear el pedido. Intenta de nuevo.' : 'Error al conectar con Mercado Pago. Intenta de nuevo.'))
      setEnviando(false)
    } catch (error) {
      console.error(error)
      setErrorPago('Error al procesar. Intenta de nuevo.')
      setEnviando(false)
    }
  }

  // Sesión vencida → iniciar sesión de nuevo
  async function iniciarSesionDeNuevo() {
    await cerrarSesion()
    window.location.href = '/cuenta'
  }

  // Sesión vencida → seguir como invitado (sin token y sin descuento de primera compra)
  function continuarComoInvitado() {
    setCompraComoInvitado(true)
    setDescuentoPrimeraCompra(false)
    setPuntosUsar(0)
    const descuentoInvitado = codigoAplicado ? codigoAplicado.montoDescuento : 0
    handlePagar({ sinToken: true, totalEsperado: subtotal - descuentoInvitado + costoEnvio + cargoZona })
  }

  const inputStyle = { width: '100%', padding: '12px 16px', border: '1px solid var(--line)', borderRadius: '2px', fontSize: '14px', color: 'var(--text)', fontFamily: 'inherit', outline: 'none', background: 'white', boxSizing: 'border-box' as const }
  const labelStyle = { display: 'block', fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase' as const, color: 'var(--text-muted)', marginBottom: '8px' }

  if (items.length === 0 && enlaceTransferencia) {
    return (
      <main style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-cream)', padding: '20px' }}>
        <div role="status" style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '48px', color: 'var(--gold)', marginBottom: '16px' }}>✦</div>
          <h1 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '32px', marginBottom: '16px' }}>Tu pedido está creado</h1>
          <a href={enlaceTransferencia} style={{ display: 'inline-block', padding: '14px 32px', background: 'var(--black)', color: 'var(--bg-cream)', textDecoration: 'none', fontSize: '12px', letterSpacing: '0.2em', textTransform: 'uppercase' }}>Ver datos para transferir</a>
        </div>
      </main>
    )
  }

  if (items.length === 0) {
    return (
      <main style={{ minHeight: '80vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'var(--bg-cream)' }}>
        <div style={{ textAlign: 'center' }}>
          <div style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '48px', color: 'var(--gold)', marginBottom: '16px' }}>✦</div>
          <h1 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '32px', marginBottom: '16px' }}>Tu carrito está vacío</h1>
          <Link href="/" style={{ padding: '14px 32px', background: 'var(--black)', color: 'var(--bg-cream)', textDecoration: 'none', fontSize: '12px', letterSpacing: '0.2em', textTransform: 'uppercase' }}>Seguir comprando</Link>
        </div>
      </main>
    )
  }

  return (
    <main style={{ background: 'var(--bg-cream)', minHeight: '100svh', padding: isMobile ? '32px 16px' : '60px 40px' }}>
      <div style={{ maxWidth: '1200px', margin: '0 auto' }}>

        <div style={{ textAlign: 'center', marginBottom: '48px' }}>
          <Link href="/" style={{ textDecoration: 'none' }}>
            <img src="/images/logo/logo-header.webp" alt="Vitalora" style={{ height: '40px', width: 'auto', display: 'block' }} />
          </Link>
          {logueado && (
            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '8px' }}>
              Comprando como <strong style={{ color: 'var(--black)' }}>{user?.email}</strong>
            </div>
          )}
        </div>

        <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '48px' }}>
          {['Datos personales', 'Dirección de envío', 'Confirmar pedido'].map((label, i) => (
            <div key={i} style={{ display: 'flex', alignItems: 'center' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                <div style={{ width: '32px', height: '32px', borderRadius: '50%', background: paso > i + 1 ? 'var(--sage-deep)' : paso === i + 1 ? 'var(--black)' : 'var(--line)', color: paso >= i + 1 ? 'white' : 'var(--text-muted)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '13px', fontWeight: 600 }}>
                  {paso > i + 1 ? '✓' : i + 1}
                </div>
                <span style={{ display: isMobile ? 'none' : 'inline', fontSize: '12px', letterSpacing: '0.1em', textTransform: 'uppercase', color: paso === i + 1 ? 'var(--black)' : 'var(--text-muted)', fontWeight: paso === i + 1 ? 600 : 400 }}>{label}</span>
              </div>
              {i < 2 && <div style={{ width: isMobile ? '20px' : '60px', height: '1px', background: 'var(--line)', margin: isMobile ? '0 6px' : '0 16px' }} />}
            </div>
          ))}
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : '1fr 400px', gap: isMobile ? '24px' : '40px', alignItems: 'start' }}>

          <div style={{ background: 'white', padding: isMobile ? '24px 20px' : '40px', borderRadius: '4px', border: '1px solid var(--line)' }}>

            {/* Paso 1 */}
            {paso === 1 && (
              <div>
                <h2 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '28px', marginBottom: '8px', color: 'var(--black)' }}>Datos personales</h2>

                {logueado && perfilCargado && (
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '12px 16px', background: '#F0F7F0', border: '1px solid #A8C5A0', borderRadius: '4px', marginBottom: '20px' }}>
                    <span style={{ fontSize: '16px', flexShrink: 0 }}>✓</span>
                    <p style={{ fontSize: '12px', color: '#3A5A3A', lineHeight: 1.6, margin: 0 }}>
                      Datos auto-llenados desde tu cuenta. Puedes modificarlos si necesitas.
                    </p>
                  </div>
                )}

                {!logueado && (
                  <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '12px 16px', background: '#F5F0FF', border: '1px solid #D5C8F0', borderRadius: '4px', marginBottom: '20px' }}>
                    <span style={{ fontSize: '16px', flexShrink: 0 }}>💡</span>
                    <p style={{ fontSize: '12px', color: '#5A3A8A', lineHeight: 1.6, margin: 0 }}>
                      <Link href="/cuenta" style={{ color: '#5A3A8A', fontWeight: 600 }}>Inicia sesión</Link> para auto-llenar tus datos y obtener <strong>5% de descuento</strong> en tu primera compra.
                    </p>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '10px', alignItems: 'flex-start', padding: '12px 16px', background: '#FFF8E7', border: '1px solid #F0D080', borderRadius: '4px', marginBottom: '28px' }}>
                  <span style={{ fontSize: '16px', flexShrink: 0 }}>⚠️</span>
                  <p style={{ fontSize: '12px', color: '#7A6000', lineHeight: 1.6, margin: 0 }}>
                    <strong>Importante:</strong> El nombre debe ser exactamente como aparece en tu identificación oficial (INE, pasaporte o licencia). La paquetería solo entregará el pedido al titular con identificación que coincida con los datos del envío.
                  </p>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : '1fr 1fr', gap: '20px' }}>
                  {[
                    { name: 'nombre', label: 'Nombre (como en tu ID)', placeholder: 'Tu nombre' },
                    { name: 'apellido', label: 'Apellido (como en tu ID)', placeholder: 'Tu apellido' },
                    { name: 'email', label: 'Correo electrónico', placeholder: 'correo@ejemplo.com' },
                    { name: 'telefono', label: 'Teléfono', placeholder: '10 dígitos' },
                  ].map((field) => (
                    <div key={field.name}>
                      <label style={labelStyle}>{field.label}</label>
                      <input name={field.name} value={(form as any)[field.name]} onChange={handleChange} placeholder={field.placeholder} style={estiloCampo(field.name, intentoPaso1)}
                        {...(field.name === 'email' ? { type: 'email', inputMode: 'email' as const, autoComplete: 'email', autoCapitalize: 'none', spellCheck: false } : {})} />
                      {field.name === 'email' && intentoPaso1 && form.email.trim() !== '' && !correoValido(form.email) && (
                        <p role="alert" style={{ margin: '6px 0 0', fontSize: '12px', color: '#D33', lineHeight: 1.5 }}>{MENSAJE_CORREO_INVALIDO}</p>
                      )}
                    </div>
                  ))}
                </div>
                <button onClick={() => { if (validarPaso1()) { setPaso(2); setIntentoPaso1(false) } else { setIntentoPaso1(true) } }} style={{ marginTop: '32px', width: '100%', padding: '18px', background: validarPaso1() ? 'var(--black)' : 'var(--line)', color: validarPaso1() ? 'var(--bg-cream)' : 'var(--text-muted)', border: 'none', fontSize: '13px', letterSpacing: '0.2em', textTransform: 'uppercase', fontWeight: 500, cursor: validarPaso1() ? 'pointer' : 'not-allowed', fontFamily: 'inherit', borderRadius: '2px' }}>
                  Continuar →
                </button>
              </div>
            )}

            {/* Paso 2 */}
            {paso === 2 && (
              <div>
                <h2 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '28px', marginBottom: '32px', color: 'var(--black)' }}>Dirección de envío</h2>

                {logueado && direcciones.length > 0 && (
                  <div style={{ marginBottom: '24px' }}>
                    <label style={{ ...labelStyle, marginBottom: '12px' }}>Selecciona una dirección guardada</label>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '12px' }}>
                      {direcciones.map(d => (
                        <button key={d.id} onClick={() => seleccionarDireccion(d.id)}
                          style={{
                            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                            padding: '14px 16px', border: '2px solid', textAlign: 'left', cursor: 'pointer',
                            borderColor: direccionSeleccionada === d.id && !usarNuevaDireccion ? 'var(--black)' : 'var(--line)',
                            background: direccionSeleccionada === d.id && !usarNuevaDireccion ? 'rgba(14,14,14,0.02)' : 'white',
                            borderRadius: '4px', fontFamily: 'inherit', width: '100%',
                          }}>
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                              <span style={{ fontSize: '13px', fontWeight: 600, color: 'var(--black)' }}>{d.nombre_etiqueta}</span>
                              {d.es_principal && <span style={{ fontSize: '9px', padding: '2px 8px', background: 'var(--black)', color: 'white', borderRadius: '100px' }}>PRINCIPAL</span>}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.5 }}>
                              {d.calle} {d.numero}{d.interior ? `, Int. ${d.interior}` : ''}, {d.colonia}, {d.ciudad}, {d.estado} CP {d.cp}
                            </div>
                          </div>
                          <div style={{ width: '20px', height: '20px', borderRadius: '50%', border: '2px solid', borderColor: direccionSeleccionada === d.id && !usarNuevaDireccion ? 'var(--black)' : 'var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                            {direccionSeleccionada === d.id && !usarNuevaDireccion && <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--black)' }} />}
                          </div>
                        </button>
                      ))}
                      <button onClick={activarNuevaDireccion}
                        style={{
                          display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                          padding: '14px 16px', border: '2px solid', textAlign: 'left', cursor: 'pointer',
                          borderColor: usarNuevaDireccion ? 'var(--black)' : 'var(--line)',
                          background: usarNuevaDireccion ? 'rgba(14,14,14,0.02)' : 'white',
                          borderRadius: '4px', fontFamily: 'inherit', width: '100%',
                        }}>
                        <span style={{ fontSize: '13px', color: 'var(--black)' }}>+ Usar una dirección diferente</span>
                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', border: '2px solid', borderColor: usarNuevaDireccion ? 'var(--black)' : 'var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          {usarNuevaDireccion && <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--black)' }} />}
                        </div>
                      </button>
                    </div>
                  </div>
                )}

                {(!logueado || direcciones.length === 0 || usarNuevaDireccion) && (
                  <div style={{ display: 'grid', gridTemplateColumns: isMobile ? 'minmax(0, 1fr)' : '1fr 1fr', gap: '20px' }}>
                    {[
                      { name: 'calle', label: 'Calle', placeholder: 'Nombre de la calle', span: 2 },
                      { name: 'numero', label: 'Número exterior', placeholder: 'Ej: 123 (o SN si no tiene)', span: 1 },
                      { name: 'interior', label: 'Interior / Depto (opcional)', placeholder: 'Ej: A', span: 1 },
                      { name: 'colonia', label: 'Colonia', placeholder: 'Tu colonia', span: 2 },
                      { name: 'ciudad', label: 'Ciudad / Municipio', placeholder: 'Tu ciudad', span: 1 },
                      { name: 'estado', label: 'Estado', placeholder: 'Tu estado', span: 1 },
                      { name: 'cp', label: 'Código Postal', placeholder: '5 dígitos', span: 1 },
                      { name: 'referencia', label: 'Referencia (opcional)', placeholder: 'Ej: Casa azul, entre calles Juárez y Morelos', span: 2 },
                    ].map((field) => (
                      <div key={field.name} style={{ gridColumn: `span ${field.span}` }}>
                        <label style={labelStyle}>{field.label}</label>
                        <input name={field.name} value={(form as any)[field.name]} onChange={handleChange} placeholder={field.placeholder} maxLength={field.name === 'cp' ? 5 : undefined} style={(field.name === 'interior' || field.name === 'referencia') ? inputStyle : estiloCampo(field.name, intentoPaso2)} />
                      </div>
                    ))}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '16px', marginTop: '32px' }}>
                  <button onClick={() => setPaso(1)} style={{ flex: 1, padding: '18px', background: 'none', border: '1px solid var(--line)', fontSize: '13px', letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: 'inherit', borderRadius: '2px', color: 'var(--text-muted)' }}>← Regresar</button>
                  <button onClick={() => { if (validarPaso2()) { setPaso(3); setIntentoPaso2(false) } else { setIntentoPaso2(true) } }} style={{ flex: 2, padding: '18px', background: validarPaso2() ? 'var(--black)' : 'var(--line)', color: validarPaso2() ? 'var(--bg-cream)' : 'var(--text-muted)', border: 'none', fontSize: '13px', letterSpacing: '0.2em', textTransform: 'uppercase', fontWeight: 500, cursor: validarPaso2() ? 'pointer' : 'not-allowed', fontFamily: 'inherit', borderRadius: '2px' }}>Continuar →</button>
                </div>
              </div>
            )}

            {/* Paso 3 */}
            {paso === 3 && (
              <div>
                <h2 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '28px', marginBottom: '32px', color: 'var(--black)' }}>Confirmar pedido</h2>

                <div style={{ marginBottom: '16px', padding: '20px', background: 'var(--bg-cream-deep)', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <div style={{ fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Datos personales</div>
                    <button onClick={() => setPaso(1)} style={{ background: 'none', border: 'none', fontSize: '11px', color: 'var(--gold)', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.1em' }}>Editar</button>
                  </div>
                  <div style={{ fontSize: '14px', color: 'var(--text)', lineHeight: 1.8 }}>
                    <div>{form.nombre} {form.apellido}</div>
                    <div>{form.email}</div>
                    <div>{form.telefono}</div>
                  </div>
                </div>

                <div style={{ marginBottom: '24px', padding: '20px', background: 'var(--bg-cream-deep)', borderRadius: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                    <div style={{ fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--text-muted)' }}>Dirección de envío</div>
                    <button onClick={() => setPaso(2)} style={{ background: 'none', border: 'none', fontSize: '11px', color: 'var(--gold)', cursor: 'pointer', fontFamily: 'inherit', letterSpacing: '0.1em' }}>Cambiar</button>
                  </div>
                  <div style={{ fontSize: '14px', color: 'var(--text)', lineHeight: 1.8 }}>
                    <div>{form.calle} {form.numero}{form.interior ? `, Int. ${form.interior}` : ''}</div>
                    <div>{form.colonia}</div>
                    <div>{form.ciudad}, {form.estado} CP {form.cp}</div>
                    {form.referencia && <div style={{ color: 'var(--text-muted)', fontSize: '13px' }}>Ref: {form.referencia}</div>}
                  </div>
                </div>

                {/* Descuento aplicado */}
                {descuentoPrimeraCompra && !codigoAplicado && (
                  <div style={{ marginBottom: '24px', padding: '16px', background: '#F0F7F0', border: '1px solid #A8C5A0', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontSize: '18px' }}>🎉</span>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#3A5A3A' }}>Descuento de primera compra aplicado</div>
                          <div style={{ fontSize: '11px', color: '#6B8F6B' }}>5% de descuento por ser tu primera compra como usuario registrado</div>
                        </div>
                      </div>
                      <div style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '20px', fontWeight: 600, color: '#3A5A3A' }}>-${montoDescuento.toLocaleString()}</div>
                    </div>
                  </div>
                )}

                {usaSesion && primeraCompraApartada && !codigoAplicado && (
                  <div role="status" style={{ marginBottom: '24px', padding: '14px 16px', background: '#FFF7E6', border: '1px solid #F0D9A0', borderRadius: '4px', fontSize: '12px', color: '#7A5A10', lineHeight: 1.6 }}>
                    Tu descuento de primera compra está apartado en tu pedido {primeraCompraApartada}. Si ese pedido no se paga, podrás usarlo en otra compra.
                  </div>
                )}

                {codigoAplicado && (
                  <div style={{ marginBottom: '24px', padding: '16px', background: '#F0F7F0', border: '1px solid #A8C5A0', borderRadius: '4px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <span style={{ fontSize: '18px' }}>🏷️</span>
                        <div>
                          <div style={{ fontSize: '13px', fontWeight: 600, color: '#3A5A3A' }}>{codigoAplicado.esRewards ? 'Código Rewards' : 'Código'} {codigoAplicado.codigo} aplicado</div>
                          <div style={{ fontSize: '11px', color: '#6B8F6B' }}>{codigoAplicado.descripcion}</div>
                          {codigoAplicado.desdeEnlace && <div style={{ fontSize: '11px', color: '#6B8F6B' }}>Se aplicó desde el enlace que abriste.</div>}
                          {codigoAplicado.esRewards && primeraCompraDisponible && <div style={{ fontSize: '11px', color: '#6B8F6B' }}>Tu descuento de primera compra se guarda para otra compra.</div>}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '20px', fontWeight: 600, color: '#3A5A3A' }}>-${codigoAplicado.montoDescuento.toLocaleString()}</div>
                        <button onClick={() => quitarCodigo()} style={{ background: 'none', border: 'none', fontSize: '14px', color: '#A33', cursor: 'pointer' }}>✕</button>
                      </div>
                    </div>
                  </div>
                )}
                {envioBloqueadoPorCiudad && codigoAplicado && (
                  <div style={{ marginBottom: '24px', padding: '14px 16px', background: '#FFF7E6', border: '1px solid #F0D9A0', borderRadius: '4px', display: 'flex', gap: '10px', alignItems: 'flex-start' }}>
                    <span style={{ fontSize: '16px' }}>⚠️</span>
                    <div style={{ fontSize: '12px', lineHeight: 1.5, color: '#7A5A1A' }}>
                      El envío gratis de este código solo aplica para <strong>{codigoAplicado.ciudadRestringida}</strong>. Como tu dirección es de otra ciudad, el envío se cobra normal. El descuento del producto sí se mantiene.
                    </div>
                  </div>
                )}

                <div style={{ marginBottom: '24px', padding: '16px', background: costoEnvio === 0 ? '#F0F7F0' : 'white', border: `1px solid ${costoEnvio === 0 ? '#A8C5A0' : 'var(--line)'}`, borderRadius: '4px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--black)', marginBottom: '4px' }}>Envío estándar</div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Entrega estimada: 3-7 días hábiles</div>
                      {zonaActual.estado === 'ok' && cargoZona === 0 && (
                        <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', lineHeight: 1.5 }}>Según tu ubicación, tu pedido podría llegar en menos de 3 días hábiles.</div>
                      )}
                    </div>
                    <div style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '20px', fontWeight: 600, color: costoEnvio === 0 ? '#6B8F6B' : 'var(--black)' }}>
                      {costoEnvio === 0 ? 'GRATIS' : `${costoEnvio} MXN`}
                    </div>
                  </div>
                </div>
                  {/* zonas-extendidas-leyenda */}
                  {zonaActual.estado === 'cargando' && (
                    <div style={{ marginBottom: '24px', padding: '14px 16px', background: 'white', border: '1px solid var(--line)', borderRadius: '4px', fontSize: '12px', color: 'var(--text-muted)' }}>
                      Calculando envío a tu código postal…
                    </div>
                  )}
                  {zonaActual.estado === 'sin_cobertura' && (
                    <div style={{ marginBottom: '24px', padding: '14px 16px', background: '#FFF5F5', border: '1px solid #E8B4B4', borderRadius: '4px' }}>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: '#A33', marginBottom: '4px' }}>Sin cobertura de paquetería</div>
                      <div style={{ fontSize: '12px', color: 'var(--text)', lineHeight: 1.6 }}>
                        No tenemos cobertura de paquetería para tu código postal. <a href="https://wa.me/524622341282" target="_blank" rel="noopener noreferrer" style={{ color: '#A33', fontWeight: 600 }}>Escríbenos por WhatsApp</a> y te ayudamos.
                      </div>
                    </div>
                  )}
                  {zonaActual.estado === 'cp_invalido' && (
                    <div style={{ marginBottom: '24px', padding: '14px 16px', background: '#FFF5F5', border: '1px solid #E8B4B4', borderRadius: '4px' }}>
                      <div style={{ fontSize: '12px', fontWeight: 600, color: '#A33', marginBottom: '4px' }}>Revisa tu código postal</div>
                      <div style={{ fontSize: '12px', color: 'var(--text)', lineHeight: 1.6 }}>
                        No encontramos el código postal {form.cp}. <button onClick={() => setPaso(2)} style={{ background: 'none', border: 'none', padding: 0, color: '#A33', fontWeight: 600, textDecoration: 'underline', cursor: 'pointer', fontFamily: 'inherit', fontSize: '12px' }}>Corregir dirección</button>
                      </div>
                    </div>
                  )}
                  {cargoZona > 0 && (
                    <div style={{ marginBottom: '24px', padding: '14px 16px', background: '#FFF9F0', border: '1px solid #E8D5B0', borderRadius: '4px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', marginBottom: '4px' }}>
                        <div style={{ fontSize: '12px', fontWeight: 600, color: '#8B6914' }}>Cargo por zona extendida</div>
                        <div style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '18px', fontWeight: 600, color: 'var(--black)' }}>+{cargoZona} MXN</div>
                      </div>
                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.6 }}>Tu código postal está en zona extendida: se agrega un cargo de $200 MXN, ya incluido en tu total.</div>
                    </div>
                  )}

                <div style={{ marginBottom: '24px', padding: '20px', border: '1px solid', borderColor: datosConfirmados ? '#A8C5A0' : 'var(--line)', borderRadius: '4px', background: datosConfirmados ? '#F0F7F0' : 'white', transition: 'border-color 0.2s ease, background-color 0.2s ease' }}>
                  <label style={{ display: 'flex', gap: '14px', alignItems: 'flex-start', cursor: 'pointer' }}>
                    <div onClick={() => setDatosConfirmados(!datosConfirmados)} style={{ width: '22px', height: '22px', borderRadius: '4px', flexShrink: 0, border: '2px solid', borderColor: datosConfirmados ? 'var(--sage-deep)' : 'var(--line)', background: datosConfirmados ? 'var(--sage-deep)' : 'white', display: 'flex', alignItems: 'center', justifyContent: 'center', transition: 'border-color 0.2s ease, background-color 0.2s ease', cursor: 'pointer', marginTop: '2px' }}>
                      {datosConfirmados && <span style={{ color: 'white', fontSize: '13px', fontWeight: 700 }}>✓</span>}
                    </div>
                    <div>
                      <p style={{ fontSize: '13px', color: 'var(--black)', lineHeight: 1.6, margin: '0 0 8px 0', fontWeight: 500 }}>Confirmo que todos mis datos son correctos y completos.</p>
                      <p style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.6, margin: 0 }}>
                        Entiendo que en caso de que la paquetería no pueda entregar mi pedido por información incorrecta o incompleta, <strong style={{ color: 'var(--black)' }}>el costo de envío no será reembolsable.</strong>
                      </p>
                    </div>
                  </label>
                </div>

                {/* Todo cubierto con puntos: no hay método de pago */}
                {pagoConPuntos && (
                  <div style={{ marginBottom: '24px', padding: '16px', background: '#FAF6EC', border: '1px solid #EAD9B0', borderRadius: '6px' }}>
                    <div style={{ fontSize: '13px', fontWeight: 600, color: '#8A6D2B', marginBottom: '4px' }}>✦ Tus puntos cubren todo el pedido</div>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted)', lineHeight: 1.6 }}>Usarás {puntosAplicados.toLocaleString('es-MX')} puntos de tu Monedero Rewards. No hay nada que pagar: confirma tu pedido y lo preparamos.</div>
                  </div>
                )}
                {/* metodo-pago-selector */}
                <div style={{ marginBottom: '24px', display: pagoConPuntos ? 'none' : 'block' }}>
                  <div style={{ fontSize: '11px', letterSpacing: '0.2em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '12px' }}>Metodo de pago</div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                    <div onClick={() => setMetodoPago('mercadopago')} style={{ padding: '16px', border: '2px solid', borderColor: metodoPago === 'mercadopago' ? 'var(--sage-deep)' : 'var(--line)', borderRadius: '6px', cursor: 'pointer', background: metodoPago === 'mercadopago' ? '#F0F7F0' : 'white', transition: 'border-color 0.2s ease, background-color 0.2s ease' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', border: '2px solid', borderColor: metodoPago === 'mercadopago' ? 'var(--sage-deep)' : 'var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          {metodoPago === 'mercadopago' && <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--sage-deep)' }} />}
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                            <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--black)' }}>Tarjeta o efectivo</div>
                            <img src="/images/pagos/mercadopago.webp" alt="Mercado Pago" style={{ height: '40px', width: 'auto', marginLeft: 'auto' }} />
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Paga con tarjeta, OXXO o dinero en Mercado Pago. Inmediato.</div>
                        </div>
                      </div>
                    </div>
                    <div onClick={() => setMetodoPago('transferencia')} style={{ padding: '16px', border: '2px solid', borderColor: metodoPago === 'transferencia' ? 'var(--sage-deep)' : 'var(--line)', borderRadius: '6px', cursor: 'pointer', background: metodoPago === 'transferencia' ? '#F0F7F0' : 'white', transition: 'border-color 0.2s ease, background-color 0.2s ease' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ width: '20px', height: '20px', borderRadius: '50%', border: '2px solid', borderColor: metodoPago === 'transferencia' ? 'var(--sage-deep)' : 'var(--line)', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                          {metodoPago === 'transferencia' && <div style={{ width: '10px', height: '10px', borderRadius: '50%', background: 'var(--sage-deep)' }} />}
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                            <div style={{ fontSize: '14px', fontWeight: 600, color: 'var(--black)' }}>Transferencia bancaria</div>
                            <img src="/images/pagos/spei.webp" alt="SPEI" style={{ height: '32px', width: 'auto', marginLeft: 'auto' }} />
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>Transfiere por SPEI y sube tu comprobante. Confirmación manual.</div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
                {sesionExpirada && (
                  <div style={{ padding: '16px', background: '#FFF8E7', border: '1px solid #F0D080', borderRadius: '4px', marginBottom: '16px' }}>
                    <p style={{ fontSize: '13px', color: '#7A6000', lineHeight: 1.6, margin: '0 0 12px' }}>
                      <strong>Tu sesión expiró.</strong> Inicia sesión para aplicar tu descuento de primera compra y guardar el pedido en tu cuenta, o continúa como invitado.
                    </p>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <button onClick={iniciarSesionDeNuevo} disabled={enviando} style={{ flex: 1, minWidth: '160px', padding: '12px', background: 'var(--black)', color: 'var(--bg-cream)', border: 'none', fontSize: '12px', letterSpacing: '0.15em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: 'inherit', borderRadius: '2px' }}>Iniciar sesión</button>
                      <button onClick={continuarComoInvitado} disabled={enviando} style={{ flex: 1, minWidth: '160px', padding: '12px', background: 'white', color: 'var(--black)', border: '1px solid var(--black)', fontSize: '12px', letterSpacing: '0.15em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: 'inherit', borderRadius: '2px' }}>Continuar como invitado</button>
                    </div>
                  </div>
                )}

                {avisoTotal && (
                  <div style={{ padding: '16px', background: '#FFF8E7', border: '1px solid #F0D080', borderRadius: '4px', marginBottom: '16px' }}>
                    <p style={{ fontSize: '13px', color: '#7A6000', lineHeight: 1.6, margin: '0 0 10px' }}>
                      <strong>El total de tu pedido cambió.</strong> Verificamos precios, existencias, descuentos y envío. Este es el total correcto:
                    </p>
                    <div style={{ fontSize: '13px', color: 'var(--text)', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Subtotal</span><span>${avisoTotal.subtotal.toLocaleString()} MXN</span></div>
                      {avisoTotal.descuento > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#3A5A3A' }}><span>{avisoTotal.codigo ? 'Código ' + avisoTotal.codigo : 'Descuento 5% primera compra'}</span><span>-${avisoTotal.descuento.toLocaleString()} MXN</span></div>
                      )}
                      {(avisoTotal.puntosUsados || 0) > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between', color: '#8A6D2B' }}><span>Puntos Rewards</span><span>-${(avisoTotal.puntosUsados || 0).toLocaleString()} MXN</span></div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Envío</span><span>{avisoTotal.costoEnvio === 0 ? 'Gratis' : `$${avisoTotal.costoEnvio.toLocaleString()} MXN`}</span></div>
                      {(avisoTotal.cargoZonaExtendida || 0) > 0 && (
                        <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Cargo por zona extendida</span><span>${(avisoTotal.cargoZonaExtendida || 0).toLocaleString()} MXN</span></div>
                      )}
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontWeight: 700, borderTop: '1px solid #F0D080', paddingTop: '6px', marginTop: '4px' }}><span>Total</span><span>${avisoTotal.total.toLocaleString()} MXN</span></div>
                    </div>
                  </div>
                )}

                {avisoPausa && (
                  <div role="status" style={{ padding: '12px 16px', background: '#FFF7E6', border: '1px solid #F0D9A0', borderRadius: '4px', marginBottom: '16px', fontSize: '13px', color: '#7A5A10', lineHeight: 1.6 }}>
                    {avisoPausa}
                  </div>
                )}

                {errorPago && (
                  <div style={{ padding: '12px 16px', background: '#FFF5F5', border: '1px solid #E8B4B4', borderRadius: '4px', marginBottom: '16px', fontSize: '13px', color: '#A33', lineHeight: 1.6 }}>
                    {errorPago}
                  </div>
                )}

                <div style={{ display: 'flex', gap: '16px' }}>
                  <button onClick={() => setPaso(2)} style={{ flex: 1, padding: '18px', background: 'none', border: '1px solid var(--line)', fontSize: '13px', letterSpacing: '0.2em', textTransform: 'uppercase', cursor: 'pointer', fontFamily: 'inherit', borderRadius: '2px', color: 'var(--text-muted)' }}>← Regresar</button>
                  <button onClick={() => handlePagar()} disabled={!validarPaso3() || !envioListo || enviando || sesionExpirada} style={{ flex: 2, padding: '18px', background: validarPaso3() && envioListo ? 'var(--gold)' : 'var(--line)', color: validarPaso3() && envioListo ? 'var(--black)' : 'var(--text-muted)', border: 'none', fontSize: '13px', letterSpacing: '0.2em', textTransform: 'uppercase', fontWeight: 700, cursor: validarPaso3() && envioListo ? 'pointer' : 'not-allowed', fontFamily: 'inherit', borderRadius: '2px', opacity: enviando ? 0.7 : 1 }}>
                    {enviando ? 'Procesando...' : zonaActual.estado === 'cargando' ? 'Calculando envío...' : pagoConPuntos && !avisoTotal ? 'Confirmar pedido con puntos' : avisoTotal
                      ? `${metodoPago === 'transferencia' ? 'Continuar' : 'Pagar'} $${avisoTotal.total.toLocaleString()} MXN`
                      : (metodoPago === 'transferencia' ? 'Continuar con transferencia' : 'Pagar con Mercado Pago')}
                  </button>
                </div>
              </div>
            )}

            <AvisoPrivacidadCorto para="compra" />
          </div>

          {/* Resumen */}
          <div style={{ position: 'sticky', top: '24px' }}>
            <div style={{ background: 'white', padding: '32px', borderRadius: '4px', border: '1px solid var(--line)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '12px', marginBottom: '24px' }}>
                <h3 style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '22px', color: 'var(--black)', margin: 0 }}>Tu pedido</h3>
                <Link href="/carrito" style={{ fontSize: '11px', letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--gold)', textDecoration: 'none', whiteSpace: 'nowrap' }}>Editar carrito</Link>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '24px' }}>
                {items.map((item) => (
                  <div key={item.id} style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <div style={{ width: '56px', height: '56px', background: 'var(--bg-cream-deep)', borderRadius: '4px', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, overflow: 'hidden' }}>
                      {item.imagen ? <img src={item.imagen} alt="" loading="lazy" decoding="async" style={{ width: '100%', height: '100%', objectFit: 'contain' }} /> : <span style={{ fontFamily: 'var(--font-italiana), serif', fontSize: '20px', color: 'var(--text-muted)' }}>V</span>}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '13px', fontWeight: 500, color: 'var(--black)', lineHeight: 1.3 }}>{item.nombre}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{item.marca} · x{item.cantidad}</div>
                    </div>
                    <div style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '16px', fontWeight: 600, color: 'var(--black)', flexShrink: 0 }}>${(item.precio * item.cantidad).toLocaleString()}</div>
                  </div>
                ))}
              </div>
              <div style={{ borderTop: '1px solid var(--line)', paddingTop: '16px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: 'var(--text-muted)' }}>
                  <span>Subtotal</span><span>${subtotal.toLocaleString()} MXN</span>
                </div>
                {montoDescuento > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#3A8A3A', fontWeight: 500 }}>
                    <span>{codigoAplicado ? '🏷️ ' + codigoAplicado.codigo : '🎉 Descuento 5%'}</span><span>-${montoDescuento.toLocaleString()} MXN</span>
                  </div>
                )}
                {puntosAplicados > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#8A6D2B', fontWeight: 500 }}>
                    <span>✦ Puntos Rewards</span><span>-${puntosAplicados.toLocaleString()} MXN</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: costoEnvio === 0 ? '#6B8F6B' : 'var(--text-muted)' }}>
                  <span>Envío</span>
                  <span>{costoEnvio === 0 ? 'Gratis' : `${costoEnvio} MXN`}</span>
                </div>
                {cargoZona > 0 && (
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '13px', color: '#8B6914' }}>
                    <span>Zona extendida</span>
                    <span>{cargoZona} MXN</span>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: '10px', borderTop: '1px solid var(--line)' }}>
                  <span style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '20px', fontWeight: 600, color: 'var(--black)' }}>Total</span>
                  <span style={{ fontFamily: 'var(--font-cormorant), serif', fontSize: '24px', fontWeight: 600, color: 'var(--black)' }}>${totalFinal.toLocaleString()} MXN</span>
                </div>
              </div>
            </div>

            {/* Campo de código de descuento */}
            <div style={{ marginTop: '16px', background: 'white', padding: '20px', borderRadius: '4px', border: '1px solid var(--line)' }}>
              <div style={{ fontSize: '11px', letterSpacing: '0.15em', textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '10px' }}>Código de descuento</div>
              {codigoAplicado ? (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', width: '100%' }}>
                    <span style={{ padding: '4px 10px', background: '#111', color: 'white', borderRadius: '4px', fontFamily: 'monospace', fontSize: '13px', fontWeight: 700, letterSpacing: '0.1em' }}>{codigoAplicado.codigo}</span>
                    <span style={{ fontSize: '12px', color: '#3A8A3A' }}>✓</span>
                    {codigoAplicado.esRewards && <span style={{ fontSize: '11px', color: '#8A6D2B', fontWeight: 600 }}>✦ Rewards</span>}
                  </div>
                  <button onClick={() => quitarCodigo()} style={{ background: 'none', border: 'none', fontSize: '12px', color: '#A33', cursor: 'pointer', fontFamily: 'inherit' }}>Quitar</button>
                </div>
              ) : (
                <div>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <input value={codigoInput} onChange={e => { setCodigoInput(e.target.value.toUpperCase()); setCodigoError('') }} placeholder="Ej: BIENVENIDO10" onKeyDown={e => e.key === 'Enter' && validarCodigo()} style={{ flex: 1, minWidth: 0, padding: '10px 12px', border: '1px solid var(--line)', borderRadius: '2px', fontSize: '13px', fontFamily: 'monospace', textTransform: 'uppercase', letterSpacing: '0.1em', outline: 'none' }} />
                    <button onClick={() => validarCodigo()} disabled={validandoCodigo || !codigoInput.trim()} style={{ padding: '10px 16px', background: codigoInput.trim() ? 'var(--black)' : 'var(--line)', color: codigoInput.trim() ? 'white' : 'var(--text-muted)', border: 'none', borderRadius: '2px', fontSize: '12px', cursor: codigoInput.trim() ? 'pointer' : 'not-allowed', fontFamily: 'inherit', fontWeight: 600 }}>{validandoCodigo ? '...' : 'Aplicar'}</button>
                  </div>
                  {codigoError && <p style={{ fontSize: '11px', color: '#D33', marginTop: '6px', marginBottom: 0 }}>{codigoError}</p>}
                  {descuentoPrimeraCompra && <p style={{ fontSize: '11px', color: '#888', marginTop: '6px', marginBottom: 0 }}>Nota: los códigos no son acumulables con el descuento de primera compra</p>}
                </div>
              )}
            </div>

            {/* Vitalora Rewards: usar puntos (con sesión) o aviso para iniciar sesión */}
            {REWARDS_LANZADO && usaSesion && rewards?.miembro && (
              <div style={{ marginTop: '16px' }}><AvisoApartados apartados={rewards.apartados} onCambio={cargarSaldoRewards} /></div>
            )}
            {REWARDS_LANZADO && usaSesion && rewards?.miembro && rewards.usoPausado && (rewards.disponibles + rewards.reutilizables > 0 || avisoPuntos) && (
              <div role="status" style={{ marginTop: '16px', padding: '14px 16px', background: '#FFF7E6', border: '1px solid #F0D9A0', borderRadius: '4px', fontSize: '12px', color: '#7A5A10', lineHeight: 1.6 }}>
                El uso de puntos está en pausa por ahora. Tus puntos siguen en tu Monedero.
              </div>
            )}
            {puedeUsarPuntos && (
              <CajaPuntos disponibles={rewards!.disponibles} reutilizables={rewards!.reutilizables} maximo={maxPuntos} aplicados={puntosAplicados} aviso={avisoPuntos}
                onAplicar={p => { setPuntosUsar(p); setAvisoPuntos('') }} />
            )}
            {REWARDS_VISIBLE && !usaSesion && (
              <div style={{ marginTop: '16px', padding: '14px 16px', background: '#FAF6EC', border: '1px solid #EAD9B0', borderRadius: '4px', fontSize: '12px', color: '#8A6D2B', lineHeight: 1.6, textAlign: 'center' }}>
                ✦ ¿Eres miembro de Vitalora Rewards? <Link href="/cuenta" style={{ color: '#8A6D2B', fontWeight: 600, textDecoration: 'underline' }}>Inicia sesión</Link> para usar tus puntos.
              </div>
            )}

            {!logueado && (
              <div style={{ marginTop: '16px', padding: '16px', background: '#F5F0FF', border: '1px solid #D5C8F0', borderRadius: '4px', textAlign: 'center' }}>
                <p style={{ fontSize: '12px', color: '#5A3A8A', margin: '0 0 8px', lineHeight: 1.6 }}>
                  <strong>¿Sabías que?</strong> Al crear una cuenta obtienes 5% de descuento en tu primera compra.
                </p>
                <Link href="/cuenta" style={{ fontSize: '12px', color: '#5A3A8A', fontWeight: 600, textDecoration: 'underline' }}>Crear cuenta</Link>
              </div>
            )}
          </div>

        </div>
      </div>
    </main>
  )
}
