// ===================================
// LAS PROPUESTAS: el procurador propone, el escribano firma
// ===================================

// El procurador carga juntadas y participantes con los mismos formularios de
// siempre, pero no se escriben en la tabla: quedan como propuesta pendiente
// (tabla proposals). El escribano las mira como van a quedar en el acta, ve
// cómo cambia la tabla, y las aprueba (approve_proposal las aplica en una sola
// transacción) o las rechaza con una nota que el procurador lee.
//
// Los mensajes de error de la base están en español y se muestran tal cual.

const proposals = {
    list: [],          // las filas leídas (escribano: todas; procurador: las suyas)
    loaded: false,
    loading: false,
    error: null,
    tab: 'pending',    // pestaña del escribano
    selected: null,    // id de la propuesta abierta
    showAll: false,    // "Ver más" cuando hay más de 20
    acting: false,
    actionError: null, // { kind: 'approve' | 'reject', message }
    status: ''         // lo que pasó con la última acción
};

// El id se genera al abrir el formulario y se reusa en los reintentos: si el
// primer intento ya había entrado, el segundo choca (23505) y es un éxito.
let proposalDraft = { kind: null, id: null };

function newProposalId() {
    if (window.crypto?.randomUUID) return crypto.randomUUID();
    const b = crypto.getRandomValues(new Uint8Array(16));
    b[6] = (b[6] & 0x0f) | 0x40;
    b[8] = (b[8] & 0x3f) | 0x80;
    const h = [...b].map(x => x.toString(16).padStart(2, '0')).join(''); // taste-skill-ignore: hex de un uuid
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

function startProposalDraft(kind) {
    proposalDraft = { kind, id: newProposalId() };
}

const isDuplicateRetry = (error) => error?.code === '23505' && /proposals_pkey/.test(error?.message || '');

// ===================================
// Formatos
// ===================================

const PLAYER_COUNT_HUES = 8;
const shortDay = (iso) => parseLocalDate(iso).toLocaleDateString('es-AR', { day: 'numeric', month: 'short' }).replace('.', '');
const longDay = (iso) => parseLocalDate(iso).toLocaleDateString('es-AR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
const stampDay = (ts) => new Date(ts).toLocaleDateString('es-AR', { day: 'numeric', month: 'long' });
const stampFull = (ts) => {
    const d = new Date(ts);
    const pad = (n) => String(n).padStart(2, '0'); // taste-skill-ignore: formato de hora
    return `${d.getDate()}/${d.getMonth() + 1} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

function timeAgo(ts) {
    const mins = Math.round((Date.now() - new Date(ts).getTime()) / 60000);
    if (mins < 2) return 'recién';
    if (mins < 60) return `hace ${mins} min`;
    const hours = Math.round(mins / 60);
    if (hours < 24) return `hace ${hours} h`;
    const days = Math.round(hours / 24);
    if (days === 1) return 'ayer';
    if (days < 30) return `hace ${days} días`;
    return `el ${stampDay(ts)}`;
}

const STATUS_NAME = { pending: 'Pendiente', approved: 'Aprobada', rejected: 'Rechazada' };
const statusPill = (status) => `<span class="status-pill is-${esc(status)}">${STATUS_NAME[status] || esc(status)}</span>`;

const payloadOf = (p) => (p && typeof p.payload === 'object' && p.payload) || {};
const seasonById = (id) => seasons.find(s => s.id === id) || null;
const personById = (id) => db?.participants.find(p => p.id === id) || null;

function proposalName(p) {
    const name = String(payloadOf(p).name ?? '').trim();
    return name || (p.kind === 'event' ? 'Juntada sin nombre' : 'Participante sin nombre');
}

// ===================================
// Proponer (procurador)
// ===================================

function showModalError(id, text) {
    const el = document.getElementById(id);
    el.textContent = text;
    el.hidden = !text;
}

function afterProposalSent() {
    proposalDraft = { kind: null, id: null };
    const notice = document.getElementById('proposalNotice');
    notice.hidden = false;
    refreshProposals();
}

async function sendProposal(kind, payload, { button, errorId, busy, idle }) {
    if (!proposalDraft.id || proposalDraft.kind !== kind) startProposalDraft(kind);
    button.disabled = true;
    button.textContent = busy;
    showModalError(errorId, '');
    try {
        const { error } = await supabase
            .from('proposals')
            .insert([{ id: proposalDraft.id, kind, payload }])
            .select()
            .single();
        if (error && !isDuplicateRetry(error)) throw error;
        return true;
    } catch (error) {
        showModalError(errorId, `No se pudo mandar: ${error?.message || 'sin conexión'}. No se perdió nada de lo que cargaste.`);
        return false;
    } finally {
        button.disabled = false;
        button.textContent = idle;
    }
}

async function proposeEvent() {
    const name = document.getElementById('eventName').value.trim();
    const date = document.getElementById('eventDate').value;
    const points = parseInt(document.getElementById('eventPoints').value, 10);
    if (!name) { showModalError('eventError', 'Ponele un nombre a la juntada.'); return; }
    if (!date) { showModalError('eventError', 'Falta la fecha.'); return; }

    const scores = [];
    for (const p of seasonParticipants(currentSeasonId)) {
        const scoreInput = document.getElementById(`score-${p.id}`);
        if (!scoreInput) continue;
        const score = parseInt(scoreInput.value, 10) || 0;
        const description = document.getElementById(`desc-${p.id}`).value.trim();
        if (score < -3 || score > 3) {
            showModalError('eventError', `El puntaje de ${p.name} tiene que ser un entero entre -3 y +3.`);
            return;
        }
        if (score !== 0 || description) {
            const row = { participant_id: p.id, score };
            if (description) row.description = description;
            scores.push(row);
        }
    }

    const payload = { season_id: currentSeasonId, name, date, total_points_disputed: Number.isFinite(points) ? points : 0, scores };
    const ok = await sendProposal('event', payload, {
        button: document.getElementById('btnSaveEvent'), errorId: 'eventError',
        busy: 'Mandando…', idle: 'Mandar al escribano'
    });
    if (!ok) return;
    hideAddEventModal();
    afterProposalSent();
}

async function proposeParticipant() {
    const name = document.getElementById('participantName').value.trim();
    const start = parseInt(document.getElementById('startingPoints').value, 10);
    if (!name) { showModalError('participantError', 'Falta el nombre.'); return; }

    const payload = { name, starting_points: Number.isFinite(start) ? start : 0 };
    if (seasonsReady && currentSeasonId) payload.season_id = currentSeasonId;
    const ok = await sendProposal('participant', payload, {
        button: document.getElementById('btnSaveParticipant'), errorId: 'participantError',
        busy: 'Mandando…', idle: 'Mandar al escribano'
    });
    if (!ok) return;
    hideAddParticipantModal();
    afterProposalSent();
}

// Avisar (sin bloquear) si el nombre ya existe, expulsados incluidos.
function checkParticipantDupe() {
    const el = document.getElementById('participantDupe');
    if (!isProcurador()) { el.hidden = true; return; }
    const name = document.getElementById('participantName').value.trim().toLowerCase();
    const found = name && db?.participants.find(p => p.name.toLowerCase() === name);
    el.textContent = found ? `Ya hay alguien que se llama ${found.name}.` : '';
    el.hidden = !found;
}

// ===================================
// Leer las propuestas
// ===================================

async function loadProposals() {
    proposals.loading = true;
    proposals.error = null;
    try {
        const { data, error } = await supabase
            .from('proposals')
            .select('*')
            .order('created_at', { ascending: false })
            .range(0, 99);
        if (error) throw error;
        proposals.list = data || [];
        proposals.loaded = true;
    } catch (error) {
        proposals.error = error?.message || 'error';
    } finally {
        proposals.loading = false;
    }
}

async function refreshProposals() {
    if (!canLoad()) return;
    await loadProposals();
    renderProposalBadge();
    if (!document.getElementById('proposalsView').hidden) renderProposals();
}

const pendingList = () => proposals.list
    .filter(p => p.status === 'pending')
    .sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)));

// El número del escribano: cuántas esperan su firma. Solo si hay.
function renderProposalBadge() {
    const btn = document.getElementById('btnProposals');
    const badge = document.getElementById('proposalsBadge');
    if (!btn || !badge) return;
    if (appRole !== 'escribano' || !proposals.loaded) {
        badge.hidden = true;
        btn.removeAttribute('aria-label');
        return;
    }
    const n = pendingList().length;
    const before = badge.textContent;
    badge.textContent = n ? String(n) : '';
    badge.hidden = !n;
    btn.setAttribute('aria-label', n ? `Propuestas, ${plural(n, 'pendiente', 'pendientes')}` : 'Propuestas');
    if (n && before && before !== String(n)) {
        badge.classList.remove('is-pop');
        void badge.offsetWidth;
        badge.classList.add('is-pop');
    }
}

// ===================================
// La vista
// ===================================

function openProposals() {
    if (!canLoad()) return;
    // el panel es parte de "Tablas": desde Inicio se cambia de vista
    if (homeOn) showHome(false);
    document.getElementById('proposalNotice').hidden = true;
    document.body.classList.add('is-proposals');
    // la pantalla usa el título de siempre (#pageTitle), con "Volver" arriba
    document.getElementById('btnProposalsBack').hidden = false;
    const view = document.getElementById('proposalsView');
    view.hidden = false;
    view.classList.remove('is-detail');
    proposals.status = '';
    proposals.actionError = null;
    proposals.showAll = false;
    if (appRole === 'escribano') proposals.tab = 'pending';
    proposals.selected = null;
    document.title = `${isProcurador() ? 'Mis propuestas' : 'Propuestas'} · Tabla Cavani y el taburete`;
    window.scrollTo({ top: 0 });
    renderProposals();
    refreshProposals();
}

function closeProposals() {
    document.body.classList.remove('is-proposals');
    document.getElementById('proposalsView').hidden = true;
    document.getElementById('btnProposalsBack').hidden = true;
    renderAll();
}

// Lo que muestra la lista según la cuenta y la pestaña.
function visibleProposals() {
    if (isProcurador()) return proposals.list.slice();
    if (proposals.tab === 'pending') return pendingList();
    return proposals.list.filter(p => p.status === proposals.tab);
}

function renderProposals() {
    const escribano = appRole === 'escribano';
    document.getElementById('pageTitle').textContent = escribano ? 'Propuestas' : 'Mis propuestas';
    document.getElementById('proposalsTabs').hidden = !escribano;
    document.getElementById('proposalsStatus').textContent = proposals.status;

    // el hallazgo bajo el título
    const sub = document.getElementById('pageFinding');
    const pending = pendingList();
    if (!proposals.loaded) {
        sub.textContent = proposals.error ? '' : 'Cargando…';
    } else if (escribano) {
        sub.textContent = !pending.length ? 'Nada para firmar.'
            : pending.length === 1 ? '1 esperando tu firma.'
            : `${pending.length} esperando tu firma. La más vieja es del ${stampDay(pending[0].created_at)}.`;
    } else {
        const count = (s) => proposals.list.filter(p => p.status === s).length;
        const parts = [
            [count('pending'), 'pendiente', 'pendientes'],
            [count('approved'), 'aprobada', 'aprobadas'],
            [count('rejected'), 'rechazada', 'rechazadas']
        ].filter(([n]) => n).map(([n, one, many]) => plural(n, one, many));
        sub.textContent = parts.join(' · ');
    }
    document.getElementById('pendingCount').textContent = proposals.loaded && pending.length ? pending.length : '';
    document.querySelectorAll('#proposalsTabs .view-tab').forEach(tab =>
        tab.setAttribute('aria-pressed', String(tab.dataset.status === proposals.tab)));

    const listEl = document.getElementById('proposalsList');
    const detail = document.getElementById('proposalDetail');

    // carga: el marco final con barras planas del tamaño real
    if (!proposals.loaded && !proposals.error) {
        listEl.innerHTML = '<div class="proposal-skeleton" aria-hidden="true"><i></i><i></i><i></i></div>';
        detail.hidden = true;
        return;
    }
    if (proposals.error && !proposals.loaded) {
        listEl.innerHTML = `<div class="proposals-empty">
            <p>${escribano ? 'No se pudieron traer las propuestas.' : 'No se pudieron traer tus propuestas.'}</p>
            <button type="button" class="btn btn-small" data-action="retry-load">Reintentar</button>
        </div>`;
        detail.hidden = true;
        return;
    }

    const items = visibleProposals();
    if (!items.length) {
        const empty = !escribano
            ? 'Todavía no propusiste nada. Se propone desde la tabla, con «Proponer juntada».'
            : proposals.tab === 'pending' ? 'Nada para firmar. El procurador está tranquilo.'
            : proposals.tab === 'approved' ? 'Todavía no hay aprobadas.' : 'Todavía no hay rechazadas.';
        listEl.innerHTML = `<p class="proposals-empty">${empty}</p>`;
        detail.hidden = true;
        document.getElementById('proposalsView').classList.remove('is-detail');
        return;
    }

    if (!items.some(p => p.id === proposals.selected)) proposals.selected = items[0].id;
    const shown = proposals.showAll ? items : items.slice(0, 20);
    if (!shown.some(p => p.id === proposals.selected)) shown.push(items.find(p => p.id === proposals.selected));

    listEl.innerHTML = shown.map(p => proposalRow(p, escribano)).join('')
        + (shown.length < items.length ? '<button type="button" class="btn btn-small proposals-more" data-action="more">Ver más</button>' : '');
    renderProposalDetail();
}

function proposalRow(p, escribano) {
    const pl = payloadOf(p);
    const selected = p.id === proposals.selected;
    let lead = '';
    let line2;
    if (p.kind === 'participant') {
        // la inicial en el color que le tocaría: el siguiente por antigüedad
        const hue = `var(--s${((db?.participants.length || 0) % PLAYER_COUNT_HUES) + 1})`;
        lead = `<span class="avatar avatar-sm" style="--hue:${hue}" aria-hidden="true"><span>${esc(initials(pl.name))}</span></span>`;
        line2 = `Participante nuevo · arranca con ${Number(pl.starting_points) || 0}`;
    } else {
        const pts = Number(pl.total_points_disputed) || 0;
        line2 = `Juntada${pl.date && /^\d{4}-\d{2}-\d{2}$/.test(pl.date) ? ` · ${shortDay(pl.date)}` : ''} · vale ${plural(pts, 'punto', 'puntos')}`;
    }
    const right = escribano
        ? `<span class="proposal-when">${esc(timeAgo(p.created_at))}</span>`
        : statusPill(p.status);
    if (!escribano) line2 += ` · ${timeAgo(p.created_at)}`;
    return `<button type="button" class="proposal-row${lead ? ' has-lead' : ''}" data-id="${esc(p.id)}"
            ${selected ? 'aria-current="true"' : ''} tabindex="${selected ? 0 : -1}">
        ${lead}
        <span class="proposal-row-text">
            <span class="proposal-row-name">${esc(proposalName(p))}</span>
            <span class="proposal-row-meta">${esc(line2)}</span>
        </span>
        ${right}
    </button>`;
}

// ===================================
// El detalle: el acta como va a quedar
// ===================================

// Aplicar los puntajes propuestos a la tabla de esa fecha, en el cliente.
function tableImpact(pl) {
    const season = seasonById(pl.season_id);
    if (!season || !Array.isArray(pl.scores)) return null;
    const before = seasonRanking(season.id);
    if (before.length < 2) return null;
    const delta = new Map(pl.scores.map(x => [x?.participant_id, Number(x?.score) || 0]));
    const after = before.map(r => ({ ...r, score: r.score + (delta.get(r.id) || 0) }))
        .sort((a, b) => b.score - a.score);
    const posBefore = new Map(before.map((r, i) => [r.id, i + 1]));
    const moves = after
        .map((r, i) => ({ ...r, from: posBefore.get(r.id), to: i + 1, delta: delta.get(r.id) || 0 }))
        .filter(r => r.from !== r.to)
        .slice(0, 5);

    const n = after.length;
    const last = after[n - 1];
    const above = after[n - 2];
    const gap = above.score - last.score;
    const lastLine = gap === 0
        ? { text: `${last.name} y ${above.name} quedan empatados en el último puesto`, ember: true }
        : last.id === before[n - 1].id
            ? { text: `${last.name} sigue último, a ${plural(gap, 'punto', 'puntos')} de ${above.name}`, ember: false }
            : { text: `${last.name} pasa a ser el último`, ember: true };
    return { season, moves, lastLine };
}

function proposalWarnings(p) {
    const pl = payloadOf(p);
    const out = [];
    if (p.kind === 'participant') {
        const found = db?.participants.find(x => x.name.toLowerCase() === String(pl.name || '').trim().toLowerCase());
        if (found) out.push(`Ya hay alguien que se llama ${found.name}.`);
        return out;
    }
    const season = seasonById(pl.season_id);
    if (season && pl.date) {
        if (pl.date > season.close_date) out.push('La fecha es posterior al cierre de la tabla.');
        else if (pl.date < season.start_date) out.push('La fecha es anterior al inicio de la tabla.');
    }
    const name = String(pl.name || '').trim().toLowerCase();
    if (db?.events.some(e => e.date === pl.date && String(e.name).trim().toLowerCase() === name)) {
        out.push(`Ya hay una juntada «${String(pl.name).trim()}» el ${formatActaDate(pl.date)}.`);
    }
    (Array.isArray(pl.scores) ? pl.scores : []).forEach(x => {
        const who = personById(x?.participant_id);
        if (who?.expelled_at && pl.date && String(pl.date) >= String(who.expelled_at) && Number(x.score)) {
            out.push(`${who.name} está expulsado y tiene puntos en esta juntada.`);
        }
    });
    return out;
}

function actaHTML(pl) {
    const list = (Array.isArray(pl.scores) ? pl.scores : []).map(x => {
        const who = personById(x?.participant_id);
        return { x, who, name: who?.name || 'Participante desconocido' };
    }).sort((a, b) => a.name.localeCompare(b.name));
    if (!list.length) return '<p class="proposal-quiet">Sin puntajes: nadie suma ni resta.</p>';
    return `<div class="event-participants">${list.map(({ x, who, name }) => {
        const score = Number(x.score) || 0;
        const cls = score > 0 ? 'positive' : score < 0 ? 'negative' : 'zero';
        const face = who ? avatar(who.id, 'xs') : '';
        return `<div class="participant-score-item ${cls}">
            <div class="participant-score-header">
                <span class="participant-score-name">${face}${esc(name)}</span>
                <span class="participant-score-value ${cls}">${score > 0 ? '+' : ''}${score}</span>
            </div>
            ${x.description ? `<div class="participant-score-description">${esc(x.description)}</div>` : ''}
        </div>`;
    }).join('')}</div>`;
}

function impactHTML(pl, pending, escribano) {
    if (!pending) return '';
    const impact = tableImpact(pl);
    if (!impact) return '';
    const rows = impact.moves.map(m => `
        <div class="kpi-row impact-row">
            <dt>${avatar(m.id, 'xs')}<span>${esc(m.name)}</span></dt>
            <dd class="num">${m.from}.º → ${m.to}.º <span class="impact-delta">${m.delta > 0 ? `+${m.delta}` : m.delta < 0 ? `−${-m.delta}` : 'sin puntos'}</span></dd>
        </div>`).join('');
    return `<h3 class="card-title proposal-section">${escribano ? 'Cómo queda la tabla' : 'Cómo quedaría la tabla'}</h3>
        ${rows ? `<dl class="kpi-list impact-list">${rows}</dl>` : '<p class="proposal-quiet">Nadie cambia de puesto.</p>'}
        <p class="impact-last${impact.lastLine.ember ? ' is-ember' : ''}">${esc(impact.lastLine.text)}.</p>`;
}

function renderProposalDetail() {
    const detail = document.getElementById('proposalDetail');
    const p = proposals.list.find(x => x.id === proposals.selected);
    if (!p) { detail.hidden = true; return; }
    detail.hidden = false;

    const escribano = appRole === 'escribano';
    const pl = payloadOf(p);
    const pending = p.status === 'pending';
    const season = seasonById(pl.season_id);
    const sent = `mandada el ${stampFull(p.created_at)}`;

    let meta;
    let body;
    if (p.kind === 'event') {
        const pts = Number(pl.total_points_disputed) || 0;
        const when = pl.date && /^\d{4}-\d{2}-\d{2}$/.test(pl.date) ? `Juntada del ${longDay(pl.date)}` : 'Juntada sin fecha';
        meta = [when, `vale ${plural(pts, 'punto', 'puntos')}`, season?.name, sent].filter(Boolean).join(' · ');
        body = `<h3 class="card-title proposal-section">El acta</h3>${actaHTML(pl)}${impactHTML(pl, pending, escribano)}`;
    } else {
        meta = ['Participante nuevo', sent].join(' · ');
        const start = Number(pl.starting_points) || 0;
        const where = season ? `Arranca con ${plural(start, 'punto', 'puntos')} en ${season.name}.` : `Arranca con ${plural(start, 'punto', 'puntos')}, sin tabla asignada.`;
        body = `<p class="proposal-lead">${esc(where)}</p>`;
    }

    const warnings = pending ? proposalWarnings(p) : [];
    const warnHTML = warnings.length
        ? `<ul class="import-issues">${warnings.map(w => `<li class="import-issue is-warn">${esc(w)}</li>`).join('')}</ul>` : '';

    let foot = '';
    if (pending && escribano) {
        const err = proposals.actionError;
        foot = `
            ${err ? `<div class="import-issue is-error proposal-error" role="alert">
                <span>${esc(err.message)}</span>
                <button type="button" class="btn btn-small" data-action="retry-act" data-kind="${esc(err.kind)}">Reintentar</button>
            </div>` : ''}
            <div class="form-group">
                <label for="proposalNote">Nota para el procurador</label>
                <textarea id="proposalNote" class="input-field" rows="2" maxlength="280" aria-describedby="proposalNoteHelp">${esc(proposals.noteDraft || '')}</textarea>
                <p class="field-help" id="proposalNoteHelp">Obligatoria si la rechazás.</p>
            </div>
            <div class="modal-actions proposal-actions">
                <button type="button" class="btn btn-danger" data-action="reject"${proposals.acting ? ' disabled' : ''}>${proposals.acting === 'reject' ? 'Rechazando…' : 'Rechazar'}</button>
                <button type="button" class="btn btn-primary" data-action="approve"${proposals.acting ? ' disabled' : ''}>${proposals.acting === 'approve' ? 'Aprobando…' : 'Aprobar y cargar'}</button>
            </div>`;
    } else if (!pending) {
        const verb = p.status === 'approved' ? 'Aprobada' : 'Rechazada';
        foot = `<p class="proposal-review">${verb}${p.reviewed_at ? ` el ${esc(stampDay(p.reviewed_at))}` : ''}.</p>
            ${p.review_note ? `<div class="proposal-said"><p class="proposal-said-label">El escribano dijo:</p><p>${esc(p.review_note)}</p></div>` : ''}
            ${p.status === 'approved' && p.kind === 'event' && p.applied_id
                ? '<button type="button" class="btn btn-small" data-action="goto">Ver en la tabla</button>' : ''}`;
    }

    detail.innerHTML = `
        <button type="button" class="btn btn-small proposals-back-list" data-action="back-list">← ${escribano ? 'Propuestas' : 'Mis propuestas'}</button>
        <header class="proposal-head">
            <h2 id="proposalDetailTitle">${esc(proposalName(p))}</h2>
            ${statusPill(p.status)}
        </header>
        <p class="proposal-meta">${esc(meta)}</p>
        ${body}
        ${warnHTML}
        ${foot}`;
    updateNoteCounter();
}

function updateNoteCounter() {
    const note = document.getElementById('proposalNote');
    const help = document.getElementById('proposalNoteHelp');
    if (!note || !help) return;
    const n = note.value.length;
    help.textContent = n >= 240 ? `Obligatoria si la rechazás. ${n}/280` : 'Obligatoria si la rechazás.';
}

// ===================================
// Firmar: aprobar o rechazar
// ===================================

async function actOnProposal(kind) {
    const p = proposals.list.find(x => x.id === proposals.selected);
    if (!p || p.status !== 'pending' || proposals.acting) return;
    const noteEl = document.getElementById('proposalNote');
    const note = noteEl?.value.trim() || '';
    proposals.noteDraft = noteEl?.value || '';

    if (kind === 'reject' && !note) {
        document.getElementById('proposalNoteHelp').textContent = 'Escribí por qué, así el procurador se entera.';
        document.getElementById('proposalNoteHelp').classList.add('is-error');
        noteEl.setAttribute('aria-invalid', 'true');
        noteEl.focus();
        return;
    }

    proposals.acting = kind;
    proposals.actionError = null;
    renderProposalDetail();

    const { data, error } = kind === 'approve'
        ? await supabase.rpc('approve_proposal', { p_id: p.id })
        : await supabase.rpc('reject_proposal', { p_id: p.id, p_note: note });
    proposals.acting = false;

    if (error) {
        proposals.actionError = {
            kind,
            message: kind === 'approve'
                ? `No se pudo aprobar: ${error.message}. No se cargó nada.`
                : `No se pudo rechazar: ${error.message}.`
        };
        renderProposalDetail();
        return;
    }

    const row = Array.isArray(data) ? data[0] : data;
    const updated = { ...p, ...(row || {}), status: row?.status || (kind === 'approve' ? 'approved' : 'rejected') };
    const pl = payloadOf(p);
    proposals.noteDraft = '';
    if (kind === 'approve') {
        const season = seasonById(pl.season_id);
        proposals.status = p.kind === 'event'
            ? `Listo: «${proposalName(p)}» ya está en la ${season?.name || 'tabla'}.`
            : `Listo: ${proposalName(p)} ya está en la tabla.`;
    } else {
        proposals.status = 'Rechazada. El procurador va a ver tu nota.';
    }

    // la fila se va de la lista y queda elegida la siguiente
    const rowEl = document.querySelector(`.proposal-row[data-id="${CSS.escape(p.id)}"]`);
    const next = pendingList().find(x => x.id !== p.id && String(x.created_at) >= String(p.created_at))
        || pendingList().find(x => x.id !== p.id);
    const finish = () => {
        proposals.list = proposals.list.map(x => x.id === p.id ? updated : x);
        proposals.selected = next?.id || null;
        renderProposals();
        renderProposalBadge();
        document.querySelector('.proposal-row[aria-current="true"]')?.focus();
    };
    if (rowEl && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
        rowEl.style.height = `${rowEl.offsetHeight}px`;
        void rowEl.offsetHeight;
        rowEl.classList.add('is-leaving');
        setTimeout(finish, 240);
    } else {
        finish();
    }

    // lo aprobado ya está en la base: la tabla se vuelve a leer
    if (kind === 'approve') {
        rankingDrawn = false;
        raceDrawn = false;
        loadAndRenderAll();
    }
}

// "Ver en la tabla": la tabla de esa juntada, con el acta destellando.
async function gotoApproved() {
    const p = proposals.list.find(x => x.id === proposals.selected);
    if (!p?.applied_id) return;
    const seasonId = payloadOf(p).season_id;
    closeProposals();
    currentView = 'tabla';
    if (seasons.some(s => s.id === seasonId)) await selectSeason(seasonId);
    else await renderAll();
    const card = document.querySelector(`.event-card[data-event-id="${CSS.escape(p.applied_id)}"]`);
    if (!card) return;
    card.classList.add('is-in');
    card.scrollIntoView({ block: 'center', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
    card.classList.add('is-flash');
    setTimeout(() => card.classList.remove('is-flash'), 1000);
}

function selectProposal(id, { focus = false } = {}) {
    if (proposals.selected !== id) {
        proposals.selected = id;
        proposals.status = '';
        proposals.actionError = null;
        proposals.noteDraft = '';
    }
    document.querySelectorAll('.proposal-row').forEach(row => {
        const on = row.dataset.id === id;
        if (on) row.setAttribute('aria-current', 'true'); else row.removeAttribute('aria-current');
        row.tabIndex = on ? 0 : -1;
        if (on && focus) row.focus();
    });
    document.getElementById('proposalsStatus').textContent = '';
    renderProposalDetail();
}

// ===================================
// Cableado
// ===================================

document.addEventListener('DOMContentLoaded', () => {
    document.getElementById('btnProposals').addEventListener('click', openProposals);
    document.getElementById('btnProposalsBack').addEventListener('click', closeProposals);
    document.getElementById('btnNoticeMine').addEventListener('click', openProposals);
    document.getElementById('btnNoticeClose').addEventListener('click', () => {
        document.getElementById('proposalNotice').hidden = true;
    });
    document.getElementById('participantName').addEventListener('input', checkParticipantDupe);

    document.getElementById('proposalsTabs').addEventListener('click', (e) => {
        const tab = e.target.closest('.view-tab');
        if (!tab || tab.dataset.status === proposals.tab) return;
        proposals.tab = tab.dataset.status;
        proposals.selected = null;
        proposals.status = '';
        proposals.actionError = null;
        proposals.showAll = false;
        document.getElementById('proposalsView').classList.remove('is-detail');
        renderProposals();
    });

    const list = document.getElementById('proposalsList');
    list.addEventListener('click', (e) => {
        const action = e.target.closest('[data-action]')?.dataset.action;
        if (action === 'retry-load') { proposals.error = null; renderProposals(); refreshProposals(); return; }
        if (action === 'more') { proposals.showAll = true; renderProposals(); return; }
        const row = e.target.closest('.proposal-row');
        if (!row) return;
        selectProposal(row.dataset.id);
        // en el celu, un panel a la vez
        document.getElementById('proposalsView').classList.add('is-detail');
        if (window.innerWidth <= 640) window.scrollTo({ top: 0 });
    });
    // flechas: mueven la elección en la lista
    list.addEventListener('keydown', (e) => {
        if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
        const rows = [...list.querySelectorAll('.proposal-row')];
        const i = rows.findIndex(r => r.dataset.id === proposals.selected);
        const next = rows[Math.min(rows.length - 1, Math.max(0, i + (e.key === 'ArrowDown' ? 1 : -1)))];
        if (!next) return;
        e.preventDefault();
        selectProposal(next.dataset.id, { focus: true });
    });

    const detail = document.getElementById('proposalDetail');
    detail.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-action]');
        if (!btn) return;
        const action = btn.dataset.action;
        if (action === 'approve' || action === 'reject') actOnProposal(action);
        else if (action === 'retry-act') actOnProposal(btn.dataset.kind);
        else if (action === 'goto') gotoApproved();
        else if (action === 'back-list') {
            document.getElementById('proposalsView').classList.remove('is-detail');
            document.querySelector('.proposal-row[aria-current="true"]')?.focus();
        }
    });
    detail.addEventListener('input', (e) => {
        if (e.target.id !== 'proposalNote') return;
        proposals.noteDraft = e.target.value;
        e.target.removeAttribute('aria-invalid');
        document.getElementById('proposalNoteHelp').classList.remove('is-error');
        updateNoteCounter();
    });
});
