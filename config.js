// Configuración del bot y de la IA.
// Todo lo que cambia seguido (tiempos, horario, precios, bancos) vive aquí o en variables de entorno de Railway.
const path = require('path');

const num = (v, d) => (v !== undefined && v !== '' && !isNaN(Number(v)) ? Number(v) : d);

// En Railway: volumen montado en /data y DATA_DIR=/data. Sin volumen, todo queda junto a bot.js como antes.
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, 'data');
const AUTH_DIR = process.env.AUTH_DIR ||
    ((process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH) ? path.join(DATA_DIR, 'auth_info') : path.join(__dirname, 'auth_info'));

// Horario "0-24" => responde a toda hora. "8-24" => de 8:00 a medianoche (hora de Ecuador).
const [horaIni, horaFin] = (process.env.IA_HORARIO || '0-24').split('-').map(Number);

module.exports = {
    DATA_DIR,
    AUTH_DIR,

    ia: {
        activa: process.env.IA_ACTIVA !== '0',
        modelo: process.env.IA_MODELO || 'claude-haiku-5-5',
        esperaMin: num(process.env.IA_ESPERA_MIN, 1),          // minutos sin respuesta antes de que conteste la IA
        esperaDuenoMin: num(process.env.IA_ESPERA_DUENO_MIN, 10), // en un chat que lleva usted: minutos que la IA le deja para contestar
        horaInicio: horaIni,                                   // 0
        horaFin: isNaN(horaFin) ? 24 : horaFin,                // 24 = medianoche
        horaSoloResponder: num(process.env.IA_HORA_SOLO_RESPONDER, 22), // desde esta hora no empuja el cierre
        horaFinNoche: 8,                                       // hasta esta hora sigue siendo noche: responde, pero no hace seguimientos
        maxHistorial: num(process.env.IA_MAX_HISTORIAL, 60),
    },

    // Resumen matutino (hora de Ecuador): a las 7:00 cuenta lo que pasó desde las 18:00 del día anterior.
    resumen: {
        activo: process.env.RESUMEN_ACTIVO !== '0',
        hora: Number((process.env.RESUMEN_HORA || '7:00').split(':')[0]),
        minuto: Number((process.env.RESUMEN_HORA || '7:00').split(':')[1] || 0),
        desdeHora: num(process.env.RESUMEN_DESDE, 18), // hora del día anterior desde la que cuenta
        // Números que reciben el resumen por WhatsApp (separados por coma, con código de país).
        // Vacío: se envía al chat "Tú" (mensaje a sí mismo) del número del bot.
        para: (process.env.RESUMEN_PARA || '').split(',').map(x => x.replace(/\D/g, '')).filter(Boolean),
        // Correo: se envía con Resend (por HTTPS; Railway bloquea SMTP).
        email: (process.env.RESUMEN_EMAIL || '').trim(),
        resendKey: process.env.RESEND_API_KEY || '',
        emailDe: process.env.RESUMEN_EMAIL_DE || 'Bot Invitartes <onboarding@resend.dev>',
        // Resumen del día por correo (hora de Ecuador). Cuenta desde las 7:00 de ese día.
        horaNoche: Number((process.env.RESUMEN_NOCHE_HORA || '21:00').split(':')[0]),
        minutoNoche: Number((process.env.RESUMEN_NOCHE_HORA || '21:00').split(':')[1] || 0),
    },

    // Clientes que ya escribían antes de que el bot guardara historial: se pide a WhatsApp su historial.
    historialPrevio: {
        activo: process.env.HISTORIAL_PREVIO !== 'no',
        esperaSeg: num(process.env.HISTORIAL_PREVIO_SEG, 6),   // segundos máximos esperando a WhatsApp
        cantidad: 50,
    },
    // Cuando la IA atiende un chat: correo al terminar y seguimientos propios.
    atencion: {
        cierreMin: num(process.env.ATENCION_CIERRE_MIN, 60),  // minutos sin mensajes para dar por terminada la atención
        valorMin: num(process.env.IA_VALOR_MIN, 5),         // minutos sin respuesta a una pregunta de la IA para mandar el mensaje de valor
        propuestaMin: num(process.env.IA_PROPUESTA_MIN, 120),  // minutos sin respuesta al mensaje de valor para mandar la propuesta completa
        dudaSeg: num(process.env.IA_DUDA_SEG, 20),            // segundos sin respuesta para mandar "¿Tiene alguna pregunta?" (0 = apagado)
        diasCierreFinal: num(process.env.ATENCION_DIAS_CIERRE_FINAL, 3), // días tras el último seguimiento sin respuesta para el resumen final
        seguimientoDias: (process.env.IA_SEGUIMIENTO_DIAS || '1,3,7,30').split(',').map(Number).filter(n => n > 0),
        horaSeguimiento: [9, 20],                              // los seguimientos salen entre 9:00 y 20:00 (Ecuador)
    },

    ventas: {
        // Máximo de reservas por mes que la IA puede mencionar como urgencia. 0: dice "número limitado" sin cifra.
        reservasPorMes: num(process.env.RESERVAS_POR_MES, 0),
    },

    conexion: {
        avisoMin: num(process.env.CONEXION_AVISO_MIN, 5),               // minutos sin conexión para avisar al celular
        maxHorasAtrasado: num(process.env.CONEXION_MAX_HORAS, 12),      // antigüedad máxima de un mensaje sin conexión para responderlo
        esperaAtrasadosSeg: num(process.env.CONEXION_ESPERA_SEG, 15),   // espera por si detrás viene la respuesta del dueño
        esperaIlegibleSeg: num(process.env.CONEXION_ILEGIBLE_SEG, 90),  // espera a que vuelva a llegar un mensaje ilegible antes de avisar
    },

    ntfy: {
        url: (process.env.NTFY_URL || 'https://ntfy.sh').replace(/\/$/, ''),
        canal: process.env.NTFY_TOPIC || '',
    },

    links: {
        formulario: 'https://invitartes.com/plataforma-administracion-eventos/',
        caracteristicas: 'https://invitartes.com/caracteristicas/',
        catalogo: 'https://invitartes.com/catalogo/',
        guia: 'https://drive.google.com/file/d/1HREPiYR6zb-eAIJqGZvLp-EJ3wM-AHgx/view?usp=sharing',
        payphone: process.env.PAYPHONE_LINK || 'https://ppls.me/FD8yXDGNmRXBoikkByZQg',
        paypal: 'https://paypal.me/CristopherAlvarezG?locale.x=es_XC&country.x=EC',
    },

    // Precios oficiales. La IA SOLO puede usar estos.
    precios: {
        ecuador: {
            moneda: 'USD',
            essential: 85, deluxe: 105, elite: 130, elitePlus: 150,
            galeriaQR: 20,
            abono: 10,
        },
        mexico: {
            moneda: 'MXN',
            essential: 1300, deluxe: 1800, elite: 2200, elitePlus: 2500,
            abono: 170,
        },
        navidad: {
            // Solo invitaciones navideñas, Ecuador/USD.
            hasta: process.env.NAVIDAD_HASTA || '2026-12-15', // inclusive. Cristopher la quitó el 16/12/2026.
            descuento: '35%',
            essential: 56, deluxe: 69, elite: 85,
            entrega: '24 a 48 horas',
        },
    },

    // Alianzas con wedding planners, fotógrafos, salones… (los textos están en alianzas.js).
    alianzas: {
        ganancias: {
            ecuador: { essential: 15, deluxe: 20, elite: 30, elitePlus: 35 },     // también Bolivia (USD)
            mexico: { essential: 200, deluxe: 300, elite: 450, elitePlus: 550 },  // MXN
        },
        abonoMexicoUSD: '8.54', // PayPhone solo cobra en dólares
        // Negocios con los que ya se trabaja: la IA les ayuda, pero no les explica la alianza.
        conocidos: (process.env.PROVEEDORES_CONOCIDOS || 'Quinta Rincón de Piedra,Vanguardia Eventos').split(',').map(x => x.trim()).filter(Boolean),
    },

    // Datos para pagar el abono. Puede sobrescribirlos con variables de entorno.
    bancos: {
        ecuador: process.env.BANCO_ECUADOR ||
            'Banco Pichincha\nCuenta: 2216652652\nCédula: 1104753122\nTitular: ALVAREZ GRANDA, GUIDO CRISTOPHER' +
            '\n\nO con tarjeta de crédito o débito por PayPhone: ' + (process.env.PAYPHONE_LINK || 'https://ppls.me/FD8yXDGNmRXBoikkByZQg'),
        bolivia: 'Con tarjeta de crédito o débito por PayPhone: ' + (process.env.PAYPHONE_LINK || 'https://ppls.me/FD8yXDGNmRXBoikkByZQg'),
        mexico: process.env.BANCO_MEXICO ||
            'BBVA Bancomer\nNombre: Uriel Dominguez Rodriguez\nTarjeta de débito: 4152 3143 4224 4319\n(o por PayPal: https://paypal.me/CristopherAlvarezG)',
        internacional: process.env.BANCO_INTERNACIONAL ||
            'PayPal: https://paypal.me/CristopherAlvarezG?locale.x=es_XC&country.x=EC',
    },
};
