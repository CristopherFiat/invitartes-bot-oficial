// Guarda el estado de los chats en disco (volumen persistente) para que sobreviva a deploys y reinicios.
const fs = require('fs');
const path = require('path');
const { DATA_DIR } = require('./config');

const ARCHIVO = path.join(DATA_DIR, 'state.json');
let timer = null;
let obtenerEstado = null;

function cargar() {
    try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        if (!fs.existsSync(ARCHIVO)) return null;
        return JSON.parse(fs.readFileSync(ARCHIVO, 'utf8'));
    } catch (err) {
        console.error('⚠️ No se pudo leer state.json, se empieza vacío:', err.message);
        // Se conserva el archivo dañado para revisarlo, nunca se borra.
        try { fs.copyFileSync(ARCHIVO, ARCHIVO + '.danado-' + Date.now()); } catch {}
        return null;
    }
}

function guardarAhora() {
    if (!obtenerEstado) return;
    try {
        fs.mkdirSync(DATA_DIR, { recursive: true });
        const tmp = ARCHIVO + '.tmp';
        fs.writeFileSync(tmp, JSON.stringify(obtenerEstado()));
        fs.renameSync(tmp, ARCHIVO);
    } catch (err) {
        console.error('⚠️ No se pudo guardar state.json:', err.message);
    }
}

// Agrupa muchos cambios seguidos en una sola escritura.
function guardar() {
    if (timer) return;
    timer = setTimeout(() => { timer = null; guardarAhora(); }, 1000);
}

function registrar(fn) { obtenerEstado = fn; }

module.exports = { cargar, guardar, guardarAhora, registrar, ARCHIVO };
