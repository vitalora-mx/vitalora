// ============================================================
// Lo que Lora sabe de Vitalora Rewards (6D). app/api/lora/route.ts lo agrega al prompt
// solo con REWARDS_VISIBLE; apagado, Lora no recibe nada de esto.
// Va por bloques: lo que esté en pausa (lib/rewards-interruptores.ts) no se explica.
// Si cambian las reglas, cambiar también términos, FAQ y /rewards.
// ============================================================

const INTRO = `VITALORA REWARDS:
Las preguntas sobre Vitalora Rewards SÍ son parte de tu trabajo. Responde solo con estos datos y con los DATOS DE LA TIENDA; no inventes otros. Si algo no está aquí, manda a https://vitalora.com.mx/rewards o a hola@vitalora.com.mx.`

const QUE_ES = `- Qué es: el programa de recompensas de Vitalora. Al inscribirse, cada persona recibe un código personal y un Monedero Rewards. Es gratis.`
const QUE_ES_SIN_INSCRIPCION = `- Qué es: el programa de recompensas de Vitalora. Sus miembros tienen un Monedero Rewards. Es gratis.`

const INSCRIPCION = `- Inscripción: en https://vitalora.com.mx/rewards con cuenta Vitalora, teléfono y aceptando los términos. Solo mayores de 18 años; un registro por persona y por teléfono. El código se asigna solo y no se puede cambiar.`

const CODIGO = `- Código: quien compra con él obtiene 5% de descuento en productos, sin compra mínima ni límite de usos. No aplica al envío ni al cargo de zona extendida. No se combina con el 5% de primera compra ni con otros códigos o cupones, pero usarlo no gasta el descuento de primera compra.
- Ganar puntos: el dueño del código gana en puntos el 10% de lo pagado en productos, después del 5% y de los puntos usados, sin contar el envío ni cargos adicionales; se redondea hacia abajo. También gana al usar su propio código. Si más de la mitad del monto de productos, después del descuento, se paga con puntos, ese pedido no genera puntos.`

const ACREDITACION_SIN_USO = `- Puntos pendientes: quedan pendientes al pagarse el pedido y pasan a disponibles 15 días naturales después de que se registra la entrega.`
const ACREDITACION = `- Cuándo se pueden usar: quedan pendientes al pagarse el pedido y pasan a disponibles 15 días naturales después de que se registra la entrega.`

const USAR_PUNTOS = `- Usar puntos: 1 punto = $1 MXN de descuento en productos, hasta el total de los productos. No pagan el envío ni el cargo de zona extendida. Sí se combinan con el descuento de primera compra o con un cupón. Se aplican en el checkout con la sesión iniciada.`

const APARTADOS = `- Puntos apartados: al crear un pedido quedan apartados; si no se paga en su plazo, regresan al Monedero.`
const APARTADOS_SIN_USO = `- Puntos apartados en un pedido ya creado: si no se paga en su plazo, regresan al Monedero.`

const REGLAS = `- Cancelaciones y reembolsos: lo pagado con puntos regresa en puntos y lo pagado con dinero, en dinero. Los puntos que generó el pedido se cancelan o se ajustan en proporción, aunque ya estuvieran disponibles.
- Factura: cubre solo lo pagado con dinero. Un pedido pagado por completo con puntos no es facturable ni genera puntos.
- Los puntos no vencen mientras existan la cuenta y el programa. No son dinero: no se cambian por efectivo ni se transfieren. Si se elimina la cuenta, se pierden.`

const COMPARTIR = `- Compartir: se vale con conocidos y en redes propias. No se vale hacerse pasar por Vitalora, usar la marca en anuncios pagados sin permiso por escrito, enviar spam, publicar el código en sitios, aplicaciones o listas de cupones, prometer resultados médicos, dar información falsa ni simular compras o cuentas.`

const TERMINOS = `- Términos completos: https://vitalora.com.mx/rewards/terminos`

const COMO_HABLAR = `Cómo hablar de Rewards:
- Menciónalo solo si el cliente pregunta por puntos, recompensas, códigos, descuentos o formas de ahorrar. Nunca durante el diagnóstico ni para presionar una compra.
- No tienes acceso a cuentas: no puedes ver saldos, puntos, códigos ni inscripciones. El saldo y los movimientos se ven en Mi cuenta, en Rewards.
- No inventes, des ni valides códigos, y nunca digas que el código de alguien funciona. No prometas puntos, montos, fechas exactas ni excepciones.`

// Envío gratis: lib/envio.ts recibe el subtotal ANTES del descuento y de los puntos.
const EJEMPLO = `- Puedes dar un ejemplo sencillo: si alguien compra $1,000 en productos con el código, paga $950 por ellos, el envío le sale gratis (los $1,000 se cuentan antes de restar descuentos y puntos; si es zona extendida, se suma su cargo) y el dueño gana 95 puntos.`
const SIN_CALCULOS = `No hagas cálculos de pedidos reales: el checkout muestra los montos.`

const CUIDADOS = `- No lo presentes como empleo, negocio o ingreso, ni hables de ganancias en dinero.
- Cuentas suspendidas, puntos faltantes, ajustes, saldo negativo o posibles fraudes: no opines ni expliques el caso; pide que escriban a hola@vitalora.com.mx con su nombre y, si aplica, su número de pedido.
- No pidas teléfono, correo ni otros datos personales en el chat.
- Solo en respuestas sobre Rewards sin recomendación de producto, no pongas el aviso médico.`

// true = funciona, false = en pausa
export interface EstadoRewards { inscripciones: boolean; codigos: boolean; puntos: boolean }

const pausada = (parte: string) => `- Esta parte (${parte}) por ahora no está disponible; no la expliques ni digas cuándo vuelve.`

export function textoLoraRewards(e: EstadoRewards): string {
  const datos = [
    INTRO,
    e.inscripciones ? QUE_ES : QUE_ES_SIN_INSCRIPCION,
    e.inscripciones ? INSCRIPCION : pausada('inscribirse a Rewards'),
    e.codigos ? CODIGO : pausada('usar o compartir códigos Rewards y ganar puntos con ellos'),
    e.puntos ? ACREDITACION : ACREDITACION_SIN_USO,
    e.puntos ? USAR_PUNTOS : pausada('usar puntos en un pedido nuevo'),
    e.puntos ? APARTADOS : APARTADOS_SIN_USO,
    REGLAS,
    ...(e.codigos ? [COMPARTIR] : []),
    TERMINOS,
  ].join('\n')
  const tono = [COMO_HABLAR, e.codigos ? `${EJEMPLO} ${SIN_CALCULOS}` : `- ${SIN_CALCULOS}`, CUIDADOS].join('\n')
  return `${datos}\n\n${tono}`
}
