// Configuración del bot y de la IA.
// Todo lo que cambia seguido (tiempos, horario, precios, bancos) vive aquí o en variables de entorno de Railway.
const path = require('path');

const num = (v, d) => (v !== undefined && v !== '' && !isNaN(Number(v)) ? Number(v) : d);

// En Railway: volumen montado en /data y DATA_DIR=/data. Sin volumen, todo queda junto a bot.js como antes.
const DATA_DIR = process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH || path.join(__dirname, 'data');
const AUTH_DIR = process.env.AUTH_DIR ||
    ((process.env.DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH) ? path.join(DATA_DIR, 'auth_info') : path.join(__dirname, 'auth_info'));

// Horario "8-24" => 8:00 a 24:00 (medianoche) hora de Ecuador.
const [horaIni, horaFin] = (process.env.IA_HORARIO || '8-24').split('-').map(Number);

module.exports = {
    DATA_DIR,
    AUTH_DIR,

    ia: {
        activa: process.env.IA_ACTIVA !== '0',
        modelo: process.env.IA_MODELO || 'claude-haiku-5-5',
        esperaMin: num(process.env.IA_ESPERA_MIN, 3),          // minutos sin respuesta antes de que conteste la IA
        pausaDuenoHoras: num(process.env.IA_PAUSA_HORAS, 12),  // horas que la IA se calla cuando usted escribe
        horaInicio: horaIni,                                   // 8
        horaFin: isNaN(horaFin) ? 24 : horaFin,                // 24 = medianoche
        horaSoloResponder: num(process.env.IA_HORA_SOLO_RESPONDER, 22), // desde esta hora no empuja el cierre
        maxHistorial: num(process.env.IA_MAX_HISTORIAL, 60),
    },

    ventas: {
        // Máximo de reservas por mes que la IA puede mencionar como urgencia. 0: dice "número limitado" sin cifra.
        reservasPorMes: num(process.env.RESERVAS_POR_MES, 0),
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
            hasta: process.env.NAVIDAD_HASTA || '2026-12-20', // inclusive
            descuento: '35%',
            essential: 56, deluxe: 69, elite: 85,
            entrega: '24 a 48 horas',
        },
    },

    // Datos para pagar el abono. Puede sobrescribirlos con variables de entorno.
    bancos: {
        ecuador: process.env.BANCO_ECUADOR ||
            'Banco Pichincha\nCuenta: 2216652652\nCédula: 1104753122\nTitular: ALVAREZ GRANDA, GUIDO CRISTOPHER',
        mexico: process.env.BANCO_MEXICO ||
            'BBVA Bancomer\nNombre: Uriel Dominguez Rodriguez\nTarjeta de débito: 4152 3143 4224 4319\n(o por PayPal: https://paypal.me/CristopherAlvarezG)',
        internacional: process.env.BANCO_INTERNACIONAL ||
            'PayPal: https://paypal.me/CristopherAlvarezG?locale.x=es_XC&country.x=EC',
    },
};
