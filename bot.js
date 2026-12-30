// Baileys 7 es un módulo ESM: se carga con import() y todo lo que lo usa espera a baileysListo.
let makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, downloadMediaMessage, generateMessageIDV2, normalizeMessageContent, proto;
const baileysListo = import('@whiskeysockets/baileys').then(B => {
    ({ default: makeWASocket, useMultiFileAuthState, DisconnectReason, fetchLatestBaileysVersion, downloadMediaMessage, generateMessageIDV2, normalizeMessageContent, proto } = B);
});
const pino = require('pino');
const QRCode = require('qrcode');
const express = require('express');
const fs = require('fs');
const path = require('path');
const cfg = require('./config');
const store = require('./store');
const resumen = require('./resumen');
const modelos = require('./modelos');
const ia = require('./ia');
const alianzas = require('./alianzas');

const app = express();
const PORT = process.env.PORT || 3000;

let qrCodeData = '';
let isConnected = false;
let sock = null;
let clienteContador = 0;

const seguimientoPersona = new Map();

const BASE = 'https://firebasestorage.googleapis.com/v0/b/invitartes-bot.firebasestorage.app/o/';
const FIREBASE_URLS = {
    audio:             'https://firebasestorage.googleapis.com/v0/b/invitartes-bot.firebasestorage.app/o/vozreal-whatsapp.opus?alt=media&token=bcdbc7a4-c1db-4c33-bf37-40c5bc5578e7',
    imagenPlataformas: BASE + 'plataformas_11zon_11zon%20(1).webp?alt=media&token=ba0c3864-e844-4339-9486-efabeb5528a2',
    imagenSobres:      BASE + 'JAlove.webp?alt=media&token=8ac373fa-f9a6-496e-aa96-7bfd20db85a1',
    imagenBoda2:       BASE + 'negro.webp?alt=media&token=89dd36ae-6e03-45d9-ae4a-8bba71a02315',
    imagenLia:         BASE + 'lia.webp?alt=media',
    imagenCatalogo:    BASE + 'cataloco.png?alt=media&token=c3901a0b-4630-431d-af9b-d060e5c010a8',     // bodas y cualquier otro evento
    imagenCatalogoXV:  BASE + 'catalogoxvanios.png?alt=media&token=326b1b4e-1dee-470c-9a18-a4ed1bac01fa', // 15 años
    imagenAlina:       BASE + 'ChatGPT-Image-17-sept-2026-11_49_00%20%281%29.webp?alt=media&token=6cc98d3f-fcd7-4b32-82d3-56a9ea5d62b2',
    imagenRafaela:     BASE + '15-scaled_11zon_11zon.webp?alt=media&token=e8ac5e53-6282-4ba8-8735-02d57ffc8622',
    imagenSheyla:      BASE + '11c-scaled_11zon_11zon.webp?alt=media&token=3c729c2e-aaae-41cb-9c7d-d22e70389dc3',
    imagenRemarketingBoda:   BASE + 're_boda.webp?alt=media&token=fc94abde-5f00-40cf-bc18-549484f3b00b',
    imagenRemarketingQuince: BASE + 're_quince.webp?alt=media&token=8e10bc2f-3f2b-4506-aaba-352e3a9e2ac7',
    imagenAbono15:     BASE + 'abono15.webp?alt=media&token=8bb13a3b-3d8f-417f-bf28-797dec10bace',
    imagenAbonoBoda:   BASE + 'abonoboda.webp?alt=media&token=50b28afb-0a96-42ee-b74a-91f68691e113',
};

const imagenCatalogoDe = (tipoEvento) => tipoEvento === 'xv' ? FIREBASE_URLS.imagenCatalogoXV : FIREBASE_URLS.imagenCatalogo;

const userStates      = new Map();
const processingUsers = new Map();
const SLEEP_FACTOR = Number(process.env.SLEEP_FACTOR || 1);
const sleep = (ms) => new Promise(r => setTimeout(r, ms * SLEEP_FACTOR));
const FORM   = 'https://invitartes.com/plataforma-administracion-eventos/';
const GUIA   = 'https://drive.google.com/file/d/1HREPiYR6zb-eAIJqGZvLp-EJ3wM-AHgx/view?usp=sharing';
const PAYPAL = 'https://paypal.me/CristopherAlvarezG?locale.x=es_XC&country.x=EC';

const MEDIA_PANEL       = 'https://firebasestorage.googleapis.com/v0/b/invitartes-bot.firebasestorage.app/o/panel%20cero.png?alt=media&token=769a2d3d-40b8-4d10-90d6-83a3f7a134e0';
const MEDIA_COMPARATIVA = 'https://firebasestorage.googleapis.com/v0/b/invitartes-bot.firebasestorage.app/o/comparativas.png?alt=media&token=dbb8640b-d761-4913-9f37-de4ee25b8493';

const CARACTERISTICAS_ELITE = [
    '✅ Invitaciones ilimitadas (cada invitado recibe la suya personalizada)',
    '📸 Hasta 20 fotos de la pareja/fiestón',
    '🎨 Iconos animados únicos para su evento',
    '✨ Animaciones premium al abrir',
    '⏳ Fecha máxima de confirmación visible para los invitados',
    '💬 Colección de mensajes de cariño de sus invitados',
    '🛥️ Soporte prioritario hasta el día del evento',
].join('\n');

// URLs nuevas para ejemplos iniciales y bodaB
const FIREBASE_SHOWERBABY    = 'https://firebasestorage.googleapis.com/v0/b/invitartes-bot.firebasestorage.app/o/showerbaby.webp?alt=media&token=6d49b2bc-717d-47c6-958f-53a706d7a902';
const FIREBASE_BAUTIZO       = 'https://firebasestorage.googleapis.com/v0/b/invitartes-bot.firebasestorage.app/o/bautizo.webp?alt=media&token=4df6970b-9e79-411b-ab0e-c18f4020be5e';
const FIREBASE_BODAPORTUGUESA= 'https://firebasestorage.googleapis.com/v0/b/invitartes-bot.firebasestorage.app/o/bodaportuguesa.webp?alt=media&token=a95158a3-90b9-4a67-8f50-026198ade886';

// Ejemplos iniciales fijos (antes de preguntar tipo de evento)
const EJEMPLOS_INICIALES = [
    { img: FIREBASE_SHOWERBABY, caption: '🎉 *Ejemplo 1* ✨\n\nUna revelación de género llena de color, emoción y sorpresa. Cada invitado llegó listo para celebrar.\n👉 https://invitarts.com/revelacion-de-genero-una-celebracion-unica/' },
    { img: FIREBASE_BAUTIZO,    caption: '👋 *Ejemplo 2* ✨\n\nSamara recibió una invitación a la altura de su gran día, con estilo propio y llena de detalles especiales.\n👉 https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/' },
];

const EJEMPLOS = {
    // Boda par A (contador par): Juan Pablo + Hugo
    bodaA: [
        { img: FIREBASE_URLS.imagenSobres, caption: '💍 *Ejemplo 1 — Boda* ✨\n\nJuan Pablo y Adriana lograron que cada invitado sintiera que esa invitación fue hecha solo para él.\n👉 https://invitartes.com/invitacion-a-la-boda-de-juan-pablo-y-adriana/' },
        { img: FIREBASE_URLS.imagenBoda2,  caption: '💌 *Ejemplo 2 — Boda* ✨\n\nHugo y Nickole eligieron un estilo oscuro y elegante que dejó a todos sin palabras.\n👉 https://invitarts.com/boda-hugo-nickole-una-celebracion-unica-muestras/' },
    ],
    // Boda par B (contador impar): Liz + Hugo
    bodaB: [
        { img: FIREBASE_BODAPORTUGUESA,    caption: '🌹 *Ejemplo 1 — Boda* ✨\n\nLiz y José optaron por un diseño portugués romántico, cálido y lleno de detalles únicos.\n👉 https://invitarts.com/boda-liz-jose-una-celebracion-unica-muestra/' },
        { img: FIREBASE_URLS.imagenBoda2,  caption: '💌 *Ejemplo 2 — Boda* ✨\n\nHugo y Nickole eligieron un estilo oscuro y elegante que dejó a todos sin palabras.\n👉 https://invitarts.com/boda-hugo-nickole-una-celebracion-unica-muestras/' },
    ],
    xv: [
        { img: FIREBASE_URLS.imagenAlina,    caption: '👑 *Ejemplo 1 — XV Años* 🌸\n\nEn un bosque encantado, entre flores y luz dorada, una princesa está por cumplir su sueño... Alina Sophia le invita a vivir la magia de sus XV. 👑🌿\n👉 https://invitarts.com/alina-sophia-%e2%9c%a8-mis-xv-una-celebracion-unica/' },
        { img: FIREBASE_URLS.imagenRafaela, caption: '💕 *Ejemplo 2 — XV Años* 🌸\n\nRafaela eligió cada detalle y el resultado fue una invitación que contó su historia al deslizar.\n👉 https://invitartes.com/erase-una-vez-mis-xv-anios-rafaela/' },
    ],
    otro: [
        { img: FIREBASE_SHOWERBABY, caption: '🎉 *Ejemplo 1* ✨\n\nUna revelación de género llena de color, emoción y sorpresa. Cada invitado llegó listo para celebrar.\n👉 https://invitarts.com/revelacion-de-genero-una-celebracion-unica/' },
        { img: FIREBASE_BAUTIZO,    caption: '👋 *Ejemplo 2* ✨\n\nSamara recibió una invitación a la altura de su gran día, con estilo propio y llena de detalles especiales.\n👉 https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/' },
    ],
};
// Selector de par de boda segun clienteContador
function getEjemplosBoda(contador) {
    return (contador % 2 === 0) ? EJEMPLOS.bodaA : EJEMPLOS.bodaB;
}

function esMexico(phone) {
    return phone && phone.startsWith('52') && phone.length >= 12 && phone.length <= 13;
}
// Bolivia (+591): paga solo con PayPhone, nunca a la cuenta de Banco Pichincha. Acepta el número o el id del chat.
function esBolivia(chat) {
    let t = String(chat || '');
    if (t.includes('@') && !t.endsWith('@s.whatsapp.net')) t = telefonos.get(t) || userStates.get(t)?.telefono || '';
    return /^591\d{8}$/.test(t.split('@')[0]);
}
function esAngloparlante(phone) {
    const prefijos = [
        { code: '1', len: 11 }, { code: '44', len: 12 }, { code: '61', len: 11 },
        { code: '64', len: 11 }, { code: '353', len: 12 }, { code: '27', len: 11 },
    ];
    if (!phone) return false;
    return prefijos.some(p => phone.startsWith(p.code) && phone.length === p.len);
}
function esKeywordGuia(text) {
    const t = text.toLowerCase().trim();
    return t.includes('gu\u00eda') || t.includes('guia') || t.includes('guide') ||
           t.includes('quiero la gu\u00eda') || t.includes('quiero la guia') ||
           t.includes('guia gratuita') || t.includes('gu\u00eda gratuita');
}
function esKeywordAsesor(text) {
    const t = text.toLowerCase().trim();
    return t.includes('asesor') || t.includes('hablar con') || t.includes('deseo hablar') ||
           t.includes('quiero hablar') || t.includes('necesito ayuda') || t.includes('agente') ||
           /\bpersona\b/.test(t) || t.includes('humano') || t.includes('speak to') ||
           t.includes('talk to') || t.includes('agent') || t.includes('advisor');
}
function normalizarNumero(text) {
    const t = text.toLowerCase().trim();
    const mapa = { 'uno':'1','one':'1','dos':'2','two':'2','tres':'3','three':'3','cuatro':'4','four':'4','cinco':'5','five':'5' };
    return mapa[t] || t;
}
// En el menú de bienvenida: "quiero invitaciones para 15 años" o "info de boda" cuentan como la opción.
function opcionDeTexto(text) {
    const t = (text || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    if (t.length > 160) return null;
    const xv = /\b(xv|15 anos|quince|quinceanera|quinceaneras|mis 15)\b/.test(t);
    const boda = /\b(boda|bodas|matrimonio|casamos|casarnos|nos casamos)\b/.test(t);
    if (xv && !boda) return 'xv';
    if (boda && !xv) return 'boda';
    return null;
}
function getSaludoEcuador() {
    const nowEC = new Date(Date.now() - 5 * 60 * 60 * 1000);
    const hora = nowEC.getUTCHours();
    if (hora >= 5 && hora < 12) return 'Muy buenos d\u00edas';
    if (hora >= 12 && hora < 19) return 'Muy buenas tardes';
    return 'Muy buenas noches';
}
function getFechaLimiteRemarketing() {
    const hoy = new Date();
    const ultimoDiaMes = new Date(hoy.getFullYear(), hoy.getMonth() + 1, 0);
    const diasRestantes = ultimoDiaMes.getDate() - hoy.getDate();
    if (diasRestantes > 5) {
        const meses = ['enero','febrero','marzo','abril','mayo','junio','julio','agosto','septiembre','octubre','noviembre','diciembre'];
        return 'hasta el ' + ultimoDiaMes.getDate() + ' de ' + meses[hoy.getMonth()];
    }
    return 'hasta el 15 del pr\u00f3ximo mes';
}
function getDatosBancarios(phone, esEspanol) {
    if (esMexico(phone)) {
        return esEspanol
            ? 'Empezamos con un abono de *$170 pesos MXN*:\n\n\ud83c\udfe6 *BBVA Bancomer*\nNombre: Uriel Dominguez Rodriguez\nTarjeta de d\u00e9bito: *4152 3143 4224 4319*\n\nO por PayPal:\n\ud83d\udc49 ' + PAYPAL + '\n\nEl resto lo cancela en la entrega. \ud83d\ude0a'
            : 'We start with a deposit of *$170 MXN*:\n\n\ud83c\udfe6 *BBVA Bancomer*\nName: Uriel Dominguez Rodriguez\nDebit card: *4152 3143 4224 4319*\n\nOr via PayPal:\n\ud83d\udc49 ' + PAYPAL + '\n\nThe rest is paid at delivery. \ud83d\ude0a';
    } else if (!esEspanol) {
        return 'We start with a deposit of *$10*.\n\nVia PayPal:\n\ud83d\udc49 ' + PAYPAL + '\n\nThe rest is paid at delivery. \ud83d\ude0a';
    }
    if (esBolivia(phone)) return '\ud83d\udcb3 Con tarjeta por PayPhone:\n\ud83d\udc49 ' + cfg.links.payphone;
    return '\ud83c\udfe6 *Banco Pichincha*\n\ud83d\udcb3 Cuenta: *2216652652*\n\ud83e\udeb6 C\u00e9dula: *1104753122*\n\ud83d\udc64 Titular: *ALVAREZ GRANDA, GUIDO CRISTOPHER*' +
        '\n\n\ud83d\udcb3 O con tarjeta por PayPhone:\n\ud83d\udc49 ' + cfg.links.payphone;
}
// México: muestra los precios en pesos (los textos de paquetes están en USD).
function localizarPrecios(texto, phone) {
    if (!esMexico(phone)) return texto;
    const mx = { '85': cfg.precios.mexico.essential, '105': cfg.precios.mexico.deluxe, '130': cfg.precios.mexico.elite, '150': cfg.precios.mexico.elitePlus };
    return texto.replace(/\$(85|105|130|150)\b/g, (_, v) => '$' + mx[v].toLocaleString('en-US') + ' MXN');
}
function getMenuPostPaquetes(opcionesUsadas, esEspanol) {
    const todas = [
        { id: '1', texto: esEspanol ? 'Quiero contratar' : 'I want to hire a package' },
        { id: '2', texto: esEspanol ? 'Ver cat\u00e1logo' : 'See the catalog' },
        { id: '3', texto: esEspanol ? 'Diferencia Deluxe vs \u00c9lite' : 'Difference between Deluxe and Elite' },
        { id: '4', texto: esEspanol ? 'C\u00f3mo funciona la plataforma' : 'How the platform works' },
    ];
    const disponibles = todas.filter(o => !opcionesUsadas.includes(o.id));
    let num = 1;
    const renumeradas = disponibles.map(o => ({ ...o, num: String(num++) }));
    const emojis = ['1\ufe0f\u20e3','2\ufe0f\u20e3','3\ufe0f\u20e3','4\ufe0f\u20e3'];
    const lineas = renumeradas.map((o, i) => emojis[i] + ' ' + o.texto).join('\n');
    return {
        texto: (esEspanol
            ? '\u00bfC\u00f3mo desea proceder ahora? \ud83d\ude0a\n\n\ud83d\udc47 Elija una opci\u00f3n *escribiendo el n\u00famero*:\n\n'
            : 'How would you like to proceed? \ud83d\ude0a\n\n\ud83d\udc47 Choose an option *by typing the number*:\n\n') +
            lineas + '\n\n\u270d\ufe0f ' + (esEspanol ? 'Escriba solo el n\u00famero para continuar.' : 'Type only the number to continue.'),
        mapa: renumeradas
    };
}
// ── Historial y mensajes propios ───────────────────────────────────────────
// Cada mensaje que manda el bot o la IA lleva un ID generado aquí. Así, cualquier
// mensaje "fromMe" cuyo ID no esté en esta lista lo escribió el dueño desde su celular.
const idsPropios = new Set();
function recordarIdPropio(id) {
    idsPropios.add(id);
    if (idsPropios.size > 2000) idsPropios.delete(idsPropios.values().next().value);
}
// Contenido de los últimos envíos: si el celular de un cliente no pudo leer uno, WhatsApp lo pide de nuevo.
const mensajesEnviados = new Map();
function recordarEnviado(id, message) {
    mensajesEnviados.set(id, message);
    if (mensajesEnviados.size > 500) mensajesEnviados.delete(mensajesEnviados.keys().next().value);
}
function registrarHistorial(jid, rol, texto, extra) {
    const e = userStates.get(jid);
    if (!e) return;
    if (!e.historial) e.historial = [];
    e.historial.push({ rol, texto: (texto || '').slice(0, 3000), ts: Date.now(), ...(extra || {}) });
    const max = cfg.ia.maxHistorial;
    if (e.historial.length > max) e.historial.splice(0, e.historial.length - max);
    if (rol !== 'cliente' && texto && texto.includes(FORM)) e.formEnviado = true;
    if (rol !== 'cliente' && texto) {
        // Qué modelos del catálogo recibió este cliente (para saber cuáles venden).
        for (const url of modelos.modelosEnTexto(texto)) {
            if (!e.modelosEnviados) e.modelosEnviados = {};
            if (!e.modelosEnviados[url]) e.modelosEnviados[url] = Date.now();
        }
    }
    if (rol === 'cliente' || rol === 'dueno') { e.segIA = null; e.cierreFinal = null; e.valorDue = null; e.propuestaDue = null; }
    store.guardar();
}
async function enviar(jid, contenido, rol, textoHistorial, extra) {
    if (!sock) return;
    const messageId = generateMessageIDV2(sock.user?.id);
    recordarIdPropio(messageId);
    const enviado = await sock.sendMessage(jid, contenido, { messageId });
    if (enviado?.message) recordarEnviado(messageId, enviado.message);
    registrarHistorial(jid, rol || 'bot', textoHistorial, extra);
}
async function sendText(jid, text, rol, extra) {
    await enviar(jid, { text }, rol, text, extra);
}
async function sendImage(jid, url, caption, rol) {
    if (!sock) return;
    try { await enviar(jid, { image: { url }, caption }, rol, '[Imagen] ' + (caption || '')); }
    catch { await sendText(jid, caption, rol); }
}
async function sendAudio(jid, url) {
    if (!sock) return;
    try { await enviar(jid, { audio: { url }, mimetype: 'audio/ogg; codecs=opus', ptt: true }, 'bot', '[Audio explicando los paquetes]'); }
    catch { console.log('⚠️ Error enviando audio'); }
}
async function enviarPreguntaIdioma(userId) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        await sendText(userId, '\ud83c\udf0d Hello! / \u00a1Hola!\n\nIn which language would you like to be assisted?\n\u00bfEn qu\u00e9 idioma prefiere que le atendamos?\n\n1\ufe0f\u20e3 Espa\u00f1ol\n2\ufe0f\u20e3 English');
    } catch (err) { console.error('\u274c Error pregunta idioma:', err.message); }
    finally { processingUsers.delete(userId); }
}
async function enviarBienvenida(userId) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        await sendImage(userId, FIREBASE_URLS.imagenPlataformas,
            '\ud83c\udf89 \u00a1Hola! Bienvenido/a a *Invitartes*.\n\n' +
            '\u00a1Qu\u00e9 emoci\u00f3n! \ud83d\udc51\ud83d\udc95 Sabemos que organizar un evento especial puede ser emocionante, pero tambi\u00e9n traer muchas dudas. Por eso en *Invitartes* no solo dise\u00f1amos invitaciones digitales \u2014 te ofrecemos la *plataforma m\u00e1s completa de gesti\u00f3n de eventos del mercado*, \u00fanica en su tipo. \ud83d\udc9b\n\n' +
            '\ud83d\udc47 Elija una opci\u00f3n *escribiendo el n\u00famero*:\n\n' +
            '1\ufe0f\u20e3 Quiero invitaciones para mis XV a\u00f1os \ud83d\udc51\n' +
            '2\ufe0f\u20e3 Quiero invitaciones para Boda \ud83d\udc8d\n' +
            '3\ufe0f\u20e3 Quiero invitaciones para otro evento \u2728\n' +
            (ia.navidadVigente(Date.now()) ? '4\ufe0f\u20e3 Quiero una invitaci\u00f3n navide\u00f1a \ud83c\udf84\n' : '') + '\n' +
            '\u270d\ufe0f Escriba solo el n\u00famero para continuar.'
        );
    } catch (err) { console.error('\u274c Error bienvenida:', err.message); }
    finally { processingUsers.delete(userId); }
}
async function enviarBienvenidaIngles(userId) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        await sendImage(userId, FIREBASE_URLS.imagenPlataformas,
            '\ud83c\udf89 Hello! Welcome to *Invitartes*.\n\nWe don\'t just design digital invitations \u2014 we offer you the *most complete event management platform on the market*. \ud83d\udc9b\n\n' +
            '\ud83d\udc47 Choose an option *by typing the number*:\n\n' +
            '1\ufe0f\u20e3 I need invitations for a Wedding \ud83d\udc8d\n' +
            '2\ufe0f\u20e3 I need invitations for a Sweet 15 \ud83d\udc51\n' +
            '3\ufe0f\u20e3 I need invitations for another event \u2728\n' +
            (ia.navidadVigente(Date.now()) ? '4\ufe0f\u20e3 I want a Christmas invitation \ud83c\udf84\n' : '') + '\n' +
            '\u270d\ufe0f Type only the number to continue.'
        );
    } catch (err) { console.error('\u274c Error bienvenida ingl\u00e9s:', err.message); }
    finally { processingUsers.delete(userId); }
}
async function enviarMenuRepetido(userId) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        await sendText(userId,
            '\ud83d\udc47 Por favor elija una de las siguientes opciones *escribiendo el n\u00famero*:\n\n' +
            '1\ufe0f\u20e3 Quiero invitaciones para mis XV a\u00f1os \ud83d\udc51\n' +
            '2\ufe0f\u20e3 Quiero invitaciones para Boda \ud83d\udc8d\n' +
            '3\ufe0f\u20e3 Quiero invitaciones para otro evento \u2728\n' +
            (ia.navidadVigente(Date.now()) ? '4\ufe0f\u20e3 Quiero una invitaci\u00f3n navide\u00f1a \ud83c\udf84\n' : '') + '\n' +
            '\u270d\ufe0f Escriba solo el n\u00famero para continuar.'
        );
    } catch (err) { console.error('\u274c Error men\u00fa repetido:', err.message); }
    finally { processingUsers.delete(userId); }
}
async function enviarMensajeAsesorFinal(userId) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        await sendText(userId, '\ud83d\udc69\ud83c\udffb\u200d\ud83d\udcbc No hay problema, en unos minutos uno de nuestros asesores se comunicar\u00e1 con usted.\n\nEstamos para servirle, que tenga un excelente d\u00eda. \u2728');
        const estado = userStates.get(userId);
        if (estado) { estado.conversacionLibre = true; estado.paso = 'libre'; }
        const ult = [...((estado && estado.historial) || [])].reverse().find(h => h.rol === 'cliente');
        await pasarACristopher(userId, 'No eligi\u00f3 una opci\u00f3n del men\u00fa y se le dijo que un asesor le escribe', ult ? 'Cliente: "' + (ult.texto || '').slice(0, 300) + '"' : '');
    } catch (err) { console.error('\u274c Error asesor final:', err.message); }
    finally { processingUsers.delete(userId); }
}
async function enviarMensajeAsesorSolicitado(userId, esEspanol) {
    try {
        await sendText(userId, esEspanol
            ? '\ud83d\udc69\ud83c\udffb\u200d\ud83d\udcbc \u00a1Con gusto! En unos momentos un asesor se comunicar\u00e1 con usted.\n\nPor favor espere, estamos para servirle. \u2728'
            : '\ud83d\udc69\ud83c\udffb\u200d\ud83d\udcbc Of course! An advisor will contact you shortly.\n\nPlease wait, we are here to help you. \u2728');
        const estado = userStates.get(userId);
        if (estado) { estado.conversacionLibre = true; estado.paso = 'libre'; estado.respondioPostSecuencia = true; }
        const ult = [...((estado && estado.historial) || [])].reverse().find(h => h.rol === 'cliente');
        await pasarACristopher(userId, 'El cliente pidi\u00f3 hablar con un asesor', ult ? 'Cliente: "' + (ult.texto || '').slice(0, 300) + '"' : '');
    } catch (err) { console.error('\u274c Error asesor solicitado:', err.message); }
    finally { processingUsers.delete(userId); }
}
async function enviarGuiaGratuita(userId, esEspanol) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        await sendText(userId, '\u00a1Aqu\u00ed la tienes! \ud83c\udf89\n\n\ud83d\udcd6 ' + GUIA + '\n\nL\u00e9ela con calma \u2014 son 5 minutos que te van a ahorrar semanas de estr\u00e9s.');
        await sleep(5000);
        if (userStates.get(userId)?.duenoAtendio) return;
        await sendText(userId, 'Por cierto, \u00bfpara qu\u00e9 evento est\u00e1s organizando? As\u00ed te puedo ayudar mejor \ud83d\ude0a\n\n1\ufe0f\u20e3 Boda\n2\ufe0f\u20e3 XV A\u00f1os\n3\ufe0f\u20e3 Otro evento\n\n\u270d\ufe0f Escriba solo el n\u00famero para continuar.');
        const estado = userStates.get(userId);
        if (estado) estado.paso = 'guia_segmento';
    } catch (err) { console.error('\u274c Error gu\u00eda:', err.message); }
    finally { processingUsers.delete(userId); }
}
async function enviarPuenteEmocional(userId, tipoEvento, esEspanol) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        let puente = '';
        if (tipoEvento === 'boda') puente = '\u00a1Qu\u00e9 emoci\u00f3n! \ud83d\udc92 Sabemos lo que es querer que cada detalle quede perfecto \u2014 sobre todo cuando es algo tan importante como tu boda.';
        else if (tipoEvento === 'xv') puente = '\u00a1Qu\u00e9 bonito! \ud83c\udf80 Los XV son un d\u00eda que se recuerda para siempre \u2014 y cada detalle cuenta.';
        else puente = '\u00a1Genial! \ud83c\udf89 Sea el evento que sea, merece una invitaci\u00f3n que trabaje por ti.';
        await sendText(userId, puente);
        await sleep(3000);
        if (userStates.get(userId)?.duenoAtendio) return;
        if (tipoEvento === 'boda') {
            const ejsBoda = getEjemplosBoda(clienteContador);
            await sendImage(userId, ejsBoda[0].img, ejsBoda[0].caption);
            await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
            await sendImage(userId, ejsBoda[1].img, ejsBoda[1].caption);
        } else if (tipoEvento === 'xv') {
            await sendImage(userId, FIREBASE_URLS.imagenAlina, '\ud83c\udf38 *Ejemplo 1 \u2014 XV A\u00f1os* \ud83c\udf38\u2728\n\nEn un bosque encantado, entre flores y luz dorada, una princesa está por cumplir su sueño... Alina Sophia le invita a vivir la magia de sus XV. 👑🌿\n\ud83d\udc49 https://invitarts.com/alina-sophia-%e2%9c%a8-mis-xv-una-celebracion-unica/');
            await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
            await sendImage(userId, FIREBASE_URLS.imagenRafaela, '\ud83c\udf38 *Ejemplo 2 \u2014 XV A\u00f1os* \ud83c\udf38\u2728\n\nRafaela te invita a descubrir c\u00f3mo contin\u00faa su historia. \ud83d\udc51\ud83d\udc95\n\ud83d\udc49 https://invitartes.com/erase-una-vez-mis-xv-anios-rafaela/');
        } else {
            await sendImage(userId, FIREBASE_SHOWERBABY, '\ud83c\udf89 *Ejemplo 1* \u2728\n\nUna revelaci\u00f3n de g\u00e9nero que enamor\u00f3 a todos los invitados. \ud83d\udc76\ud83d\udc9b\n\ud83d\udc49 https://invitarts.com/revelacion-de-genero-una-celebracion-unica/');
            await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
            await sendImage(userId, FIREBASE_BAUTIZO, '\ud83d\udc4b *Ejemplo 2* \u2728\n\nSamara recibi\u00f3 una invitaci\u00f3n a la altura de su gran d\u00eda, con estilo propio y llena de detalles especiales.\n\ud83d\udc49 https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/');
        }
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendText(userId, 'Sus invitados confirmaron directo desde ah\u00ed \u2014 sin llamadas, sin perseguir a nadie. \ud83d\ude0a');
        await sleep(5000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendText(userId, '\u00bfTe gustar\u00eda saber c\u00f3mo funcionan nuestras invitaciones y cu\u00e1nto cuestan? Te explico sin compromiso \ud83d\ude0a\n\n1\ufe0f\u20e3 \u2705 S\u00ed, cu\u00e9ntame\n2\ufe0f\u20e3 \u274c Ahora no, gracias\n\n\u270d\ufe0f Escriba solo el n\u00famero para continuar.');
        const estado = userStates.get(userId);
        if (estado) { estado.paso = 'guia_permiso'; estado.tipoEvento = tipoEvento; }
    } catch (err) { console.error('\u274c Error puente emocional:', err.message); }
    finally { processingUsers.delete(userId); }
}
async function manejarOpcionMenuB(userId, opcionNum, esEspanol, phone) {
    const estado = userStates.get(userId);
    if (!estado || !estado.menuMapa) return;
    const opcionElegida = estado.menuMapa.find(o => o.num === opcionNum);
    if (!opcionElegida) return;
    const idOriginal = opcionElegida.id;
    estado.opcionesUsadas.push(idOriginal);
    estado.respondioPostSecuencia = true;
    processingUsers.set(userId, Date.now());
    if (idOriginal === '1') {
        await sendText(userId,
            '\u00a1Buen\u00edsimo! \ud83c\udf89 Para apartar su lugar necesitamos dos cosas:\n\n' +
            '\ud83d\udcb3 Una transferencia de *$10* a:\n' +
            getDatosBancarios(phone, esEspanol) + '\n\n' +
            '\ud83d\udcdd Y llenar este formulario \u2014 ah\u00ed selecciona el paquete:\n' +
            FORM + '\n\n' +
            '_(No es necesario llenarlo todo, lo m\u00e1s importante es la crom\u00e1tica. Cualquier dato adicional nos lo puede enviar m\u00e1s adelante sin problema \ud83d\ude0a)_\n\n' +
            'El resto lo cancela al momento de la entrega, en m\u00e1ximo *5 d\u00edas*. Si necesita antes, nos avisa. \u2728'
        );
        estado.paso = 'libre'; estado.conversacionLibre = true;
        processingUsers.delete(userId); return;
    }
    if (idOriginal === '2') {
        await sendImage(userId, imagenCatalogoDe(estado.tipoEvento),
            esEspanol
                ? '\u00a1Con todo cari\u00f1o le enviamos nuestro cat\u00e1logo! \ud83c\udf89\n\n\u00c9chele un vistazo: https://invitartes.com/catalogo/\n\nPuede elegir un modelo o creamos un dise\u00f1o \u00fanico seg\u00fan sus colores e ideas. \ud83d\udc9b'
                : 'Here is our catalog! \ud83c\udf89\n\nTake a look: https://invitartes.com/catalogo/ \ud83d\udc9b');
    }
    if (idOriginal === '3') {
        await sendText(userId, esEspanol
            ? '\ud83d\udc8d *Diferencia entre DELUXE y \u00c9LITE*\n\nVisualmente ambos paquetes se parecen mucho \u2014 la diferencia principal est\u00e1 en la *plataforma* y las *funcionalidades*.\n\n*DELUXE \u2014 $105*\n\u2705 Invitaciones personalizadas con nombre y n\u00famero de pases\n\u2705 Hasta 4 fotos + m\u00fasica\n\u2705 Las invitaciones se generan *por pedido* \u2014 si al inicio solicita 80, se activan las 80. Cada pedido adicional tiene un costo de *$10*.\n\n*\u00c9LITE \u2014 $130 \ud83d\udc51*\n\u2705 Todo lo del Deluxe, m\u00e1s:\n\u267e\ufe0f *Invitaciones ilimitadas*\n\ud83d\udcca Contadores en tiempo real\n\u2705 Registro de asistentes el d\u00eda del evento\n\ud83d\udcac Reconfigura el mensaje de WhatsApp globalmente\n\ud83e\ude91 Establece n\u00famero de mesa\n\ud83d\udcc5 Fecha m\u00e1xima de confirmaci\u00f3n\n\ud83d\udce5 Bandeja de entrada con mensajes de invitados\n\ud83d\udcf8 Galer\u00eda en vivo con fotos de invitados\n\n*En resumen:* si va a invitar a muchas personas y quiere control total, el *\u00c9LITE* es la mejor inversi\u00f3n. \ud83d\udc51'
            : '\ud83d\udc8d *Difference between DELUXE and ELITE*\n\nVisually both look similar \u2014 the main difference is the *platform* and *features*.\n\n*DELUXE \u2014 $105*\n\u2705 Personalized invitations + 4 photos + music\n\u2705 Each additional order costs *$10*.\n\n*ELITE \u2014 $130 \ud83d\udc51*\n\u2705 Everything in Deluxe, plus:\n\u267e\ufe0f *Unlimited invitations*, real-time counters, attendance registration, global WhatsApp reconfiguration, table numbers, confirmation deadline, guest inbox, live photo gallery.\n\n*Best investment if you want full control.* \ud83d\udc51');
    }
    await sleep(2000);
    if (userStates.get(userId)?.duenoAtendio) return;
    const nuevoMenu = getMenuPostPaquetes(estado.opcionesUsadas, esEspanol);
    if (nuevoMenu.mapa.length === 0) {
        await sendText(userId, esEspanol ? 'Si tiene alguna pregunta m\u00e1s, estamos para servirle. \u2728' : 'If you have any more questions, we are here to help you. \u2728');
        estado.paso = 'libre'; estado.conversacionLibre = true;
    } else {
        await sendText(userId, nuevoMenu.texto);
        estado.menuMapa = nuevoMenu.mapa; estado.intentoMenuB = 0;
    }
    processingUsers.delete(userId);
}
function esDeluxeVsElite(txt) {
    const t = txt.toLowerCase()
        .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
        .replace(/[^a-z0-9\s]/g, ' ');
    const tieneDeluxe = /\b(delux(e|es|i)?|de luxe|dlx)\b/.test(t);
    const tieneElite = /\b(e?l[iy]?[t]+(e|es)?|elait)\b/.test(t);
    const combinado = tieneDeluxe && tieneElite;
    const frases = [
        'diferencia', 'diferencias', 'diferente', 'vs', 'versus', 'mejor', 'conviene',
        'recomiendas', 'recomendas', 'incluye', 'incluye', 'trae', 'tiene', 'falta',
        'pierdo', 'caro', 'vale la pena', 'entre', 'cual', 'que cambia', 'explica', 'info'
    ];
    if (combinado) return true;
    if (tieneDeluxe || tieneElite) {
        return frases.some(f => t.includes(f));
    }
    return false;
}
async function responderDeluxeVsElite(userId) {
    const msg = '\ud83d\udc8c *Paquete Deluxe*\n' +
        'Incluye una plataforma con una lista interactiva para enviar sus invitaciones. Cada invitaci\u00f3n tiene un bot\u00f3n de WhatsApp para enviarla f\u00e1cilmente a sus invitados.\n' +
        'Trabaja bajo un solo pedido: si necesita 80 invitaciones, le activo 80. Despu\u00e9s de la entrega final, cada invitaci\u00f3n adicional tiene un valor de $10.\n\n' +
        '\ud83d\udc51 *Paquete \u00c9lite*\n' +
        'Incluye una plataforma m\u00e1s completa que le permite generar invitaciones ilimitadas.\n' +
        'Esto es muy \u00fatil porque, por ejemplo, si pide 80 invitaciones y 30 personas no confirman, usted misma puede agregar nuevos invitados despu\u00e9s de la entrega final. Solo escribe el nombre del invitado y el n\u00famero de pases, da clic en \u201cGenerar invitaci\u00f3n\u201d y listo \u2728\n\n' +
        'Adem\u00e1s incluye:\n' +
        '\u2705 Contadores en tiempo real de invitados, pases, asistentes y confirmaciones\n' +
        '\u2705 Fecha m\u00e1xima de confirmaci\u00f3n\n' +
        '\u2705 Galer\u00eda con las fotos que suban sus invitados en el evento\n' +
        '\u2705 Bandeja de entrada con los mensajes de cari\u00f1o de sus invitados\n\n' +
        'Es nuestro paquete m\u00e1s completo y, sinceramente, el que m\u00e1s le recomiendo \ud83d\ude4c\n\n' +
        'Esas ser\u00edan las diferencias clave. Cualquier duda, con gusto le ayudo \ud83d\ude0a';
    await sendText(userId, msg);
}

// ── QUIZ: flujo de diagnóstico (opción 4) ──────────────────
async function iniciarQuiz(userId) {
    const e = userStates.get(userId);
    if (!e) return;
    e.paso = 'quiz_evento';
    e.quizEvento = null; e.quizFecha = null; e.quizInteres = null; e.quizInvitados = null;
    e.quizIntento = 0;
    await sleep(1000);
    await sendText(userId,
        '\ud83d\udd75\ufe0f \u00a1Qu\u00e9 bueno que quiera saberlo!\n\n' +
        'Despu\u00e9s de acompa\u00f1ar a cientos de novios y quincea\u00f1eras, tenemos identificados *3 errores invisibles* que complican los eventos sin que nadie los vea venir.\n\n' +
        'Queremos ubicar en cu\u00e1l est\u00e1 usted. Al final le decimos *cu\u00e1l es el suyo* y le regalamos la gu\u00eda _\u201cLo que nadie te mostr\u00f3 antes de tu evento\u201d_ \ud83c\udf81\n\n' +
        'Primero, cu\u00e9ntenos: *\u00bfqu\u00e9 est\u00e1 celebrando?* \ud83c\udf89\n\n' +
        '1\ufe0f\u20e3 XV a\u00f1os \ud83d\udc51\n' +
        '2\ufe0f\u20e3 Boda \ud83d\udc8d\n' +
        '3\ufe0f\u20e3 Otro evento \u2728\n\n' +
        '\u270d\ufe0f Escriba solo el n\u00famero.'
    );
}

async function manejarQuiz(userId, msg) {
    const e = userStates.get(userId);
    if (!e) return;
    const t = msg.trim();

    if (e.paso === 'quiz_evento') {
        const map = { '1': 'xv', '2': 'boda', '3': 'otro' };
        if (!map[t]) { await quizInvalido(userId); return; }
        e.quizEvento = map[t]; e.quizIntento = 0; e.paso = 'quiz_fecha';
        const primera = e.quizEvento === 'xv' ? '\u00a1Unos XV a\u00f1os, qu\u00e9 emoci\u00f3n! \ud83d\udc51'
            : e.quizEvento === 'boda' ? '\u00a1Una boda, felicidades! \ud83d\udc8d'
            : '\u00a1Qu\u00e9 lindo, un evento especial! \u2728';
        await sleep(800);
        await sendText(userId, primera + '\n\nAhora s\u00ed, *3 preguntas r\u00e1pidas* \ud83d\udc47\n\n*Pregunta 1 de 3* \ud83d\udcc5\n\u00bfCu\u00e1ndo es su evento?\n\n1\ufe0f\u20e3 En menos de 1 mes\n2\ufe0f\u20e3 Entre 1 y 3 meses\n3\ufe0f\u20e3 En m\u00e1s de 3 meses o a\u00fan sin fecha\n\n\u270d\ufe0f Escriba solo el n\u00famero.');
        return;
    }

    if (e.paso === 'quiz_fecha') {
        const map = { '1': 'menos_1m', '2': '1a3m', '3': 'mas_3m' };
        if (!map[t]) { await quizInvalido(userId); return; }
        e.quizFecha = map[t]; e.quizIntento = 0; e.paso = 'quiz_interes';
        const primera = e.quizFecha === 'menos_1m' ? '\u00a1Uy, ya est\u00e1 cerquita! \u23f0'
            : e.quizFecha === '1a3m' ? '\u00a1Buen momento para organizarse! \u2705'
            : '\u00a1Va con tiempo, nos encanta! \ud83c\udf31';
        await sleep(800);
        await sendText(userId, primera + '\n\n*Pregunta 2 de 3* \ud83d\udc8c\nCuando busca una invitaci\u00f3n, \u00bfqu\u00e9 es lo que m\u00e1s le importa?\n\n1\ufe0f\u20e3 Que sorprenda y se vea \u00fanica, que se sienta _nuestra_\n2\ufe0f\u20e3 Tener todo bajo control: confirmaciones, pases y fotos del evento\n3\ufe0f\u20e3 Que valga la pena lo que invierto\n\n\u270d\ufe0f Escriba solo el n\u00famero.');
        return;
    }

    if (e.paso === 'quiz_interes') {
        const map = { '1': 'unica', '2': 'control', '3': 'valor' };
        if (!map[t]) { await quizInvalido(userId); return; }
        e.quizInteres = map[t]; e.quizIntento = 0; e.paso = 'quiz_invitados';
        const primera = e.quizInteres === 'unica' ? '\u00a1Nos encanta! Quiere que se sienta especial \ud83d\udc9b'
            : e.quizInteres === 'control' ? 'Le entendemos, es lo que m\u00e1s estresa a todos \ud83d\ude05'
            : 'Muy bien pensado, cada d\u00f3lar debe rendir \ud83d\udc4c';
        await sleep(800);
        await sendText(userId, primera + '\n\n*Pregunta 3 de 3, \u00a1la \u00faltima!* \ud83d\udc65\n\u00bfM\u00e1s o menos cu\u00e1ntos invitados tendr\u00e1?\n\n1\ufe0f\u20e3 Menos de 100\n2\ufe0f\u20e3 Entre 100 y 200\n3\ufe0f\u20e3 M\u00e1s de 200\n\n\u270d\ufe0f Escriba solo el n\u00famero.');
        return;
    }

    if (e.paso === 'quiz_invitados') {
        const map = { '1': 'menos_100', '2': '100a200', '3': 'mas_200' };
        if (!map[t]) { await quizInvalido(userId); return; }
        e.quizInvitados = map[t]; e.quizIntento = 0;
        e.paso = 'libre'; e.conversacionLibre = true;
        e.testFechaHora = new Date().toISOString();
        e.paqueteRecomendado = (e.quizInvitados === 'mas_200') ? '\u00c9lite Plus' : '\u00c9lite';
        await sleep(800);
        await enviarDiagnosticoQuiz(userId);
        return;
    }
}

async function quizInvalido(userId) {
    const e = userStates.get(userId);
    if (!e) return;
    e.quizIntento = (e.quizIntento || 0) + 1;
    if (e.quizIntento >= 2) {
        e.paso = 'libre'; e.conversacionLibre = true;
        e.secuenciaCompleta = true; e.respondioPostSecuencia = false;
        e.seguimiento1Enviado = false; e.seguimiento2Enviado = false;
        e.seguimiento3Enviado = false; e.seguimiento4Enviado = false;
        e.seguimiento7dEnviado = false;
        const phone = userId.replace('@s.whatsapp.net', '');
        const personaInicial = (clienteContador % 2 === 0) ? 'carolina' : 'cisne';
        await enviarFlujoPaquetes(userId, true, e.quizEvento || 'boda', phone);
        programarSeguimientos(userId, true, phone, personaInicial);
    } else {
        await sendText(userId, 'Escriba solo el n\u00famero, por favor \ud83d\ude0a');
    }
}

async function enviarDiagnosticoQuiz(userId) {
    const e = userStates.get(userId);
    if (!e) return;
    const interes   = e.quizInteres   || 'unica';
    const fecha     = e.quizFecha     || 'mas_3m';
    const invitados = e.quizInvitados || 'menos_100';
    const evento    = e.quizEvento    || 'boda';

    const urgencia = fecha === 'menos_1m'
        ? '\u23f0 Y ojo: su evento ya est\u00e1 cerca. Lo ideal es que sus invitados tengan la invitaci\u00f3n al menos 3\u20134 semanas antes. Este es el momento.'
        : fecha === '1a3m'
            ? '\u2705 La buena noticia: est\u00e1 en el momento perfecto para resolverlo con calma.'
            : '\ud83c\udf31 La buena noticia: va con ventaja. Con un abono de solo $10 aparta su invitaci\u00f3n y la trabajamos sin prisa.';

    let diagnostico = '';
    if (interes === 'unica') {
        diagnostico = 'Su resultado est\u00e1 listo, y le adelantamos que tiene soluci\u00f3n \ud83d\ude09\n\nSu error invisible es *la invitaci\u00f3n del mont\u00f3n* \ud83d\ude34: sus invitados reciben decenas de invitaciones al a\u00f1o. Si la suya se ve como todas, la abren, la miran 3 segundos y se olvidan.\n\nLo que hace que la recuerden no es que sea bonita, es que *se sienta suya*: su m\u00fasica, su historia, sus colores. \ud83d\udc9b\n\n' + urgencia;
    } else if (interes === 'control') {
        diagnostico = 'Su resultado est\u00e1 listo, y le adelantamos que tiene soluci\u00f3n \ud83d\ude09\n\nSu error invisible es *el invitado fantasma* \ud83d\udc7b: el que no confirma, el que llega con 3 personas m\u00e1s sin avisar, el que dijo que s\u00ed y nunca apareci\u00f3.\n\nEl problema no es el dise\u00f1o, es *la lista*. Casi todos la manejan con un Excel y mensajes uno por uno\u2026 y la semana del evento todo explota. \ud83d\udca5\n\nPor eso en Invitartes su invitaci\u00f3n viene con su propio *Panel Cero Caos*: ve en tiempo real qui\u00e9n confirm\u00f3 y cu\u00e1ntos pases usa, recibe los mensajes de cari\u00f1o en una bandeja de entrada y tiene una galer\u00eda donde sus invitados suben sus fotos desde la invitaci\u00f3n.\n\n' + urgencia;
    } else {
        diagnostico = 'Su resultado est\u00e1 listo, y le adelantamos que tiene soluci\u00f3n \ud83d\ude09\n\nSu error invisible es *el ahorro que sale caro* \ud83d\udcb8: el riesgo no es invertir de m\u00e1s, es ahorrar en lo equivocado.\n\nMuchos pagan poco por una imagen bonita\u2026 y despu\u00e9s lo pagan en horas persiguiendo confirmaciones por WhatsApp. \u23f3\n\nEn Invitartes, *desde el paquete m\u00e1s b\u00e1sico* su invitaci\u00f3n viene con una plataforma en tiempo real: confirmaciones, pases y mensajes de sus invitados. Otros le entregan un Excel; nosotros, una plataforma.\n\n' + urgencia;
    }
    await sendText(userId, diagnostico);
    await sleep(1500);

    const esElitePlus = invitados === 'mas_200';
    const paquete = esElitePlus ? '\u00c9lite Plus ($150)' : '\u00c9lite ($130)';

    let bloqueInteres = '';
    if (interes === 'unica') {
        bloqueInteres = '\u2728 *Para que su invitaci\u00f3n sea inolvidable:*\n\ud83c\udfac Animaciones premium\n\ud83c\udfa8 Secciones personalizadas a medida, dise\u00f1adas desde cero\n\ud83c\udfb6 Su canci\u00f3n y su historia contadas al deslizar\n\ud83d\udc9b Sus colores y su estilo en cada detalle';
    } else if (interes === 'control') {
        bloqueInteres = '\ud83d\udcca *Para que tenga todo bajo control:*\n\u2705 Panel Cero Caos con confirmaciones en tiempo real\n\ud83c\udfdf\ufe0f Pases por invitado, sin colados\n\ud83d\udcf2 Escaneo QR en la entrada\n\ud83d\udc8c Bandeja con los mensajes de cari\u00f1o de sus invitados\n\ud83d\udcf8 Galer\u00eda donde sus invitados suben sus fotos desde la invitaci\u00f3n';
    } else {
        bloqueInteres = '\ud83d\udc8e *Para que cada d\u00f3lar rinda:*\n\u2705 Invitaci\u00f3n + plataforma completa en un solo pago\n\u23f3 Se ahorra horas persiguiendo confirmaciones\n\ud83d\udee5\ufe0f Soporte 24/7, aunque sea el d\u00eda del evento\n\ud83d\ude4c Nosotros nos encargamos de todo, usted solo nos da sus colores\n\n_\u00bfBusca algo m\u00e1s sencillo? Tenemos opciones desde $85. Escriba *PAQUETES*._';
    }

    const bloquefotos = esElitePlus
        ? '\n\n\ud83d\udcf8 *Y lo que lo hace especial: su P\u00e1gina de Fotograf\u00edas Premium con QR*\nEn plena fiesta nadie se pone a buscar la invitaci\u00f3n en su celular. Por eso le entregamos un PDF personalizado con un QR para las mesas: sus invitados lo escanean y suben sus fotos al instante a una galer\u00eda exclusiva, que se actualiza en tiempo real en su propia p\u00e1gina y dentro de su invitaci\u00f3n.\n\u2728 Todos los momentos especiales en un solo lugar.'
        : '';

    // Mensaje 2a: guía + paquete recomendado + bloque de interés
    const msgPaquete =
        '\ud83c\udf81 Aqu\u00ed tiene su gu\u00eda: *\u201cLo que nadie te mostr\u00f3 antes de tu evento\u201d*\n\ud83d\udc49 ' + GUIA + '\n\n' +
        'Y por sus respuestas, para su evento le recomendamos el *' + paquete + '* \u2b50\n\n' +
        bloqueInteres + bloquefotos;
    await sendText(userId, msgPaquete);
    await sleep(1000);
    // Mensaje 2b: características + abono + imagen + menú
    await sendText(userId,
        '*Adem\u00e1s incluye:*\n' + CARACTERISTICAS_ELITE + '\n\n' +
        'Puede empezar con solo *$10 de abono*. \ud83d\udee1\ufe0f Si no le encanta, le devolvemos su dinero.'
    );
    await sleep(900);
    await sendImage(userId, 'https://firebasestorage.googleapis.com/v0/b/invitartes-bot.firebasestorage.app/o/abono15.webp?alt=media&token=8bb13a3b-3d8f-417f-bf28-797dec10bace',
        '\u00bfCu\u00e1l es su siguiente paso? \ud83d\udc47\n\n' +
        '1\ufe0f\u20e3 Contratar paquete\n' +
        '2\ufe0f\u20e3 Ver otros paquetes\n' +
        '3\ufe0f\u20e3 Ver ejemplos de invitaciones\n\n' +
        '\u270d\ufe0f Escriba solo el n\u00famero.'
    );
    e.paso = 'quiz_menu';
    // seguimientos se lanzan desde manejarQuizMenu
}

async function manejarQuizMenu(userId, msg) {
    const e = userStates.get(userId);
    if (!e) return;
    const t = msg.trim();
    const phone = userId.replace('@s.whatsapp.net', '');
    const personaInicial = (clienteContador % 2 === 0) ? 'carolina' : 'cisne';

    const lanzarSeguimientos = () => {
        e.secuenciaCompleta = true; e.respondioPostSecuencia = false;
        e.seguimiento1Enviado = false; e.seguimiento2Enviado = false;
        e.seguimiento3Enviado = false; e.seguimiento4Enviado = false;
        e.seguimiento7dEnviado = false;
        programarSeguimientos(userId, true, phone, personaInicial);
    };

    const enviarDatosPago = async () => {
        await sendText(userId,
            '\u00a1Qu\u00e9 emoci\u00f3n! \ud83c\udf89 Vamos a dejar lista su invitaci\u00f3n.\n\n' +
            '*1\ufe0f\u20e3 Complete este formulario:*\n' +
            '\ud83d\udcdd https://invitartes.com/plataforma-administracion-eventos/\n' +
            '_(No es necesario llenarlo todo ahora. Lo m\u00e1s importante es la crom\u00e1tica o tem\u00e1tica; el resto nos lo puede pasar despu\u00e9s.)_\n\n' +
            '*2\ufe0f\u20e3 Aparte con un abono de $10:*\n' +
            (esBolivia(userId) ? getDatosBancarios(userId, true) + '\n\n' :
            '\ud83c\udfe6 Banco Pichincha\n' +
            '\ud83d\udcb3 Cuenta: 2216652652\n' +
            '\ud83e\udea6 C\u00e9dula: 1104753122\n' +
            '\ud83d\udc64 Titular: ALVAREZ GRANDA, GUIDO CRISTOPHER\n\n') +
            '\ud83d\udcf8 Cuando haga el abono, env\u00ednos aqu\u00ed la foto del comprobante.\n\n' +
            'El saldo restante lo cancela al momento de la entrega. \u2728\n' +
            '\ud83d\udee1\ufe0f Y recuerde: si no le encanta, le devolvemos su dinero.'
        );
        await sleep(1000);
        await sendText(userId, 'Si tiene alguna pregunta, por favor com\u00e9ntenos, estamos para servirle \u2728');
    };

    if (t === '1') {
        // Contratar — datos de pago + seguimientos
        e.paso = 'libre'; e.conversacionLibre = true;
        await enviarDatosPago();
        lanzarSeguimientos();
        return;
    }

    if (t === '2') {
        // Ver otros paquetes — envía lista + luego datos de pago + seguimientos
        e.paso = 'libre'; e.conversacionLibre = true;
        const pkRec = e.paqueteRecomendado || null;
        const evPk = e.quizEvento || 'otro';
        let pkText;
        if (evPk === 'boda') {
            pkText = '🎁 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas 🎨\n\n' +
                '*ESSENTIAL* — $85\nBasado en plantilla, una sola invitación para todos, sin fotos, sencillo y bonito.\n👉 (Ejemplo ESSENTIAL) https://invitartes.com/invitacion-a-la-boda-de-javier-ivette/\n\n' +
                '*DELUXE* — $105\nDiseño con nombre y número de pases personalizados + 4 fotos + música y plataforma de envíos.\n👉 (Ejemplo DELUXE) https://invitartes.com/invitacion-a-la-boda-de-juan-pablo-y-adriana/\n\n' +
                '*ÉLITE* — $130 👑\nTodo lo del Deluxe + *invitaciones ilimitadas* + hasta 20 fotos + íconos animados, animaciones premium, fecha máxima de confirmación y más.\n👉 (Ejemplo ÉLITE) https://invitarts.com/boda-liz-jose-una-celebracion-unica-muestra/\n\n' +
                '*ÉLITE PLUS* — $150 👑⭐\nTodo lo del Élite + Página de Fotografías Premium con QR para las mesas.';
        } else {
            pkText = '🎁 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas 🎨\n\n' +
                '*ESSENTIAL* — $85\nBasado en plantilla, una sola invitación para todos, sin fotos, sencillo y bonito.\n👉 (Ejemplo ESSENTIAL) https://invitartes.com/mi-bautizo-sol-isabella-muestra/\n\n' +
                '*DELUXE* — $105\nDiseño con nombre y número de pases personalizados + 4 fotos + música y plataforma de envíos.\n👉 (Ejemplo DELUXE) https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/\n\n' +
                '*ÉLITE* — $130 👑\nTodo lo del Deluxe + *invitaciones ilimitadas* + hasta 20 fotos + íconos animados, animaciones premium, fecha máxima de confirmación y más.\n👉 (Ejemplo ÉLITE) https://invitarts.com/revelacion-de-genero-una-celebracion-unica/\n\n' +
                '*ÉLITE PLUS* — $150 👑⭐\nTodo lo del Élite + Página de Fotografías Premium con QR para las mesas.';
        }
        if (pkRec) pkText += '\n\n\u2b50 *El que le recomendamos seg\u00fan su evento: ' + pkRec + '*';
        await sendText(userId, pkText);
        await sleep(1200);
        await enviarDatosPago();
        lanzarSeguimientos();
        return;
    }

    if (t === '3') {
        // Ver ejemplos de invitaciones → luego menú de 2 opciones
        const evento = e.quizEvento || 'boda';
        const ejemplosArr = (evento === 'boda') ? getEjemplosBoda(clienteContador) : (evento === 'xv' ? EJEMPLOS.xv : EJEMPLOS_INICIALES);
        await sendText(userId, 'Mire algunos ejemplos 😍 F\u00edjese c\u00f3mo cada invitaci\u00f3n cuenta su propia historia al deslizar. La suya puede ser as\u00ed, con sus colores y su canci\u00f3n.');
        for (const ej of ejemplosArr) {
            await sleep(800);
            await sendImage(userId, ej.img, ej.caption);
        }
        await sleep(1000);
        await sendText(userId,
            '\u00bfCu\u00e1l es su siguiente paso? \ud83d\udc47\n\n' +
            '1\ufe0f\u20e3 Contratar paquete\n' +
            '2\ufe0f\u20e3 Ver otros paquetes\n\n' +
            '\u270d\ufe0f Escriba solo el n\u00famero.'
        );
        e.paso = 'quiz_menu2';
        return;
    }
    // Opción inválida
    await sendText(userId, 'Escriba 1, 2 o 3 por favor \ud83d\ude0a');
}

async function manejarQuizMenu2(userId, msg) {
    const e = userStates.get(userId);
    if (!e) return;
    const t = msg.trim();
    const phone = userId.replace('@s.whatsapp.net', '');
    const personaInicial = (clienteContador % 2 === 0) ? 'carolina' : 'cisne';

    const lanzarSeguimientos = () => {
        e.secuenciaCompleta = true; e.respondioPostSecuencia = false;
        e.seguimiento1Enviado = false; e.seguimiento2Enviado = false;
        e.seguimiento3Enviado = false; e.seguimiento4Enviado = false;
        e.seguimiento7dEnviado = false;
        programarSeguimientos(userId, true, phone, personaInicial);
    };

    const enviarDatosPago = async () => {
        await sendText(userId,
            '\u00a1Qu\u00e9 emoci\u00f3n! \ud83c\udf89 Vamos a dejar lista su invitaci\u00f3n.\n\n' +
            '*1\ufe0f\u20e3 Complete este formulario:*\n' +
            '\ud83d\udcdd https://invitartes.com/plataforma-administracion-eventos/\n' +
            '_(No es necesario llenarlo todo ahora. Lo m\u00e1s importante es la crom\u00e1tica o tem\u00e1tica; el resto nos lo puede pasar despu\u00e9s.)_\n\n' +
            '*2\ufe0f\u20e3 Aparte con un abono de $10:*\n' +
            (esBolivia(userId) ? getDatosBancarios(userId, true) + '\n\n' :
            '\ud83c\udfe6 Banco Pichincha\n' +
            '\ud83d\udcb3 Cuenta: 2216652652\n' +
            '\ud83e\udea6 C\u00e9dula: 1104753122\n' +
            '\ud83d\udc64 Titular: ALVAREZ GRANDA, GUIDO CRISTOPHER\n\n') +
            '\ud83d\udcf8 Cuando haga el abono, env\u00ednos aqu\u00ed la foto del comprobante.\n\n' +
            'El saldo restante lo cancela al momento de la entrega. \u2728\n' +
            '\ud83d\udee1\ufe0f Y recuerde: si no le encanta, le devolvemos su dinero.'
        );
        await sleep(1000);
        await sendText(userId, 'Si tiene alguna pregunta, por favor com\u00e9ntenos, estamos para servirle \u2728');
    };

    if (t === '1') {
        e.paso = 'libre'; e.conversacionLibre = true;
        await enviarDatosPago();
        lanzarSeguimientos();
        return;
    }
    if (t === '2') {
        e.paso = 'libre'; e.conversacionLibre = true;
        const pkRec = e.paqueteRecomendado || null;
        const evPk = e.quizEvento || 'otro';
        let pkText;
        if (evPk === 'boda') {
            pkText = '🎁 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas 🎨\n\n' +
                '*ESSENTIAL* — $85\nBasado en plantilla, una sola invitación para todos, sin fotos, sencillo y bonito.\n👉 (Ejemplo ESSENTIAL) https://invitartes.com/invitacion-a-la-boda-de-javier-ivette/\n\n' +
                '*DELUXE* — $105\nDiseño con nombre y número de pases personalizados + 4 fotos + música y plataforma de envíos.\n👉 (Ejemplo DELUXE) https://invitartes.com/invitacion-a-la-boda-de-juan-pablo-y-adriana/\n\n' +
                '*ÉLITE* — $130 👑\nTodo lo del Deluxe + *invitaciones ilimitadas* + hasta 20 fotos + íconos animados, animaciones premium, fecha máxima de confirmación y más.\n👉 (Ejemplo ÉLITE) https://invitarts.com/boda-liz-jose-una-celebracion-unica-muestra/\n\n' +
                '*ÉLITE PLUS* — $150 👑⭐\nTodo lo del Élite + Página de Fotografías Premium con QR para las mesas.';
        } else {
            pkText = '🎁 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas 🎨\n\n' +
                '*ESSENTIAL* — $85\nBasado en plantilla, una sola invitación para todos, sin fotos, sencillo y bonito.\n👉 (Ejemplo ESSENTIAL) https://invitartes.com/mi-bautizo-sol-isabella-muestra/\n\n' +
                '*DELUXE* — $105\nDiseño con nombre y número de pases personalizados + 4 fotos + música y plataforma de envíos.\n👉 (Ejemplo DELUXE) https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/\n\n' +
                '*ÉLITE* — $130 👑\nTodo lo del Deluxe + *invitaciones ilimitadas* + hasta 20 fotos + íconos animados, animaciones premium, fecha máxima de confirmación y más.\n👉 (Ejemplo ÉLITE) https://invitarts.com/revelacion-de-genero-una-celebracion-unica/\n\n' +
                '*ÉLITE PLUS* — $150 👑⭐\nTodo lo del Élite + Página de Fotografías Premium con QR para las mesas.';
        }
        if (pkRec) pkText += '\n\n\u2b50 *El que le recomendamos seg\u00fan su evento: ' + pkRec + '*';
        await sendText(userId, pkText);
        await sleep(1200);
        await enviarDatosPago();
        lanzarSeguimientos();
        return;
    }
    await sendText(userId, 'Escriba 1 o 2 por favor \ud83d\ude0a');
}

// Los seguimientos se guardan como horas programadas en el estado del chat (no en setTimeout),
// así sobreviven a deploys y reinicios. El reloj (tickProgramador) los envía cuando toca.
function programarSeguimientos(userId, esEspanol, phone, personaInicial) {
    seguimientoPersona.set(userId, personaInicial);
    const e = userStates.get(userId);
    if (!e) return;
    const now = new Date();
    const slot = clienteContador % 3;
    const horaSiguiente = new Date(now);
    horaSiguiente.setDate(horaSiguiente.getDate() + 1);
    if (slot === 0) horaSiguiente.setUTCHours(13, 37, 0, 0);
    else if (slot === 1) horaSiguiente.setUTCHours(16, 45, 0, 0);
    else horaSiguiente.setUTCHours(22, 45, 0, 0);
    const siete1145 = new Date(now);
    siete1145.setDate(siete1145.getDate() + 7);
    siete1145.setUTCHours(16, 45, 0, 0);
    e.seg = {
        persona: personaInicial,
        esEspanol,
        t1: now.getTime() + 2 * 60 * 1000,
        t2: now.getTime() + 7 * 60 * 1000,
        t3: now.getTime() + Math.max(horaSiguiente.getTime() - now.getTime(), 60000),
        t7: now.getTime() + Math.max(siete1145.getTime() - now.getTime(), 60000),
    };
    store.guardar();
}
// Nombres con los que se presenta el equipo en los chats (se intercalan).
// Con qué nombre se presentó el equipo en este chat (si ya se presentó).
function personaDelChat(e) {
    if (e.persona) return nombrePersona(e.persona);
    const h = [...(e.historial || [])].reverse().find(x => x.rol !== 'cliente' && /le saluda \*?(Carolina|Cisne|Cristopher)\*?/i.test(x.texto || ''));
    return h ? h.texto.match(/le saluda \*?(Carolina|Cisne|Cristopher)\*?/i)[1] : null;
}
const nombrePersona = (p) => (p === 'carolina' ? 'Carolina' : 'Cisne');
const otraPersona = (p) => (p === 'carolina' ? 'cisne' : 'carolina');
async function procesarSeguimientos(userId, e, ahora) {
    const s = e.seg;
    if (!s) return;
    const bloqueado = !e.secuenciaCompleta || e.respondioPostSecuencia || e.duenoAtendio;
    if (s.t1 && ahora >= s.t1) {
        s.t1 = null;
        if (!bloqueado && !e.seguimiento1Enviado) {
            try {
                const saludo = getSaludoEcuador();
                const nombre = nombrePersona(s.persona);
                e.persona = s.persona;
                await sendText(userId, saludo + ', le saluda *' + nombre + '* de *Invitartes* 😊 ¿Para qué fecha tiene previsto su evento?', 'ia');
                e.seguimiento1Enviado = true;
                // Desde este saludo atiende la IA: no vuelve a saludar y los seguimientos siguientes son los suyos.
                e.iaYaRespondio = true;
                if (iaDisponible(e, ahora) && cfg.atencion.seguimientoDias.length) {
                    s.t3 = null; s.t7 = null;
                    const dias = cfg.atencion.seguimientoDias;
                    e.segIA = { base: ahora, dias, idx: 0, proximo: horaSeguimiento(ahora, dias[0]) };
                }
            } catch { console.log('⚠️ Error seg 1'); }
        }
    }
    if (s.t2 && ahora >= s.t2) {
        s.t2 = null;
        if (!bloqueado && e.seguimiento1Enviado && !e.seguimiento2Enviado) {
            try {
                await sendText(userId, s.esEspanol ? '¿Tiene alguna pregunta? Estamos para servirle 😊' : 'Any questions? We are here to help you 😊', 'ia');
                e.seguimiento2Enviado = true;
            } catch { console.log('⚠️ Error seg 2'); }
        }
    }
    if (s.t3 && ahora >= s.t3) {
        s.t3 = null;
        if (!bloqueado && !e.seguimiento3Enviado) {
            try {
                const nombreSig = nombrePersona(otraPersona(s.persona));
                const saludo = getSaludoEcuador();
                await sendText(userId, saludo + ', le saluda *' + nombreSig + '* de *Invitartes*. Ayer nos escribió preguntando por nuestras invitaciones, ¿pudo revisarlas? Si tiene alguna duda coméntenos, estamos para servirle 😊');
                e.seguimiento3Enviado = true;
            } catch { console.log('⚠️ Error seg 3'); }
        }
    }
    if (s.t7 && ahora >= s.t7) {
        s.t7 = null;
        if (!bloqueado && !e.seguimiento7dEnviado) {
            try {
                const imgRem = (e.tipoEvento === 'xv') ? FIREBASE_URLS.imagenRemarketingQuince : FIREBASE_URLS.imagenRemarketingBoda;
                const fechaLimite = getFechaLimiteRemarketing();
                await sendImage(userId, imgRem, s.esEspanol
                    ? '¡Hola! 👋 Hace unos días nos escribiste por una invitación digital.\n¿Todavía la estás buscando? ✨\n\n🎁 Las próximas 15 reservas reciben *GRATIS* nuestra Página de Fotografías Premium con QR (valorada en $50) — *' + fechaLimite + '*\n\nPuedes empezar con solo *$10 de abono*.\n🛡️ Si no te encanta, te devolvemos tu dinero.\n\n¿Todavía necesitas la invitación? 😊'
                    : 'Hello! 👋 A few days ago you wrote to us about a digital invitation.\nAre you still looking for one? ✨\n\nStart with only *$10 deposit*.\n🛡️ If you don\'t love it, we\'ll refund your money.\n\nDo you still need the invitation? 😊');
                e.seguimiento7dEnviado = true;
                if (s.esEspanol) e.promo7d = { fechaLimite, enviada: Date.now() };
            } catch { console.log('⚠️ Error seg 7d'); }
        }
    }
    if (!s.t1 && !s.t2 && !s.t3 && !s.t7) e.seg = null;
    // Retoma de la venta al día siguiente cuando la IA atendió de noche.
    if (e.retoma && ahora >= e.retoma.ts) {
        const r = e.retoma;
        e.retoma = null;
        const ultimo = (e.historial || [])[e.historial.length - 1];
        const sinActividad = ultimo && ultimo.rol === 'ia' && ultimo.ts <= r.creado + 60000;
        if (sinActividad && !e.pasadoACristopher && !(e.iaPausadaHasta > ahora)) {
            try {
                const persona = e.persona || (s && s.persona) || seguimientoPersona.get(userId) || 'carolina';
                const nombre = nombrePersona(persona);
                await sendText(userId, getSaludoEcuador() + ', le saluda *' + nombre + '* de *Invitartes* 😊 Anoche conversamos sobre su invitación, ¿le quedó alguna duda? Si desea, hoy mismo dejamos apartada su fecha ✨');
            } catch { console.log('⚠️ Error retoma'); }
        }
    }
    store.guardar();
}
async function enviarFlujoPaquetes(userId, esEspanol, tipoEvento, phone) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendText(userId, esEspanol
            ? '\ud83d\udd17 Le invitamos a visitar este enlace donde podr\u00e1 conocer c\u00f3mo funciona nuestra plataforma:\n\n\ud83d\udc49 https://invitartes.com/caracteristicas/'
            : '\ud83d\udd17 Visit this link to learn how our platform works:\n\n\ud83d\udc49 https://invitartes.com/caracteristicas/');
        if (esEspanol) {
            await sleep(1500); if (userStates.get(userId)?.duenoAtendio) return;
            await sendText(userId, '\ud83c\udfa7 Le explicamos brevemente nuestros paquetes en el siguiente audio:');
            await sleep(800); if (userStates.get(userId)?.duenoAtendio) return;
            await sendAudio(userId, FIREBASE_URLS.audio);
        }
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        const imagenAbono = (tipoEvento === 'xv') ? FIREBASE_URLS.imagenAbono15 : FIREBASE_URLS.imagenAbonoBoda;
        const estadoNav = userStates.get(userId);
        const esNavidad = estadoNav && estadoNav.esNavidad;
        let paquetesText;
        if (esNavidad) {
            paquetesText = esEspanol
                ? '\ud83c\udf84 *Paquetes Navide\u00f1os* \u2744\ufe0f\nTodas nuestras invitaciones son completamente personalizadas \ud83c\udfa8\n\n*ESSENTIAL* \u2014 ~$85~ *$56*\nBasado en plantilla, una sola invitaci\u00f3n para todos, sin fotos, sencillo y bonito.\n\ud83d\udc49 (Ejemplo ESSENTIAL) https://invitartes.com/mi-bautizo-sol-isabella-muestra/\n\n*DELUXE* \u2014 ~$105~ *$69*\nDise\u00f1o con nombre y n\u00famero de pases personalizados + 4 fotos + m\u00fasica y plataforma de env\u00edos.\n\ud83d\udc49 (Ejemplo DELUXE) https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/\n\n*\u00c9LITE* \u2014 ~$130~ *$85* \ud83d\udc51\nTodo lo del Deluxe + *invitaciones ilimitadas* + hasta 20 fotos + \u00edconos animados, animaciones premium, fecha m\u00e1xima de confirmaci\u00f3n y m\u00e1s.\n\ud83d\udc49 (Ejemplo \u00c9LITE) https://invitarts.com/revelacion-de-genero-una-celebracion-unica/'
                : '\ud83c\udf84 *Christmas Packages* \u2744\ufe0f\nAll our invitations are completely personalized \ud83c\udfa8\n\n*ESSENTIAL* \u2014 ~$85~ *$56*\nTemplate-based.\n\ud83d\udc49 (Example ESSENTIAL) https://invitartes.com/mi-bautizo-sol-isabella-muestra/\n\n*DELUXE* \u2014 ~$105~ *$69*\nCustom name + 4 photos + music.\n\ud83d\udc49 (Example DELUXE) https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/\n\n*ELITE* \u2014 ~$130~ *$85* \ud83d\udc51\nEverything in Deluxe + unlimited invitations + up to 20 photos.\n\ud83d\udc49 (Example ELITE) https://invitarts.com/revelacion-de-genero-una-celebracion-unica/';
        } else if (tipoEvento === 'xv') {
            paquetesText = esEspanol
                ? '\ud83c\udf81 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas \ud83c\udfa8\n\n*ESSENTIAL* \u2014 $85\nBasado en plantilla, una sola invitaci\u00f3n para todos, sin fotos, sencillo y bonito.\n\ud83d\udc49 (Ejemplo ESSENTIAL) https://invitartes.com/erase-una-vez-mis-xv-anos-lucy-muestra/\n\n*DELUXE* \u2014 $105\nDise\u00f1o con nombre y n\u00famero de pases personalizados + 4 fotos + m\u00fasica y plataforma de env\u00edos.\n\ud83d\udc49 (Ejemplo DELUXE) https://invitartes.com/erase-una-vez-mis-xv-anos-johanna/\n\n*\u00c9LITE* \u2014 $130 \ud83d\udc51\nTodo lo del Deluxe + *invitaciones ilimitadas* + hasta 20 fotos + \u00edconos animados, animaciones premium, fecha m\u00e1xima de confirmaci\u00f3n y m\u00e1s.\n\ud83d\udc49 (Ejemplo \u00c9LITE) https://invitarts.com/vivi-zambrano-%e2%9c%a8-mis-xv-una-celebracion-unica-muestra/'
                : '\ud83c\udf81 *Our Packages*\nAll our invitations are completely personalized \ud83c\udfa8\n\n*ESSENTIAL* \u2014 $85\nTemplate-based.\n\ud83d\udc49 https://invitartes.com/erase-una-vez-mis-xv-anos-lucy-muestra/\n\n*DELUXE* \u2014 $105\nCustom design + 4 photos + music.\n\ud83d\udc49 https://invitartes.com/erase-una-vez-mis-xv-anos-johanna/\n\n*ELITE* \u2014 $130 \ud83d\udc51\nEverything in Deluxe + *unlimited invitations* + up to 20 photos + premium animations.\n\ud83d\udc49 https://invitarts.com/vivi-zambrano-%e2%9c%a8-mis-xv-una-celebracion-unica-muestra/';
        } else if (tipoEvento === 'boda') {
            paquetesText = esEspanol
                ? '🎁 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas 🎨\n\n*ESSENTIAL* — $85\nBasado en plantilla, una sola invitación para todos, sin fotos, sencillo y bonito.\n👉 (Ejemplo ESSENTIAL) https://invitartes.com/invitacion-a-la-boda-de-javier-ivette/\n\n*DELUXE* — $105\nDiseño con nombre y número de pases personalizados + 4 fotos + música y plataforma de envíos.\n👉 (Ejemplo DELUXE) https://invitartes.com/invitacion-a-la-boda-de-juan-pablo-y-adriana/\n\n*ÉLITE* — $130 👑\nTodo lo del Deluxe + *invitaciones ilimitadas* + hasta 20 fotos + íconos animados, animaciones premium, fecha máxima de confirmación y más.\n👉 (Ejemplo ÉLITE) https://invitarts.com/boda-liz-jose-una-celebracion-unica-muestra/'
                : '🎁 *Our Packages*\nAll our invitations are completely personalized 🎨\n\n*ESSENTIAL* — $85\nTemplate-based.\n👉 (Example ESSENTIAL) https://invitartes.com/invitacion-a-la-boda-de-javier-ivette/\n\n*DELUXE* — $105\nCustom name + 4 photos + music.\n👉 (Example DELUXE) https://invitartes.com/invitacion-a-la-boda-de-juan-pablo-y-adriana/\n\n*ELITE* — $130 👑\nEverything in Deluxe + unlimited invitations + up to 20 photos.\n👉 (Example ELITE) https://invitarts.com/boda-liz-jose-una-celebracion-unica-muestra/';
        } else {
            paquetesText = esEspanol
                ? (clienteContador % 2 === 0
                    ? '\ud83c\udf81 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas \ud83c\udfa8\n\n*ESSENTIAL* \u2014 $85\nBasado en plantilla, una sola invitaci\u00f3n para todos, sin fotos, sencillo y bonito.\n\ud83d\udc49 (Ejemplo ESSENTIAL) https://invitartes.com/mi-bautizo-sol-isabella-muestra/\n\n*DELUXE* \u2014 $105\nDise\u00f1o con nombre y n\u00famero de pases personalizados + 4 fotos + m\u00fasica y plataforma de env\u00edos.\n\ud83d\udc49 (Ejemplo DELUXE) https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/\n\n*\u00c9LITE* \u2014 $130 \ud83d\udc51\nTodo lo del Deluxe + *invitaciones ilimitadas* + hasta 20 fotos + \u00edconos animados, animaciones premium, fecha m\u00e1xima de confirmaci\u00f3n y m\u00e1s.\n\ud83d\udc49 (Ejemplo \u00c9LITE) https://invitarts.com/revelacion-de-genero-una-celebracion-unica/'
                    : '\ud83c\udf81 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas \ud83c\udfa8\n\n*ESSENTIAL* \u2014 $85\nBasado en plantilla, una sola invitaci\u00f3n para todos, sin fotos, sencillo y bonito.\n\ud83d\udc49 (Ejemplo ESSENTIAL) https://invitartes.com/mi-bautizo-sol-isabella-muestra/\n\n*DELUXE* \u2014 $105\nDise\u00f1o con nombre y n\u00famero de pases personalizados + 4 fotos + m\u00fasica y plataforma de env\u00edos.\n\ud83d\udc49 (Ejemplo DELUXE) https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/\n\n*\u00c9LITE* \u2014 $130 \ud83d\udc51\nTodo lo del Deluxe + *invitaciones ilimitadas* + hasta 20 fotos + \u00edconos animados, animaciones premium, fecha m\u00e1xima de confirmaci\u00f3n y m\u00e1s.\n\ud83d\udc49 (Ejemplo \u00c9LITE) https://invitarts.com/revelacion-de-genero-una-celebracion-unica/')
                : (clienteContador % 2 === 0
                    ? '\ud83c\udf81 *Our Packages*\nAll our invitations are completely personalized \ud83c\udfa8\n\n*ESSENTIAL* \u2014 $85\nTemplate-based.\n\ud83d\udc49 (Example ESSENTIAL) https://invitartes.com/mi-bautizo-sol-isabella-muestra/\n\n*DELUXE* \u2014 $105\nCustom name + 4 photos + music.\n\ud83d\udc49 (Example DELUXE) https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/\n\n*ELITE* \u2014 $130 \ud83d\udc51\nEverything in Deluxe + unlimited invitations + up to 20 photos.\n\ud83d\udc49 (Elite Example) https://invitarts.com/revelacion-de-genero-una-celebracion-unica/'
                    : '\ud83c\udf81 *Our Packages*\nAll our invitations are completely personalized \ud83c\udfa8\n\n*ESSENTIAL* \u2014 $85\nTemplate-based.\n\ud83d\udc49 (Example ESSENTIAL) https://invitartes.com/mi-bautizo-sol-isabella-muestra/\n\n*DELUXE* \u2014 $105\nCustom name + 4 photos + music.\n\ud83d\udc49 (Example DELUXE) https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/\n\n*ELITE* \u2014 $130 \ud83d\udc51\nEverything in Deluxe + unlimited invitations + up to 20 photos.\n\ud83d\udc49 (Elite Example) https://invitarts.com/revelacion-de-genero-una-celebracion-unica/');
        }
        await sendImage(userId, imagenAbono, esNavidad ? paquetesText : localizarPrecios(paquetesText, phone));
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendText(userId, esEspanol
            ? 'Para iniciar, complete este formulario:\n\ud83d\udcdd ' + FORM + '\n\n_(No es necesario llenarlo todo ahora \u2014 lo m\u00e1s importante es la crom\u00e1tica o tem\u00e1tica. El resto nos lo puede pasar despu\u00e9s.)_\n\n' + (esMexico(phone) ? '' : 'Empezamos con un abono de *$10*:\n\n') + getDatosBancarios(phone, esEspanol) + (esMexico(phone) ? '' : '\n\nEl saldo restante lo cancela al momento de la entrega. \u2728')
            : 'To get started, fill out this form:\n\ud83d\udcdd ' + FORM + '\n\n_(No need to fill everything now \u2014 the most important thing is the color palette or theme. You can send the rest later.)_\n\n' + getDatosBancarios(phone, esEspanol));
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendText(userId, esEspanol
            ? 'Si tiene alguna pregunta, por favor com\u00e9ntenos, estamos para servirle \u2728'
            : 'If you have any questions, please let us know, we are here to help you \u2728');
        const estado = userStates.get(userId);
        if (estado) {
            estado.paso = 'libre'; estado.conversacionLibre = true;
            estado.secuenciaCompleta = true; estado.respondioPostSecuencia = false;
            estado.seguimiento1Enviado = false; estado.seguimiento2Enviado = false;
            estado.seguimiento3Enviado = false; estado.seguimiento4Enviado = false;
            estado.seguimiento7dEnviado = false;
        }
        const personaInicial = (clienteContador % 2 === 0) ? 'carolina' : 'cisne';
        programarSeguimientos(userId, esEspanol, phone, personaInicial);
        // Si el cliente escribió mientras se enviaba la secuencia, ese mensaje no se pierde:
        // cuenta como respuesta (no van los seguimientos) y la IA lo contesta si nadie lo hace.
        // Lo mismo si preguntó por la promoción al inicio y el menú siguió de largo.
        if (estado && (estado.escribioDuranteSecuencia || (iaEncendida() && ia.promoPendiente(estado.historial)))) {
            estado.escribioDuranteSecuencia = false;
            estado.respondioPostSecuencia = true;
            programarIA(userId, estado);
        }
        store.guardar();
    } catch (err) { console.error('\u274c Error flujo paquetes:', err.message); }
}
async function enviarSecuenciaXV(userId, phone) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        const estado = userStates.get(userId);
        if (estado) { estado.tipoEvento = 'xv'; estado.esEspanol = true; }
        await sleep(1500); if (userStates.get(userId)?.duenoAtendio) return;
        await sendText(userId, '\u00a1Qu\u00e9 emoci\u00f3n! \ud83d\udc51\ud83d\udc95\n\nSabemos que organizar unos XV puede ser emocionante, pero tambi\u00e9n traer muchas dudas y organizaci\u00f3n.\n\nPor eso en *Invitartes* no solo dise\u00f1amos invitaciones digitales.\n\nLe ofrecemos una plataforma que le ayuda a mantener todo bajo control para que pueda disfrutar mucho m\u00e1s este momento tan especial. \ud83d\udc9b');
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendText(userId, 'Con nuestra plataforma podr\u00e1:\n\n\u2705 Confirmaciones de asistencia en tiempo real.\n\u2705 Control total de invitados.\n\u2705 Invitados informados desde un solo lugar.\n\u2705 Invitaci\u00f3n digital totalmente personalizada.\n\u2705 Galer\u00eda colaborativa de fotograf\u00edas.\n\u2705 Reportes y estad\u00edsticas.\n\n\u2728 Adem\u00e1s, contamos con funciones exclusivas desarrolladas por *Invitartes* que preferimos explicar durante la asesor\u00eda, ya que forman parte del valor diferencial de nuestra plataforma \u2014 *\u00fanica en el mercado*. \ud83d\udc51');
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendImage(userId, FIREBASE_URLS.imagenAlina, '*Ejemplo 1* \ud83c\udf38\u2728\n\nEn un bosque encantado, entre flores y luz dorada, una princesa está por cumplir su sueño... Alina Sophia le invita a vivir la magia de sus XV. 👑🌿\n\n\ud83d\udc49 https://invitarts.com/alina-sophia-%e2%9c%a8-mis-xv-una-celebracion-unica/');
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendImage(userId, FIREBASE_URLS.imagenRafaela, '*Ejemplo 2* \ud83c\udf38\u2728\n\nRafaela te invita a descubrir c\u00f3mo contin\u00faa su historia. \ud83d\udc51\ud83d\udc95\n\n\ud83d\udc49 https://invitartes.com/erase-una-vez-mis-xv-anios-rafaela/');
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendImage(userId, FIREBASE_URLS.imagenSheyla, '*Ejemplo 3* \ud83c\udf38\u2728\n\nSheyla quiere que seas parte de su cuento. \ud83d\udc51\u2728\n\n\ud83d\udc49 https://invitartes.com/erase-una-vez-mis-xv-anos-sheyla-muestra/');
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendImage(userId, imagenCatalogoDe('xv'), '\u00a1Con todo cari\u00f1o le enviamos nuestro cat\u00e1logo! \ud83c\udf89\n\n\u00c9chele un vistazo: https://invitartes.com/catalogo/\n\nPuede elegir un modelo o creamos un dise\u00f1o \u00fanico. \ud83d\udc9b');
        await enviarFlujoPaquetes(userId, true, 'xv', phone);
    } catch (err) { console.error('\u274c Error secuencia XV:', err.message); }
    finally { processingUsers.delete(userId); }
}
async function enviarSecuencia(userId, esEspanol, tipoEvento, phone) {
    try {
        const e = userStates.get(userId);
        if (e && e.duenoAtendio) return;
        const estado = userStates.get(userId);
        if (estado) { estado.tipoEvento = tipoEvento; estado.esEspanol = esEspanol; }
        await sleep(1500); if (userStates.get(userId)?.duenoAtendio) return;
        await sendText(userId, esEspanol
            ? '\u00a1Hola! \ud83d\udc4b Le saludamos de *Invitartes*, con gusto le contamos sobre nuestras invitaciones digitales \u2728\n\n\u00bfSab\u00eda que su invitaci\u00f3n puede ser toda una experiencia? \ud83e\udd29\n\n\ud83c\udfa8 Crea invitaciones ilimitadas y personalizadas\n\ud83c\udfb5 Con m\u00fasica, fotos y videos incluidos\n\ud83d\udcac Recibe y ve todos los mensajes de sus invitados\n\ud83d\udcf8 Sus invitados pueden subir sus fotos directamente, \u00a1creando un \u00e1lbum compartido en tiempo real!\n\u2705 Confirmaciones en tiempo real\n\ud83c\udf0d Llega a todo el mundo en segundos\n\ud83d\udcca *Plataforma privada* con contadores en tiempo real, fecha m\u00e1xima de confirmaci\u00f3n, invitaciones ilimitadas y esc\u00e1ner QR opcional'
            : 'Hello! \ud83d\udc4b Greetings from *Invitartes*! \u2728\n\nDid you know your invitation can be a whole experience? \ud83e\udd29\n\n\ud83c\udfa8 Unlimited personalized invitations\n\ud83c\udfb5 Music, photos and videos included\n\ud83d\udcac View all guest messages\n\ud83d\udcf8 Guests upload photos creating a shared album in real time!\n\u2705 Real-time confirmations\n\ud83c\udf0d Reaches anywhere instantly\n\ud83d\udcca Private platform with unlimited invitations and optional QR scanner');
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        if (tipoEvento === 'boda') {
            const ejsBoda2 = getEjemplosBoda(clienteContador);
            await sendImage(userId, ejsBoda2[0].img, ejsBoda2[0].caption);
            await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
            await sendImage(userId, ejsBoda2[1].img, ejsBoda2[1].caption);
        } else if (tipoEvento === 'xv') {
            await sendImage(userId, FIREBASE_URLS.imagenAlina, esEspanol
                ? '\ud83c\udf38 *Ejemplo 1 \u2014 XV A\u00f1os* \ud83c\udf38\u2728\n\nEn un bosque encantado, entre flores y luz dorada, una princesa está por cumplir su sueño... Alina Sophia le invita a vivir la magia de sus XV. 👑🌿\n\ud83d\udc49 https://invitarts.com/alina-sophia-%e2%9c%a8-mis-xv-una-celebracion-unica/'
                : '\ud83c\udf38 *Example 1 \u2014 Sweet 15* \ud83c\udf38\u2728\n\nIn an enchanted forest, among flowers and golden light, a princess is about to live her dream... Alina Sophia invites you to share the magic of her Sweet 15. 👑🌿\n\ud83d\udc49 https://invitarts.com/alina-sophia-%e2%9c%a8-mis-xv-una-celebracion-unica/');
            await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
            await sendImage(userId, FIREBASE_URLS.imagenRafaela, esEspanol
                ? '\ud83c\udf38 *Ejemplo 2 \u2014 XV A\u00f1os* \ud83c\udf38\u2728\n\nRafaela te invita a descubrir c\u00f3mo contin\u00faa su historia. \ud83d\udc51\ud83d\udc95\n\ud83d\udc49 https://invitartes.com/erase-una-vez-mis-xv-anios-rafaela/'
                : '\ud83c\udf38 *Example 2 \u2014 Sweet 15* \ud83c\udf38\u2728\n\nRafaela invites you to discover how her story continues. \ud83d\udc51\ud83d\udc95\n\ud83d\udc49 https://invitartes.com/erase-una-vez-mis-xv-anios-rafaela/');
        } else {
            const estadoEj = userStates.get(userId);
            if (estadoEj && estadoEj.esNavidad) {
                await sendImage(userId,
                    'https://firebasestorage.googleapis.com/v0/b/invitartes-bot.firebasestorage.app/o/Sobre-Navideno-en-Relieve-con-Sello-Dorado.webp?alt=media&token=937466c7-5123-4ed5-925d-c2b9abf0871d',
                    esEspanol
                        ? '\ud83c\udf84\u2728 \u00a1Tenemos algo especial para ti!\n\nQueremos que seas parte de nuestra Cena de Navidad en familia \ud83e\udd0d\n\nAbre tu invitaci\u00f3n aqu\u00ed y conf\u00edrmanos tu asistencia dentro \ud83d\udc47\nhttps://invitarts.com/cena-de-navidad-2026-yanbal-2/\n\n\u00a1Te esperamos! \ud83c\udf81'
                        : '\ud83c\udf84\u2728 We have something special for you!\n\nOpen your invitation here and confirm your attendance \ud83d\udc47\nhttps://invitarts.com/cena-de-navidad-2026-yanbal-2/\n\n\ud83c\udf81');
            } else {
                await sendImage(userId, FIREBASE_SHOWERBABY, esEspanol
                    ? '\ud83c\udf89 *Ejemplo 1* \u2728\n\nUna revelaci\u00f3n de g\u00e9nero que enamor\u00f3 a todos los invitados. \ud83d\udc76\ud83d\udc9b\n\ud83d\udc49 https://invitarts.com/revelacion-de-genero-una-celebracion-unica/'
                    : '\ud83c\udf89 *Example 1* \u2728\n\nA gender reveal that everyone loved. \ud83d\udc76\ud83d\udc9b\n\ud83d\udc49 https://invitarts.com/revelacion-de-genero-una-celebracion-unica/');
                await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
                await sendImage(userId, FIREBASE_BAUTIZO, esEspanol
                    ? '\ud83d\udc4b *Ejemplo 2* \u2728\n\nSamara recibi\u00f3 una invitaci\u00f3n a la altura de su gran d\u00eda, con estilo propio y llena de detalles especiales.\n\ud83d\udc49 https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/'
                    : '\ud83d\udc4b *Example 2* \u2728\n\nSamara got an invitation worthy of her big day, with her own style and full of special details.\n\ud83d\udc49 https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/');
            }
        }
        await sleep(2000); if (userStates.get(userId)?.duenoAtendio) return;
        await sendImage(userId, imagenCatalogoDe(tipoEvento), esEspanol
            ? '\u00a1Con todo cari\u00f1o le enviamos nuestro cat\u00e1logo! \ud83c\udf89\n\n\u00c9chele un vistazo: https://invitartes.com/catalogo/\n\nPuede elegir un modelo o creamos un dise\u00f1o \u00fanico. \ud83d\udc9b'
            : 'We are happy to share our catalog! \ud83c\udf89\n\nTake a look: https://invitartes.com/catalogo/ \ud83d\udc9b');
        await enviarFlujoPaquetes(userId, esEspanol, tipoEvento, phone);
    } catch (err) { console.error('\u274c Error secuencia:', err.message); }
    finally { processingUsers.delete(userId); }
}
// ── IA: responde cuando el cliente escribe y nadie contesta a tiempo ───────
const MEDIA_DIR = path.join(cfg.DATA_DIR, 'media');

function paisDe(phone, e) {
    if (esMexico(phone)) return 'mexico';
    if (e && e.esEspanol === false) return 'internacional';
    if (esAngloparlante(phone)) return 'internacional';
    if (esBolivia(phone)) return 'bolivia';
    return 'ecuador';
}
function datosBancariosIA(pais) {
    if (pais === 'mexico') return cfg.bancos.mexico;
    if (pais === 'internacional') return cfg.bancos.internacional;
    if (pais === 'bolivia') return cfg.bancos.bolivia;
    return cfg.bancos.ecuador;
}
const iaEncendida = () => cfg.ia.activa && !!(process.env.ANTHROPIC_API_KEY || ia.__clientePrueba);
// Para lo que la IA manda por su cuenta (seguimientos, mensaje de valor…). Responderle al cliente va por programarIA.
function iaDisponible(e, ahora = Date.now()) {
    if (!iaEncendida()) return false;
    if (e.pasadoACristopher) return false;
    if (e.iaPausadaHasta && e.iaPausadaHasta > ahora) return false;
    return true;
}
const duenoEnChat = (e) => (e.historial || []).some(h => h.rol === 'dueno');
// Le toca contestar al dueño: fue el último en responder, acaba de escribir, o la IA le pasó el chat y aún no lo retoma.
function esperaAlDueno(e) {
    const h = e.historial || [];
    const i = indiceUltimaRespuesta(h);
    return (i >= 0 && h[i].rol === 'dueno') || e.iaPausadaHasta > Date.now() || !!(e.pasadoACristopher && !(e.pasado && e.pasado.retomada));
}
// El cliente escribió: si nadie le responde, contesta la IA. Espera IA_ESPERA_MIN minutos,
// o IA_ESPERA_DUENO_MIN si el chat lo lleva el dueño (para darle tiempo de contestar él).
function programarIA(userId, e) {
    if (!iaEncendida()) return;
    // Cada mensaje nuevo del cliente corre la espera corta: si escribe varios seguidos, la IA contesta todo junto.
    // La espera del dueño cuenta desde el primer mensaje sin responder, no se reinicia.
    const min = esperaAlDueno(e) && !e.iaDue && !processingUsers.has(userId) ? Math.max(cfg.ia.esperaDuenoMin, cfg.ia.esperaMin) : cfg.ia.esperaMin;
    e.iaDue = Math.max(e.iaDue || 0, Date.now() + min * 60 * 1000);
    store.guardar();
}
// Le pasa el chat al dueño: la IA se calla en este chat y le avisa al celular.
async function pasarACristopher(userId, motivo, detalle) {
    const e = userStates.get(userId);
    if (e) { e.pasadoACristopher = true; e.iaDue = null; e.pasado = { ts: Date.now(), motivo }; store.guardar(); }
    const phone = userId.replace('@s.whatsapp.net', '');
    await ia.notificar('Invitartes: atender chat', '📱 +' + phone + '\nMotivo: ' + motivo + (detalle ? '\n\n' + detalle : ''), phone);
}
// ── Clientes antiguos (conversaciones de antes de que el bot guardara historial) ──
// Cuando escribe alguien que el bot no conoce, se le pide a WhatsApp el historial de ese chat.
// Ante cualquier falla, demora o chat vacío, se trata como cliente nuevo (flujo normal).
const esperandoHistorial = new Map(); // userId -> { msgs, resolve }
const verificandoNuevo = new Map();   // userId -> mensajes que llegaron mientras se verificaba
function alRecibirHistorial(data) {
    if (!data || !esperandoHistorial.size) return;
    for (const m of data.messages || []) {
        const jid = m && m.key && m.key.remoteJid;
        if (!jid) continue;
        const w = esperandoHistorial.get(jid) || [...esperandoHistorial.entries()].find(([k]) => soloNumero(k) === soloNumero(jid))?.[1];
        if (w) w.msgs.push(m);
    }
    // Se espera un momento por si llega en varias partes.
    for (const w of esperandoHistorial.values()) if (w.msgs.length && !w.listo) { w.listo = true; setTimeout(w.resolve, 1500); }
}
const textoDeMensaje = (m) => {
    const x = m.message || {};
    return x.conversation || x.extendedTextMessage?.text || x.imageMessage?.caption || (x.imageMessage ? '[Imagen]' : '') ||
        (x.audioMessage ? '[Audio]' : '') || (x.documentMessage ? '[Archivo]' : '') || x.videoMessage?.caption || (x.videoMessage ? '[Video]' : '') || '';
};
async function buscarHistorialPrevio(message, userId) {
    if (!cfg.historialPrevio.activo || !sock || typeof sock.fetchMessageHistory !== 'function') return null;
    const tsSeg = Number(message.messageTimestamp || 0) || Math.floor(Date.now() / 1000);
    const w = { msgs: [] };
    const espera = new Promise(r => { w.resolve = r; setTimeout(r, cfg.historialPrevio.esperaSeg * 1000); });
    esperandoHistorial.set(userId, w);
    try {
        await sock.fetchMessageHistory(cfg.historialPrevio.cantidad, message.key, tsSeg * 1000);
        await espera;
    } catch (err) {
        console.error('⚠️ No se pudo pedir el historial de ' + userId + ':', err.message);
    } finally { esperandoHistorial.delete(userId); }
    const vistos = new Set();
    const previos = w.msgs
        .filter(m => m.key && m.key.id !== message.key.id && Number(m.messageTimestamp || 0) < tsSeg && !vistos.has(m.key.id) && vistos.add(m.key.id))
        .map(m => ({ rol: m.key.fromMe ? 'dueno' : 'cliente', texto: textoDeMensaje(m), ts: Number(m.messageTimestamp || 0) * 1000 }))
        .filter(h => h.texto && h.ts)
        .sort((a, b) => a.ts - b.ts);
    return previos.length ? previos : null;
}
// Agrega al inicio del historial lo que se conversó antes de que el bot conociera el chat (si WhatsApp lo entrega).
async function completarHistorial(message, userId, e) {
    e.faltaHistorial = false;
    const inicio = (e.historial[0] || { ts: Date.now() }).ts;
    const propios = new Set(e.historial.map(h => h.rol + h.texto));
    const previos = (await buscarHistorialPrevio(message, userId) || []).filter(h => h.ts < inicio && !propios.has(h.rol + h.texto));
    if (!previos.length) return;
    e.historial = previos.concat(e.historial).slice(-cfg.ia.maxHistorial);
    store.guardar();
    console.log('📜 Historial completado (' + previos.length + ' mensajes previos): ' + userId);
}
async function guardarMedia(message, id) {
    try {
        const buffer = message._bufferPrueba || await downloadMediaMessage(message, 'buffer', {}, { logger: pino({ level: 'silent' }), reuploadRequest: sock.updateMediaMessage });
        fs.mkdirSync(MEDIA_DIR, { recursive: true });
        fs.writeFileSync(path.join(MEDIA_DIR, id), buffer);
        return true;
    } catch (err) { console.error('⚠️ No se pudo descargar el archivo:', err.message); return false; }
}
// Posición del último mensaje que respondió una persona o la IA (los mensajes automáticos del bot no cuentan).
function indiceUltimaRespuesta(historial) {
    for (let i = historial.length - 1; i >= 0; i--) if (historial[i].rol === 'ia' || historial[i].rol === 'dueno') return i;
    return -1;
}
function clienteEsperaRespuesta(historial) {
    const desde = indiceUltimaRespuesta(historial);
    return historial.some((h, i) => i > desde && h.rol === 'cliente');
}
function cargarMediaPendiente(historial) {
    // Solo los archivos que el cliente mandó después de nuestra última respuesta.
    const imagenes = {};
    const desde = indiceUltimaRespuesta(historial);
    for (let i = historial.length - 1; i > desde; i--) {
        const h = historial[i];
        if (h.media) {
            try {
                const data = fs.readFileSync(path.join(MEDIA_DIR, h.media));
                if (data.length < 4.5 * 1024 * 1024) imagenes[h.media] = { tipo: h.mediaTipo, data: data.toString('base64') };
            } catch {}
        }
    }
    return imagenes;
}
// Número real de cada chat (WhatsApp a veces identifica el chat con un LID en lugar del número).
const telefonos = new Map();
function telefonoDe(userId, e) {
    if (userId.endsWith('@s.whatsapp.net')) return soloNumero(userId);
    return telefonos.get(userId) || (e && e.telefono) || '';
}
async function ejecutarIA(userId, e) {
    e.iaDue = null;
    const historial = e.historial || [];
    if (!clienteEsperaRespuesta(historial)) return; // ya le respondió alguien
    const conDueno = duenoEnChat(e);
    const phone = userId.replace('@s.whatsapp.net', '');
    const pais = paisDe(phone, e);
    let paisAl = e.paisAlianza || alianzas.paisAlianza(telefonoDe(userId, e));
    let infoAlianza = false;
    processingUsers.set(userId, Date.now());
    try {
        try { await sock.sendPresenceUpdate('composing', userId); } catch {}
        const res = await ia.responder({
            historial, imagenes: cargarMediaPendiente(historial),
            pais, datosBancarios: datosBancariosIA(pais), tipoEvento: e.tipoEvento, esNavidad: !!e.esNavidad,
            // Si Cristopher ya venía conversando, la IA sigue la charla: no saluda ni se presenta.
            formEnviado: !!e.formEnviado, primeraVezIA: !e.iaYaRespondio && !conDueno, esEspanol: e.esEspanol !== false,
            promo7d: e.promo7d || null, masVendidos: modelos.textoMasVendidos(userStates), persona: conDueno && !e.iaYaRespondio ? null : personaDelChat(e),
            duenoEnChat: conDueno, comprobantes: e.comprobantes || [], pasado: e.pasadoACristopher ? (e.pasado || { ts: Date.now() }) : null,
            nombre: e.nombre || '', paisAlianza: paisAl, infoAlianza: !!e.infoAlianza,
        });
        // Alianza (wedding planners, fotógrafos…): los textos con montos y pagos los pone el sistema, según el país.
        const al = res.alianza || {};
        if (al.es_alianza) {
            e.esAlianza = true;
            e.sinSeguimientos = 'es una alianza, no un cliente';
            e.segIA = null; e.valorDue = null; e.propuestaDue = null; e.retoma = null;
            if (['', 'otro'].includes(paisAl) && al.pais) { paisAl = al.pais; e.paisAlianza = al.pais; }
            if (al.enviar_info && !e.infoAlianza) {
                const info = alianzas.mensajesAlianza(paisAl, { nombre: String(al.nombre || '').trim().slice(0, 40), negocio: al.negocio, respondioPropuesta: !!al.respondio_propuesta }, historial);
                if (!info.length && !res.mensajes.length) {
                    if (['', 'otro'].includes(paisAl)) res.mensajes = ['¡Con gusto! 😊 ¿Desde qué país nos escribe?'];
                    else { res.pasar_a_cristopher = true; res.motivo = res.motivo || 'Un aliado pregunta por la alianza y ya tiene toda la información'; }
                }
                infoAlianza = info.length > 0;
                res.mensajes = info.concat(res.mensajes);
            }
        }
        // Si el dueño escribió mientras la IA pensaba, la IA no envía nada.
        if (e.iaPausadaHasta && e.iaPausadaHasta > Date.now()) return;
        for (const texto of res.mensajes) {
            try { await sock.sendPresenceUpdate('composing', userId); } catch {}
            await sleep(Math.min(1500 + texto.length * 25, 6000)); // ritmo humano
            if (e.iaPausadaHasta && e.iaPausadaHasta > Date.now()) return;
            await sendText(userId, texto, 'ia');
        }
        try { await sock.sendPresenceUpdate('paused', userId); } catch {}
        if (infoAlianza) e.infoAlianza = true;
        if (res.mensajes.length) {
            // Si la IA hizo una pregunta y el cliente aún no conoce los paquetes: a los 5 min sin respuesta, mensaje de valor.
            if (!e.valorEnviado && !conDueno && !e.sinSeguimientos && !e.pasadoACristopher && res.mensajes.some(m => m.includes('?')) && !yaRecibioPaquetes(e) && !res.pasar_a_cristopher) e.valorDue = Date.now() + cfg.atencion.valorMin * 60 * 1000;
            e.iaYaRespondio = true;
            if (e.pasadoACristopher && e.pasado) e.pasado.retomada = true;
            if (!e.atencionIA) e.atencionIA = { desde: (indiceInicioAtencion(historial)), inicio: Date.now() };
            // Si no contesta en unos segundos: "¿Tiene alguna pregunta?" en un mensaje aparte (una vez por atención).
            const inicioAt = e.atencionIA.inicio;
            if (cfg.atencion.dudaSeg > 0 && e.esEspanol !== false && !res.pasar_a_cristopher && !ia.esNoche(Date.now()) &&
                res.invitar_preguntas !== false && !e.esAlianza &&
                (e.dudaAtencion !== inicioAt || yaTieneInfoCompleta(e)) && !res.mensajes.some(m => /alguna (otra )?pregunta/i.test(m))) {
                const marca = e.historial.length;
                setTimeout(async () => {
                    try {
                        const ult = (e.historial || [])[e.historial.length - 1];
                        // Solo si nadie escribió nada desde la respuesta de la IA.
                        if (!ult || ult.rol !== 'ia' || e.historial.length !== marca || !iaDisponible(e) || processingUsers.has(userId)) return;
                        if (e.dudaAtencion === inicioAt && !yaTieneInfoCompleta(e)) return;
                        // Si el cliente se despidió ("muchas gracias", "ok", "listo"), no se insiste: siguen los seguimientos.
                        const ultCliente = [...e.historial].reverse().find(h => h.rol === 'cliente');
                        if (ultCliente && esDespedida(ultCliente.texto)) return;
                        const otra = (e.historial || []).some(h => h.rol === 'ia' && /alguna pregunta\?/i.test(h.texto || ''));
                        e.dudaAtencion = inicioAt;
                        const cara = Math.random() < 0.5 ? '✨' : '😊';
                        await sendText(userId, (otra ? '¿Tiene alguna otra pregunta? Estamos para servirle ' : '¿Tiene alguna pregunta? Estamos para servirle ') + cara, 'ia');
                    } catch (err) { console.error('❌ Pregunta de dudas:', err.message); }
                }, cfg.atencion.dudaSeg * 1000);
            }
        }
        if (res.detener_seguimientos) e.sinSeguimientos = 'el cliente ya decidió (compró, dijo que no o pidió que no le escriban)';
        if (res.recontactar && res.recontactar.hay) await agendarRecontacto(userId, e, res.recontactar);
        e.respondioPostSecuencia = true; // la IA respondió: no van los seguimientos programados
        const ultimoCliente = [...historial].reverse().find(h => h.rol === 'cliente');
        const c = res.comprobante || {};
        if (c.hay) {
            e.sinSeguimientos = 'mandó comprobante';
            e.comprobantes = (e.comprobantes || []).concat({ ts: Date.now(), monto: c.monto || '', coincide: !!c.coincide, banco: c.banco || '' }).slice(-10);
            if (!e.formEnviado) {
                await sleep(1500);
                await sendText(userId, (e.esEspanol === false ? 'To move forward, please fill out this form:\n📝 ' : 'Para avanzar, complete este formulario:\n📝 ') + FORM, 'ia');
            }
            await ia.notificar('Invitartes: comprobante recibido',
                '📱 +' + phone + '\nMonto: ' + (c.monto || '?') + (c.coincide ? ' ✅ coincide' : ' ⚠️ NO coincide con lo esperado') +
                '\nFecha: ' + (c.fecha || '?') + '\nBanco: ' + (c.banco || '?') + '\nN.º: ' + (c.numero || '?') +
                (c.observacion ? '\nNota: ' + c.observacion : '') + '\n\n' + (c.coincide ? 'La IA le dijo que ya quedó agendado. Revise que el dinero haya llegado.' : 'La IA le dijo que lo están revisando. Confírmele usted.'), phone);
        }
        if (res.pasar_a_cristopher) {
            await pasarACristopher(userId, res.motivo || 'La IA necesita ayuda', 'Cliente: "' + ((ultimoCliente && ultimoCliente.texto) || '[archivo]').slice(0, 300) + '"');
        } else if (ia.esNoche(Date.now()) && !e.retoma && !e.sinSeguimientos && !conDueno && res.mensajes.length) {
            // De noche solo responde; al día siguiente se retoma la venta.
            e.retoma = { ts: ia.proximaHoraEC(Date.now(), 10), creado: Date.now() }; // mañana 10:00 Ecuador
        }
    } catch (err) {
        console.error('❌ Error IA:', err.message);
        await ia.notificar('Invitartes: la IA fallo', '📱 +' + phone + '\nLa IA no pudo responder (' + String(err.message).slice(0, 120) + '). Responda usted, por favor.', phone);
    } finally {
        processingUsers.delete(userId);
        store.guardar();
    }
}
// El cliente escribió algo que no es una opción del menú: lo atiende la IA (si está disponible).
// El menú sigue activo: si después escribe un número, el flujo tradicional continúa.
function iaAtiendeFueraDeMenu(userId, estado) {
    if (!iaEncendida()) return false;
    programarIA(userId, estado);
    return true;
}
// Desde cuándo cuenta la atención: el primer mensaje del cliente que la IA respondió ahora.
function indiceInicioAtencion(historial) {
    const desde = indiceUltimaRespuesta(historial.slice(0, -1));
    const primero = historial.find((h, i) => i > desde && h.rol === 'cliente');
    return primero ? primero.ts : Date.now();
}
// Momento del seguimiento del día N: misma hora que la atención, entre 9:00 y 20:00 (si no, a las 10:00).
function horaSeguimiento(base, dias) {
    const t = base + dias * 24 * 60 * 60 * 1000;
    const { h } = ia.horaEcuador(t);
    const [ini, fin] = cfg.atencion.horaSeguimiento;
    if (h >= ini && h < fin) return t;
    return ia.proximaHoraEC(t, 10);
}
// La IA terminó de atender (30 min sin mensajes): correo a Cristopher y seguimientos de la IA.
async function cerrarAtencion(userId, e, ahora) {
    const at = e.atencionIA;
    e.atencionIA = null;
    const humanoTomo = (e.iaPausadaHasta && e.iaPausadaHasta > ahora) || e.pasadoACristopher;
    if (!humanoTomo && !e.sinSeguimientos && cfg.atencion.seguimientoDias.length) {
        const dias = cfg.atencion.seguimientoDias;
        const idx = e.retoma ? 1 : 0; // si atendió de noche, la retoma de mañana ya cuenta como el día 1
        if (idx < dias.length) e.segIA = { base: ahora, dias, idx, proximo: horaSeguimiento(ahora, dias[idx]) };
    }
    store.guardar();
    if (!cfg.resumen.email) return;
    try {
        const usarIA = cfg.ia.activa && !!(process.env.ANTHROPIC_API_KEY || ia.__clientePrueba);
        const { asunto, cuerpo } = await resumen.textoAtencion(userId, e, at.desde, usarIA);
        await resumen.enviarEmail(asunto, cuerpo);
        console.log('📧 Atención cerrada y enviada por correo: ' + userId);
    } catch (err) { console.error('❌ Correo de atención:', err.message); }
}
// Seguimiento de la IA (día 1, 3, 7, 30): mensaje corto que escribe Claude con el contexto del chat.
async function enviarSeguimientoIA(userId, e, ahora) {
    const sg = e.segIA;
    const dia = sg.dias[sg.idx];
    sg.idx++;
    if (sg.idx < sg.dias.length) sg.proximo = horaSeguimiento(sg.base, sg.dias[sg.idx]);
    else e.segIA = null;
    store.guardar();
    const phone = userId.replace('@s.whatsapp.net', '');
    const pais = paisDe(phone, e);
    processingUsers.set(userId, Date.now());
    try {
        const res = await ia.responder({
            historial: e.historial || [], imagenes: {}, seguimientoDia: dia,
            pais, datosBancarios: datosBancariosIA(pais), tipoEvento: e.tipoEvento, esNavidad: !!e.esNavidad,
            formEnviado: !!e.formEnviado, primeraVezIA: false, esEspanol: e.esEspanol !== false,
            promo7d: e.promo7d || null, masVendidos: modelos.textoMasVendidos(userStates), persona: personaDelChat(e),
        }, ahora);
        if (res.detener_seguimientos) { e.segIA = null; e.sinSeguimientos = 'la IA vio que el cliente ya decidió'; }
        else {
            let n = 0;
            for (const texto of res.mensajes.slice(0, 2)) {
                if ((e.iaPausadaHasta && e.iaPausadaHasta > Date.now()) || e.pasadoACristopher) return;
                if (n++) await sleep(Math.min(1500 + texto.length * 25, 6000));
                await sendText(userId, texto, 'ia', { seguimiento: dia });
                console.log('🔁 Seguimiento IA día ' + dia + ': ' + userId);
                if (!e.segIA) e.cierreFinal = Date.now() + cfg.atencion.diasCierreFinal * 24 * 60 * 60 * 1000;
            }
        }
    } catch (err) { console.error('❌ Seguimiento IA:', err.message); }
    finally { processingUsers.delete(userId); store.guardar(); }
}
// Ya tiene paquetes y cómo empezar: desde ahí la pregunta de dudas puede ir después de cada respuesta.
const esDespedida = (t) => {
    const x = String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').trim();
    return x.length < 60 && !x.includes('?') && /\b(gracias|ok|okey|okay|vale|listo|perfecto|entendido|de acuerdo|lo pienso|lo voy a pensar|despues le escribo|luego le escribo|bendiciones|chao|adios)\b/.test(x);
};
const yaTieneInfoCompleta = (e) => (yaRecibioPaquetes(e) || (e.historial || []).some(h => h.rol === 'ia' && /abonito|abono/i.test(h.texto || ''))) && !(e.comprobantes || []).length;
const yaRecibioPaquetes = (e) => (e.historial || []).some(h => h.rol === 'bot' && (h.texto || '').includes('/caracteristicas/'));
// tipo 'valor': 5 min sin responder la pregunta de la IA. tipo 'propuesta': tampoco respondió al de valor.
async function enviarValor(userId, e, ahora, tipo = 'valor') {
    if (tipo === 'valor') { e.valorDue = null; e.valorEnviado = true; }
    else { e.propuestaDue = null; e.propuestaEnviada = true; }
    store.guardar();
    const phone = userId.replace('@s.whatsapp.net', '');
    const pais = paisDe(phone, e);
    processingUsers.set(userId, Date.now());
    try {
        const res = await ia.responder({
            historial: e.historial || [], imagenes: {}, seguimientoDia: tipo, valor: tipo === 'valor', propuesta: tipo === 'propuesta',
            pais, datosBancarios: datosBancariosIA(pais), tipoEvento: e.tipoEvento, esNavidad: !!e.esNavidad,
            formEnviado: !!e.formEnviado, primeraVezIA: false, esEspanol: e.esEspanol !== false,
            promo7d: e.promo7d || null, masVendidos: modelos.textoMasVendidos(userStates), persona: personaDelChat(e),
        }, ahora);
        let enviados = 0;
        for (const texto of res.mensajes.slice(0, tipo === 'propuesta' ? 5 : 2)) {
            if ((e.iaPausadaHasta && e.iaPausadaHasta > Date.now()) || e.pasadoACristopher) return;
            if (enviados++) await sleep(Math.min(1500 + texto.length * 25, 6000));
            await sendText(userId, texto, 'ia', { seguimiento: tipo });
            console.log((tipo === 'valor' ? '💎 Mensaje de valor: ' : '💍 Propuesta completa: ') + userId);
        }
        if (tipo === 'valor' && enviados && !e.propuestaEnviada) e.propuestaDue = Date.now() + cfg.atencion.propuestaMin * 60 * 1000;
    } catch (err) { console.error('❌ Mensaje de valor:', err.message); }
    finally { processingUsers.delete(userId); store.guardar(); }
}
// Se enviaron todos los seguimientos y el cliente no respondió: último correo con en qué quedó.
async function enviarCierreFinal(userId, e) {
    e.cierreFinal = null;
    e.sinSeguimientos = 'terminaron los seguimientos sin respuesta';
    store.guardar();
    if (!cfg.resumen.email) return;
    try {
        const usarIA = cfg.ia.activa && !!(process.env.ANTHROPIC_API_KEY || ia.__clientePrueba);
        const primero = (e.historial || [])[0];
        const { asunto, cuerpo } = await resumen.textoAtencion(userId, e, primero ? primero.ts : 0, usarIA, true);
        await resumen.enviarEmail(asunto, cuerpo);
        console.log('📧 Resumen final del cliente: ' + userId);
    } catch (err) { console.error('❌ Correo de resumen final:', err.message); }
}
// El cliente pidió que le escribamos en una fecha: se agenda (correo con evento de calendario)
// y ese día a las 10:00 llega un correo a Cristopher y la IA le escribe al cliente.
async function agendarRecontacto(userId, e, r) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(r.fecha || '').trim());
    if (!m) return;
    const ts = Date.UTC(+m[1], +m[2] - 1, +m[3], 10) + 5 * 3600 * 1000; // 10:00 Ecuador
    const ahora = Date.now();
    if (!(ts > ahora) || ts - ahora > 400 * 24 * 3600 * 1000) return;
    e.recontacto = { ts, fecha: m[0], motivo: String(r.motivo || '').slice(0, 300), creado: ahora };
    e.segIA = null;
    e.sinSeguimientos = 'pidió que le escribamos el ' + m[0];
    store.guardar();
    console.log('📅 Recontacto agendado ' + m[0] + ': ' + userId);
    if (!cfg.resumen.email) return;
    const phone = userId.replace('@s.whatsapp.net', '');
    const quien = (e.nombre ? e.nombre + ' ' : '') + '(+' + phone + ')';
    try {
        await resumen.enviarEmail('Agendado: escribir a ' + quien + ' el ' + m[0],
            resumen.textoRecontacto(quien, phone, e, true), [resumen.icsRecontacto(quien, phone, e.recontacto)]);
    } catch (err) { console.error('❌ Correo de recontacto:', err.message); }
}
async function enviarRecontacto(userId, e, ahora) {
    const rc = e.recontacto;
    e.recontacto = null;
    e.sinSeguimientos = null;
    store.guardar();
    const phone = userId.replace('@s.whatsapp.net', '');
    const quien = (e.nombre ? e.nombre + ' ' : '') + '(+' + phone + ')';
    const iaEscribe = iaDisponible(e, ahora) && !e.pasadoACristopher && !(e.iaPausadaHasta && e.iaPausadaHasta > ahora);
    if (cfg.resumen.email) {
        try { await resumen.enviarEmail('Hoy toca seguimiento: ' + quien, resumen.textoRecontacto(quien, phone, Object.assign({}, e, { recontacto: rc }), false, iaEscribe)); }
        catch (err) { console.error('❌ Correo de recontacto:', err.message); }
    }
    await ia.notificar('Invitartes: hoy toca seguimiento', quien + (rc.motivo ? '\n' + rc.motivo : ''), phone);
    if (!iaEscribe) return;
    const pais = paisDe(phone, e);
    processingUsers.set(userId, Date.now());
    try {
        const res = await ia.responder({
            historial: e.historial || [], imagenes: {}, seguimientoDia: 'acordado con el cliente', recontacto: rc,
            pais, datosBancarios: datosBancariosIA(pais), tipoEvento: e.tipoEvento, esNavidad: !!e.esNavidad,
            formEnviado: !!e.formEnviado, primeraVezIA: false, esEspanol: e.esEspanol !== false,
            promo7d: e.promo7d || null, masVendidos: modelos.textoMasVendidos(userStates), persona: personaDelChat(e),
        }, ahora);
        let n = 0;
        for (const texto of res.mensajes.slice(0, 2)) {
            if (n++) await sleep(Math.min(1500 + texto.length * 25, 6000));
            await sendText(userId, texto, 'ia', { seguimiento: 'acordado' });
            console.log('📅 Seguimiento acordado enviado: ' + userId);
        }
    } catch (err) { console.error('❌ Seguimiento acordado:', err.message); }
    finally { processingUsers.delete(userId); store.guardar(); }
}
async function enviarResumenNoche() {
    const ahora = Date.now();
    const { desde, hasta } = resumen.ventanaDia(ahora);
    const usarIA = cfg.ia.activa && !!(process.env.ANTHROPIC_API_KEY || ia.__clientePrueba);
    const { texto, chats } = await resumen.generar(userStates, desde, hasta, usarIA, true);
    await resumen.enviarEmail('Invitartes · Resumen del día ' + resumen.diaEC(ahora) + ': ' + chats.length + (chats.length === 1 ? ' persona escribió' : ' personas escribieron'),
        resumen.textoEmail(texto, chats, desde, hasta) + (modelos.textoRanking(userStates) ? '\n\n' + modelos.textoRanking(userStates) : ''));
    console.log('📋 Resumen del día por correo: ' + chats.length + ' chats');
}

// Reloj: cada 20 s revisa seguimientos y respuestas pendientes de la IA.
let tickEnCurso = false;
async function tickProgramador() {
    if (tickEnCurso || !sock || !isConnected) return;
    tickEnCurso = true;
    try {
        const ahora = Date.now();
        for (const [userId, e] of userStates) {
            try {
                if (e.seg || e.retoma) await procesarSeguimientos(userId, e, ahora);
                if (e.iaDue && ahora >= e.iaDue) {
                    if (!iaEncendida()) { e.iaDue = null; continue; }
                    if (e.iaPausadaHasta > ahora) { e.iaDue = e.iaPausadaHasta; store.guardar(); continue; }
                    if (!ia.enHorario(ahora)) { e.iaDue = ia.proximaApertura(ahora); store.guardar(); continue; }
                    if (processingUsers.has(userId)) continue;
                    await ejecutarIA(userId, e);
                }
                if (e.atencionIA && !e.iaDue && !processingUsers.has(userId)) {
                    const ult = (e.historial || [])[e.historial.length - 1];
                    if (!ult || ahora - ult.ts >= cfg.atencion.cierreMin * 60 * 1000) await cerrarAtencion(userId, e, ahora);
                }
                if (e.recontacto && ahora >= e.recontacto.ts && !processingUsers.has(userId) && ia.enHorario(ahora) && !ia.esNoche(ahora)) {
                    await enviarRecontacto(userId, e, ahora);
                }
                if (e.valorDue && ahora >= e.valorDue && !processingUsers.has(userId)) {
                    if (!iaDisponible(e, ahora) || ia.esNoche(ahora) || !ia.enHorario(ahora)) { e.valorDue = null; store.guardar(); }
                    else await enviarValor(userId, e, ahora);
                }
                if (e.propuestaDue && ahora >= e.propuestaDue && !processingUsers.has(userId)) {
                    if (!iaDisponible(e, ahora) || e.sinSeguimientos) { e.propuestaDue = null; store.guardar(); }
                    else if (ia.esNoche(ahora) || !ia.enHorario(ahora)) { e.propuestaDue = ia.proximaHoraEC(ahora, 10); store.guardar(); }
                    else await enviarValor(userId, e, ahora, 'propuesta');
                }
                if (e.cierreFinal && ahora >= e.cierreFinal && !processingUsers.has(userId)) await enviarCierreFinal(userId, e);
                if (e.segIA && ahora >= e.segIA.proximo && !processingUsers.has(userId)) {
                    if (!iaDisponible(e, ahora) || e.sinSeguimientos) { e.segIA = null; store.guardar(); }
                    else if (ia.enHorario(ahora) && !ia.esNoche(ahora)) await enviarSeguimientoIA(userId, e, ahora);
                }
            } catch (err) { console.error('❌ Error programador:', err.message); }
        }
        if (resumen.toca(resumenInfo, ahora)) {
            resumenInfo.ultimoDia = resumen.diaEC(ahora); // se marca antes para no repetirlo si algo falla
            store.guardar();
            await enviarResumen(false).catch(err => console.error('❌ resumen:', err.message));
        }
        if (resumen.tocaNoche(resumenInfo, ahora)) {
            resumenInfo.ultimoDiaNoche = resumen.diaEC(ahora);
            store.guardar();
            await enviarResumenNoche().catch(err => console.error('❌ resumen del día:', err.message));
        }
    } finally { tickEnCurso = false; }
}

// ── Resumen matutino para el dueño ─────────────────────────────────────────
let resumenInfo = {};
const soloNumero = (jid) => (jid || '').split('@')[0].split(':')[0];
function esChatDelDueno(jid) {
    if (!jid) return false;
    const n = soloNumero(jid);
    if (cfg.resumen.para.includes(n)) return true;
    if (!sock || !sock.user) return false;
    return n === soloNumero(sock.user.id) || (!!sock.user.lid && n === soloNumero(sock.user.lid));
}
async function enviarResumen(manual) {
    const ahora = Date.now();
    const { desde, hasta } = resumen.ventana(ahora);
    const usarIA = cfg.ia.activa && !!(process.env.ANTHROPIC_API_KEY || ia.__clientePrueba);
    const { texto, chats } = await resumen.generar(userStates, desde, hasta, usarIA);
    console.log('📋 Resumen ' + (manual ? 'pedido' : 'matutino') + ': ' + chats.length + ' chats');
    const destinos = cfg.resumen.para.length ? cfg.resumen.para.map(n => n + '@s.whatsapp.net') : (sock && sock.user ? [soloNumero(sock.user.id) + '@s.whatsapp.net'] : []);
    for (const jid of destinos) {
        try { await enviar(jid, { text: texto }, 'bot', null); }
        catch (err) { console.error('❌ No se pudo enviar el resumen a ' + jid + ':', err.message); }
    }
    try {
        await resumen.enviarEmail('Resumen Invitartes ' + resumen.diaEC(ahora) + ': ' + chats.length + (chats.length === 1 ? ' persona escribió' : ' personas escribieron'),
            resumen.textoEmail(texto, chats, desde, hasta));
    } catch (err) { console.error('❌ Correo del resumen:', err.message); }
    // El chat consigo mismo no suena en el celular: aviso corto por ntfy.
    if (!manual) await ia.notificar('Invitartes: resumen de anoche', chats.length + (chats.length === 1 ? ' persona escribió' : ' personas escribieron') + '. El resumen está en su WhatsApp' + (cfg.resumen.email ? ' y en su correo' : '') + '.');
    return texto;
}

// ── Estado persistente ─────────────────────────────────────────────────────
function cargarEstado() {
    const data = store.cargar();
    if (data) {
        const topePausa = Date.now() + cfg.ia.esperaDuenoMin * 60 * 1000;
        for (const [k, v] of Object.entries(data.userStates || {})) {
            if (v.iaPausadaHasta > topePausa) v.iaPausadaHasta = topePausa; // pausas de 12 h de la versión anterior
            userStates.set(k, v);
        }
        for (const [k, v] of Object.entries(data.seguimientoPersona || {})) seguimientoPersona.set(k, v);
        clienteContador = data.clienteContador || 0;
        resumenInfo = data.resumen || {};
        console.log('💾 Estado cargado: ' + userStates.size + ' chats, contador ' + clienteContador);
    }
    // Primer arranque con esta versión después de la hora del resumen: el primero sale mañana.
    if (!resumenInfo.ultimoDia && Date.now() >= resumen.marcaDeHoy(Date.now())) resumenInfo.ultimoDia = resumen.diaEC(Date.now());
    if (!resumenInfo.ultimoDiaNoche && Date.now() >= resumen.marcaNoche(Date.now())) resumenInfo.ultimoDiaNoche = resumen.diaEC(Date.now());
    store.registrar(() => ({
        version: 1,
        clienteContador,
        resumen: resumenInfo,
        userStates: Object.fromEntries(userStates),
        seguimientoPersona: Object.fromEntries(seguimientoPersona),
    }));
}

// La sesión quedó cerrada desde el celular: esas credenciales ya no sirven. Se guardan aparte
// (no se borran) y se empieza una sesión nueva, para que aparezca el QR otra vez.
function apartarSesionCerrada() {
    try {
        if (!fs.existsSync(cfg.AUTH_DIR)) return;
        const destino = cfg.AUTH_DIR.replace(/\/+$/, '') + '_cerrada_' + new Date().toISOString().replace(/[:.]/g, '-');
        fs.renameSync(cfg.AUTH_DIR, destino);
        console.log('\ud83d\udd11 Sesión cerrada en el celular: la anterior quedó en ' + destino + '. Escanee el QR nuevo.');
    } catch (err) { console.error('\u26a0\ufe0f No se pudo apartar la sesión cerrada:', err.message); }
}
// Copia única de la sesión antes del primer arranque con Baileys 7, por si hay que volver a la versión anterior.
function respaldarSesionV6() {
    const destino = cfg.AUTH_DIR.replace(/\/+$/, '') + '_respaldo_v6';
    if (fs.existsSync(destino) || !fs.existsSync(path.join(cfg.AUTH_DIR, 'creds.json'))) return;
    try { fs.cpSync(cfg.AUTH_DIR, destino, { recursive: true }); console.log('💾 Sesión respaldada en ' + destino); }
    catch (err) { console.error('⚠️ No se pudo respaldar la sesión:', err.message); }
}
// ── Vigilancia de la conexión ──────────────────────────────────────────────
let desconectadoDesde = Date.now();
let avisoDesconexion = false;
async function vigilarConexion() {
    if (isConnected || avisoDesconexion || Date.now() - desconectadoDesde < cfg.conexion.avisoMin * 60 * 1000) return;
    avisoDesconexion = true;
    const pagina = process.env.RAILWAY_PUBLIC_DOMAIN ? 'https://' + process.env.RAILWAY_PUBLIC_DOMAIN : 'la página del bot';
    console.log('🚨 Sin conexión a WhatsApp hace más de ' + cfg.conexion.avisoMin + ' min');
    await ia.notificar('Invitartes: el bot esta desconectado', 'El bot lleva más de ' + cfg.conexion.avisoMin + ' minutos sin conexión a WhatsApp y no está respondiendo.\n' +
        (qrCodeData ? 'Hay que escanear el QR en ' : 'Revise ') + pagina);
}
// ── Mensajes que no llegaron normalmente ───────────────────────────────────
const idsLeidos = new Set();      // mensajes de clientes cuyo contenido sí llegó
const idsAtendidos = new Set();   // mensajes de clientes ya procesados (no repetir)
const ultimoDelDueno = new Map(); // jid -> hora (ms) del último mensaje que escribió el dueño
const enEsperaReconexion = new Map();
const avisosIlegibles = new Map();
function agregarId(set, id) { set.add(id); if (set.size > 5000) set.delete(set.values().next().value); }
const horaMensaje = (m) => Number(m.messageTimestamp || 0) * 1000 || Date.now();
const esReciente = (m) => Date.now() - horaMensaje(m) < cfg.conexion.maxHorasAtrasado * 60 * 60 * 1000;
// WhatsApp entrega así lo que escribieron mientras el bot estaba sin conexión. Se junta unos segundos
// por si detrás viene la respuesta del dueño; si él ya contestó, el bot no interviene.
function guardarAtrasado(jid, message) {
    let p = enEsperaReconexion.get(jid);
    if (!p) {
        p = [];
        enEsperaReconexion.set(jid, p);
        setTimeout(() => {
            enEsperaReconexion.delete(jid);
            const sinRespuesta = p.filter(m => horaMensaje(m) > (ultimoDelDueno.get(jid) || 0));
            if (!sinRespuesta.length) return;
            console.log('📬 ' + sinRespuesta.length + ' mensaje(s) recibidos sin conexión: ' + jid);
            manejarUpsert({ messages: sinRespuesta, type: 'notify' }).catch(err => console.error('❌ atrasados:', err.message));
        }, cfg.conexion.esperaAtrasadosSeg * 1000);
    }
    p.push(message);
}
// Llegó un mensaje sin contenido legible (pasa con los que vienen de anuncios de Meta). Baileys se lo pide de
// nuevo al celular; si no llega, se avisa al dueño para que el cliente no se quede sin respuesta.
function vigilarIlegible(jid, message) {
    console.log('🔒 Mensaje sin contenido de ' + jid + ' (' + (message.messageStubParameters?.[0] || '?') + '), se pidió de nuevo');
    setTimeout(() => {
        if (idsLeidos.has(message.key.id) || (ultimoDelDueno.get(jid) || 0) >= horaMensaje(message)) return;
        if (Date.now() - (avisosIlegibles.get(jid) || 0) < 60 * 60 * 1000) return;
        avisosIlegibles.set(jid, Date.now());
        console.log('🚨 No se pudo leer el mensaje de ' + jid);
        const alt = [jid, message.key.remoteJidAlt].find(j => j?.endsWith('@s.whatsapp.net'));
        const quien = (message.pushName || 'Un cliente') + (alt ? ' (+' + soloNumero(alt) + ')' : '');
        ia.notificar('Invitartes: responda este chat', quien + ' escribió y el bot no pudo leer el mensaje. Respóndale desde su celular, por favor.', alt ? soloNumero(alt) : undefined);
    }, cfg.conexion.esperaIlegibleSeg * 1000);
}
async function startBot() {
    try { await baileysListo; await iniciarSocket(); } catch (err) {
        console.error('\u274c No se pudo iniciar WhatsApp, reintento en 10 s:', err.message);
        setTimeout(startBot, 10000);
    }
}
async function iniciarSocket() {
    respaldarSesionV6();
    fs.mkdirSync(cfg.AUTH_DIR, { recursive: true });
    const { state, saveCreds } = await useMultiFileAuthState(cfg.AUTH_DIR);
    let version;
    try { ({ version } = await fetchLatestBaileysVersion()); } catch { version = undefined; }
    sock = makeWASocket({
        ...(version ? { version } : {}), auth: state,
        logger: pino({ level: 'silent' }),
        browser: ['Invitartes Bot', 'Chrome', '1.0.0'],
        generateHighQualityLinkPreview: true, // vista previa con la imagen del sobre (necesita link-preview-js y jimp)
        options: { timeout: 8000 },
        getMessage: async (key) => mensajesEnviados.get(key.id),
        shouldSyncHistoryMessage: (h) => h.syncType === proto.HistorySync.HistorySyncType.ON_DEMAND,
    });
    sock.ev.on('creds.update', saveCreds);
    sock.ev.on('connection.update', async (update) => {
        const { connection, lastDisconnect, qr } = update;
        if (qr) { qrCodeData = await QRCode.toDataURL(qr); isConnected = false; }
        if (connection === 'close') {
            if (isConnected) desconectadoDesde = Date.now();
            isConnected = false; qrCodeData = '';
            const codigo = lastDisconnect?.error?.output?.statusCode;
            console.log('\ud83d\udd0c Conexión cerrada (código ' + codigo + ': ' + (lastDisconnect?.error?.message || 'sin detalle') + ')');
            if (codigo === DisconnectReason.loggedOut) apartarSesionCerrada();
            setTimeout(startBot, 3000);
        }
        if (connection === 'open') { isConnected = true; avisoDesconexion = false; qrCodeData = ''; console.log('\u2705 Bot conectado!'); }
    });
    sock.ev.on('messages.upsert', manejarUpsert);
    sock.ev.on('messaging-history.set', alRecibirHistorial);
}
async function manejarUpsert({ messages, type }) {
    {
        if (type !== 'notify' && type !== 'append') return;
        for (const message of messages) {
            try {
                if (message.key.remoteJid?.endsWith('@g.us')) continue;
                if (message.key.remoteJid === 'status@broadcast' || message.key.remoteJid?.endsWith('@newsletter')) continue;
                // WhatsApp puede identificar el mismo chat por número o por LID: se usa el que ya tiene estado.
                const alterno = message.key.remoteJidAlt;
                const userId = alterno && !userStates.has(message.key.remoteJid) && userStates.has(alterno) ? alterno : message.key.remoteJid;
                const phone = userId ? userId.replace('@s.whatsapp.net', '') : '';
                const jidNumero = [message.key.remoteJid, alterno].find(j => j?.endsWith('@s.whatsapp.net'));
                if (jidNumero && jidNumero !== userId) {
                    telefonos.set(userId, soloNumero(jidNumero));
                    const est = userStates.get(userId);
                    if (est) est.telefono = soloNumero(jidNumero);
                }
                // Mensajes temporales, de una sola vista, etc. traen el contenido envuelto.
                if (message.message) message.message = normalizeMessageContent(message.message);
                // Chat del dueño (su propio número o el que recibe el resumen): no es un cliente.
                if (esChatDelDueno(userId)) {
                    if (idsPropios.has(message.key.id)) continue;
                    const t = (message.message?.conversation || message.message?.extendedTextMessage?.text || '').trim().toLowerCase();
                    if (t === 'resumen' && (type === 'notify' || message.key.fromMe)) enviarResumen(true).catch(err => console.error('❌ resumen:', err.message));
                    continue;
                }
                if (!message.key.fromMe) {
                    if (message.messageStubType === proto.WebMessageInfo.StubType.CIPHERTEXT && !message.message) {
                        if (esReciente(message)) vigilarIlegible(userId, message);
                        continue;
                    }
                    if (message.message) agregarId(idsLeidos, message.key.id);
                    if (idsAtendidos.has(message.key.id)) continue;
                }
                if (!message.key.fromMe && message.pushName) {
                    const est = userStates.get(userId);
                    if (est && est.nombre !== message.pushName) est.nombre = message.pushName;
                }
                if (message.key.fromMe) {
                    // Mensajes que mandó el propio bot o la IA: no son del dueño.
                    if (idsPropios.has(message.key.id)) continue;
                    if (message.message && !message.message.protocolMessage && !message.message.reactionMessage) {
                        ultimoDelDueno.set(userId, Math.max(ultimoDelDueno.get(userId) || 0, horaMensaje(message)));
                    }
                    // Mensajes viejos (sincronización al reconectar): se ignoran.
                    const tsMsg = Number(message.messageTimestamp || 0) * 1000;
                    if (tsMsg && Date.now() - tsMsg > 10 * 60 * 1000) continue;
                    if (message.message?.protocolMessage || message.message?.reactionMessage) continue;
                    // WhatsApp puede entregar varias veces el mismo mensaje del dueño, o primero sin contenido: se cuenta una vez.
                    const idDueno = message.key.id + (message.message ? '' : ':vacio');
                    if (idsAtendidos.has(idDueno)) continue;
                    agregarId(idsAtendidos, idDueno);
                    let e = userStates.get(userId);
                    if (!e) {
                        userStates.set(userId, {
                            paso: 'bienvenida', esEspanol: null, tipoEvento: null,
                            intentoMenu: 0, secuenciaCompleta: false,
                            respondioPostSecuencia: false, seguimiento1Enviado: false,
                            seguimiento2Enviado: false, seguimiento3Enviado: false,
                            seguimiento4Enviado: false, seguimiento7dEnviado: false,
                            duenoAtendio: true, conversacionLibre: false, faltaHistorial: true,
                            menuMapa: null, opcionesUsadas: [], intentoMenuB: 0, creado: Date.now()
                        });
                    } else { e.duenoAtendio = true; }
                    e = userStates.get(userId);
                    // El dueño escribió: se pausan la IA (unos minutos) y los seguimientos de este chat.
                    e.iaPausadaHasta = Date.now() + cfg.ia.esperaDuenoMin * 60 * 1000;
                    e.iaDue = null; e.retoma = null; e.pasadoACristopher = false;
                    e.segIA = null; e.sinSeguimientos = 'usted tomó la conversación';
                    const txtDueno = textoDeMensaje(message) || '[Mensaje]';
                    if (message.message) registrarHistorial(userId, 'dueno', txtDueno);
                    console.log('\ud83d\udc64 Due\u00f1o atendi\u00f3: ' + userId);
                    continue;
                }
                if (type !== 'notify') {
                    if (message.message && esReciente(message)) guardarAtrasado(userId, message);
                    continue;
                }
                if (message.message) agregarId(idsAtendidos, message.key.id);
                const m = message.message || {};
                const docEsArchivo = m.documentMessage && /^(application\/pdf|image\/(jpeg|png|webp))$/.test(m.documentMessage.mimetype || '');
                const mediaMsg = m.imageMessage || (docEsArchivo ? m.documentMessage : null);
                const messageText = (m.conversation || m.extendedTextMessage?.text || mediaMsg?.caption || '').trim();
                if (!messageText && !mediaMsg) continue;
                const msgNorm = normalizarNumero(messageText);
                console.log('\ud83d\udce9 ' + phone + ': "' + (messageText || '[archivo]') + '"');
                let estado = userStates.get(userId);
                // Guardar en el historial lo que escribe el cliente (lo usa la IA).
                if (estado) {
                    let extra;
                    if (mediaMsg && (estado.secuenciaCompleta || estado.duenoAtendio)) {
                        const idMedia = (message.key.id || String(Date.now())).replace(/[^A-Za-z0-9]/g, '');
                        if (await guardarMedia(message, idMedia)) extra = { media: idMedia, mediaTipo: mediaMsg.mimetype || 'image/jpeg' };
                    }
                    registrarHistorial(userId, 'cliente', messageText || (mediaMsg ? '[Archivo]' : ''), extra);
                    // Chat que empezó el dueño y el bot no conocía: se pide lo anterior mientras corre la espera.
                    if (estado.faltaHistorial) completarHistorial(message, userId, estado).catch(err => console.error('⚠️ Historial previo:', err.message));
                }
                if (!messageText) {
                    // Foto o PDF sin texto: solo interesa después del flujo (comprobantes).
                    if (estado && estado.secuenciaCompleta && !estado.duenoAtendio) {
                        estado.respondioPostSecuencia = true;
                        programarIA(userId, estado);
                    } else if (estado && estado.duenoAtendio) {
                        programarIA(userId, estado);
                    }
                    continue;
                }
                if (processingUsers.has(userId)) {
                    const elapsed = Date.now() - processingUsers.get(userId);
                    if (elapsed < 5 * 60 * 1000) {
                        if (estado && estado.paso === 'en_secuencia') estado.escribioDuranteSecuencia = true;
                        else if (estado && (estado.secuenciaCompleta || estado.duenoAtendio)) programarIA(userId, estado);
                        continue;
                    }
                    processingUsers.delete(userId);
                }
                // Con la conversación ya libre, "ASESOR" pasa el chat directo al dueño.
                if (estado && !estado.duenoAtendio && estado.conversacionLibre && /\basesor\b/i.test(messageText)) {
                    processingUsers.set(userId, Date.now());
                    await enviarMensajeAsesorSolicitado(userId, estado.esEspanol !== false);
                    continue;
                }
                if (estado && !estado.duenoAtendio && !estado.conversacionLibre && esKeywordAsesor(messageText)) {
                    processingUsers.set(userId, Date.now());
                    await enviarMensajeAsesorSolicitado(userId, estado.esEspanol !== false);
                    continue;
                }
                if (estado && !estado.duenoAtendio && messageText && esDeluxeVsElite(messageText)) {
                    processingUsers.set(userId, Date.now());
                    if (estado.secuenciaCompleta) estado.respondioPostSecuencia = true;
                    await responderDeluxeVsElite(userId);
                    processingUsers.delete(userId);
                    continue;
                }
                if (estado && !estado.duenoAtendio && messageText && /^apartar$/i.test(messageText.trim())) {
                    processingUsers.set(userId, Date.now());
                    if (estado.secuenciaCompleta) estado.respondioPostSecuencia = true;
                    await sendText(userId,
                        '\u00a1Qu\u00e9 emoci\u00f3n! \ud83c\udf89 Vamos a dejar lista su invitaci\u00f3n.\n\n' +
                        '*1\ufe0f\u20e3 Complete este formulario:*\n' +
                        '\ud83d\udcdd https://invitartes.com/plataforma-administracion-eventos/\n' +
                        '_(No es necesario llenarlo todo ahora. Lo m\u00e1s importante es la crom\u00e1tica o tem\u00e1tica; el resto nos lo puede pasar despu\u00e9s.)_\n\n' +
                        (esMexico(phone) ? '*2\ufe0f\u20e3 Aparte con un abono:*\n' + getDatosBancarios(phone, true) + '\n\n'
                            : '*2\ufe0f\u20e3 Aparte con un abono de $10:*\n' + getDatosBancarios(phone, true) + '\n\n') +
                        '\ud83d\udcf8 Cuando haga el abono, env\u00ednos aqu\u00ed la foto del comprobante.\n\n' +
                        'El saldo restante lo cancela al momento de la entrega. \u2728\n' +
                        '\ud83d\udee1\ufe0f Y recuerde: si no le encanta, le devolvemos su dinero.'
                    );
                    await sleep(1000);
                    await sendText(userId, 'Si tiene alguna pregunta, por favor com\u00e9ntenos, estamos para servirle \u2728');
                    processingUsers.delete(userId);
                    continue;
                }
                if (estado && !estado.duenoAtendio && messageText && /^paquetes?$/i.test(messageText.trim())) {
                    processingUsers.set(userId, Date.now());
                    if (estado.secuenciaCompleta) estado.respondioPostSecuencia = true;
                    const pkRec = estado.paqueteRecomendado || null;
                    let pkText = '\ud83c\udf81 *Nuestros Paquetes*\nTodas nuestras invitaciones son completamente personalizadas \ud83c\udfa8\n\n' +
                        '*ESSENTIAL* \u2014 $85\nBasado en plantilla, una sola invitaci\u00f3n para todos, sencillo y bonito.\n\n' +
                        '*DELUXE* \u2014 $105\nDise\u00f1o con nombre y n\u00famero de pases personalizados + 4 fotos + m\u00fasica y plataforma de env\u00edos.\n\n' +
                        '*\u00c9LITE* \u2014 $130 \ud83d\udc51\nTodo lo del Deluxe + invitaciones ilimitadas + hasta 20 fotos + iconos animados, animaciones premium, fecha m\u00e1xima de confirmaci\u00f3n y m\u00e1s.\n\n' +
                        '*\u00c9LITE PLUS* \u2014 $150 \ud83d\udc51\u2b50\nTodo lo del \u00c9lite + P\u00e1gina de Fotograf\u00edas Premium con QR para las mesas.';
                    if (pkRec) pkText += '\n\n\u2b50 *Este es el que le recomendamos: ' + pkRec + '*';
                    await sendText(userId, localizarPrecios(pkText, phone));
                    processingUsers.delete(userId);
                    continue;
                }
                if (!estado && verificandoNuevo.has(userId)) {
                    // Sigue escribiendo mientras se revisa si ya había conversación.
                    verificandoNuevo.get(userId).push(messageText);
                    continue;
                }
                if (!estado && cfg.historialPrevio.activo && !esChatDelDueno(userId)) {
                    verificandoNuevo.set(userId, []);
                    let previos = null;
                    try { previos = await buscarHistorialPrevio(message, userId); }
                    catch (err) { console.error('⚠️ Historial previo:', err.message); }
                    const extras = verificandoNuevo.get(userId) || [];
                    verificandoNuevo.delete(userId);
                    estado = userStates.get(userId);
                    if (!estado && previos) {
                        // Cliente antiguo: sin menú de bienvenida; la IA tiene la conversación de contexto.
                        userStates.set(userId, {
                            paso: 'libre', esEspanol: true, tipoEvento: null,
                            intentoMenu: 0, secuenciaCompleta: true,
                            respondioPostSecuencia: true, seguimiento1Enviado: true,
                            seguimiento2Enviado: true, seguimiento3Enviado: true,
                            seguimiento4Enviado: true, seguimiento7dEnviado: true,
                            duenoAtendio: true, conversacionLibre: true, clienteAntiguo: true,
                            menuMapa: null, opcionesUsadas: [], intentoMenuB: 0, creado: Date.now(),
                            historial: previos.slice(-cfg.ia.maxHistorial),
                        });
                        estado = userStates.get(userId);
                        if (message.pushName) estado.nombre = message.pushName;
                        registrarHistorial(userId, 'cliente', messageText);
                        for (const t of extras) registrarHistorial(userId, 'cliente', t);
                        programarIA(userId, estado);
                        console.log('📜 Cliente antiguo (' + previos.length + ' mensajes previos): ' + userId);
                        await ia.notificar('Invitartes: escribió un cliente antiguo', '📱 +' + phone + (estado.nombre ? ' (' + estado.nombre + ')' : '') +
                            '\n"' + messageText.slice(0, 200) + '"\n\n' + 'No se le mandó el menú. La IA le responde con el contexto de la conversación si usted no lo hace en ' + (esperaAlDueno(estado) ? cfg.ia.esperaDuenoMin : cfg.ia.esperaMin) + ' min.', phone);
                        continue;
                    }
                    if (estado) continue; // otro mensaje ya lo atendió
                }
                if (!estado) {
                    processingUsers.set(userId, Date.now());
                    clienteContador++;
                    userStates.set(userId, {
                        paso: 'bienvenida', esEspanol: null, tipoEvento: null,
                        intentoMenu: 0, secuenciaCompleta: false,
                        respondioPostSecuencia: false, seguimiento1Enviado: false,
                        seguimiento2Enviado: false, seguimiento3Enviado: false,
                        seguimiento4Enviado: false, seguimiento7dEnviado: false,
                        duenoAtendio: false, conversacionLibre: false,
                        menuMapa: null, opcionesUsadas: [], intentoMenuB: 0, creado: Date.now()
                    });
                    estado = userStates.get(userId);
                    if (message.pushName) estado.nombre = message.pushName;
                    registrarHistorial(userId, 'cliente', messageText);
                    console.log('\ud83c\udd95 Cliente #' + clienteContador + ' | ' + phone);
                    if (iaEncendida() && alianzas.hablaDeAlianza(messageText)) {
                        // Un negocio que pregunta por una alianza: sin menú de clientes, lo atiende la IA.
                        Object.assign(estado, { paso: 'libre', esEspanol: true, secuenciaCompleta: true, respondioPostSecuencia: true, conversacionLibre: true });
                        processingUsers.delete(userId);
                        programarIA(userId, estado);
                        continue;
                    }
                    if (esKeywordGuia(messageText)) {
                        estado.paso = 'guia_segmento';
                        enviarGuiaGratuita(userId, true).catch(console.error);
                        continue;
                    }
                    if (esAngloparlante(phone)) {
                        estado.paso = 'pregunta_idioma';
                        enviarPreguntaIdioma(userId).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    } else {
                        enviarBienvenida(userId).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    }
                    continue;
                }
                if (estado.duenoAtendio) { programarIA(userId, estado); continue; }
                if (estado.paso === 'bienvenida' && esKeywordGuia(messageText)) {
                    processingUsers.set(userId, Date.now());
                    estado.paso = 'guia_segmento';
                    enviarGuiaGratuita(userId, estado.esEspanol !== false).catch(console.error);
                    processingUsers.delete(userId); continue;
                }
                if (estado.paso === 'pregunta_idioma') {
                    if (msgNorm === '1') {
                        processingUsers.set(userId, Date.now());
                        estado.esEspanol = true; estado.paso = 'bienvenida';
                        enviarBienvenida(userId).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    } else if (msgNorm === '2') {
                        processingUsers.set(userId, Date.now());
                        estado.esEspanol = false; estado.paso = 'bienvenida_en';
                        enviarBienvenidaIngles(userId).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    } else if (iaAtiendeFueraDeMenu(userId, estado)) {
                    } else {
                        processingUsers.set(userId, Date.now());
                        enviarPreguntaIdioma(userId).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    }
                    continue;
                }
                if (estado.paso === 'bienvenida_en') {
                    const opciones = { '1': 'boda', '2': 'xv', '3': 'otro' };
                    if (opciones[msgNorm]) {
                        processingUsers.set(userId, Date.now()); estado.paso = 'en_secuencia';
                        const t = opciones[msgNorm];
                        enviarSecuencia(userId, false, t, phone).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    } else if (msgNorm === '4' && ia.navidadVigente(Date.now())) {
                        processingUsers.set(userId, Date.now());
                        estado.paso = 'en_secuencia'; estado.esNavidad = true;
                        enviarSecuencia(userId, false, 'otro', phone).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    } else if (iaAtiendeFueraDeMenu(userId, estado)) {
                    } else {
                        processingUsers.set(userId, Date.now());
                        enviarBienvenidaIngles(userId).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    }
                    continue;
                }
                if (estado.paso === 'guia_segmento') {
                    const mapa = { '1': 'boda', '2': 'xv', '3': 'otro' };
                    const tipo = mapa[msgNorm];
                    if (tipo) {
                        processingUsers.set(userId, Date.now());
                        estado.tipoEvento = tipo; estado.paso = 'guia_puente';
                        enviarPuenteEmocional(userId, tipo, estado.esEspanol !== false).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    } else iaAtiendeFueraDeMenu(userId, estado);
                    continue;
                }
                if (estado.paso === 'guia_permiso') {
                    if (msgNorm === '1') {
                        processingUsers.set(userId, Date.now()); estado.paso = 'en_secuencia';
                        enviarFlujoPaquetes(userId, estado.esEspanol !== false, estado.tipoEvento || 'boda', phone).catch(err => console.error(err.message)).finally(() => processingUsers.delete(userId));
                    } else if (msgNorm === '2') {
                        await sendText(userId, '\u00a1Perfecto! Disfruta la gu\u00eda y si m\u00e1s adelante necesitas algo, aqu\u00ed estamos. \ud83d\udc9b');
                        estado.conversacionLibre = true; estado.paso = 'libre';
                    } else iaAtiendeFueraDeMenu(userId, estado);
                    continue;
                }
                if (estado.paso === 'flujoB_menu') {
                    if (estado.menuMapa && estado.menuMapa.find(o => o.num === msgNorm)) {
                        estado.intentoMenuB = 0;
                        await manejarOpcionMenuB(userId, msgNorm, estado.esEspanol !== false, phone);
                    } else if (iaAtiendeFueraDeMenu(userId, estado)) {
                    } else {
                        estado.intentoMenuB = (estado.intentoMenuB || 0) + 1;
                        if (estado.intentoMenuB === 1) {
                            processingUsers.set(userId, Date.now());
                            const menu = getMenuPostPaquetes(estado.opcionesUsadas || [], estado.esEspanol !== false);
                            await sendText(userId, menu.texto); processingUsers.delete(userId);
                        } else {
                            processingUsers.set(userId, Date.now());
                            await enviarMensajeAsesorFinal(userId);
                        }
                    }
                    continue;
                }
                if (estado.paso && estado.paso.startsWith('quiz_')) {
                    processingUsers.set(userId, Date.now());
                    if (estado.paso === 'quiz_menu') {
                        await manejarQuizMenu(userId, messageText || '');
                    } else if (estado.paso === 'quiz_menu2') {
                        await manejarQuizMenu2(userId, messageText || '');
                    } else {
                        await manejarQuiz(userId, messageText || '');
                    }
                    processingUsers.delete(userId);
                    continue;
                }
                if (estado.paso === 'bienvenida' && iaEncendida() && alianzas.hablaDeAlianza(messageText)) {
                    estado.esEspanol = true;
                    programarIA(userId, estado);
                    continue;
                }
                if (estado.paso === 'bienvenida') {
                    const opciones = { '1': 'xv', '2': 'boda', '3': 'otro' };
                    const elegida = opciones[msgNorm] || opcionDeTexto(messageText);
                    if (elegida) {
                        processingUsers.set(userId, Date.now());
                        estado.esEspanol = true; estado.paso = 'en_secuencia';
                        const t = elegida;
                        if (t === 'xv') enviarSecuenciaXV(userId, phone).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                        else enviarSecuencia(userId, true, t, phone).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    } else if (msgNorm === '4' && ia.navidadVigente(Date.now())) {
                        processingUsers.set(userId, Date.now());
                        estado.esEspanol = true; estado.paso = 'en_secuencia'; estado.esNavidad = true;
                        enviarSecuencia(userId, true, 'otro', phone).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    } else if (iaAtiendeFueraDeMenu(userId, estado)) {
                    } else {
                        estado.intentoMenu = (estado.intentoMenu || 0) + 1;
                        processingUsers.set(userId, Date.now());
                        if (estado.intentoMenu === 1) enviarMenuRepetido(userId).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                        else enviarMensajeAsesorFinal(userId).catch(err => { console.error(err.message); processingUsers.delete(userId); });
                    }
                    continue;
                }
                if (estado.secuenciaCompleta && estado.paso !== 'flujoB_menu') { estado.respondioPostSecuencia = true; programarIA(userId, estado); continue; }
                if (estado.conversacionLibre || estado.paso === 'libre') { programarIA(userId, estado); continue; }
            } catch (err) { console.error('\u274c Error handler:', err.message); }
        }
    }
}
app.get('/', async (req, res) => {
    if (isConnected) {
        res.send('<!DOCTYPE html><html><head><meta charset="UTF-8"><title>Bot</title><style>body{font-family:system-ui;background:linear-gradient(135deg,#667eea,#764ba2);min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0}.c{background:white;padding:3rem;border-radius:20px;text-align:center}h1{color:#667eea}.s{background:#d4edda;color:#155724;padding:1rem;border-radius:10px}</style></head><body><div class="c"><h1>\u2705 Bot Conectado</h1><div class="s"><h2>\ud83c\udf89 Funcionando correctamente</h2></div></div></body></html>');
    } else if (qrCodeData) {
        res.send('<!DOCTYPE html><html><head><meta charset="UTF-8"><meta http-equiv="refresh" content="5"><title>Conectar</title><style>body{font-family:system-ui;background:linear-gradient(135deg,#667eea,#764ba2);min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0}.c{background:white;padding:2rem;border-radius:20px;text-align:center;max-width:500px}h1{color:#667eea}img{max-width:280px}</style></head><body><div class="c"><h1>\ud83d\udcf1 Conectar WhatsApp</h1><img src="' + qrCodeData + '" alt="QR"><p>Se actualiza cada 5 segundos</p></div></body></html>');
    } else {
        res.send('<!DOCTYPE html><html><head><meta charset="UTF-8"><meta http-equiv="refresh" content="3"><title>Iniciando</title><style>body{font-family:system-ui;background:linear-gradient(135deg,#667eea,#764ba2);min-height:100vh;display:flex;align-items:center;justify-content:center;margin:0}.c{background:white;padding:3rem;border-radius:20px;text-align:center}.l{border:6px solid #f3f3f3;border-top:6px solid #667eea;border-radius:50%;width:50px;height:50px;animation:spin 1s linear infinite;margin:0 auto 20px}@keyframes spin{100%{transform:rotate(360deg)}}h1{color:#667eea}</style></head><body><div class="c"><div class="l"></div><h1>\u23f3 Iniciando...</h1></div></body></html>');
    }
});
app.get('/health', (req, res) => {
    res.json({ status: 'ok', connected: isConnected, clienteContador, ia: cfg.ia.activa && !!process.env.ANTHROPIC_API_KEY, chats: userStates.size });
});
if (require.main === module) {
    cargarEstado();
    app.listen(PORT, '0.0.0.0', () => {
        console.log('\n\ud83e\udd16 INVITARTES BOT v9.0 (IA con Claude + estado persistente)');
        console.log('\ud83c\udf10 Puerto: ' + PORT + ' | Datos: ' + cfg.DATA_DIR + ' | Sesi\u00f3n: ' + cfg.AUTH_DIR);
        console.log('\ud83e\udde0 IA: ' + (cfg.ia.activa && process.env.ANTHROPIC_API_KEY ? 'activa (' + cfg.ia.modelo + ')' : 'apagada (falta ANTHROPIC_API_KEY o IA_ACTIVA=0)') + ' | ntfy: ' + (cfg.ntfy.canal ? 's\u00ed' : 'no'));
        startBot();
        setInterval(() => { vigilarConexion().catch(err => console.error('❌ conexión:', err.message)); }, 60 * 1000);
        setInterval(() => { tickProgramador().catch(err => console.error('\u274c tick:', err.message)); }, 20 * 1000);
    });
}
process.on('SIGTERM', () => { store.guardarAhora(); process.exit(0); });

// Para el simulador de pruebas (test/simulador.js).
module.exports = {
    _test: {
        userStates, processingUsers, idsPropios, cargarEstado, tickProgramador, programarIA, enviarResumen, enviarResumenNoche,
        getResumenInfo: () => resumenInfo,
        setSock: (s) => { sock = s; isConnected = true; },
        getContador: () => clienteContador,
        manejar: (...args) => manejarUpsert(...args),
        alRecibirHistorial,
        baileysListo,
        vigilarConexion,
        setDesconectado: (desde) => { isConnected = false; avisoDesconexion = false; desconectadoDesde = desde; },
        idsLeidos,
    },
};

// Evitar que errores no capturados maten el proceso
process.on('unhandledRejection', (reason) => {
    const msg = reason?.message || String(reason);
    console.log('⚠️ unhandledRejection (ignorado):', msg.slice(0, 120));
});
process.on('uncaughtException', (err) => {
    const msg = err?.message || String(err);
    console.log('⚠️ uncaughtException (ignorado):', msg.slice(0, 120));
});
