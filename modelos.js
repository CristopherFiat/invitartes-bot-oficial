// Modelos de invitación que la IA puede enviar, por tipo de evento y colores,
// y un ranking de cuáles consiguen más ventas (se calcula con los chats).
// `tema` (solo XV años): la temática o el color que Cristopher asignó a ese modelo; es el primero que se manda cuando lo piden.
const MODELOS = [
    // ── Bodas ──
    { url: 'https://invitarts.com/boda-cristina-josue-una-celebracion-unica/', evento: 'boda', colores: 'verde salvia y dorado', estilo: 'mapa mundial, ideal para parejas viajeras o boda destino' },
    { url: 'https://invitarts.com/boda-de-diana-andres-un-amor-para-siempre-muestra/', evento: 'boda', colores: 'verde oliva con flores rosas y azules', estilo: 'romántico europeo, puerta con flores' },
    { url: 'https://invitarts.com/boda-de-jenny-jose-un-amor-para-siempre-muestra/', evento: 'boda', colores: 'azul marino y plateado', estilo: 'rústico elegante' },
    { url: 'https://invitartes.com/invitacion-a-la-boda-de-juan-pablo-y-adriana/', evento: 'boda', colores: 'blanco marfil y dorado', estilo: 'clásico' },
    { url: 'https://invitartes.com/daniel-alexandra-nuestra-boda-muestra/', evento: 'boda', colores: 'azul cielo y gris', estilo: 'pasaporte, boda destino o de viajeros' },
    { url: 'https://invitarts.com/boda-hugo-nickole-una-celebracion-unica-muestras/', evento: 'boda', colores: 'negro y blanco', estilo: 'elegante con calas blancas' },
    { url: 'https://invitarts.com/boda-liz-jose-una-celebracion-unica-muestra/', evento: 'boda', colores: 'azul y blanco', estilo: 'mediterráneo en acuarela con hortensias' },
    { url: 'https://invitarts.com/boda-de-camila-martin/', evento: 'boda', colores: 'azul intenso con flores coral', estilo: 'mar y playa' },
    { url: 'https://invitartes.com/invitacion-a-la-boda-de-javier-ivette/', evento: 'boda', colores: 'blanco y dorado', estilo: 'minimalista; buen ejemplo del paquete Essential' },
    { url: 'https://invitarts.com/boda-dayana-erik-una-celebracion-unica/', evento: 'boda', colores: 'crema, dorado y vino (burdeos)', estilo: 'elegante con toques rojos' },
    { url: 'https://invitarts.com/boda-dennis-edith-una-celebracion-unica-oficial/', evento: 'boda', colores: 'negro y dorado', estilo: 'elegante de gala' },
    { url: 'https://invitarts.com/boda-de-william-beisy-un-amor-para-siempre/', evento: 'boda', colores: 'rosa palo y nude', estilo: 'tierno, corazones y nubes' },
    { url: 'https://invitarts.com/willy-beisy-un-amor-eterno-muestra/', evento: 'boda', colores: 'marfil, dorado y rosas rosadas', estilo: 'clásico romántico' },
    // ── XV años ──
    { url: 'https://invitarts.com/mis-xv-denisse-dayana-una-celebracion-unica-muestra/', evento: 'XV años', colores: 'rosa palo y dorado', estilo: 'mariposas y flores en relieve' },
    { url: 'https://invitarts.com/vivi-zambrano-%e2%9c%a8-mis-xv-una-celebracion-unica-muestra/', evento: 'XV años', colores: 'verde salvia (menta) con rosas', estilo: 'con foto de la quinceañera', tema: 'La princesa y el sapo (Tiana)' },
    { url: 'https://invitarts.com/alina-sophia-%e2%9c%a8-mis-xv-una-celebracion-unica/', evento: 'XV años', colores: 'verde salvia y rosa', estilo: 'botánico con tiara y fotos', tema: 'Bosque encantado' },
    { url: 'https://invitartes.com/erase-una-vez-mis-xv-anios-rafaela/', evento: 'XV años', colores: 'café chocolate, crema y dorado', estilo: 'cuento "Érase una vez"' },
    { url: 'https://invitarts.com/milenna-guzman-%e2%9c%a8-mis-xv-una-celebracion-unica-muestra/', evento: 'XV años', colores: 'negro y plateado', estilo: 'moderno elegante' },
    { url: 'https://invitartes.com/erase-una-vez-mis-xv-anos-sheyla-muestra/', evento: 'XV años', colores: 'morado, azul noche y dorado', estilo: 'cuento de hadas', tema: 'Alicia en el país de las maravillas' },
    { url: 'https://invitarts.com/mis-xv-rashell-santillan-una-celebracion-unica/', evento: 'XV años', colores: 'lila y dorado', estilo: '', tema: 'Rapunzel (Enredados)' },
    { url: 'https://invitartes.com/erase-una-vez-mis-xv-anos-corina/', evento: 'XV años', colores: 'verde agua, verde esmeralda y dorado', estilo: 'cuento "Érase una vez"', tema: 'Verdes en general (verde agua, esmeralda…)' },
    { url: 'https://invitartes.com/erase-una-vez-mis-xv-anos-johanna/', evento: 'XV años', colores: 'celeste', estilo: 'flores y mariposas, cuento "Érase una vez"', tema: 'Celeste' },
    { url: 'https://invitartes.com/xv-anos-anghelith-cuando-el-cielo-se-lleno-de-estrellas/', evento: 'XV años', colores: 'azul y amarillo', estilo: 'cielo pintado al estilo de Van Gogh', tema: 'Vincent van Gogh' },
    { url: 'https://invitartes.com/quinceanos-de-victoria/', evento: 'XV años', colores: 'azul noche y plateado', estilo: 'cielo estrellado con bola disco', tema: 'La noche estrellada (cielo de estrellas)' },
    { url: 'https://invitartes.com/invitacion-xv-anos-lia-haro/', evento: 'XV años', colores: '', estilo: 'velas y rosas', tema: 'La bella y la bestia' },
    { url: 'https://invitartes.com/mis-xv-isabela-mi-historia-bajo-la-rosa-eterna-copy/', evento: 'XV años', colores: 'dorado', estilo: 'velas y rosas rojas, "bajo la rosa eterna"', tema: 'La bella y la bestia' },
    { url: 'https://invitarts.com/mis-xv-bianca-rosell-una-celebracion-unica/', evento: 'XV años', colores: 'rosa', estilo: '', tema: 'Rosa' },
    { url: 'https://invitarts.com/ema-montesdeoca-%e2%9c%a8-mis-xv-una-celebracion-unica/', evento: 'XV años', colores: 'verde esmeralda', estilo: 'con caballos', tema: 'Valiente (Mérida)' },
    // ── Otros eventos ──
    { url: 'https://invitarts.com/mis-xv-samara-macarena-una-celebracion-unica/', evento: 'bautizo de niña', colores: 'rosa', estilo: 'tierno (aunque el enlace dice XV, es un bautizo)' },
    { url: 'https://invitarts.com/revelacion-de-genero-una-celebracion-unica/', evento: 'revelación de género o baby shower', colores: 'crema, beige y verde hoja', estilo: 'leoncitos, neutral para niño o niña' },
    { url: 'https://invitartes.com/mi-primer-anito-ayleen-muestra/', evento: 'primer añito de niña', colores: 'rosa y dorado', estilo: 'globos, estilo Minnie' },
    { url: 'https://invitarts.com/cumpleanos-de-elias-una-divertida-celebracion/', evento: 'primer añito o cumpleaños infantil de niño', colores: 'rojo granero', estilo: 'fiesta en la granja, con raspadita para descubrir la fecha' },
    { url: 'https://invitartes.com/cumplenios-de-susi/', evento: 'cumpleaños de adulto (40 años o más)', colores: 'rosa palo con flores en acuarela', estilo: 'femenino delicado' },
    { url: 'https://invitarts.com/domenica-reinoso-graduacion-2026/', evento: 'graduación', colores: 'vino (burdeos) y dorado', estilo: 'birrete, formal' },
    // ── Save the date ──
    { url: 'https://invitarts.com/save-the-date-johanna-fernando/', evento: 'save the date', colores: '', estilo: '' },
    { url: 'https://invitarts.com/cristina-josue-save-the-date/', evento: 'save the date', colores: 'verde salvia y dorado', estilo: '' },
];

const esSaveTheDate = (m) => m.evento === 'save the date' || /save-the-date/i.test(m.url || m);
// Un mensaje de "Ejemplo N de Boda/XV…" que trae un enlace de save the date está mal: se descarta.
const ejemploMalEtiquetado = (texto) => /ejemplo/i.test(texto) && !/save the date/i.test(texto) && /save-the-date/i.test(texto);

const clave = (url) => decodeURIComponent(String(url)).toLowerCase().replace(/^https?:\/\/(www\.)?/, '').replace(/[?#].*$/, '').replace(/\/+$/, '');
const POR_CLAVE = new Map(MODELOS.map(m => [clave(m.url), m]));

// Enlaces de modelos del catálogo que aparecen en un texto.
function modelosEnTexto(texto) {
    const urls = String(texto || '').match(/https?:\/\/[^\s)>"']+/g) || [];
    const vistos = new Set();
    for (const u of urls) {
        const m = POR_CLAVE.get(clave(u));
        if (m) vistos.add(m.url);
    }
    return [...vistos];
}

function textoGuia(catalogo) {
    const grupos = {};
    for (const m of MODELOS) if (!esSaveTheDate(m)) (grupos[m.evento] = grupos[m.evento] || []).push(m);
    const lineas = [];
    for (const [evento, ms] of Object.entries(grupos)) {
        lineas.push(`- ${evento[0].toUpperCase() + evento.slice(1)}:`);
        for (const m of ms) lineas.push(`  · ${[m.tema && `*${m.tema}*`, m.colores, m.estilo].filter(Boolean).join(' · ') || 'ejemplo'}: ${m.url}`);
    }
    lineas.push(`- Catálogo completo: ${catalogo}`);
    lineas.push('Save the date (NO son invitaciones: nunca los mande como ejemplo de boda, XV ni de otro evento; solo cuando el cliente pide un *save the date*):');
    for (const m of MODELOS.filter(esSaveTheDate)) lineas.push(`  · ${m.url}`);
    return lineas.join('\n');
}

// Ranking: cuántos chats recibieron cada modelo y en cuántos el cliente mandó
// comprobante después de recibirlo. Lee e.modelosEnviados ({url: ts}) y, para
// chats anteriores, los enlaces que quedan en el historial.
function ranking(userStates) {
    const stats = new Map(MODELOS.map(m => [m.url, { url: m.url, modelo: m, envios: 0, ventas: 0 }]));
    for (const e of userStates.values()) {
        if (!e) continue;
        const enviados = Object.assign({}, e.modelosEnviados || {});
        for (const h of e.historial || []) {
            if (h.rol === 'cliente') continue;
            for (const url of modelosEnTexto(h.texto)) if (!enviados[url] || h.ts < enviados[url]) enviados[url] = h.ts || 0;
        }
        const pagos = (e.comprobantes || []).map(c => c.ts).filter(Boolean);
        for (const [url, ts] of Object.entries(enviados)) {
            const s = stats.get(url);
            if (!s) continue;
            s.envios++;
            if (pagos.some(p => p >= ts)) s.ventas++;
        }
    }
    return [...stats.values()].sort((a, b) => b.ventas - a.ventas || (b.ventas / (b.envios || 1)) - (a.ventas / (a.envios || 1)) || b.envios - a.envios);
}

// Línea para el contexto de la IA: los que más venden de cada tipo de evento.
function textoMasVendidos(userStates, max = 6) {
    const top = ranking(userStates).filter(s => s.ventas > 0).slice(0, max);
    if (!top.length) return '';
    return 'Modelos que más ventas nos han conseguido (cuando le sirvan al cliente por tipo de evento y colores, prefiera estos):\n' +
        top.map(s => `- ${s.modelo.evento}, ${s.modelo.colores || s.modelo.tema || 'save the date'}: ${s.url} (${s.ventas} ${s.ventas === 1 ? 'venta' : 'ventas'} de ${s.envios} ${s.envios === 1 ? 'chat' : 'chats'})`).join('\n');
}

// Para el correo del resumen.
function textoRanking(userStates) {
    const r = ranking(userStates).filter(s => s.envios > 0);
    if (!r.length) return '';
    return 'Modelos enviados y ventas (cliente mandó comprobante después de recibirlo):\n' +
        r.map(s => `- ${s.ventas}/${s.envios} · ${s.modelo.evento}, ${s.modelo.colores || s.modelo.tema || '-'}: ${s.url}`).join('\n');
}

module.exports = { MODELOS, esSaveTheDate, ejemploMalEtiquetado, modelosEnTexto, textoGuia, ranking, textoMasVendidos, textoRanking };
