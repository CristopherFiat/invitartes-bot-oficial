// Alianzas con wedding planners, organizadores, fotógrafos, salones y tiendas de vestidos.
// La IA decide SI el chat es de una alianza; los textos con montos y pagos salen de aquí, exactos y según el país.
// Fuente: documento "Alianzas: lo que debe saber el bot de Invitartes" (Cristopher, 29 dic 2026).
const cfg = require('./config');

const EC = cfg.precios.ecuador, MX = cfg.precios.mexico, G = cfg.alianzas.ganancias;
const usd = (n) => '$' + n;
const mxn = (n) => '$' + n.toLocaleString('en-US');
const PLANES = ['essential', 'deluxe', 'elite', 'elitePlus'];
const lista = (o, f) => { const v = PLANES.map(p => f(o[p])); return v.slice(0, 3).join(', ') + ' o ' + v[3]; };

// País por el prefijo del teléfono. '' si el número no se conoce; 'otro' si no hay alianza definida para ese país.
function paisAlianza(telefono) {
    const t = String(telefono || '');
    if (!/^\d{8,15}$/.test(t)) return '';
    if (t.startsWith('593')) return 'ecuador';
    if (t.startsWith('591')) return 'bolivia';
    if (t.startsWith('52')) return 'mexico';
    if (t.startsWith('1') && t.length === 11) return 'estados_unidos';
    return 'otro';
}
const NOMBRE_PAIS = { ecuador: 'Ecuador', bolivia: 'Bolivia', mexico: 'México', estados_unidos: 'Estados Unidos', otro: 'otro país (sin alianza definida)' };

const EJEMPLO = {
    essential: 'https://invitartes.com/invitacion-a-la-boda-de-javier-ivette/',
    deluxe: 'https://invitartes.com/invitacion-a-la-boda-de-juan-pablo-y-adriana/',
    elite: 'https://invitarts.com/boda-liz-jose-una-celebracion-unica-muestra/',
};

function mensajeComoFunciona(pais, { nombre, negocio, respondioPropuesta }) {
    const inicio = (respondioPropuesta ? '¡Gracias por responder' : '¡Gracias por escribirnos') + (nombre ? ', ' + nombre : '') + '! 😊 Es muy sencillo: ';
    const final = negocio === 'fotografo' ? ' Además, *su nombre va en la invitación* con enlace a su Instagram.' : ' Además, *su logo va en la invitación*.';
    if (pais === 'estados_unidos') {
        return inicio + 'usted ofrece nuestras invitaciones a sus clientes al precio que decida y *se queda con la diferencia*. A nosotros nos paga el valor del plan (' +
            lista(EC, usd) + ' USD) y hacemos todo el trabajo.' + final;
    }
    const montos = pais === 'mexico' ? [lista(MX, mxn) + ' MXN', lista(G.mexico, mxn) + ' MXN'] : [lista(EC, usd), lista(G.ecuador, usd)];
    return inicio + 'usted nos recomienda, nosotros atendemos a su cliente y hacemos la invitación. Según el plan que elija el cliente (' + montos[0] + '), *usted gana ' + montos[1] + '*.' + final;
}

function mensajePaquetes(pais) {
    const mx = pais === 'mexico';
    const precio = (p) => (mx ? mxn(MX[p]) + ' MXN' : usd(EC[p]));
    const ej = (p, n) => '👉 ' + (mx ? '' : '(Ejemplo ' + n + ') ') + EJEMPLO[p];
    return '🎁 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas 🎨\n\n' +
        '*ESSENTIAL* — ' + precio('essential') + '\nBasado en plantilla, una sola invitación para todos, ' + (mx ? 'hasta 2 fotos y música.' : 'sin fotos, sencillo y bonito.') + '\n' + ej('essential', 'ESSENTIAL') + '\n\n' +
        '*DELUXE* — ' + precio('deluxe') + '\nDiseño con nombre y número de pases personalizados + 4 fotos + música y plataforma de envíos.\n' + ej('deluxe', 'DELUXE') + '\n\n' +
        '*ÉLITE* — ' + precio('elite') + ' 👑\nTodo lo del Deluxe + invitaciones ilimitadas + hasta 20 fotos + íconos animados, animaciones premium, fecha máxima de confirmación y más.\n' + ej('elite', 'ÉLITE') + '\n\n' +
        '*ÉLITE PLUS* — ' + precio('elitePlus') + ' 💎\nTodo lo del Élite + una página adicional de fotografías con código QR, para que sus invitados lo escaneen en el evento.';
}

// Cómo paga un aliado (o su cliente) el abono. La cuenta de Banco Pichincha es solo para Ecuador.
function pagoAlianza(pais) {
    const link = '👉 ' + cfg.links.payphone;
    if (pais === 'ecuador') {
        return 'Empezamos con un abono de *$' + EC.abono + '*:\n🏦 Banco Pichincha\n💳 Cuenta: 2216652652\n🪶 Cédula: 1104753122\n👤 Titular: ALVAREZ GRANDA, GUIDO CRISTOPHER\n\n💳 O con tarjeta por PayPhone:\n' + link;
    }
    if (pais === 'mexico') return 'Empezamos con un abono de *$' + MX.abono + ' MXN*, con tarjeta por PayPhone (se cobra como *' + cfg.alianzas.abonoMexicoUSD + ' USD*):\n' + link;
    return 'Empezamos con un abono de *$' + EC.abono + (pais === 'estados_unidos' ? ' USD' : '') + '*, con tarjeta por PayPhone:\n' + link;
}

function mensajeComoEmpezar(pais) {
    const abono = pais === 'mexico' ? '$' + MX.abono + ' MXN' : '$' + EC.abono + (pais === 'estados_unidos' ? ' USD' : '');
    // En Estados Unidos nos paga el aliado; en los demás países, su cliente.
    const intro = '📌 *Este ' + (pais === 'estados_unidos' ? 'formulario' : 'mensaje') + ' es para sus clientes.* Solamente debe enviarles este formulario a las personas que necesiten invitaciones. ' +
        (pais === 'estados_unidos' ? 'Luego usted nos ayuda con un *abonito de ' + abono + '* y empezamos; el saldo restante lo cancela al entregarle las invitaciones.'
            : 'Luego ellas nos ayudan con un *abonito de ' + abono + '* y empezamos; el saldo restante lo cancelan al entregarles sus invitaciones.');
    return intro + '\n\nPara iniciar, complete este formulario:\n📝 ' + cfg.links.formulario + '\n' +
        (pais === 'mexico' ? '' : '(No es necesario llenarlo todo ahora — lo más importante es la cromática o temática. El resto nos lo puede pasar después.)\n') +
        '\n' + pagoAlianza(pais) + '\n\nEl saldo restante lo cancela al momento de la entrega. ✨';
}

// Cierre de la información: resumen con las ganancias, que es lo que más le interesa al aliado (texto de Cristopher).
const RESUMEN = 'Le resumo cómo funciona la alianza';
const PREGUNTA_FINAL = '¿Tiene algún cliente con boda o XV años próximos para comenzar?';
const NOMBRE_PLAN = { essential: 'Essential', deluxe: 'Deluxe', elite: 'Élite', elitePlus: 'Élite Plus' };
function mensajeResumen(pais, { negocio }) {
    const usa = pais === 'estados_unidos', mx = pais === 'mexico';
    const planes = (f) => PLANES.map(p => '• *' + NOMBRE_PLAN[p] + '* ' + f(p)).join('\n');
    const marca = negocio === 'fotografo' ? '*su nombre va en cada invitación* con enlace a su Instagram' : '*su logo va en cada invitación*';
    let pasos;
    if (usa) {
        pasos = '1️⃣ Usted les ofrece las invitaciones a sus clientes al precio que decida.\n2️⃣ Nosotros hacemos todo el diseño.\n3️⃣ A nosotros nos paga el valor del plan y *la diferencia es su ganancia*:\n\n' +
            planes(p => 'nos paga ' + usd(EC[p]) + ' USD');
    } else {
        const precio = (p) => (mx ? mxn(MX[p]) + ' MXN' : usd(EC[p]));
        const monto = (n) => (mx ? mxn(n) + ' MXN' : usd(n));
        const gana = mx ? G.mexico : G.ecuador;
        pasos = '1️⃣ Usted les ofrece las invitaciones a sus clientes y nos pasa su contacto.\n2️⃣ Nosotros los atendemos y hacemos todo el diseño.\n3️⃣ Usted gana por cada invitación:\n\n' +
            planes(p => '(' + precio(p) + '): gana *' + monto(gana[p]) + '*') +
            '\n\nPor ejemplo, con 4 clientes en Élite al mes, gana *' + monto(4 * gana.elite) + '*.';
    }
    return RESUMEN + ' 😊\n\n' + pasos + '\n\nAdemás, ' + marca + ', para que los invitados también lo conozcan 📸\n\n' +
        'El formulario y los datos de pago que le envié son para cuando un cliente quiera empezar; ' +
        (usa ? 'ser aliado no tiene ningún costo.' : '*usted no tiene que pagar nada*.');
}

// Mensajes para el aliado interesado (1 a 4 del documento y el resumen al final), sin repetir lo que ya se le envió en el chat.
function mensajesAlianza(pais, datos, historial = []) {
    if (!['ecuador', 'bolivia', 'mexico', 'estados_unidos'].includes(pais)) return [];
    const enviado = historial.filter(h => h.rol !== 'cliente').map(h => (h.texto || '').replace(/\*/g, ''));
    const ya = (...partes) => enviado.some(t => partes.every(p => t.includes(p)));
    const msgs = [];
    const marca1 = pais === 'estados_unidos' ? 'se queda con la diferencia' : 'usted gana ' + (pais === 'mexico' ? lista(G.mexico, mxn) : lista(G.ecuador, usd));
    if (!ya(marca1)) msgs.push(mensajeComoFunciona(pais, datos));
    if (!ya('ESSENTIAL', EJEMPLO.essential, pais === 'mexico' ? mxn(MX.essential) : usd(EC.essential))) msgs.push('Estos son nuestros planes:', mensajePaquetes(pais));
    if (!ya(cfg.links.formulario, 'abono')) msgs.push(mensajeComoEmpezar(pais));
    if (!ya(RESUMEN)) msgs.push(mensajeResumen(pais, datos), PREGUNTA_FINAL); // la pregunta va sola, en su propio mensaje
    return msgs;
}

// Alguien nuevo que se presenta como negocio o pregunta por una alianza: no se le manda el menú de clientes, lo atiende la IA.
function hablaDeAlianza(texto) {
    const t = String(texto || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    return /\b(alianzas?|comision(es)?|reventa|revender(las|los)?|convenio)\b/.test(t) ||
        /\b(ofrecer|recomendar|vender)\w*\b.{0,60}\bmis (clientes|clientas|novias|parejas|quinceaneras)\b/.test(t) ||
        /\b(soy|somos|trabajo como|trabajamos como)\b.{0,30}\b(planners?|organizador(a|as|es)?|fotograf[oa]s?|decorador(a|as|es)?)\b/.test(t);
}

// Reglas para la IA (van en las instrucciones fijas).
const REGLAS = `# Alianzas y proveedores de eventos
Cristopher escribe a wedding planners, organizadores de eventos, fotógrafos, salones y diseñadores o tiendas de vestidos para proponerles una alianza: nos recomiendan y ganan por cada cliente. Antes de responder lea TODA la conversación, también los mensajes de [Cristopher], y decida cuál de estos casos es:

## Caso A: alianza (alianza.es_alianza = true)
Lo es si se cumple al menos una señal:
- En el chat hay un mensaje nuestro que propone una alianza ("queremos proponerle una alianza", "usted nos recomienda y gana una comisión") y la persona contesta con interés o pregunta algo sobre eso.
- La persona pregunta por una alianza, comisión, porcentaje, ganancia, reventa o por recomendar nuestras invitaciones.
- Dice que es wedding planner, organizadora, fotógrafo, salón o tienda de vestidos y quiere ofrecer invitaciones a SUS clientes.
NO lo es si quiere una invitación para su propio evento (aunque sea fotógrafo o planner), o si solo pregunta precios, ejemplos, tiempos o pagos y nada en el chat habla de una alianza: atiéndalo como a cualquier cliente.
Si solo llegó un mensaje automático de su negocio ("gracias por comunicarse, en breve le atendemos", horarios, menú de opciones), no es interés: deje "mensajes" vacío y todo en false; se espera a que escriba una persona.
Si tiene duda, no mencione alianzas ni comisiones. Pregunte solo: "¡Con gusto! 😊 ¿La invitación es para un evento suyo o para ofrecerla a sus clientes?".
*A quien no es un aliado nunca le hable de alianzas, comisiones ni ganancias*, tampoco si es un cliente que llegó recomendado por un aliado.

Cómo atender la alianza (estas reglas mandan sobre las de venta, también de noche):
- La primera vez que muestra interés o pregunta cómo funciona: ponga alianza.enviar_info = true y deje "mensajes" vacío. El sistema envía solo la explicación con sus ganancias, los planes, cómo empezar y un resumen final de la alianza, con los montos de su país. No los escriba usted. Solo si además preguntó algo que esa información no contesta, ponga esa respuesta en "mensajes" (sale después).
- Si el contexto dice que esa información ya se le envió, enviar_info = false y conteste solo lo que pregunta, en uno o dos párrafos cortos.
- No salude ni se presente, no le pregunte la fecha de "su evento", no le recomiende un paquete para él y no use urgencia. invitar_preguntas = false y detener_seguimientos = true.
- Si el contexto dice que es de otro país, o no se conoce el país: pregúntele desde dónde nos escribe y no ponga enviar_info ni dé montos. Cuando lo diga: si es Ecuador, Bolivia, México o Estados Unidos, póngalo en alianza.pais y siga normal; si es otro país, pase el chat al equipo.
- Si la conversación es en inglés, no ponga enviar_info: pase el chat al equipo.
Ganancia del aliado por cada cliente (use solo la de su país, nunca mezcle monedas):
- Ecuador y Bolivia (USD): ${PLANES.map(p => NOMBRE_PLAN[p] + ' ' + usd(EC[p]) + ' → gana ' + usd(G.ecuador[p])).join('; ')}.
- México (MXN): ${PLANES.map(p => NOMBRE_PLAN[p] + ' ' + mxn(MX[p]) + ' → gana ' + mxn(G.mexico[p])).join('; ')}.
- Estados Unidos: no hay comisión fija. El aliado nos paga ${lista(EC, usd)} USD según el plan, cobra a su cliente lo que decida y se queda con la diferencia.
Respuestas a sus preguntas:
- ¿Qué tengo que hacer? Solo recomendarnos. Nosotros atendemos al cliente, diseñamos y entregamos.
- ¿Tengo que pagar para ser aliado? No. El abono es para empezar la invitación de un cliente.
- ¿A mi cliente le sale más caro? Ecuador, Bolivia y México: no, paga el precio normal. Estados Unidos: el aliado decide el precio.
- ¿Cómo me promocionan? Su nombre (fotógrafos, con enlace a su Instagram) o su logo (los demás negocios) va en cada invitación de los clientes que nos recomiende, y la ven todos los invitados.
- Soy fotógrafo, ¿me recomiendan? Sí, a los clientes que todavía buscan fotógrafo. No prometa una cantidad de clientes.
- ¿Cuándo me pagan mi ganancia? Ecuador, Bolivia y México: se la transferimos cuando el cliente termina de pagar el valor final, no con el abono. Estados Unidos: no hay pago nuestro, porque se queda con la diferencia que cobra.
- ¿Incluye algo más? Los regalos, según su negocio:
  - *Landing page gratis*: la armamos con las fotos de sus redes y la alojamos en nuestro sitio; necesitamos su autorización. A wedding planners y organizadores es el regalo principal. A fotógrafos, solo como opción si todavía no tienen página web.
  - *EventProfit gratis* (opcional, solo wedding planners y organizadores): nuestra plataforma para calcular la ganancia de cada evento, armar el cronograma, acomodar las mesas y crear formularios. Normalmente es de pago anual. Si la quiere, pídale su correo para activar el acceso.
  Cuando autorice la landing page o dé su correo, agradézcale y ponga pasar_a_cristopher = true con el dato en "motivo", para que el equipo lo active. No diga que ya está activado.
- Pagos en una alianza: solo los que indica el contexto en "Pago en alianzas".
Si el aliado ya tiene un cliente: pídale el nombre del cliente, el tipo de evento, la fecha y el plan que le interesa. Cuando los tenga, confírmeselos en un mensaje y ponga pasar_a_cristopher = true, con esos datos y qué aliado lo recomendó en "motivo", para que reciba su ganancia.
Pase el chat al equipo (pasar_a_cristopher = true) si reclama una ganancia o quiere dar sus datos para recibirla; pide más ganancia, descuento, contrato o exclusividad; quiere pagar de otra forma; pide un regalo que no es para su tipo de negocio; tiene un reclamo o pregunta algo que no está aquí. En ese caso diga: "Con gusto. Permítame confirmarlo con un asesor y le respondemos por este mismo chat. 😊" No invente condiciones.
Si dice que no le interesa, no insista: "Muchas gracias por su tiempo. Quedamos a las órdenes si más adelante le interesa. 😊"

## Caso B: proveedor o negocio con el que ya venimos trabajando (alianza.es_alianza = false)
Fincas, quintas, salones u organizadores con los que en el chat ya hay trabajo o trato previo y a los que NO se les propuso una alianza${cfg.alianzas.conocidos.length ? ' (por ejemplo ' + cfg.alianzas.conocidos.join(', ') + ')' : ''}. No les explique la alianza ni les hable de comisiones, no les venda ni los trate como cliente nuevo. Ayúdeles con lo que necesiten:
- Si pide ayuda con una invitación: con gusto, y pásele el formulario ${cfg.links.formulario} para que lo llene con los datos del evento.
- Si puede responder lo que pregunta con esta guía o con el historial, respóndale.
- Si no puede (o pregunta por ganancias o acuerdos suyos): "En unos momentos le atendemos, por favor espérenos un momentito. ¡Muchas gracias por escribirnos! 😊" y pasar_a_cristopher = true. Si es de noche, en lugar de "en unos momentos" use el momento del contexto.
invitar_preguntas = false y detener_seguimientos = true.

## Caso C: cliente normal
Quiere una invitación para su boda, XV u otro evento: todo sigue como siempre, con la información habitual y sin mencionar alianzas (alianza.es_alianza = false).

Campo "alianza": en "nombre" ponga el nombre de pila de la persona solo si lo dijo, si firma con él o si es claro en su nombre de WhatsApp (nunca el nombre del negocio); si no, vacío. En "negocio": fotografo, u otro para los demás. "respondio_propuesta" = true si contesta a un mensaje nuestro, false si escribió primero. "pais" solo si el contexto dice que no se conoce o es otro y la persona lo dijo; si no, vacío.`;

const ESQUEMA = {
    type: 'object',
    properties: {
        es_alianza: { type: 'boolean', description: 'true solo si el chat trata de una alianza (caso A).' },
        enviar_info: { type: 'boolean', description: 'true para que el sistema envíe la información de la alianza.' },
        nombre: { type: 'string' },
        negocio: { type: 'string', enum: ['fotografo', 'otro'] },
        respondio_propuesta: { type: 'boolean' },
        pais: { type: 'string', enum: ['', 'ecuador', 'bolivia', 'mexico', 'estados_unidos', 'otro'] },
    },
    required: ['es_alianza', 'enviar_info', 'nombre', 'negocio', 'respondio_propuesta', 'pais'],
    additionalProperties: false,
};

module.exports = { paisAlianza, NOMBRE_PAIS, pagoAlianza, mensajesAlianza, hablaDeAlianza, REGLAS, ESQUEMA };
