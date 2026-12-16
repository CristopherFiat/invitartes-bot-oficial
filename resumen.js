// Resumen matutino: cada mañana le cuenta a Cristopher por WhatsApp qué pasó desde el último resumen:
// cuántas personas escribieron, qué les contestó la IA, en qué quedó cada chat y si alguien pagó.
const cfg = require('./config');
const ia = require('./ia');

const UNA_HORA = 60 * 60 * 1000;
const NOMBRE_EVENTO = { boda: 'Boda', xv: 'XV años', otro: 'Otro evento' };

function hhmm(ts) {
    const { h, m } = ia.horaEcuador(ts);
    return String(h).padStart(2, '0') + ':' + String(m).padStart(2, '0');
}
function diaEC(ts) {
    const { y, mes, dia } = ia.horaEcuador(ts);
    return `${y}-${String(mes + 1).padStart(2, '0')}-${String(dia).padStart(2, '0')}`;
}
// Momento de hoy (hora de Ecuador) en que toca el resumen.
function marcaDeHoy(ts) {
    const { y, mes, dia } = ia.horaEcuador(ts);
    return Date.UTC(y, mes, dia, cfg.resumen.hora, cfg.resumen.minuto, 0) + 5 * UNA_HORA;
}

// ── Datos de cada chat con actividad en la ventana ─────────────────────────
function recolectar(userStates, desde, hasta) {
    const chats = [];
    for (const [jid, e] of userStates) {
        const hist = (e.historial || []).filter(h => h.ts >= desde && h.ts < hasta);
        const delCliente = hist.filter(h => h.rol === 'cliente');
        if (!delCliente.length) continue; // solo cuentan los chats donde escribió un cliente
        const comprobantes = (e.comprobantes || []).filter(c => c.ts >= desde && c.ts < hasta);
        const ultimo = hist[hist.length - 1];
        let quedo;
        if (comprobantes.length) quedo = 'pago';
        else if (e.pasado && e.pasado.ts >= desde && e.pasado.ts < hasta && !hist.some(h => h.rol === 'dueno' && h.ts > e.pasado.ts)) quedo = 'te_espera';
        else if (ultimo.rol === 'cliente') quedo = 'sin_respuesta';
        else quedo = 'respondido';
        chats.push({
            jid,
            telefono: jid.replace(/@.*/, ''),
            nombre: e.nombre || '',
            nuevo: !!(e.creado && e.creado >= desde) || (e.historial || [])[0]?.ts >= desde,
            evento: (NOMBRE_EVENTO[e.tipoEvento] || '') + (e.esNavidad ? ' (navideña)' : ''),
            mensajesCliente: delCliente.length,
            respuestasIA: hist.filter(h => h.rol === 'ia').length,
            respuestasDueno: hist.filter(h => h.rol === 'dueno').length,
            comprobantes,
            motivoPasado: quedo === 'te_espera' ? e.pasado.motivo : '',
            quedo,
            primerMensaje: delCliente[0].ts,
            hist,
        });
    }
    return chats.sort((a, b) => a.primerMensaje - b.primerMensaje);
}

function nombreCorto(c) {
    return (c.nombre ? c.nombre + ' ' : '') + '(+' + c.telefono + ')';
}
const QUEDO = {
    pago: (c) => '💰 Mandó comprobante de ' + c.comprobantes.map(x => x.monto || '?').join(' y ') + (c.comprobantes.every(x => x.coincide) ? '' : ' (⚠️ el monto no coincide)') + '. Por verificar en el banco.',
    te_espera: (c) => '👉 Necesita que usted atienda el chat: ' + (c.motivoPasado || 'pidió hablar con usted') + '.',
    sin_respuesta: () => '👉 Su último mensaje quedó sin respuesta.',
    respondido: (c) => (c.respuestasIA || c.respuestasDueno ? 'Se le respondió' : 'Recibió la información automática') + ' y no volvió a escribir. 👉 Hacerle seguimiento.',
};
const PENDIENTE = {
    pago: (n) => 'verificar el pago de ' + n,
    te_espera: (n) => 'atender a ' + n,
    sin_respuesta: (n) => 'responder a ' + n,
    respondido: (n) => 'seguimiento a ' + n,
};

// Resumen sin IA: se usa si no hay ANTHROPIC_API_KEY o si Claude falla.
function textoBasico(chats, desde, hasta, noche) {
    const L = [];
    L.push(`*${noche ? 'Resumen del día' : 'Resumen de anoche'} (${hhmm(desde)} a ${hhmm(hasta)})*`);
    if (!chats.length) { L.push('• Nadie escribió. 😴'); return L.join('\n'); }
    const nuevos = chats.filter(c => c.nuevo).length;
    L.push('• ' + chats.length + (chats.length === 1 ? ' persona escribió' : ' personas escribieron') + (nuevos ? ` (${nuevos} ${nuevos === 1 ? 'nueva' : 'nuevas'})` : '') + '.');
    for (const c of chats) {
        const quien = c.nombre || ('+' + c.telefono);
        const extra = [c.evento, c.nombre ? '+' + c.telefono : ''].filter(Boolean).join(', ');
        const respondio = c.respuestasIA ? ` La IA le respondió ${c.respuestasIA} ${c.respuestasIA === 1 ? 'vez' : 'veces'}.` : '';
        L.push(`• *${quien}${extra ? ' (' + extra + ')' : ''}:* ${c.mensajesCliente} ${c.mensajesCliente === 1 ? 'mensaje' : 'mensajes'}.${respondio} ${QUEDO[c.quedo](c)}`);
    }
    const pagos = chats.filter(c => c.quedo === 'pago');
    L.push('');
    L.push(pagos.length
        ? `*Ventas:* ${pagos.length} ${pagos.length === 1 ? 'comprobante' : 'comprobantes'} por verificar (` + pagos.map(c => c.comprobantes.map(x => x.monto || '?').join(' + ')).join(', ') + ')'
        : '*Ventas:* ' + (noche ? 'ninguna hoy' : 'ninguna anoche'));
    const pend = chats.map(c => PENDIENTE[c.quedo](c.nombre || '+' + c.telefono));
    L.push('*Pendientes para ' + (noche ? 'mañana' : 'hoy') + ':* ' + pend.join(', ') + '.');
    return L.join('\n');
}

// ── Resumen redactado por Claude ───────────────────────────────────────────
const ROL = { cliente: 'Cliente', ia: 'IA', dueno: 'Cristopher', bot: 'Bot automático' };
function transcripcion(c, max = 25) {
    const lineas = [];
    let botSeguidos = 0;
    for (const h of c.hist) {
        if (h.rol === 'bot') { botSeguidos++; continue; }
        if (botSeguidos) { lineas.push(`[${botSeguidos} mensajes automáticos del bot: menú, paquetes, precios]`); botSeguidos = 0; }
        lineas.push(`${hhmm(h.ts)} ${ROL[h.rol] || h.rol}${h.seguimiento ? ' (seguimiento día ' + h.seguimiento + ')' : ''}: ${(h.texto || '').replace(/\s+/g, ' ').slice(0, 280)}`);
    }
    if (botSeguidos) lineas.push(`[${botSeguidos} mensajes automáticos del bot]`);
    return lineas.slice(-max).join('\n');
}

const SISTEMA_MANANA = `Usted escribe el resumen matutino del WhatsApp de Invitartes (invitaciones digitales, Loja, Ecuador) para su dueño, Cristopher.
Escriba en español, tratándolo de "usted". Formato de WhatsApp: *negrita* con un asterisco, viñetas con "•", sin títulos con #, sin tablas. Breve: que se lea en un minuto recién despertado.

Use exactamente esta estructura (es la que Cristopher aprobó):
*Resumen de anoche (HH:MM a HH:MM)*
• N personas escribieron (cuántas nuevas, si hay).
• *Nombre (tipo de evento, fecha del evento si la dijo):* qué quería, qué se le respondió (lo esencial, no copie mensajes), en qué quedó. Termine con ✅ si mandó comprobante, o con 👉 y lo que hay que hacer (hacerle seguimiento, necesita que usted la atienda, verificar el pago…).
(una viñeta por persona; si no hay nombre use el teléfono)

*Ventas:* cuántos comprobantes y por cuánto, y para qué paquete si se deduce. Un comprobante NO es un pago confirmado: escriba "comprobante de $X por verificar", nunca "pagó". Si nadie mandó comprobante: "ninguna anoche".
*Pendientes para hoy:* lista corta de a quién atender primero (verificar pagos, chats que lo esperan, preguntas sin respuesta, seguimientos).

Use solo los datos que se le dan. No invente nombres, fechas, montos ni paquetes.`;

const SISTEMA_NOCHE = SISTEMA_MANANA
    .replace('el resumen matutino', 'el resumen del final del día')
    .replace('recién despertado', 'al final del día')
    .replace('*Resumen de anoche (HH:MM a HH:MM)*', '*Resumen del día (HH:MM a HH:MM)*')
    .replace('"ninguna anoche"', '"ninguna hoy"')
    .replace('*Pendientes para hoy:*', '*Pendientes para mañana:*');
const SISTEMA = SISTEMA_MANANA;

async function textoConIA(chats, desde, hasta, noche) {
    const bloques = chats.slice(0, 30).map((c, i) => [
        `## Chat ${i + 1}: +${c.telefono}${c.nombre ? ' (' + c.nombre + ')' : ''}`,
        `Nuevo: ${c.nuevo ? 'sí' : 'no, ya había escrito antes'} · Evento elegido: ${c.evento || 'no eligió'} · Mensajes del cliente: ${c.mensajesCliente} · Respuestas de la IA: ${c.respuestasIA} · Respuestas de Cristopher: ${c.respuestasDueno}`,
        `Estado: ${QUEDO[c.quedo](c)}`,
        transcripcion(c),
    ].join('\n'));
    if (chats.length > 30) bloques.push(`(Y ${chats.length - 30} chats más que no caben: menciónelos solo como número.)`);
    const resp = await ia.getCliente().messages.create({
        model: cfg.ia.modelo,
        max_tokens: 3000,
        system: noche ? SISTEMA_NOCHE : SISTEMA_MANANA,
        output_config: { effort: 'low' },
        messages: [{
            role: 'user',
            content: `Periodo: desde ${ia.fechaLegible(desde)} hasta ${ia.fechaLegible(hasta)} (hora de Ecuador).\nTotal de personas que escribieron: ${chats.length}.\n\n${bloques.join('\n\n')}`,
        }],
    });
    const texto = resp.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
    if (!texto) throw new Error('resumen vacío');
    return texto;
}

async function generar(userStates, desde, hasta, usarIA, noche) {
    const chats = recolectar(userStates, desde, hasta);
    let texto = null, conIA = false;
    if (chats.length && usarIA) {
        try { texto = await textoConIA(chats, desde, hasta, noche); conIA = true; }
        catch (err) { console.error('⚠️ Resumen con IA falló, se envía el básico:', err.message); }
    }
    if (!texto) texto = textoBasico(chats, desde, hasta, noche);
    if (noche) texto += textoSeguimientos(userStates, desde, hasta);
    return { texto, chats, conIA };
}

// Seguimientos de la IA: los que salieron en el periodo y los programados para las próximas 24 h.
function textoSeguimientos(userStates, desde, hasta) {
    const enviados = [], proximos = [];
    for (const [jid, e] of userStates) {
        const quien = (e.nombre ? e.nombre + ' ' : '') + '(+' + jid.replace(/@.*/, '') + ')';
        for (const h of e.historial || []) if (h.seguimiento && h.ts >= desde && h.ts < hasta && h.rol === 'ia') enviados.push(`${quien}, día ${h.seguimiento}`);
        if (e.segIA && e.segIA.proximo < hasta + 24 * UNA_HORA) proximos.push(`${quien}, día ${e.segIA.dias[e.segIA.idx]} a las ${hhmm(e.segIA.proximo)}`);
    }
    return '\n\n*Seguimientos de la IA enviados hoy:* ' + (enviados.length ? enviados.join('; ') : 'ninguno') +
        '\n*Seguimientos programados para mañana:* ' + (proximos.length ? proximos.join('; ') : 'ninguno');
}

// ── Correo al terminar una atención de la IA ───────────────────────────────
const SISTEMA_ATENCION = `Usted le informa a Cristopher, dueño de Invitartes (invitaciones digitales, Loja, Ecuador), en qué quedó un cliente de WhatsApp que atendió el asistente con IA. Otra IA también lee este correo para decidir qué más hacer con el cliente, así que sea concreto. Escriba en español, de usted, en texto plano (sin markdown), con estas líneas (ponga "no se sabe" si no está en la conversación):
Cliente: nombre y lo que se sepa de él.
Evento: tipo, fecha, lugar y número de invitados.
Lo que quería y lo que se le respondió (lo esencial, incluidos modelos o colores que le gustaron).
Paquete que le interesa y su presupuesto.
Dudas u objeciones (precio, tiempo, desconfianza…).
Acuerdos: lo que se quedó en hacer y cuándo (escribirle en una fecha, una llamada, mandar algo, esperar su decisión).
En qué quedó: compró / mandó comprobante / lo está pensando / no le interesa / sin respuesta.
Probabilidad de compra: alta, media o baja, y por qué en pocas palabras.
Próximo paso: qué debería hacer Cristopher o qué conviene decirle en el siguiente seguimiento.
Use solo lo que está en la conversación. No invente.`;

async function textoAtencion(jid, e, desde, usarIA, final) {
    const hist = (e.historial || []).filter(h => h.ts >= desde);
    const todo = transcripcion({ hist: e.historial || [] }, 80); // el resumen mira toda la historia del cliente
    const c = { hist };
    const telefono = jid.replace(/@.*/, '');
    const conversacion = transcripcion(c, 60);
    let resumenIA = '';
    if (usarIA) {
        try {
            const resp = await ia.getCliente().messages.create({
                model: cfg.ia.modelo, max_tokens: 1000, system: SISTEMA_ATENCION, output_config: { effort: 'low' },
                messages: [{ role: 'user', content: `Cliente: +${telefono}${e.nombre ? ' (' + e.nombre + ')' : ''}. Evento elegido en el menú: ${NOMBRE_EVENTO[e.tipoEvento] || 'ninguno'}.${final ? ' Es el RESUMEN FINAL: ya se enviaron todos los seguimientos y el cliente no volvió a responder.' : ''}\n\nConversación completa con este cliente:\n${todo}` }],
            });
            resumenIA = resp.content.filter(b => b.type === 'text').map(b => b.text).join('').trim();
        } catch (err) { console.error('⚠️ Resumen de atención con IA falló:', err.message); }
    }
    const comps = (e.comprobantes || []).filter(x => x.ts >= desde);
    let estado;
    if (comps.length) estado = 'Mandó comprobante de ' + comps.map(x => x.monto || '?').join(' y ') + (comps.every(x => x.coincide) ? '' : ' (el monto no coincide)') + '. Por verificar en el banco.';
    else if (e.pasadoACristopher) estado = 'Necesita que usted lo atienda: ' + ((e.pasado && e.pasado.motivo) || 'la IA le pasó el chat') + '.';
    else if (hist.some(h => h.rol === 'dueno')) estado = 'Usted tomó la conversación.';
    else if (hist.length && hist[hist.length - 1].rol === 'cliente') estado = 'Su último mensaje quedó sin respuesta.';
    else estado = 'Respondido. El cliente no ha vuelto a escribir.';
    const seg = final ? 'Se enviaron todos los seguimientos (días ' + cfg.atencion.seguimientoDias.join(', ') + ') y no volvió a responder. No se le escribirá más.'
        : e.recontacto ? 'Pidió que le escribamos el ' + e.recontacto.fecha + (e.recontacto.motivo ? ' (' + e.recontacto.motivo + ')' : '') + '. Ese día le llega un correo y la IA le escribe.'
        : e.segIA ? 'Seguimientos de la IA programados: días ' + e.segIA.dias.slice(e.segIA.idx).join(', ') + ' (el próximo ' + ia.fechaLegible(e.segIA.proximo) + ').'
        : (e.sinSeguimientos ? 'Sin seguimientos: ' + e.sinSeguimientos + '.' : 'Sin seguimientos programados.');
    const quien = (e.nombre ? e.nombre + ' ' : '') + '(+' + telefono + ')';
    const asunto = `Invitartes · ${final ? 'Resumen final del cliente' : 'Chat atendido por la IA'}: ${quien}${NOMBRE_EVENTO[e.tipoEvento] ? ' · ' + NOMBRE_EVENTO[e.tipoEvento] : ''}`;
    const cuerpo = [
        (resumenIA ? resumenIA + '\n' : ''),
        'Estado: ' + estado,
        seg,
        'WhatsApp: https://wa.me/' + telefono,
        '',
        '──────────',
        'CONVERSACIÓN (' + ia.fechaLegible(desde) + ' en adelante, hora de Ecuador)',
        conversacion,
    ].join('\n');
    return { asunto, cuerpo, estado };
}

// ¿Toca enviar el resumen ahora? info = { ultimoDia } persistido en state.json.
function toca(info, ahora) {
    if (!cfg.resumen.activo) return false;
    if (ahora < marcaDeHoy(ahora)) return false;
    return info.ultimoDia !== diaEC(ahora);
}
// Ventana: desde las 18:00 (RESUMEN_DESDE) del día anterior hasta ahora.
function ventana(ahora) {
    const { y, mes, dia } = ia.horaEcuador(ahora);
    let desde = Date.UTC(y, mes, dia, cfg.resumen.desdeHora, 0, 0) + 5 * UNA_HORA;
    if (desde > ahora - UNA_HORA) desde -= 24 * UNA_HORA;
    return { desde, hasta: ahora };
}

// Correo con Resend (API por HTTPS). Sin dominio propio, Resend solo deja enviar al correo de la cuenta,
// que es justo el caso: el resumen va al correo de Cristopher.
async function enviarEmail(asunto, texto, adjuntos) {
    const r = cfg.resumen;
    if (!r.email) return false;
    if (!r.resendKey) { console.log('📧 (sin RESEND_API_KEY) no se envió el correo del resumen'); return false; }
    const res = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { 'Authorization': 'Bearer ' + r.resendKey, 'Content-Type': 'application/json' },
        body: JSON.stringify({ from: r.emailDe, to: r.email.split(',').map(x => x.trim()), subject: asunto, text: texto, ...(adjuntos && adjuntos.length ? { attachments: adjuntos } : {}) }),
    });
    if (!res.ok) throw new Error('Resend ' + res.status + ': ' + (await res.text()).slice(0, 200));
    return true;
}
// Seguimiento que el cliente pidió para una fecha: correo al agendarlo (con evento de calendario) y el mismo día.
function enlaceCalendario(quien, phone, rc) {
    const d = rc.fecha.replace(/-/g, '');
    const fin = new Date(Date.UTC(+rc.fecha.slice(0, 4), +rc.fecha.slice(5, 7) - 1, +rc.fecha.slice(8, 10) + 1)).toISOString().slice(0, 10).replace(/-/g, '');
    return 'https://calendar.google.com/calendar/render?action=TEMPLATE&text=' + encodeURIComponent('Seguimiento Invitartes: ' + quien) +
        '&dates=' + d + '/' + fin + '&details=' + encodeURIComponent((rc.motivo ? rc.motivo + '\n' : '') + 'WhatsApp: https://wa.me/' + phone);
}
function icsRecontacto(quien, phone, rc) {
    const d = rc.fecha.replace(/-/g, '');
    const fin = new Date(Date.UTC(+rc.fecha.slice(0, 4), +rc.fecha.slice(5, 7) - 1, +rc.fecha.slice(8, 10) + 1)).toISOString().slice(0, 10).replace(/-/g, '');
    const esc = (t) => String(t).replace(/[\\;,]/g, m => '\\' + m).replace(/\n/g, '\\n');
    const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Invitartes//Bot//ES', 'METHOD:PUBLISH', 'BEGIN:VEVENT',
        'UID:' + phone + '-' + d + '@invitartes', 'DTSTAMP:' + new Date().toISOString().replace(/[-:]/g, '').slice(0, 15) + 'Z',
        'DTSTART;VALUE=DATE:' + d, 'DTEND;VALUE=DATE:' + fin,
        'SUMMARY:' + esc('Seguimiento Invitartes: ' + quien),
        'DESCRIPTION:' + esc((rc.motivo ? rc.motivo + '\n' : '') + 'WhatsApp: https://wa.me/' + phone),
        'BEGIN:VALARM', 'TRIGGER:PT9H', 'ACTION:DISPLAY', 'DESCRIPTION:Seguimiento Invitartes', 'END:VALARM',
        'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
    return { filename: 'seguimiento-' + rc.fecha + '.ics', content: Buffer.from(ics).toString('base64') };
}
function textoRecontacto(quien, phone, e, alAgendar, iaEscribe) {
    const rc = e.recontacto;
    const L = [];
    if (alAgendar) {
        L.push(quien + ' pidió que le escribamos el ' + rc.fecha + '.', rc.motivo ? 'Lo que dijo: ' + rc.motivo : '', '',
            'Ese día a las 10:00 le llega un correo y la IA le escribe al cliente (salvo que usted haya tomado el chat).',
            'Hasta entonces no se le envían otros seguimientos.', '',
            'Agregarlo a Google Calendar: ' + enlaceCalendario(quien, phone, rc), '(También va adjunto el evento .ics.)');
    } else {
        L.push('Hoy toca hacerle seguimiento a ' + quien + '.', rc.motivo ? 'Lo que dijo: ' + rc.motivo : '',
            iaEscribe ? 'La IA le escribe ahora un mensaje para retomar. Si responde, la conversación sigue como siempre.' : 'La IA no le escribe porque usted atiende este chat: escríbale usted.');
    }
    L.push('WhatsApp: https://wa.me/' + phone, '', '──────────', 'Conversación:', transcripcion({ hist: (e.historial || []).slice(-20) }));
    return L.filter((x, i) => x !== '' || i > 0).join('\n');
}
// El correo lleva el resumen y, debajo, el detalle por chat en un formato fijo (fácil de leer para otra IA).
function textoEmail(texto, chats, desde, hasta) {
    const L = [texto.replace(/\*/g, ''), '', '──────────', 'DETALLE POR CHAT (' + ia.fechaLegible(desde) + ' a ' + ia.fechaLegible(hasta) + ', hora de Ecuador)'];
    chats.forEach((c, i) => {
        L.push('', `${i + 1}. +${c.telefono}${c.nombre ? ' · ' + c.nombre : ''}${c.evento ? ' · ' + c.evento : ''}`);
        L.push('   Estado: ' + QUEDO[c.quedo](c) + ' · WhatsApp: https://wa.me/' + c.telefono);
        for (const lin of transcripcion(c).split('\n')) L.push('   ' + lin);
    });
    return L.join('\n');
}

// ¿Toca el resumen del final del día? Solo por correo.
function marcaNoche(ts) {
    const { y, mes, dia } = ia.horaEcuador(ts);
    return Date.UTC(y, mes, dia, cfg.resumen.horaNoche, cfg.resumen.minutoNoche, 0) + 5 * UNA_HORA;
}
function tocaNoche(info, ahora) {
    if (!cfg.resumen.activo || !cfg.resumen.email) return false;
    if (ahora < marcaNoche(ahora)) return false;
    return info.ultimoDiaNoche !== diaEC(ahora);
}
// Ventana del día: desde la hora del resumen de la mañana (7:00) hasta ahora.
function ventanaDia(ahora) { return { desde: marcaDeHoy(ahora), hasta: ahora }; }

module.exports = { icsRecontacto, textoRecontacto, textoAtencion, tocaNoche, ventanaDia, marcaNoche, textoSeguimientos, enviarEmail, textoEmail, recolectar, textoBasico, generar, toca, ventana, diaEC, marcaDeHoy, SISTEMA };
