// Simulador de conversaciones: prueba el bot sin WhatsApp real y sin tocar producción.
//   node test/simulador.js            -> IA simulada (no gasta nada)
//   ANTHROPIC_API_KEY=... node test/simulador.js --real   -> usa Claude de verdad
const os = require('os');
const fs = require('fs');
const path = require('path');
const assert = require('assert');

const REAL = process.argv.includes('--real');
process.env.DATA_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'invitartes-sim-'));
process.env.SLEEP_FACTOR = '0';
process.env.NTFY_TOPIC = 'prueba';
process.env.CONEXION_ESPERA_SEG = '0.05';
process.env.CONEXION_ILEGIBLE_SEG = '0.1';
if (!REAL) process.env.ANTHROPIC_API_KEY = '';
process.env.RESUMEN_EMAIL = 'dueno@ejemplo.com';
process.env.RESEND_API_KEY = 'prueba';
// Correos (Resend) y avisos (ntfy) se capturan aquí, no salen a internet.
const correos = [];
const avisos = [];
const fetchReal = global.fetch;
global.fetch = async (url, opts) => {
    if (String(url).startsWith('https://api.resend.com')) { correos.push(JSON.parse(opts.body)); return { ok: true, text: async () => '' }; }
    if (String(url).startsWith('https://ntfy.sh')) { avisos.push({ titulo: opts.headers.Title, texto: opts.body }); return { ok: true }; }
    return fetchReal(url, opts);
};

const ia = require('../ia');
const store = require('../store');
const bot = require('../bot');
const T = bot._test;

// ── WhatsApp falso ─────────────────────────────────────────────────────────
const enviados = []; // { jid, texto }
const fakeSock = {
    user: { id: '593959639762:1@s.whatsapp.net' },
    async sendMessage(jid, content, opts) {
        const texto = content.text || content.caption || (content.audio ? '[audio]' : '');
        enviados.push({ jid, texto, imagen: content.image?.url || '' });
        // Como Baileys: el propio envío vuelve como evento 'append' con fromMe.
        setImmediate(() => T.manejar({ type: 'append', messages: [{ key: { remoteJid: jid, fromMe: true, id: opts.messageId }, messageTimestamp: Math.floor(Date.now() / 1000), message: { conversation: texto } }] }));
        return { key: { id: opts.messageId } };
    },
    async sendPresenceUpdate() {},
};
T.setSock(fakeSock);
T.cargarEstado();

// ── IA simulada (o real) ───────────────────────────────────────────────────
const llamadasIA = [];
if (!REAL) {
    ia.__clientePrueba = true;
    ia.setCliente({
        messages: {
            async create(req) {
                llamadasIA.push(req);
                if (typeof req.system === 'string') { // resúmenes (mañana, noche, atención)
                    const tit = req.system.includes('resumen matutino') ? '*Resumen de anoche (18:00 a 07:00)*' : req.system.includes('final del día') ? '*Resumen del día (07:00 a 21:00)*' : 'La clienta preguntó por el Élite y quedó en pensarlo.';
                    return { stop_reason: 'end_turn', content: [{ type: 'text', text: tit + '\n• IA: ' + req.messages[0].content.length + ' caracteres de datos' }] };
                }
                const ultimo = req.messages[req.messages.length - 2];
                const tieneImagen = ultimo.content.some(b => b.type === 'image' || b.type === 'document');
                const txt = ultimo.content.filter(b => b.type === 'text').map(b => b.text).join(' ').toLowerCase();
                let r = { mensajes: ['¡Hola! Le saluda Invitartes 😊 Con gusto le ayudo.'], pasar_a_cristopher: false, motivo: '', comprobante: { hay: false, monto: '', fecha: '', banco: '', numero: '', coincide: false, observacion: '' } };
                if (tieneImagen) r = { ...r, mensajes: ['¡Recibido! 🙌 Ya quedó agendado su proyecto, muchas gracias por su confianza ✨'], comprobante: { hay: true, monto: '$10.00', fecha: '08/12/2026', banco: 'Banco Pichincha', numero: '123456', coincide: true, observacion: '' } };
                if (txt.includes('ya contraté')) r = { ...r, mensajes: ['¡Gracias por avisarnos! Le deseamos un evento precioso 😊'], detener_seguimientos: true };
                if (txt.includes('seguimiento del día')) r = { ...r, mensajes: ['¡Hola! 😊 ¿Pudo ver el ejemplo de boda que le compartimos?'] };
                if (txt.includes('en dos meses')) r = { ...r, mensajes: ['¡Claro! Con gusto le escribo en dos meses 😊'], recontactar: { hay: true, fecha: new Date(Date.now() + 60 * 86400000).toISOString().slice(0, 10), motivo: 'Está de viaje; pidió que le escribamos en dos meses' } };
                if (txt.includes('acordado con el cliente')) r = { ...r, mensajes: ['¡Hola! 😊 Quedamos en escribirle hoy, ¿cómo va la organización de su boda?'] };
                if (txt.includes('mi graduación')) r = { ...r, mensajes: ['¡Hola! Le saluda Invitartes 😊 ¡Qué lindo, una graduación! ¿Para qué fecha es?'] };
                if (txt.includes('mensaje de valor')) r = { ...r, mensajes: ['Le cuento todo lo que puede tener su invitación de XV ✨ ¿Le gustaría ver un modelito?'] };
                if (txt.includes('propuesta completa')) r = { ...r, mensajes: ['*Ejemplo 1 de XV años:*', '*Ejemplo 2 de XV años:*', 'Paquetes…', 'Abonito…', '¿Tiene alguna pregunta? Estamos para servirle ✨'] };
                if (txt.includes('cómo sería la alianza')) r = { ...r, mensajes: [], alianza: { es_alianza: true, enviar_info: true, nombre: txt.includes('soy ana') ? 'Ana' : '', negocio: txt.includes('fotógrafa') ? 'fotografo' : 'otro', respondio_propuesta: txt.includes('sí me interesa'), pais: '' } };
                if (txt.includes('cuándo me pagan')) r = { ...r, mensajes: ['Se la transferimos cuando su cliente termina de pagar.'], alianza: { es_alianza: true, enviar_info: true, nombre: '', negocio: 'otro', respondio_propuesta: true, pais: '' } };
                if (txt.includes('en breve le atendemos')) r = { ...r, mensajes: [] };
                if (txt.includes('descuento')) r = { ...r, mensajes: ['Déjeme consultarlo con Cristopher y le confirmo enseguida 😊'], pasar_a_cristopher: true, motivo: 'Pide descuento extra' };
                return { stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify(r) }] };
            },
        },
    });
} else {
    ia.__clientePrueba = true;
}

// ── Utilidades ─────────────────────────────────────────────────────────────
const esperar = (ms = 30) => new Promise(r => setTimeout(r, ms));
let n = 0;
async function cliente(phone, texto, extra = {}) {
    const jid = phone + '@s.whatsapp.net';
    const message = extra.imagen
        ? (extra.imagen.slice(0, 4).toString() === '%PDF'
            ? { documentMessage: { mimetype: 'application/pdf', caption: texto || '' } }
            : { imageMessage: { mimetype: extra.imagen[0] === 0xFF ? 'image/jpeg' : extra.imagen.slice(0, 4).toString() === 'RIFF' ? 'image/webp' : 'image/png', caption: texto || '' } })
        : { conversation: texto };
    await T.manejar({ type: 'notify', messages: [{ key: { remoteJid: jid, fromMe: false, id: 'C' + (++n) }, messageTimestamp: Math.floor(Date.now() / 1000), message, _bufferPrueba: extra.imagen }] });
    await esperar();
}
async function dueno(phone, texto) {
    const jid = phone + '@s.whatsapp.net';
    await T.manejar({ type: 'notify', messages: [{ key: { remoteJid: jid, fromMe: true, id: 'OWNER' + (++n) }, messageTimestamp: Math.floor(Date.now() / 1000), message: { conversation: texto } }] });
    await esperar();
}
async function pasanTresMinutos(phone) {
    const e = T.userStates.get(phone + '@s.whatsapp.net');
    if (e.iaDue) e.iaDue = Date.now() - 1;
    await T.tickProgramador();
    await esperar();
}
const de = (phone) => enviados.filter(m => m.jid === phone + '@s.whatsapp.net').map(m => m.texto);
const estado = (phone) => T.userStates.get(phone + '@s.whatsapp.net');
function mostrar(titulo, phone, desde = 0) {
    console.log('\n━━━ ' + titulo + ' ━━━');
    for (const h of (estado(phone).historial || []).slice(desde)) {
        const quien = { cliente: '👤 Cliente', bot: '🤖 Bot', ia: '✨ IA', dueno: '🧑 Cristopher' }[h.rol];
        const txt = h.texto || '';
        console.log(quien + ': ' + (REAL && h.rol === 'ia' ? txt : txt.split('\n')[0].slice(0, 110)));
    }
}
const ok = (msg) => console.log('  ✅ ' + msg);
// Lo que depende del criterio de la IA: con Claude real se avisa en vez de fallar.
const iaOk = (cond, msg) => { if (REAL && !cond) console.log('  ⚠️ (IA real) no se cumplió: ' + msg); else assert(cond, msg); };
const argComp = process.argv.find(a => a.startsWith('--comprobante='));

// Hora fija de día para que la IA esté en horario (12:00 Ecuador).
const realNow = Date.now;
function fijarHoraEC(h, min = 0) {
    const d = new Date(realNow() - 5 * 3600 * 1000); const base = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h + 5, min); // fecha de Ecuador
    const delta = base - realNow();
    Date.now = () => realNow() + delta;
}

(async () => {
    await T.baileysListo;
    fijarHoraEC(12);

    // 1) Novia (Ecuador)
    const NOVIA = '593987000001';
    await cliente(NOVIA, 'Hola, info de invitaciones');
    assert(de(NOVIA)[0].includes('Bienvenido/a a *Invitartes*'));
    await cliente(NOVIA, '2');
    await esperar(200);
    assert(estado(NOVIA).secuenciaCompleta, 'terminó la secuencia de boda');
    assert(estado(NOVIA).seg && estado(NOVIA).seg.t1, 'seguimientos programados con hora');
    assert(estado(NOVIA).formEnviado, 'se registró que ya tiene el formulario');
    ok('Novia: menú, secuencia de boda y seguimientos programados');
    await cliente(NOVIA, '¿Puedo poner el croquis del salón y el código de vestimenta?');
    assert(estado(NOVIA).respondioPostSecuencia, 'el mensaje del cliente pausa los seguimientos');
    assert(estado(NOVIA).iaDue > Date.now(), 'la IA espera 3 minutos');
    const antes = llamadasIA.length;
    await T.tickProgramador(); await esperar();
    assert.strictEqual(llamadasIA.length, antes, 'la IA no responde antes de los 3 minutos');
    await pasanTresMinutos(NOVIA);
    if (!REAL) {
        const req = llamadasIA[llamadasIA.length - 1];
        assert.strictEqual(req.model, 'claude-haiku-5-5');
        assert.strictEqual(req.messages[0].role, 'user');
        assert.strictEqual(req.messages[req.messages.length - 1].role, 'system');
        assert(req.messages[req.messages.length - 1].content.includes('primera respuesta'), 'se presenta la primera vez');
        assert(req.messages[req.messages.length - 1].content.includes('Banco Pichincha'));
        const sis = req.system[0].text;
        assert(sis.includes('Recomiende un paquete') && sis.includes('Estilo de Cristopher') && sis.includes('cuánto tiene destinado') && sis.includes('Cierre con alternativa') && sis.includes('reservas por mes'), 'reglas de cierre en el prompt');
        assert(!/quedan \d+ cupos/.test(sis), 'no inventa cupos');
        for (let i = 1; i < req.messages.length - 1; i++) assert.notStrictEqual(req.messages[i].role, req.messages[i - 1].role, 'roles alternados');
    }
    assert.strictEqual(estado(NOVIA).historial.at(-1).rol, 'ia', 'respondió la IA');
    ok('Novia: la IA responde a los 3 minutos, con su presentación');
    // Seguimiento de 2 min ya no se envía porque el cliente escribió
    estado(NOVIA).seg.t1 = Date.now() - 1;
    const nNovia = de(NOVIA).length;
    await T.tickProgramador(); await esperar();
    assert.strictEqual(de(NOVIA).length, nNovia, 'no se envía el seguimiento de 2 min');
    ok('Novia: los seguimientos programados no salen porque ya hay conversación');
    mostrar('Novia', NOVIA, 0);

    // 2) XV años + el dueño interviene
    const XV = '593987000002';
    await cliente(XV, 'Buenas');
    await cliente(XV, '1');
    await esperar(200);
    assert(estado(XV).secuenciaCompleta);
    await dueno(XV, 'Hola! Soy Cristopher, ¿para qué fecha son los XV?');
    assert(estado(XV).duenoAtendio);
    const t0XV = Date.now();
    await cliente(XV, 'Para el 14 de febrero');
    const esperaXV = estado(XV).iaDue - t0XV;
    assert(esperaXV >= 10 * 60000 - 1000 && esperaXV < 10 * 60000 + 5000, 'le deja 10 min a Cristopher');
    await cliente(XV, 'En Loja');
    assert(estado(XV).iaDue - t0XV < 10 * 60000 + 5000, 'otro mensaje del cliente no reinicia los 10 min');
    await T.tickProgramador(); await esperar();
    assert.strictEqual(estado(XV).historial.at(-1).rol, 'cliente', 'antes de 10 min la IA no contesta');
    // Los mensajes del bot no cuentan como del dueño
    const historialXV = estado(XV).historial.filter(h => h.rol === 'dueno');
    assert.strictEqual(historialXV.length, 1, 'solo el mensaje real del dueño cuenta como dueño');
    // Si él contesta antes, la IA no entra
    await dueno(XV, '¡Perfecto! Ya le ayudo');
    assert(!estado(XV).iaDue, 'si contesta Cristopher, la IA no entra');
    ok('XV: si escribe Cristopher, la IA le deja 10 min para contestar; si él contesta, no entra');
    estado(XV).iaPausadaHasta = Date.now() - 1;
    await cliente(XV, '¿Y el Élite incluye la galería de fotos?');
    await pasanTresMinutos(XV);
    assert.strictEqual(estado(XV).historial.at(-1).rol, 'ia');
    if (!REAL) {
        const ctx = llamadasIA.at(-1).messages.at(-1).content;
        assert(ctx.includes('Chats que venía atendiendo Cristopher') && ctx.includes('no salude') && !ctx.includes('Es su primera respuesta'), 'sigue la charla sin saludar');
        assert(JSON.stringify(llamadasIA.at(-1).messages).includes('[Cristopher] Hola! Soy Cristopher'), 'la IA lee lo que él escribió');
    }
    assert(!estado(XV).valorDue && !estado(XV).retoma, 'sin mensaje de valor ni retoma en los chats que lleva él');
    await cliente(XV, '¿Y cuánto demora?');
    assert(estado(XV).iaDue - Date.now() < 61000, 'si ya conversa con la IA, contesta al minuto');
    ok('XV: a los 10 min sigue la IA con el contexto, sin saludar de nuevo');
    mostrar('XV años', XV, 0);

    // 3) Cena de empresa: la promo navideña ya terminó; escribe algo fuera del menú y luego elige; escribe en plena secuencia
    const NAV = '593987000003';
    await cliente(NAV, 'Hola, es para la cena navideña de la empresa');
    assert(!de(NAV)[0].includes('navide'), 'el menú ya no ofrece la invitación navideña');
    await cliente(NAV, '¿Hacen invitaciones para empresas?');
    assert(estado(NAV).iaDue && !de(NAV).some(t => t.includes('Por favor elija una de las siguientes')), 'fuera del menú lo atiende la IA, no el menú repetido');
    await pasanTresMinutos(NAV);
    assert.strictEqual(estado(NAV).historial.at(-1).rol, 'ia');
    await cliente(NAV, '4');
    assert(!de(NAV).some(t => t.includes('$56')), 'sin precios navideños');
    const p = cliente(NAV, '3');
    await cliente(NAV, 'Somos 150 personas, ¿cuánto sale?');
    await p; await esperar(300);
    assert(estado(NAV).secuenciaCompleta, 'si después elige del menú, el flujo tradicional sigue');
    assert(!de(NAV).some(t => t.includes('asesores se comunicar')), '"150 personas" ya no activa el asesor');
    assert(estado(NAV).respondioPostSecuencia && estado(NAV).iaDue, 'el mensaje durante la secuencia no se pierde');
    await pasanTresMinutos(NAV);
    assert.strictEqual(estado(NAV).historial.at(-1).rol, 'ia');
    ok('Sin Navidad: el menú no la ofrece; lo que no es del menú lo atiende la IA y el menú sigue funcionando');
    await cliente(NAV, '¿Me hacen un descuento adicional si pago hoy?');
    await pasanTresMinutos(NAV);
    iaOk(estado(NAV).pasadoACristopher, 'pide descuento => pasa a Cristopher');
    await cliente(NAV, '?');
    iaOk(estado(NAV).iaDue - Date.now() > 9 * 60000, 'después de pasar el chat, primero le toca al equipo (10 min)');
    estado(NAV).iaDue = null;
    ok('Navidad: descuento extra => la IA pasa el chat y le deja 10 min al equipo');
    mostrar('Cena navideña', NAV, 0);

    // 4) Comprobante
    const PAGO = '593987000004';
    await cliente(PAGO, 'Hola'); await cliente(PAGO, '3'); await esperar(200);
    estado(PAGO).formEnviado = false; // simulamos que no lo tenía
    const png = argComp ? fs.readFileSync(argComp.split('=')[1]) : Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
    await cliente(PAGO, '', { imagen: png });
    await pasanTresMinutos(PAGO);
    if (!REAL) {
        const req = llamadasIA[llamadasIA.length - 1];
        assert(req.messages.some(m => m.role === 'user' && m.content.some(b => b.type === 'image')), 'la imagen llega a la IA');
    }
    const ultimos = de(PAGO).slice(-2).join('\n');
    iaOk(ultimos.includes('agendado'), 'monto correcto: responde que ya quedó agendado');
    iaOk(ultimos.includes('plataforma-administracion-eventos'), 'manda el formulario si no lo tenía');
    ok('Comprobante: la IA lo lee, responde "ya quedó agendado" si el monto coincide, manda el formulario y avisa');
    mostrar('Comprobante', PAGO, -4);

    // 5) México: precios en pesos y sin "$10"
    const MX = '5212221234567';
    await cliente(MX, 'Hola'); await cliente(MX, '2'); await esperar(200);
    const txtMX = de(MX).join('\n');
    assert(txtMX.includes('$1,300 MXN') && txtMX.includes('$2,200 MXN'), 'precios en MXN');
    assert(!txtMX.includes('abono de *$10*'), 'sin el abono de $10 para México');
    ok('México: precios en MXN y abono de $170 MXN sin contradicción');

    // 6) ASESOR con la conversación libre
    await cliente(NOVIA, 'ASESOR');
    assert(estado(NOVIA).pasadoACristopher);
    const nAs = de(NOVIA).length;
    await cliente(NOVIA, '¿Y para cuándo estaría lista?');
    assert(estado(NOVIA).iaDue - Date.now() > 9 * 60000, 'chat pasado: primero le toca al equipo');
    await pasanTresMinutos(NOVIA);
    assert(de(NOVIA).length > nAs, 'si nadie contesta, la IA sigue');
    if (!REAL) assert(llamadasIA.at(-1).messages.at(-1).content.includes('YA se pasó al equipo'));
    ok('ASESOR: pasa el chat y avisa por ntfy; si nadie contesta en 10 min, la IA sigue');

    // 7) Horario
    const base = Date.now();
    const a = (h) => { const d = new Date(base); return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate(), h + 5, 30); };
    assert(ia.enHorario(a(0)) && ia.enHorario(a(3)) && ia.enHorario(a(23)), 'responde a toda hora');
    assert(ia.esNoche(a(22)) && ia.esNoche(a(3)) && !ia.esNoche(a(8)) && !ia.esNoche(a(21)), 'de 22:00 a 8:00 solo responde');
    const cuando = (h) => ia.contextoChat({ pais: 'ecuador', datosBancarios: 'x', historial: [] }, a(h));
    assert(cuando(21).includes('el día de mañana, apenas puedan') && cuando(3).includes('hoy en la mañana') && cuando(11).includes('a más tardar el día de mañana'));
    const ctxNoche = ia.contextoChat({ pais: 'ecuador', datosBancarios: 'x', historial: [] }, a(22));
    assert(ctxNoche.includes('sin invitarlo a contratar'));
    ok('Horario: responde a toda hora, y de 22:00 a 8:00 no empuja la venta');
    // Promo de 7 días: el seguimiento la registra y la IA la respeta
    const PROMO = '593987000006';
    await cliente(PROMO, 'Hola'); await cliente(PROMO, '2'); await esperar(200);
    const sp = estado(PROMO).seg;
    sp.t1 = sp.t2 = sp.t3 = null; sp.t7 = Date.now() - 1;
    await T.tickProgramador(); await esperar();
    assert(estado(PROMO).promo7d && de(PROMO).at(-1).includes('GRATIS'), 'se envió la promo de 7 días');
    const ctxPromo = ia.contextoChat({ pais: 'ecuador', datosBancarios: 'x', historial: [], promo7d: estado(PROMO).promo7d }, Date.now());
    assert(ctxPromo.includes('recibió la promoción de 7 días'));
    assert(ia.contextoChat({ pais: 'ecuador', datosBancarios: 'x', historial: [] }, Date.now()).includes('NO recibió la promoción'));
    ok('Promo de 7 días: quien la recibió tiene la galería gratis; los demás pagan +$20');
    // Promoción de 15 años: si la pregunta en el menú, la IA la contesta al terminar la información automática
    {
        const X = '593987000071', Y = '593987000072', Z = '593987000073';
        await cliente(X, 'Hola, ¿cómo funciona la promoción de 15 años?'); await cliente(X, '1'); await esperar(200);
        assert(estado(X).iaDue && estado(X).respondioPostSecuencia, 'la pregunta queda para la IA');
        await pasanTresMinutos(X);
        if (!REAL) assert(llamadasIA.at(-1).messages.at(-1).content.includes('preguntó por una promoción y todavía no'), 'la IA sabe qué preguntó');
        assert(!ia.promoPendiente(estado(X).historial), 'una vez contestada ya no está pendiente');
        await cliente(Y, 'Hola'); await cliente(Y, 'info para mis 15 años con la promo'); await esperar(200);
        assert(estado(Y).iaDue, 'también si elige 15 años escribiéndolo');
        await cliente(Z, 'Hola'); await cliente(Z, '1'); await esperar(200);
        assert(!estado(Z).iaDue && estado(Z).seg, 'quien no pregunta sigue el flujo de siempre');
        assert(!/promoci|cartulina/i.test(de(Z).join(' ')), 'y el bot no menciona la promoción');
        ok('Promoción de 15 años: solo se contesta a quien pregunta');
    }
    // De madrugada también responde
    const MAD = '593987000005';
    await cliente(MAD, 'Hola'); await cliente(MAD, '2'); await esperar(200);
    fijarHoraEC(2);
    await cliente(MAD, '¿Tienen disponibilidad para marzo?');
    await pasanTresMinutos(MAD);
    assert(estado(MAD).historial.at(-1).rol === 'ia', 'de madrugada responde');
    assert(estado(MAD).retoma && ia.horaEcuador(estado(MAD).retoma.ts).h === 10, 'retoma a las 10:00 del mismo día');
    estado(MAD).retoma = null;
    ok('Madrugada: la IA responde y retoma a las 10:00');
    // Noche: responde y programa la retoma de mañana
    fijarHoraEC(22, 30);
    await cliente(MAD, '¿Y para abril?'); estado(MAD).iaDue = Date.now() - 1;
    await T.tickProgramador(); await esperar();
    iaOk(estado(MAD).retoma, 'retoma programada');
    if (!estado(MAD).retoma) estado(MAD).retoma = { ts: ia.proximaHoraEC(Date.now(), 10), creado: Date.now() };
    const hRetoma = ia.horaEcuador(estado(MAD).retoma.ts);
    assert.strictEqual(hRetoma.h, 10);
    assert(estado(MAD).retoma.ts - Date.now() < 12 * 3600 * 1000, 'la retoma es mañana, no pasado mañana');
    estado(MAD).retoma.ts = Date.now() - 1;
    await T.tickProgramador(); await esperar();
    iaOk(de(MAD).at(-1).includes('Anoche conversamos'), 'mensaje de retoma');
    mostrar('Noche', MAD, -3);
    ok('Noche: responde sin insistir y la venta se retoma al día siguiente a las 10:00');
    fijarHoraEC(12);

    // 8) Resumen matutino
    const DUENO_JID = '593959639762@s.whatsapp.net';
    const R = require('../resumen');
    // Una clienta escribe de noche y manda comprobante; otro pide asesor.
    const NOCHE = '593987000007';
    fijarHoraEC(20);
    await cliente(NOCHE, 'Hola'); await cliente(NOCHE, '2'); await esperar(200);
    estado(NOCHE).nombre = 'Ana';
    await cliente(NOCHE, '', { imagen: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
    await pasanTresMinutos(NOCHE);
    if (!REAL) assert(estado(NOCHE).comprobantes && estado(NOCHE).comprobantes[0].monto === '$10.00', 'se guarda el comprobante para el resumen');
    await cliente(MAD, 'ASESOR');
    // Al día siguiente a las 7:00 sale solo, una vez.
    const manana7 = ia.proximaHoraEC(Date.now(), 7) + 60 * 1000;
    const delta7 = manana7 - realNow();
    Date.now = () => realNow() + delta7;
    const chats = R.recolectar(T.userStates, R.ventana(Date.now()).desde, Date.now());
    const ana = chats.find(c => c.telefono === NOCHE), mad = chats.find(c => c.telefono === MAD);
    assert(ana && mad && !chats.find(c => c.telefono === NOVIA), 'solo los chats desde las 18:00 de ayer');
    if (!REAL) assert.strictEqual(ana.quedo, 'pago');
    assert.strictEqual(mad.quedo, 'te_espera');
    const basico = R.textoBasico(chats, R.ventana(Date.now()).desde, Date.now());
    assert(basico.includes('*Resumen de anoche (18:00 a 07:01)*') && basico.includes('2 personas escribieron'), basico);
    if (!REAL) assert(basico.includes('*Ana (Boda, +593987000007):*') && basico.includes('comprobante de $10.00'), basico);
    assert(basico.includes('*Pendientes para hoy:*'));
    console.log('\n━━━ Resumen sin IA ━━━\n' + basico);
    const antesR = enviados.filter(m => m.jid === DUENO_JID).length;
    await T.tickProgramador(); await esperar();
    await T.tickProgramador(); await esperar();
    const resumenes = enviados.filter(m => m.jid === DUENO_JID).slice(antesR);
    assert.strictEqual(resumenes.length, 1, 'el resumen sale una sola vez por día');
    assert(resumenes[0].texto.includes('Resumen de anoche'));
    assert(!T.userStates.has(DUENO_JID), 'el chat del dueño no se trata como cliente');
    const correosResumen = correos.filter(c => c.subject.startsWith('Resumen Invitartes'));
    assert.strictEqual(correosResumen.length, 1, 'también va por correo');
    assert(correosResumen[0].to[0] === 'dueno@ejemplo.com' && correosResumen[0].subject.includes('2 personas escribieron') && correosResumen[0].text.includes('DETALLE POR CHAT'));
    console.log('\n━━━ Resumen por WhatsApp ━━━\n' + resumenes[0].texto);
    // Si escribe "resumen" en su propio chat, se lo manda en ese momento.
    await T.manejar({ type: 'notify', messages: [{ key: { remoteJid: DUENO_JID, fromMe: true, id: 'OWNERR' }, messageTimestamp: Math.floor(Date.now() / 1000), message: { conversation: 'Resumen' } }] });
    await esperar(100);
    assert.strictEqual(enviados.filter(m => m.jid === DUENO_JID).length, antesR + 2, '"resumen" lo pide a cualquier hora');
    assert(!T.userStates.has(DUENO_JID));
    ok('Resumen: a las 7:00 por WhatsApp y correo, desde las 18:00 de ayer, una vez al día; "resumen" lo pide al momento');

    // 9) Atención de la IA: correo al terminar y seguimientos día 1, 3, 7, 30
    const irA = (ts) => { const d = ts - realNow(); Date.now = () => realNow() + d; };
    const SEG = '593987000008';
    irA(R.marcaDeHoy(Date.now()) + 4 * 3600 * 1000); // 11:00
    await cliente(SEG, 'Hola'); await cliente(SEG, '2'); await esperar(200);
    estado(SEG).nombre = 'Lucía';
    await cliente(SEG, '¿Puedo poner la canción de nuestra boda?');
    await pasanTresMinutos(SEG);
    assert(estado(SEG).atencionIA, 'empieza la atención de la IA');
    const nCorreos = correos.length;
    await T.tickProgramador(); await esperar();
    assert.strictEqual(correos.length, nCorreos, 'no hay correo mientras la conversación sigue');
    irA(Date.now() + 61 * 60 * 1000);
    await T.tickProgramador(); await esperar(100);
    const correoAt = correos.slice(nCorreos).find(c => c.subject.includes('Chat atendido por la IA'));
    assert(correoAt && correoAt.subject.includes('Lucía') && correoAt.text.includes('Estado:') && correoAt.text.includes('CONVERSACIÓN') && correoAt.text.includes('Puedo poner la canción de nuestra boda'), 'correo al terminar la atención');
    const sg = estado(SEG).segIA;
    assert(sg && sg.dias.join() === '1,3,7,30' && sg.idx === 0, 'seguimientos de la IA programados');
    const hSeg = ia.horaEcuador(sg.proximo).h;
    assert(hSeg >= 9 && hSeg < 20 && sg.proximo - Date.now() > 23 * 3600 * 1000, 'el día 1 sale mañana en horario');
    console.log('\n━━━ Correo de atención ━━━\nAsunto: ' + correoAt.subject + '\n' + correoAt.text.split('──────────')[0]);
    // Día 1
    irA(sg.proximo + 60 * 1000);
    const nSeg = de(SEG).length;
    await T.tickProgramador(); await esperar(100);
    assert.strictEqual(de(SEG).length, nSeg + 1, 'sale el seguimiento del día 1');
    assert.strictEqual(estado(SEG).historial.at(-1).seguimiento, 1);
    if (!REAL) assert(JSON.stringify(llamadasIA.at(-1).messages).includes('seguimiento del día 1'), 'la IA sabe que es un seguimiento');
    assert(estado(SEG).segIA.idx === 1 && ia.horaEcuador(estado(SEG).segIA.proximo).h >= 9, 'el siguiente es el día 3');
    await T.tickProgramador(); await esperar();
    assert.strictEqual(de(SEG).length, nSeg + 1, 'no se repite');
    // Resumen del día (21:00, solo correo) con los seguimientos
    irA(R.marcaNoche(Date.now()) + 60 * 1000);
    const nC2 = correos.length;
    await T.tickProgramador(); await esperar(100);
    const noche = correos.slice(nC2).find(c => c.subject.includes('Resumen del día'));
    assert(noche && noche.text.includes('Seguimientos de la IA enviados hoy:') && noche.text.includes('Lucía (+593987000008), día 1'), 'resumen del día por correo con seguimientos');
    assert(!enviados.slice(-3).some(m => m.jid === DUENO_JID && m.texto.includes('Resumen del día')), 'el resumen del día va solo por correo');
    console.log('\n━━━ Resumen del día (correo) ━━━\n' + noche.text.split('──────────')[0]);
    // El cliente responde: se cancelan; si dice que ya contrató, no se reprograman
    irA(Date.now() + 12 * 3600 * 1000);
    await cliente(SEG, 'Gracias, ya contraté con otro');
    assert(!estado(SEG).segIA, 'si el cliente escribe, se cancelan los seguimientos pendientes');
    await pasanTresMinutos(SEG);
    irA(Date.now() + 61 * 60 * 1000);
    await T.tickProgramador(); await esperar(100);
    iaOk(!estado(SEG).segIA && estado(SEG).sinSeguimientos, 'ya contrató => sin seguimientos');
    // Si Cristopher toma el chat, la IA no hace seguimientos
    await cliente(SEG, '¿Igual me pasan el catálogo?');
    await dueno(SEG, 'Claro, aquí tiene');
    assert(!estado(SEG).segIA && estado(SEG).sinSeguimientos === 'usted tomó la conversación');
    ok('Atención: correo a la hora sin mensajes; seguimientos de la IA día 1-3-7-30 en horario; se detienen si contrató o si usted toma el chat; resumen del día a las 21:00 por correo');

    // 10) Persistencia
    store.guardarAhora();
    const guardado = JSON.parse(fs.readFileSync(path.join(process.env.DATA_DIR, 'state.json'), 'utf8'));
    assert(guardado.userStates[NOVIA + '@s.whatsapp.net'].historial.length > 3);
    assert.strictEqual(guardado.clienteContador, T.getContador());
    assert(guardado.resumen && guardado.resumen.ultimoDia, 'recuerda el día del último resumen');
    ok('Estado guardado en disco (sobrevive a deploys)');

    // Catálogo e imágenes según el evento
    const catalogoDe = async (phone, opcion) => {
        await cliente(phone, 'Hola'); await cliente(phone, opcion);
        return enviados.filter(m => m.jid.startsWith(phone) && m.texto.includes('le enviamos nuestro catálogo')).map(m => m.imagen);
    };
    const [catXV, catBoda, catOtro] = [await catalogoDe('593987000901', '1'), await catalogoDe('593987000902', '2'), await catalogoDe('593987000903', '3')];
    assert(catXV.length === 1 && catXV[0].includes('catalogoxvanios.png'), 'XV: su propia imagen de catálogo');
    assert(catBoda.length === 1 && catBoda[0].includes('cataloco.png'), 'boda: imagen de catálogo de boda');
    assert.deepStrictEqual(catOtro, catBoda, 'otro evento: la misma imagen que boda');
    const ej1 = enviados.find(m => m.jid.startsWith('593987000901') && m.texto.startsWith('*Ejemplo 1*'));
    assert(ej1.texto.includes('/alina-sophia-') && ej1.imagen.includes('ChatGPT-Image-17-sept-2026'), 'XV: el Ejemplo 1 es Alina Sophia con su imagen');
    assert(!de('593987000901').some(t => t.includes('lucy-oficial')), 'XV: ya no sale Lucy como ejemplo');
    ok('Catálogo: imagen de XV para 15 años y de boda para lo demás; Ejemplo 1 de XV es Alina Sophia');

    // 11) Modelos por color y ranking de ventas
    const modelos = require('../modelos');
    const VERDE = 'https://invitarts.com/boda-cristina-josue-una-celebracion-unica/';
    const NEGRO = 'https://invitarts.com/boda-dennis-edith-una-celebracion-unica-oficial/';
    assert.deepStrictEqual(modelos.modelosEnTexto('Mire este: invitarts.com/x y ' + VERDE.replace('https://', 'https://www.') + '?utm=1'), [VERDE], 'reconoce el enlace aunque cambie un poco');
    const guia = modelos.textoGuia('https://invitartes.com/catalogo/');
    assert(guia.includes('verde salvia y dorado') && guia.includes(VERDE) && guia.includes('Bautizo de niña'), 'la guía tiene colores y tipo de evento');
    const lineaDe = (t) => guia.split('\n').filter(l => l.includes('*' + t)).join(' ');
    for (const [t, parte] of [['Rapunzel', 'rashell-santillan'], ['Verdes', 'corina'], ['Celeste', 'johanna'], ['Alicia', 'sheyla'], ['Bosque encantado', 'alina-sophia'], ['Vincent van Gogh', 'anghelith'], ['La noche estrellada', 'quinceanos-de-victoria'], ['La princesa y el sapo', 'vivi-zambrano'], ['La bella y la bestia', 'lia-haro'], ['La bella y la bestia', 'rosa-eterna'], ['Rosa', 'bianca-rosell'], ['Valiente', 'ema-montesdeoca']]) assert(lineaDe(t).includes(parte), 'tema de XV: ' + t);
    assert(modelos.MODELOS.every(m => !m.tema || m.evento === 'XV años'), 'las temáticas son solo de XV años');
    const t0 = Date.now();
    const chatsM = new Map([
        ['a', { modelosEnviados: { [VERDE]: t0, [NEGRO]: t0 }, comprobantes: [{ ts: t0 + 1000 }] }],
        ['b', { modelosEnviados: { [VERDE]: t0 }, comprobantes: [{ ts: t0 + 1000 }] }],
        ['c', { historial: [{ rol: 'ia', texto: 'Le comparto ' + NEGRO, ts: t0 }] }],
        ['d', { modelosEnviados: { [NEGRO]: t0 + 5000 }, comprobantes: [{ ts: t0 }] }],
    ]);
    const rk = modelos.ranking(chatsM);
    assert(rk[0].url === VERDE && rk[0].ventas === 2 && rk[0].envios === 2, 'el verde vendió 2 de 2');
    const negro = rk.find(s => s.url === NEGRO);
    assert(negro.ventas === 1 && negro.envios === 3, 'el comprobante anterior al envío no cuenta como venta del modelo');
    assert(modelos.textoMasVendidos(chatsM).startsWith('Modelos que más ventas') && modelos.textoMasVendidos(new Map()) === '');
    console.log('Modelos registrados en chats de la prueba: ' + [...T.userStates.values()].map(e => Object.keys(e.modelosEnviados || {}).length).join(','));
    console.log('\n━━━ Ranking (ejemplo) ━━━\n' + modelos.textoRanking(chatsM));
    ok('Modelos por color/evento en la guía de la IA; ranking de los que consiguen ventas');

    // 12) El cliente pide que le escribamos más adelante
    const RC = '593987000012';
    irA(R.marcaDeHoy(Date.now()) + 4 * 3600 * 1000);
    await cliente(RC, 'Hola'); await cliente(RC, '2'); await esperar(200);
    estado(RC).nombre = 'Andrea';
    const nC3 = correos.length;
    await cliente(RC, 'Ahorita estoy de viaje, mejor escríbame en dos meses');
    await pasanTresMinutos(RC); await esperar(100);
    const rcE = estado(RC).recontacto;
    iaOk(rcE && rcE.ts - Date.now() > 59 * 86400000 && ia.horaEcuador(rcE.ts).h === 10, 'recontacto agendado a las 10:00 de ese día');
    if (rcE) {
        const ag = correos.slice(nC3).find(c => c.subject.startsWith('Agendado: escribir a Andrea'));
        assert(ag && ag.text.includes('calendar.google.com') && ag.attachments && ag.attachments[0].filename.endsWith('.ics'), 'correo con enlace a Google Calendar y evento .ics');
        console.log('\n━━━ Correo al agendar ━━━\nAsunto: ' + ag.subject + '\n' + ag.text.split('──────────')[0]);
        irA(Date.now() + 61 * 60 * 1000);
        await T.tickProgramador(); await esperar(100);
        assert(!estado(RC).segIA, 'mientras tanto no hay seguimientos 1-3-7-30');
        const nMsg = de(RC).length, nC4 = correos.length;
        irA(rcE.ts + 60 * 1000);
        await T.tickProgramador(); await esperar(100);
        assert(correos.slice(nC4).some(c => c.subject.startsWith('Hoy toca seguimiento: Andrea')), 'correo el día acordado');
        assert.strictEqual(de(RC).length, nMsg + 1, 'la IA le escribe ese día');
        assert(!estado(RC).recontacto, 'no se repite');
    }
    ok('Si el cliente pide que le escribamos en X tiempo: correo con evento de calendario, y ese día correo + mensaje de la IA');

    // 13) Resumen final cuando terminan los seguimientos sin respuesta
    const FIN = '593987000013';
    irA(R.marcaDeHoy(Date.now()) + 4 * 3600 * 1000);
    await cliente(FIN, 'Hola'); await cliente(FIN, '2'); await esperar(200);
    estado(FIN).nombre = 'Mónica';
    await cliente(FIN, '¿Cuánto se demoran en entregar?');
    await pasanTresMinutos(FIN);
    irA(Date.now() + 61 * 60 * 1000);
    await T.tickProgramador(); await esperar(100);
    const sgF = estado(FIN).segIA;
    assert(sgF, 'tiene seguimientos');
    sgF.idx = sgF.dias.length - 1; sgF.proximo = Date.now() + 3600 * 1000; // saltamos al último (día 30)
    irA(sgF.proximo + 60 * 1000);
    if (!ia.enHorario(Date.now()) || ia.esNoche(Date.now())) irA(ia.proximaHoraEC(Date.now(), 11));
    await T.tickProgramador(); await esperar(100);
    assert(!estado(FIN).segIA && estado(FIN).cierreFinal, 'tras el último seguimiento se programa el resumen final');
    const nC5 = correos.length;
    irA(estado(FIN).cierreFinal + 60 * 1000);
    await T.tickProgramador(); await esperar(100);
    const fin = correos.slice(nC5).find(c => c.subject.includes('Resumen final del cliente: Mónica'));
    assert(fin && fin.text.includes('no volvió a responder'), 'correo de resumen final');
    const reqFin = llamadasIA.filter(r => typeof r.system === 'string').at(-1);
    if (!REAL) assert(reqFin.system.includes('Acuerdos') && reqFin.messages[0].content.includes('RESUMEN FINAL') && reqFin.messages[0].content.includes('Cuánto se demoran'), 'el resumen mira toda la conversación');
    console.log('\n━━━ Resumen final ━━━\nAsunto: ' + fin.subject + '\n' + fin.text.split('──────────')[0]);
    ok('Resumen final por correo cuando terminan los seguimientos sin respuesta');

    // 14) Mensaje de valor a los 5 minutos sin respuesta
    const VAL = '593987000014';
    irA(R.marcaDeHoy(Date.now()) + 4 * 3600 * 1000);
    await cliente(VAL, 'Hola'); await esperar(100);
    await cliente(VAL, 'quiero invitaciones para mi graduación');
    await pasanTresMinutos(VAL); await esperar(100);
    iaOk(estado(VAL).valorDue, 'la IA preguntó: se programa el mensaje de valor');
    if (estado(VAL).valorDue) {
        const nV = de(VAL).length;
        irA(estado(VAL).valorDue + 1000);
        await T.tickProgramador(); await esperar(100);
        assert.strictEqual(de(VAL).length, nV + 1, 'sale el mensaje de valor');
        if (!REAL) assert(JSON.stringify(llamadasIA.at(-1).messages).includes('MENSAJE DE VALOR'), 'la IA sabe que es el mensaje de valor');
        assert(estado(VAL).valorEnviado && !estado(VAL).valorDue);
        // Tampoco responde: propuesta completa en 2 mensajes
        assert(estado(VAL).propuestaDue, 'se programa la propuesta completa');
        const nP = de(VAL).length;
        irA(estado(VAL).propuestaDue + 1000);
        if (!ia.enHorario(Date.now()) || ia.esNoche(Date.now())) { await T.tickProgramador(); irA(estado(VAL).propuestaDue + 1000); }
        await T.tickProgramador(); await esperar(100);
        assert.strictEqual(de(VAL).length, nP + 5, 'propuesta completa en 5 mensajes');
        assert(estado(VAL).propuestaEnviada && !estado(VAL).propuestaDue);
        // Solo una vez por chat
        await cliente(VAL, 'mmm');
        await pasanTresMinutos(VAL); await esperar(100);
        assert(!estado(VAL).valorDue, 'el mensaje de valor va una sola vez');
    }
    ok('Si el cliente no responde la pregunta de la IA en 5 min y no conoce los paquetes: mensaje de valor');

    // 15) "15 años" o "boda" con palabras cuentan como la opción del menú
    const KW = '593987000015';
    await cliente(KW, 'Hola'); await esperar(100);
    await cliente(KW, 'Quiero invitaciones para 15 años'); await esperar(300);
    assert(estado(KW).paso !== 'bienvenida' && estado(KW).tipoEvento === 'xv', 'el bot entiende "15 años" como la opción 1');
    ok('El menú entiende "15 años", "XV" o "boda" escritos con palabras');

    // 16) Clientes antiguos: se pide el historial a WhatsApp; si falla o no hay, flujo normal de cliente nuevo
    const cfgB = require('../config');
    cfgB.historialPrevio.esperaSeg = 0.3;
    irA(R.marcaDeHoy(Date.now()) + 4 * 3600 * 1000);
    // a) WhatsApp no devuelve nada: cliente nuevo normal (menú de bienvenida)
    fakeSock.fetchMessageHistory = async () => 'id';
    const NUEVO = '593987000016';
    await cliente(NUEVO, 'Hola'); await esperar(500);
    assert(estado(NUEVO) && !estado(NUEVO).clienteAntiguo && de(NUEVO).some(t => t.includes('Bienvenido')), 'sin historial: recibe el menú como siempre');
    // b) La petición falla: cliente nuevo normal
    fakeSock.fetchMessageHistory = async () => { throw new Error('sin conexión'); };
    const NUEVO2 = '593987000017';
    await cliente(NUEVO2, 'Hola'); await esperar(100);
    assert(de(NUEVO2).some(t => t.includes('Bienvenido')), 'si falla la petición: recibe el menú como siempre');
    // c) Ya había conversación: sin menú, con contexto para la IA
    const ANT = '593987000018', jidAnt = ANT + '@s.whatsapp.net';
    const hace = (dias) => Math.floor(Date.now() / 1000) - dias * 86400;
    fakeSock.fetchMessageHistory = async (cant, key) => {
        setTimeout(() => T.alRecibirHistorial({ syncType: 4, messages: [
            { key: { remoteJid: jidAnt, fromMe: false, id: 'H1' }, messageTimestamp: hace(20), message: { conversation: 'Hola, quisiera invitaciones para mi boda del 20 de febrero' } },
            { key: { remoteJid: jidAnt, fromMe: true, id: 'H2' }, messageTimestamp: hace(20), message: { conversation: 'Claro, le recomiendo el Élite' } },
            { key: { remoteJid: jidAnt, fromMe: false, id: key.id }, messageTimestamp: Math.floor(Date.now() / 1000), message: { conversation: 'Hola de nuevo' } },
        ] }), 20);
        return 'id';
    };
    await cliente(ANT, 'Hola de nuevo, ¿sigue en pie el precio?'); await esperar(2000);
    const eA = estado(ANT);
    assert(eA && eA.clienteAntiguo, 'se reconoce como cliente antiguo');
    assert(!de(ANT).some(t => t.includes('Bienvenido')), 'al cliente antiguo no se le manda el menú');
    assert(eA.historial[0].texto.includes('boda del 20 de febrero') && eA.historial.at(-1).texto.includes('sigue en pie'), 'la conversación previa queda como contexto');
    iaOk(eA.iaDue, 'la IA le responde si usted no lo hace');
    delete fakeSock.fetchMessageHistory;
    ok('Clientes antiguos: sin menú y con contexto; si WhatsApp no da historial o falla, flujo normal de cliente nuevo');

    // 17) Desde el saludo de los 2 minutos atiende la IA (Carolina o Cisne)
    const SAL = '593987000019';
    irA(R.marcaDeHoy(Date.now()) + 4 * 3600 * 1000);
    await cliente(SAL, 'Hola'); await esperar(100);
    await cliente(SAL, '2'); await esperar(800);
    const eS = estado(SAL);
    assert(eS.seg && eS.seg.t1, 'saludo programado');
    irA(eS.seg.t1 + 1000);
    await T.tickProgramador(); await esperar(100);
    const saludoTxt = de(SAL).at(-1);
    assert(/le saluda \*(Carolina|Cisne)\* de \*Invitartes\*/.test(saludoTxt), 'saluda Carolina o Cisne: ' + saludoTxt);
    assert(eS.historial.at(-1).rol === 'ia' && eS.iaYaRespondio, 'el saludo cuenta como de la IA');
    iaOk(eS.segIA && !eS.seg?.t3, 'los seguimientos siguientes son los de la IA');
    irA(R.marcaDeHoy(Date.now()) + 5 * 3600 * 1000); // de día (los seguimientos usan el reloj real)
    await cliente(SAL, 'Para junio');
    await pasanTresMinutos(SAL);
    if (!REAL) {
        const ctx = JSON.stringify(llamadasIA.filter(r => typeof r.system !== 'string').at(-1).messages);
        assert(/usted es \*(Carolina|Cisne)\* de Invitartes/.test(ctx) && ctx.includes('no salude ni se presente de nuevo'), 'la IA sabe quién saludó y no vuelve a saludar');
    }
    ok('Desde el saludo de Carolina/Cisne atiende la IA, sin volver a saludar');

    // 18) Mensajes que llegan mientras el bot estaba sin conexión
    const seg = (min = 0) => Math.floor(Date.now() / 1000) - min * 60;
    const crudo = (phone, texto, extra = {}) => ({ key: { remoteJid: phone + '@s.whatsapp.net', fromMe: !!extra.fromMe, id: extra.id || 'X' + (++n) }, messageTimestamp: seg(extra.min), pushName: extra.nombre, message: extra.message !== undefined ? extra.message : { conversation: texto }, messageStubType: extra.stub, messageStubParameters: extra.stub ? ['Message absent from node'] : undefined });
    const ATR = '593987000020';
    const mAtr = crudo(ATR, 'Hola, ¿cuánto cuesta?', { min: 30 });
    await T.manejar({ type: 'append', messages: [mAtr] }); await esperar(150);
    assert.strictEqual(de(ATR).filter(t => t.includes('Bienvenido')).length, 1, 'el mensaje recibido sin conexión se responde');
    await T.manejar({ type: 'append', messages: [mAtr] }); await esperar(150);
    assert.strictEqual(de(ATR).filter(t => t.includes('Bienvenido')).length, 1, 'si WhatsApp lo entrega otra vez, no se repite');
    const ATR2 = '593987000021';
    await T.manejar({ type: 'append', messages: [crudo(ATR2, 'Hola', { min: 40 }), crudo(ATR2, 'Buenas, con gusto', { min: 20, fromMe: true })] }); await esperar(150);
    assert.strictEqual(de(ATR2).length, 0, 'si usted ya contestó, el bot no interviene');
    const ATR3 = '593987000022';
    await T.manejar({ type: 'append', messages: [crudo(ATR3, 'Hola', { min: 60 * 30 })] }); await esperar(150);
    assert.strictEqual(de(ATR3).length, 0, 'los mensajes muy viejos no se responden');
    ok('Mensajes recibidos sin conexión: se responden una vez, salvo que usted ya haya contestado');

    // 19) Mensajes sin contenido (anuncios de Meta) y mensajes temporales
    const ANU = '593987000023';
    const stub = crudo(ANU, '', { id: 'ANUNCIO1', message: null, stub: 2, nombre: 'Rosa' });
    avisos.length = 0;
    await T.manejar({ type: 'notify', messages: [stub] });
    await T.manejar({ type: 'notify', messages: [crudo(ANU, '¿Cuánto cuesta una invitación digital?', { id: 'ANUNCIO1' })] }); await esperar(200);
    assert(de(ANU)[0].includes('Bienvenido'), 'cuando el celular reenvía el contenido, el bot responde');
    assert(!avisos.some(a => a.titulo.includes('responda este chat')), 'sin aviso si el contenido llegó');
    const ANU2 = '593987000024';
    await T.manejar({ type: 'notify', messages: [crudo(ANU2, '', { message: null, stub: 2, nombre: 'Rosa' })] }); await esperar(200);
    assert(avisos.some(a => a.titulo.includes('responda este chat') && a.texto.includes('Rosa (+' + ANU2)), 'si el contenido nunca llega, se avisa');
    const TEMP = '593987000025';
    await T.manejar({ type: 'notify', messages: [crudo(TEMP, '', { message: { ephemeralMessage: { message: { extendedTextMessage: { text: 'Hola' } } } } })] }); await esperar(100);
    assert(de(TEMP)[0]?.includes('Bienvenido'), 'los mensajes temporales se leen');
    ok('Mensajes de anuncios y temporales: se responden, o se avisa si no se pueden leer');

    const REP = '593987000026';
    await cliente(REP, 'Hola'); await esperar(100);
    const vacio = crudo(REP, '', { id: 'PROPIO1', fromMe: true, message: null, stub: 2 });
    for (let i = 0; i < 5; i++) await T.manejar({ type: 'append', messages: [vacio] });
    for (let i = 0; i < 3; i++) await T.manejar({ type: 'append', messages: [crudo(REP, 'Buenas, con gusto', { id: 'PROPIO1', fromMe: true })] });
    assert.deepStrictEqual(estado(REP).historial.filter(h => h.rol === 'dueno').map(h => h.texto), ['Buenas, con gusto'], 'su mensaje repetido se guarda una sola vez');
    assert(estado(REP).duenoAtendio, 'el bot sabe que usted tomó el chat');
    ok('Un mensaje suyo entregado varias veces cuenta una sola vez');

    // Chat que empezó Cristopher y el bot no conocía: se completa con lo que conversaron antes
    const CONO = '593987000027', jidCono = CONO + '@s.whatsapp.net';
    fakeSock.fetchMessageHistory = async () => {
        setTimeout(() => T.alRecibirHistorial({ syncType: 4, messages: [
            { key: { remoteJid: jidCono, fromMe: false, id: 'HC1' }, messageTimestamp: hace(5), message: { conversation: 'Ya le hice el abono' } },
        ] }), 10);
        return 'id';
    };
    await dueno(CONO, 'Buenas noches, ya estamos con su diseño');
    await cliente(CONO, '¿Puedo cambiar el color?'); await esperar(2000);
    assert.deepStrictEqual(estado(CONO).historial.map(h => h.texto), ['Ya le hice el abono', 'Buenas noches, ya estamos con su diseño', '¿Puedo cambiar el color?'], 'historial completo y en orden');
    assert(estado(CONO).iaDue - Date.now() > 9 * 60000);
    ok('Chat que empezó usted: la IA pide lo conversado antes y espera 10 min');

    // Alianzas: textos exactos por país, una sola vez, sin seguimientos de cliente
    if (!REAL) {
        const PROP = 'Buenas tardes, le escribimos de Invitartes. Queremos proponerle una alianza: usted nos recomienda y gana una comisión';
        const ALI = '593987000030';
        await dueno(ALI, PROP);
        await cliente(ALI, 'Gracias por comunicarse, en breve le atendemos');
        assert(estado(ALI).iaDue - Date.now() > 9 * 60000, 'primero le da 10 minutos a Cristopher');
        estado(ALI).iaPausadaHasta = 0;
        await pasanTresMinutos(ALI);
        assert.strictEqual(de(ALI).length, 0, 'al mensaje automático del negocio no se le contesta');
        await cliente(ALI, 'Hola, soy Ana. Sí me interesa, ¿cómo sería la alianza?');
        assert(estado(ALI).iaDue, 'cuando escribe la persona, sí');
        await pasanTresMinutos(ALI);
        const m = de(ALI);
        assert.strictEqual(m.length, 9, 'explicación, planes, cómo empezar en 4 mensajes, resumen y pregunta');
        assert(m[3].startsWith('Cuando un cliente suyo necesite su invitación') && m[4].startsWith('📝') && !m[4].includes('abon') && m[5].includes('abonito de $10'), 'el formulario aclara que es para sus clientes');
        assert(m[7].startsWith('Le resumo') && m[7].includes('*Élite Plus* ($150): gana *$35*') && m[7].includes('gana *$120*') && m[8].includes('algún cliente con boda'), 'resumen con ganancias al final');
        assert(m[0].startsWith('¡Gracias por responder, Ana! 😊') && m[0].includes('usted gana $15, $20, $30 o $35') && m[0].includes('su logo va en la invitación'));
        assert.strictEqual(m[1], 'Estos son nuestros planes:');
        assert(m[2].includes('$85') && m[2].includes('$150') && m[6].includes('2216652652'));
        assert(estado(ALI).sinSeguimientos && !estado(ALI).valorDue && !estado(ALI).segIA, 'sin seguimientos de cliente');
        await cliente(ALI, '¿Y cuándo me pagan?');
        await pasanTresMinutos(ALI);
        assert.strictEqual(de(ALI).length, 10, 'la información no se repite');
        assert(JSON.stringify(llamadasIA.at(-1).messages).includes('YA se le envió'), 'la IA sabe que ya se envió');

        const pedir = async (tel, texto) => { await cliente(tel, texto); await pasanTresMinutos(tel); return de(tel).join('\n'); };
        const mx = await pedir('5215512345678', 'Hola, soy fotógrafa, ¿cómo sería la alianza?');
        assert(mx.startsWith('¡Gracias por escribirnos!') && mx.includes('usted gana $200, $300, $450 o $550 MXN') && mx.includes('Instagram'), mx);
        assert(mx.includes('$170 MXN') && mx.includes('8.54 USD') && mx.includes('abonito de $170 MXN') && mx.includes('gana *$1,800 MXN*') && !/Pichincha|2216652652|\$85\b/.test(mx) && !mx.includes('Bienvenido'), 'México en pesos y sin menú');
        const bo = await pedir('59171234567', 'Hola, ¿cómo sería la alianza?');
        assert(bo.includes('usted gana $15') && bo.includes('ppls.me') && !bo.includes('Pichincha'), 'Bolivia solo PayPhone');
        const us = await pedir('13055550123', 'Hola, ¿cómo sería la alianza?');
        assert(us.includes('se queda con la diferencia') && us.includes('la diferencia es su ganancia') && !us.includes('no tiene que pagar nada') && !us.includes('usted gana') && !us.includes('Pichincha'), 'Estados Unidos sin comisión fija');
        const pe = await pedir('51987654321', 'Hola, ¿cómo sería la alianza?');
        assert(/qué país/.test(pe) && !pe.includes('$'), 'otro país: pregunta y no da montos');

        // Cristopher ya le había enviado los paquetes: no se repiten
        const previa = [{ rol: 'dueno', texto: m[2] }];
        assert(!require('../alianzas').mensajesAlianza('ecuador', { negocio: 'otro' }, previa).some(t => t.includes('ESSENTIAL')), 'no repite los paquetes');
        const { hablaDeAlianza } = require('../alianzas');
        for (const t of ['Hola, info de invitaciones', 'Quiero una invitación para mi boda', 'Mi wedding planner me recomendó', 'Quiero ver precios para mis 15 años', 'Me gustaría recomendar fechas a mis invitados']) assert(!hablaDeAlianza(t), t);
        for (const t of ['Soy wedding planner', '¿Qué comisión dan?', 'Quiero ofrecer invitaciones de boda a mis clientes', 'Somos organizadores de eventos']) assert(hablaDeAlianza(t), t);
        // El chat identificado con LID usa el número real
        const lid = '998877665544@lid';
        await T.manejar({ type: 'notify', messages: [{ key: { remoteJid: lid, remoteJidAlt: '5215598765432@s.whatsapp.net', fromMe: false, id: 'LID1' }, messageTimestamp: seg(), message: { conversation: '¿cómo sería la alianza?' } }] }); await esperar();
        T.userStates.get(lid).iaDue = Date.now() - 1; await T.tickProgramador(); await esperar();
        assert(enviados.filter(x => x.jid === lid).some(x => x.texto.includes('MXN')), 'país por el número real');
        ok('Alianzas: información exacta por país, una sola vez, y nada para mensajes automáticos ni clientes');
    }

    // Bolivia: clientes normales pagan solo con PayPhone
    {
        const BOL = '59171234999';
        await cliente(BOL, 'Hola'); await esperar(100);
        await cliente(BOL, '2'); await esperar(500);
        await cliente(BOL, 'apartar'); await esperar(200);
        const t = de(BOL).join('\n');
        assert(t.includes('ppls.me') && !/Pichincha|2216652652/.test(t), 'Bolivia sin Banco Pichincha');
        await cliente(BOL, '¿Cómo pago?'); await pasanTresMinutos(BOL);
        if (!REAL) {
            const ctx = llamadasIA.at(-1).messages.at(-1).content;
            assert(ctx.includes('Bolivia (mismos precios') && !/Pichincha|2216652652/.test(ctx), 'la IA no recibe la cuenta de Pichincha');
        }
        ok('Bolivia: solo PayPhone, también para clientes normales');
    }

    // 20) Aviso cuando el bot queda desconectado
    avisos.length = 0;
    T.setDesconectado(Date.now() - 60 * 1000); await T.vigilarConexion();
    assert.strictEqual(avisos.length, 0, 'un corte corto no avisa');
    T.setDesconectado(Date.now() - 6 * 60 * 1000); await T.vigilarConexion(); await T.vigilarConexion();
    assert.strictEqual(avisos.filter(a => a.titulo.includes('desconectado')).length, 1, 'avisa una sola vez');
    T.setSock(fakeSock);
    ok('Aviso al celular si pasa más de 5 minutos sin conexión');

    console.log('\nTodas las pruebas pasaron' + (REAL ? ' (con Claude real)' : ' (IA simulada)') + '.');
    process.exit(0);
})().catch(err => { console.error('\n❌ FALLÓ:', err.message); console.error(err.stack); process.exit(1); });
