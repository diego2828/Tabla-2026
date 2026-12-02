// ===================================
// LOS EXPULSADOS: el gag mexicano y el muro de la vergüenza
// ===================================

// Un expulsado lleva sombrero, bigote y maracas en las tablas donde quedó
// fuera de la pelea (ver isOutIn en script.js). El muro es una pestaña más,
// después de la Sala de trofeos, con una carta de lotería por expulsado.
// Lo único que se dice es la etiqueta ("Mexicano"): nunca un motivo.
//
// El sonido de las maracas es opcional: arranca apagado, se prende a mano
// (se recuerda en localStorage) y solo suena después de un toque del usuario.

const WALL_TAB = 'muro';

// La cara de siempre con sombrero y bigote encima. --av sale del tamaño.
function avatarMex(participantId, size = 'sm', { out = false } = {}) {
    return `<span class="avatar-mex avatar-${size}${out ? ' is-out' : ''}" aria-hidden="true">
        ${avatar(participantId, size)}
        <svg class="mex-bigote" aria-hidden="true"><use href="#mx-bigote"/></svg>
        <svg class="mex-hat" aria-hidden="true"><use href="#mx-sombrero"/></svg>
    </span>`;
}

// Al abrir su panel: el sombrero le cae a la cabeza, menea las maracas y
// suben dos notas. Una vez por apertura.
function openMexAvatar(host) {
    const mex = host.querySelector('.avatar-mex');
    if (!mex) return;
    mex.insertAdjacentHTML('beforeend', `
        <svg class="mex-maraca is-green mex-side is-l" aria-hidden="true"><use href="#mx-maraca"/></svg>
        <svg class="mex-maraca is-red mex-side is-r" aria-hidden="true"><use href="#mx-maraca"/></svg>
        <svg class="mex-note" aria-hidden="true"><use href="#mx-nota"/></svg>
        <svg class="mex-note" aria-hidden="true"><use href="#mx-nota"/></svg>`);
    mex.classList.add('is-opening', 'is-shaking');
    setTimeout(() => mex.classList.remove('is-opening', 'is-shaking'), 1600);
    playMaracas();
}

// Pasarle por encima a su fila: maracas y notas, una vez por pasada.
function shakeMex(el) {
    if (el.classList.contains('is-shaking')) return;
    el.classList.add('is-shaking');
    setTimeout(() => el.classList.remove('is-shaking'), 1600);
}

// ===================================
// El sonido (opcional, apagado de entrada)
// ===================================

const soundOn = () => {
    try { return localStorage.getItem('tc-sound') === 'on'; } catch { return false; }
};
let audioCtx = null;

// Dos meneos de maraca: ruido corto filtrado, menos de medio segundo.
function playMaracas() {
    if (!soundOn()) return;
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    try {
        audioCtx ||= new Ctx();
        const ctx = audioCtx;
        const len = Math.floor(ctx.sampleRate * 0.07);
        const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
        [0, 0.14, 0.28].forEach((t, k) => {
            const src = ctx.createBufferSource();
            src.buffer = buffer;
            const filter = ctx.createBiquadFilter();
            filter.type = 'highpass';
            filter.frequency.value = 3500 + k * 600;
            const gain = ctx.createGain();
            gain.gain.value = 0.18;
            src.connect(filter).connect(gain).connect(ctx.destination);
            src.start(ctx.currentTime + t);
        });
    } catch {
        // sin audio no pasa nada
    }
}

function renderSoundToggle() {
    const btn = document.getElementById('btnWallSound');
    if (!btn) return;
    const on = soundOn();
    btn.setAttribute('aria-pressed', String(on));
    btn.textContent = on ? 'Apagar el sonido' : 'Activar el sonido';
}

// ===================================
// El muro de la vergüenza
// ===================================

const wallAvailable = () => expelledPlayers().length > 0;

function openWall() {
    if (currentView === 'muro') return;
    currentView = 'muro';
    writeSeasonHash();
    renderAll();
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

// Los números de cada expulsado salen de la base, nunca escritos a mano.
function wallFacts(p) {
    const played = seasons.filter(s => db.roster.some(r => (r.season_id ?? null) === s.id && r.participant_id === p.id));
    const went = db.scores.filter(s => s.participant_id === p.id && (s.score || 0) > 0).length;
    const global = rankEntries(GLOBAL_ID).find(r => r.id === p.id)?.score ?? 0;
    // el mejor puesto, en una tabla ya cerrada donde todavía peleaba
    const today = todayLocalISO();
    let best = null;
    played.filter(s => s.close_date < today && !isOutIn(p, s.id)).forEach(s => {
        const pos = seasonRanking(s.id).findIndex(r => r.id === p.id) + 1;
        if (pos > 0 && (!best || pos < best.pos)) best = { pos, season: s };
    });
    return { played: played.length, went, global, best };
}

function loteriaCard(p, k) {
    const hue = hueByPlayer.get(p.id) || 'var(--faint)';
    const photo = p.photo_url
        ? `<img src="${esc(p.photo_url)}" alt="" decoding="async" onerror="this.remove()">` : '';
    return `<div class="loteria" tabindex="0" role="button" data-player-id="${p.id}" style="--hue:${hue}"
            aria-label="${esc(`Carta de ${p.name}: El ${expelledLabel(p)}. Ver su año`)}">
        <span class="loteria-num">${k + 1}</span>
        <div class="loteria-lamina">
            <span class="loteria-face"><span class="loteria-initial">${esc(initials(p.name))}</span>${photo}</span>
            <svg class="loteria-bigote" aria-hidden="true"><use href="#mx-bigote"/></svg>
            <svg class="loteria-hat" aria-hidden="true"><use href="#mx-sombrero"/></svg>
            <svg class="mex-maraca is-green loteria-maraca is-l" aria-hidden="true"><use href="#mx-maraca"/></svg>
            <svg class="mex-maraca is-red loteria-maraca is-r" aria-hidden="true"><use href="#mx-maraca"/></svg>
        </div>
        <p class="loteria-name">El ${esc(expelledLabel(p))}</p>
        <span class="stamp-expelled is-lg on-paper is-fresh loteria-stamp" style="--stamp-delay: 300ms">Expulsado</span>
    </div>`;
}

function renderWall() {
    const view = document.getElementById('wallView');
    if (!view) return;
    const on = currentView === 'muro';
    document.body.classList.toggle('is-wall', on);
    view.hidden = !on;
    if (!on) return;
    if (!wallAvailable()) { currentView = 'tabla'; writeSeasonHash(); renderAll(); return; }

    const set = (id, text) => { const el = document.getElementById(id); if (el) el.textContent = text; };
    set('pageTitle', 'Muro de la vergüenza');
    set('pageFinding', 'Los que ya no se sientan en el taburete.');
    set('scopeLabel', 'Muro de la vergüenza');
    document.title = 'Muro de la vergüenza · Tabla Cavani y el taburete';

    const list = expelledPlayers().slice()
        .sort((a, b) => String(a.expelled_at).localeCompare(String(b.expelled_at)) || a.name.localeCompare(b.name));
    const fmt = (n) => `${n > 0 ? '+' : ''}${n}`;

    document.getElementById('wallList').innerHTML = list.map((p, k) => {
        const f = wallFacts(p);
        return `
        <article class="wanted" aria-labelledby="wanted-${p.id}">
            ${loteriaCard(p, k)}
            <div class="wanted-text">
                <h2 class="wanted-name" id="wanted-${p.id}">${esc(p.name)}</h2>
                <p class="wanted-when">Expulsado el ${esc(formatLongDate(p.expelled_at))}.<br>Condición: ${esc(expelledLabel(p).toLowerCase())}.</p>
                <dl class="kpi-list wanted-kpis">
                    <div class="kpi-row"><dt>Tablas jugadas</dt><dd class="num">${f.played}</dd></div>
                    <div class="kpi-row"><dt>Juntadas con él</dt><dd class="num">${f.went}</dd></div>
                    <div class="kpi-row"><dt>Puntos en la global</dt><dd class="num">${fmt(f.global)}</dd></div>
                    <div class="kpi-row"><dt>Mejor puesto</dt><dd>${f.best ? `${f.best.pos}.º en ${esc(f.best.season.name)}` : '—'}</dd></div>
                </dl>
            </div>
        </article>`;
    }).join('');

    renderPicado();
    renderSoundToggle();
}

// Papel picado: un banderín cada 46 px a lo ancho de la card.
function renderPicado() {
    const el = document.getElementById('wallPicado');
    if (!el) return;
    const count = Math.max(6, Math.floor((el.clientWidth || 600) / 46));
    if (el.childElementCount === count) return;
    el.innerHTML = Array.from({ length: count }, () => '<svg aria-hidden="true"><use href="#mx-picado"/></svg>').join('');
}

// Abrir el año de un expulsado desde el muro: en la tabla más nueva que jugó.
async function openWallPlayer(id) {
    const latest = seasons.find(s => db.roster.some(r => (r.season_id ?? null) === s.id && r.participant_id === id));
    if (!latest) return;
    const keep = { id: currentSeasonId, start: SEASON_START, close: SEASON_CLOSE, ranking: lastRanking };
    currentSeasonId = latest.id;
    SEASON_START = parseLocalDate(latest.start_date);
    SEASON_CLOSE = parseLocalDate(latest.close_date);
    lastRanking = seasonRanking(latest.id);
    try {
        await showPlayerModal(id);
    } finally {
        currentSeasonId = keep.id;
        SEASON_START = keep.start;
        SEASON_CLOSE = keep.close;
        lastRanking = keep.ranking;
    }
}

document.addEventListener('DOMContentLoaded', () => {
    const list = document.getElementById('wallList');
    list?.addEventListener('click', (e) => {
        const card = e.target.closest('.loteria');
        if (card) openWallPlayer(card.dataset.playerId);
    });
    list?.addEventListener('keydown', (e) => {
        const card = e.target.closest('.loteria');
        if (!card || (e.key !== 'Enter' && e.key !== ' ')) return;
        e.preventDefault();
        openWallPlayer(card.dataset.playerId);
    });
    list?.addEventListener('pointerover', (e) => {
        const card = e.target.closest('.loteria');
        if (card) shakeMex(card);
    });
    list?.addEventListener('focusin', (e) => {
        const card = e.target.closest('.loteria');
        if (card) shakeMex(card);
    });
    document.getElementById('btnWallSound')?.addEventListener('click', () => {
        try { localStorage.setItem('tc-sound', soundOn() ? 'off' : 'on'); } catch { /* modo privado */ }
        renderSoundToggle();
        playMaracas();
    });
    window.addEventListener('resize', () => { if (currentView === 'muro') renderPicado(); });
});
