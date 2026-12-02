// ===================================
// LA PORTADA: el asado y la clave
// ===================================

// Sin una sesión con rol (grupo, escribano o procurador) no se ve nada de la
// tabla: solo el login sobre el cielo de noche. Sin sesión no se le pide nada
// a la base.
//
// Ya adentro, la vista "Inicio" es un asado de noche dibujado en SVG: parrilla,
// pileta, pelota y los del grupo con sus caras (salen de los datos ya cargados).
// El expulsado no está en el asado: pasa por detrás del cerco con sombrero de
// mariachi. Las poses se reparten al azar: "¿quién es el asador hoy?".
//
// Ojo con SVG: una animación CSS de transform pisa el atributo transform del
// mismo elemento. Siempre un <g> posiciona y otro <g> adentro anima.

(() => {
    // Cada cuenta es un usuario de Supabase con un correo fijo. Las claves no
    // están acá: las verifica el servidor.
    const ACCOUNTS = {
        grupo: 'grupo@tablacavani.app',
        escribano: 'escribano@tablacavani.app',
        procurador: 'procurador@tablacavani.app'
    };
    const LABEL = { grupo: 'Clave del grupo', escribano: 'Clave del escribano', procurador: 'Clave del procurador' };

    const MSG = {
        empty: 'Poné la clave.',
        wrong: 'Esa no es. Probá de nuevo o preguntale al escribano.',
        offline: 'No hay conexión con la tabla. Probá en un rato.',
        many: 'Muchos intentos seguidos. Esperá un minuto.',
        noRole: 'Esa cuenta no tiene acceso a la tabla. Hablale al escribano.',
        out: 'Saliste. Hasta el próximo asado.',
        expired: 'Se cerró la sesión. Entrá de nuevo.'
    };

    const reduced = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

    // ===================================
    // La escena
    // ===================================

    const POSES = ['asador', 'pileta', 'taburete', 'brindis', 'picada', 'jueguito-a', 'jueguito-b'];

    // Composiciones: los pies de cada pose, en coordenadas de cada viewBox.
    const LAYOUT = {
        land: {
            w: 1600, fenceTop: 470, grassTop: 540,
            pileta: { x: 180, y: 640, w: 380, h: 190 }, parrilla: { x: 690, y: 640, w: 270 },
            pose: {
                asador: [1020, 800, 1], pileta: [370, 760, 0.95], taburete: [1310, 650, 0.86], brindis: [1160, 650, 0.86],
                picada: [615, 875, 1], 'jueguito-a': [1150, 885, 1], 'jueguito-b': [1350, 885, 1]
            },
            ball: [1180, 880, 140, -260], bulbs: [[760, 120], [1560, 150]], moon: [1460, 90, 40],
            mex: { x: 1480, y: 470, stop: -260, end: -560 },
            // el globo, al costado de la cara: siempre dentro de lo que se ve
            bubble: { side: 1, x: 56, y: -60, s: 1.4 }
        },
        port: {
            w: 900, fenceTop: 420, grassTop: 480,
            pileta: { x: 130, y: 840, w: 400, h: 210 }, parrilla: { x: 300, y: 560, w: 260 },
            pose: {
                asador: [630, 720, 1], pileta: [330, 960, 0.95], taburete: [780, 640, 0.86], brindis: [230, 600, 0.86],
                picada: [100, 800, 0.95], 'jueguito-a': [625, 1070, 1], 'jueguito-b': [820, 1070, 1]
            },
            ball: [655, 1065, 140, -230], bulbs: [[40, 150], [860, 190]], moon: [700, 120, 44],
            mex: { x: 800, y: 420, stop: -240, end: -560 },
            // en retrato el globo va a la izquierda (a la derecha no entra) y más grande
            bubble: { side: -1, x: -56, y: -30, s: 1.8 }
        }
    };

    // esc() es el de script.js (se carga antes)
    const attr = esc;

    // Solo fotos del bucket público "fotos" de este proyecto de Supabase:
    // nada de otro origen se mete en la escena.
    const PHOTO_PREFIX = `${String(typeof SUPABASE_URL === 'string' ? SUPABASE_URL : '').replace(/\/$/, '')}/storage/v1/object/public/fotos/`;
    function safePhoto(url) {
        if (!url) return '';
        try {
            const u = new URL(url, location.href);
            return u.href.startsWith(PHOTO_PREFIX) ? u.href : '';
        } catch {
            return '';
        }
    }

    let clip = 0;
    function headSVG(f, cx, cy, r) {
        const id = `lp-h${++clip}`;
        const tint = `color-mix(in srgb, ${f.hue} 22%, var(--raised))`;
        const photo = safePhoto(f.photo_url);
        // si la foto no carga, se saca y queda la inicial (mismo criterio que avatar())
        const img = photo
            ? `<image href="${attr(photo)}" x="${cx - r}" y="${cy - r}" width="${2 * r}" height="${2 * r}" clip-path="url(#${id})" preserveAspectRatio="xMidYMid slice" onerror="this.remove()"/>`
            : '';
        return `<clipPath id="${id}"><circle cx="${cx}" cy="${cy}" r="${r}"/></clipPath>
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="${tint}"/>
            <text class="initial" x="${cx}" y="${cy}" fill="${f.hue}" font-size="${r * 0.9}">${attr((f.name || '')[0] || '')}</text>${img}
            <circle class="head-ring" cx="${cx}" cy="${cy}" r="${r}"/>`;
    }

    // Un cuerpo de dibujito: el origen está en los pies.
    function bodySVG(f, { arms = [20, -20], sit = false, legs = true } = {}) {
        const leg = sit
            ? `<path class="ink" d="M-12 -58 H-48 V0" fill="none" stroke="var(--nested)" stroke-width="14"/>
               <g class="leg-swing"><path d="M12 -58 H40 V0" fill="none" stroke="var(--nested)" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/></g>`
            : legs
                ? `<line x1="-11" y1="-60" x2="-13" y2="0" stroke="var(--nested)" stroke-width="14" stroke-linecap="round"/>
                   <g class="leg-kick"><line x1="11" y1="-60" x2="13" y2="0" stroke="var(--nested)" stroke-width="14" stroke-linecap="round"/></g>`
                : '';
        const arm = (side, deg) => `<g transform="translate(${side * 24} -112)"><g class="arm arm-${side < 0 ? 'l' : 'r'}" style="transform:rotate(${deg}deg)">
            <line x1="0" y1="0" x2="0" y2="46" stroke="${f.hue}" stroke-width="12" stroke-linecap="round"/>
            <circle cx="0" cy="52" r="7" fill="var(--scene-skin)" class="ink"/></g></g>`;
        return `${leg}<rect class="ink" x="-27" y="-128" width="54" height="74" rx="22" fill="${f.hue}"/>
            ${arm(-1, arms[0])}${arm(1, arms[1])}${headSVG(f, 0, -178, 46)}`;
    }

    function personSVG(f, pose, [x, y, s], i) {
        const kind = pose.replace(/-.*/, '');
        const b = pose.endsWith('-b') ? ' b' : '';
        let inner = '';
        if (kind === 'asador') {
            inner = `${bodySVG(f, { arms: [15, 30] })}
                <g transform="translate(24 -112)"><g class="arm arm-r" style="transform:rotate(30deg)"><line x1="0" y1="52" x2="-4" y2="96" stroke="var(--control)" stroke-width="5" stroke-linecap="round"/></g></g>`;
        } else if (kind === 'taburete') {
            inner = `<rect class="ink" x="-30" y="-58" width="60" height="12" rx="6" fill="var(--scene-meat)"/>
                <line x1="-22" y1="-46" x2="-28" y2="0" stroke="var(--scene-meat)" stroke-width="7" stroke-linecap="round"/>
                <line x1="22" y1="-46" x2="28" y2="0" stroke="var(--scene-meat)" stroke-width="7" stroke-linecap="round"/>
                <g transform="translate(0 -8)">${bodySVG(f, { arms: [25, -25], sit: true })}</g>`;
        } else if (kind === 'pileta') {
            inner = `<g transform="translate(0 70)">${bodySVG(f, { arms: [150, -150], legs: false })}</g>
                <ellipse class="ink" cx="0" cy="-12" rx="50" ry="16" fill="var(--pill-ember-ink)"/>
                <path d="M-30 -24 v22 M0 -28 v32 M30 -24 v22" stroke="#fff" stroke-width="7"/>`;
        } else if (kind === 'brindis') {
            inner = `${bodySVG(f, { arms: [20, 150] })}
                <g transform="translate(24 -112)"><g class="arm arm-r" style="transform:rotate(150deg)"><path class="ink" d="M-9 50 h18 l-3 26 h-12z" fill="var(--scene-meat-dark)"/></g></g>`;
        } else if (kind === 'picada') {
            inner = `${bodySVG(f, { arms: [-60, 60] })}
                <rect class="ink" x="-58" y="-98" width="116" height="16" rx="8" fill="var(--scene-meat)"/>
                <rect x="-44" y="-110" width="34" height="12" rx="6" fill="var(--scene-meat-dark)"/><rect x="-4" y="-110" width="40" height="12" rx="6" fill="var(--scene-asado)"/>`;
        } else {
            inner = bodySVG(f, { arms: [30, -30] });
        }
        return `<g transform="translate(${x} ${y}) scale(${s})"><g class="person" style="--i:${i}"><g class="pose-${kind}${b}">${inner}</g></g></g>`;
    }

    // El expulsado: detrás del cerco, con sombrero, bigote y maracas. Ningún
    // texto dice por qué: solo el gag y "FUA!!! No manchen :(".
    function mexicanSVG(f, L, k) {
        const { x, y, stop, end } = L.mex;
        return `<g transform="translate(${x} ${y})"><g class="mex" style="--mex-stop:${stop}px;--mex-end:${end}px;--mex-delay:${3 + k * 8}s"><g class="mex-body">
            <g transform="translate(-58 -40)"><g class="maraca l"><line x1="0" y1="0" x2="0" y2="-26" stroke="var(--scene-meat)" stroke-width="5"/><ellipse class="ink" cx="0" cy="-36" rx="12" ry="15" fill="var(--s3)"/></g></g>
            <g transform="translate(58 -40)"><g class="maraca r"><line x1="0" y1="0" x2="0" y2="-26" stroke="var(--scene-meat)" stroke-width="5"/><ellipse class="ink" cx="0" cy="-36" rx="12" ry="15" fill="var(--negative)"/></g></g>
            ${headSVG(f, 0, -40, 38)}
            <path class="ink" d="M-22 -20 q11 -10 22 -2 q11 -8 22 2 q-6 10 -22 4 q-16 6 -22 -4z" fill="var(--scene-ink)" stroke-width="2"/>
            <g class="hat"><ellipse class="ink" cx="0" cy="-62" rx="66" ry="13" fill="var(--scene-straw)"/>
                <path class="ink" d="M-24 -64 q4 -40 24 -42 q20 2 24 42z" fill="var(--scene-straw)"/>
                <path d="M-22 -72 l8 -6 l8 6 l8 -6 l8 6 l8 -6 l6 5" fill="none" stroke="var(--negative)" stroke-width="4"/></g>
            ${bubbleSVG(L.bubble)}
            <g transform="translate(-70 -126)"><g class="note"><path d="M7 22 V4 L18 1 V18" fill="none" stroke="var(--text)" stroke-width="2.5" stroke-linejoin="round"/>
                <ellipse cx="5" cy="23" rx="5" ry="4" fill="var(--text)"/><ellipse cx="15" cy="19" rx="5" ry="4" fill="var(--text)"/></g></g>
        </g></g></g>`;
    }

    // "FUA!!! / No manchen :(": globo blanco de dos líneas, al lado de la cara.
    function bubbleSVG({ side, x, y, s }) {
        const w = 150, h = 76, cx = side * w / 2;
        const rect = side > 0 ? 0 : -w;
        const tail = `M${side * 14} -6 L${side * -12} 14 L${side * 34} -4 Z`;
        const font = 'Barlow Condensed, Arial Narrow, sans-serif';
        return `<g transform="translate(${x} ${y}) scale(${s})"><g class="bubble" style="transform-origin:${side > 0 ? '0' : '100%'} 100%">
            <rect x="${rect}" y="${-h}" width="${w}" height="${h}" rx="20" fill="var(--text)"/>
            <path d="${tail}" fill="var(--text)"/>
            <text x="${cx}" y="-42" text-anchor="middle" font-family="${font}" font-weight="700" font-size="30" fill="#000">FUA!!!</text>
            <text x="${cx}" y="-14" text-anchor="middle" font-family="${font}" font-weight="700" font-size="21" fill="#000">No manchen :(</text>
        </g></g>`;
    }

    function sceneSVG(L, group, outs, poses) {
        const P = L.pileta, G = L.parrilla, gx = G.x, gy = G.y, gw = G.w;
        const stars = Array.from({ length: 18 }, (_, i) =>
            `<circle cx="${(i * 97 + 40) % L.w}" cy="${30 + (i * 53) % (L.fenceTop - 120)}" r="1.6" fill="var(--faint)" opacity=".55"/>`).join('');
        const [b0, b1] = L.bulbs;
        const n = 11;
        const bulbs = Array.from({ length: n }, (_, i) => {
            const t = i / (n - 1);
            const bx = b0[0] + (b1[0] - b0[0]) * t;
            const by = b0[1] + (b1[1] - b0[1]) * t + Math.sin(Math.PI * t) * 60;
            return `<circle class="bulb" cx="${bx.toFixed(1)}" cy="${(by + 8).toFixed(1)}" r="6" fill="var(--pill-ember-ink)"/>`;
        }).join('');
        const wire = `<path d="M${b0[0]} ${b0[1]} Q${(b0[0] + b1[0]) / 2} ${(b0[1] + b1[1]) / 2 + 120} ${b1[0]} ${b1[1]}" fill="none" stroke="var(--nested)" stroke-width="2"/>`;
        const fence = `<rect x="0" y="${L.fenceTop}" width="${L.w}" height="22" rx="11" fill="var(--raised)"/>
            <rect x="0" y="${L.fenceTop + 34}" width="${L.w}" height="22" rx="11" fill="var(--raised)"/>
            ${Array.from({ length: Math.ceil(L.w / 160) + 1 }, (_, i) =>
                `<rect x="${i * 160 + 40}" y="${L.fenceTop - 12}" width="16" height="${L.grassTop - L.fenceTop + 14}" rx="8" fill="var(--nested)"/>`).join('')}`;
        const waves = (cls, y, op) => `<g class="waves ${cls}"><path d="${Array.from({ length: 8 }, (_, i) =>
            `M${P.x - 120 + i * 120} ${y} q30 -10 60 0 t60 0`).join(' ')}" fill="none" stroke="var(--scene-wave)" stroke-width="4" stroke-linecap="round" opacity="${op}"/></g>`;
        const pool = `<rect class="ink" x="${P.x - 14}" y="${P.y - 14}" width="${P.w + 28}" height="${P.h + 28}" rx="36" fill="var(--nested)"/>
            <clipPath id="lp-water${L.w}"><rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" rx="24"/></clipPath>
            <g clip-path="url(#lp-water${L.w})"><rect x="${P.x}" y="${P.y}" width="${P.w}" height="${P.h}" fill="var(--scene-water)"/>
                ${waves('back', P.y + 40, 0.35)}${waves('', P.y + P.h * 0.55, 0.5)}${waves('back', P.y + P.h - 30, 0.3)}</g>`;
        const coals = Array.from({ length: 7 }, (_, i) =>
            `<circle class="coal" cx="${gx + 24 + i * (gw - 48) / 6}" cy="${gy + 36}" r="13" fill="${i % 2 ? 'var(--ember)' : 'var(--pill-ember-ink)'}"/>`).join('');
        const bars = Array.from({ length: 6 }, (_, i) =>
            `<rect x="${gx - 6}" y="${gy + i * 7}" width="${gw + 12}" height="3.5" rx="1.75" fill="var(--control)"/>`).join('');
        // las chispas del tipeo: salen de la parrilla
        const sparks = [0.3, 0.5, 0.7].map(t =>
            `<g transform="translate(${gx + gw * t} ${gy - 6})"><circle class="spark" cx="0" cy="0" r="4"/></g>`).join('');
        const grill = `<g class="smoke"><circle cx="${gx + gw * 0.35}" cy="${gy - 10}" r="26" fill="var(--muted)" opacity=".2"/><circle cx="${gx + gw * 0.55}" cy="${gy - 10}" r="30" fill="var(--muted)" opacity=".2"/><circle cx="${gx + gw * 0.75}" cy="${gy - 10}" r="24" fill="var(--muted)" opacity=".2"/></g>
            <line x1="${gx + 20}" y1="${gy + 50}" x2="${gx + 10}" y2="${gy + 165}" stroke="var(--nested)" stroke-width="10" stroke-linecap="round"/>
            <line x1="${gx + gw - 20}" y1="${gy + 50}" x2="${gx + gw - 10}" y2="${gy + 165}" stroke="var(--nested)" stroke-width="10" stroke-linecap="round"/>
            <rect class="ink" x="${gx}" y="${gy + 10}" width="${gw}" height="52" rx="10" fill="var(--nested)"/>${coals}
            <g>${bars}</g>
            <rect class="ink flip" x="${gx + 30}" y="${gy - 12}" width="64" height="18" rx="9" fill="var(--scene-meat)"/>
            <rect class="ink" x="${gx + 104}" y="${gy - 12}" width="58" height="18" rx="9" fill="var(--scene-meat-dark)"/>
            <rect class="ink" x="${gx + 172}" y="${gy - 16}" width="${gw - 196}" height="22" rx="6" fill="var(--scene-asado)"/>
            ${sparks}`;
        // la pelota: dos grupos anidados dibujan la parábola; si la clave
        // está mal, se va a la pileta y salpica
        const [bx, by, dx, dy] = L.ball;
        const poolCx = P.x + P.w / 2, poolCy = P.y + P.h / 2;
        const ball = `<g transform="translate(${bx} ${by - 40})"><g class="ball-fall" style="--fall-dx:${poolCx - bx}px;--fall-dy:${poolCy - (by - 40)}px">
            <g class="ball-x" style="--ball-dx:${dx}px"><g class="ball-y" style="--ball-dy:${dy}px"><g class="ball-spin">
            <circle class="ink" cx="0" cy="0" r="16" fill="#fff"/><path d="M0 -6 l6 4 -2 7 h-8 l-2 -7z" fill="var(--scene-ink)"/></g></g></g></g></g>
            <g transform="translate(${poolCx} ${poolCy})"><g class="splash">
                <circle cx="-18" cy="-6" r="6" fill="var(--scene-wave)"/><circle cx="0" cy="-14" r="7" fill="var(--scene-wave)"/><circle cx="18" cy="-6" r="6" fill="var(--scene-wave)"/></g></g>`;
        const people = group.map((f, i) => personSVG(f, poses[i % poses.length], L.pose[poses[i % poses.length]], i));
        const moon = L.moon
            ? `<circle cx="${L.moon[0]}" cy="${L.moon[1]}" r="${L.moon[2]}" fill="var(--nested)"/><circle cx="${L.moon[0] + 14}" cy="${L.moon[1] - 8}" r="${L.moon[2]}" fill="var(--ground)"/>`
            : '';
        return `<rect width="100%" height="100%" fill="var(--ground)"/>${moon}${stars}${wire}<g>${bulbs}</g>
            ${outs.map((f, k) => mexicanSVG(f, L, k)).join('')}${fence}
            <rect x="0" y="${L.grassTop}" width="${L.w}" height="2000" fill="var(--scene-grass)"/>
            ${pool}${grill}${people.join('')}${ball}`;
    }

    // Las caras llegan en orden de antigüedad, con su color de siempre
    // (hueByPlayer en script.js) y la marca de expulsado.
    function drawScene(faces) {
        const group = faces.filter(f => !f.expelled);
        const outs = faces.filter(f => f.expelled);
        // lo que cambia en cada visita: quién hace cada cosa
        const poses = POSES.slice();
        for (let i = poses.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [poses[i], poses[j]] = [poses[j], poses[i]];
        }
        clip = 0;
        document.getElementById('sceneLand').innerHTML = sceneSVG(LAYOUT.land, group, outs, poses);
        document.getElementById('scenePort').innerHTML = sceneSVG(LAYOUT.port, group, outs, poses);
    }

    // ===================================
    // El formulario
    // ===================================

    const $ = (id) => document.getElementById(id);
    let account = 'grupo';
    let wired = false;

    function setMessage(text, isError = false) {
        const msg = $('loginMsg');
        msg.textContent = text || '';
        msg.className = `msg${isError ? ' is-error' : ''}`;
    }

    function setAccount(value, { focus = true } = {}) {
        account = ACCOUNTS[value] ? value : 'grupo';
        $('keyLabel').textContent = LABEL[account];
        const radio = document.querySelector(`input[name="who"][value="${account}"]`);
        if (radio) radio.checked = true;
        if (focus) $('loginKey').focus();
    }

    function openPicker() {
        const who = $('loginWho');
        const other = $('loginOther');
        who.hidden = false;
        other.hidden = true;
        other.setAttribute('aria-expanded', 'true');
    }

    // Error de clave: tiembla el login y la pelota se va a la pileta.
    function wrongKey(text) {
        const landing = $('landing');
        const key = $('loginKey');
        key.setAttribute('aria-invalid', 'true');
        setMessage(text, true);
        landing.classList.remove('is-wrong');
        void landing.offsetWidth;
        landing.classList.add('is-wrong');
        clearTimeout(wrongKey.t);
        wrongKey.t = setTimeout(() => landing.classList.remove('is-wrong'), 1400);
        key.select();
    }

    function classifyAuthError(error) {
        const status = error?.status;
        if (status === 429) return MSG.many;
        if (!navigator.onLine || error?.name === 'AuthRetryableFetchError' || status === 0 || (status >= 500)) return MSG.offline;
        return MSG.wrong;
    }

    async function submit(e) {
        e.preventDefault();
        const key = $('loginKey');
        const enter = $('loginEnter');
        if (!key.value) {
            key.setAttribute('aria-invalid', 'true');
            setMessage(MSG.empty, true);
            key.focus();
            return;
        }
        if (!window.supabase?.auth) { setMessage(MSG.offline, true); return; }

        enter.disabled = true;
        enter.textContent = 'Entrando…';
        setMessage('');
        try {
            const { error } = await supabase.auth.signInWithPassword({ email: ACCOUNTS[account], password: key.value });
            if (error) { wrongKey(classifyAuthError(error)); return; }

            let role = null;
            try {
                role = await fetchRole();
            } catch {
                await safeSignOut();
                setMessage(MSG.offline, true);
                return;
            }
            if (!role) {
                await safeSignOut();
                wrongKey(MSG.noRole);
                return;
            }
            try { localStorage.setItem('tc-account', account); } catch { /* modo privado */ }
            key.value = '';
            await leaveLanding();
            enterApp(role);
        } catch (error) {
            wrongKey(classifyAuthError(error));
        } finally {
            enter.disabled = false;
            enter.textContent = 'Entrar';
        }
    }

    // Entrar bien: el login se va hacia arriba.
    function leaveLanding() {
        const landing = $('landing');
        if (reduced()) { landing.hidden = true; return Promise.resolve(); }
        landing.classList.add('is-leaving');
        return new Promise(resolve => setTimeout(() => {
            landing.hidden = true;
            landing.classList.remove('is-leaving', 'enter-in');
            resolve();
        }, 300));
    }

    function wire() {
        if (wired) return;
        wired = true;
        $('loginForm').addEventListener('submit', submit);
        $('loginKey').addEventListener('input', () => {
            $('loginKey').removeAttribute('aria-invalid');
            if ($('loginMsg').classList.contains('is-error')) setMessage('');
        });
        $('loginOther').addEventListener('click', () => {
            openPicker();
            document.querySelector('input[name="who"]:checked')?.focus();
        });
        document.querySelectorAll('input[name="who"]').forEach(r =>
            r.addEventListener('change', () => setAccount(r.value)));

    }

    // El cielo del login: estrellas y luna, nada del asado.
    function drawSky() {
        const sky = $('signinSky');
        if (!sky || sky.childElementCount) return;
        // pseudoaleatorio con semilla fija: el mismo cielo siempre, sin diagonales,
        // y despejado detrás del formulario (el centro)
        let seed = 7;
        const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
        const stars = [];
        while (stars.length < 60) {
            const x = rnd() * 1600, y = rnd() * 900;
            if (x > 420 && x < 1180 && y > 200 && y < 700) continue;
            const big = rnd() > 0.85;
            stars.push(`<circle cx="${x.toFixed(0)}" cy="${y.toFixed(0)}" r="${big ? 2.4 : 1.5}" fill="var(--faint)" opacity="${big ? 0.8 : 0.5}"/>`);
        }
        sky.innerHTML = `${stars.join('')}<circle cx="1380" cy="150" r="56" fill="var(--nested)"/><circle cx="1400" cy="138" r="56" fill="var(--ground)"/>`;
    }

    // ===================================
    // Inicio (con sesión): la escena del asado
    // ===================================

    let homeWired = false;
    function wireHome() {
        if (homeWired) return;
        homeWired = true;
        const home = $('homeView');
        const pause = $('homePause');
        pause.addEventListener('click', () => {
            const on = home.classList.toggle('is-paused');
            pause.setAttribute('aria-pressed', String(on));
            pause.textContent = on ? 'Seguir el asado' : 'Pausar el asado';
        });
        // pestaña oculta: todo quieto (si Inicio no se ve, display:none ya lo frena)
        document.addEventListener('visibilitychange', () => {
            home.classList.toggle('is-paused', document.hidden || pause.getAttribute('aria-pressed') === 'true');
        });
    }

    // faces: [{ name, photo_url, expelled, hue }] en orden de antigüedad
    function drawHomeScene(faces) {
        wireHome();
        drawScene(faces);
        const home = $('homeView');
        home.classList.remove('enter-in');
        void home.offsetWidth;
        home.classList.add('enter-in');
    }

    async function showLanding(message = '', isError = false) {
        wire();
        const landing = $('landing');
        landing.hidden = false;
        landing.classList.add('enter-in');
        document.body.classList.add('is-gated');
        document.title = 'Tabla Cavani y el taburete';

        let saved = 'grupo';
        try { saved = localStorage.getItem('tc-account') || 'grupo'; } catch { /* modo privado */ }
        if (saved !== 'grupo' && ACCOUNTS[saved]) openPicker();
        setAccount(saved, { focus: false });
        setMessage(message, isError);
        // en desktop el foco va al campo; en el celu no se abre el teclado encima de la escena
        if (matchMedia('(pointer: fine)').matches) $('loginKey').focus();
        drawSky();
    }

    // ===================================
    // La sesión
    // ===================================

    async function fetchRole() {
        const { data, error } = await supabase.rpc('app_role');
        if (error) throw error;
        return typeof data === 'string' && data ? data : null;
    }

    // la de script.js: si no hay red, borra igual la sesión local
    const safeSignOut = () => signOutEverywhere();

    // Al abrir: si ya había sesión con rol, directo a la tabla; si no, la portada.
    async function startGate() {
        const boot = $('boot');
        const slow = setTimeout(() => { boot.hidden = false; }, 400);

        let bye = '';
        try { bye = sessionStorage.getItem('tc-bye') || ''; sessionStorage.removeItem('tc-bye'); } catch { /* modo privado */ }
        let message = bye === 'out' ? MSG.out : bye === 'expired' ? MSG.expired : '';
        let isError = false;
        let role = null;

        if (window.supabase?.auth) {
            try {
                const { data } = await supabase.auth.getSession();
                if (data?.session) {
                    role = await fetchRole();
                    if (!role) {
                        await safeSignOut();
                        message = MSG.noRole;
                        isError = true;
                    }
                }
            } catch {
                role = null;
                message = MSG.offline;
                isError = true;
            }
        } else {
            message = MSG.offline;
            isError = true;
        }

        clearTimeout(slow);
        boot.hidden = true;
        if (role) enterApp(role);
        else showLanding(message, isError);
    }

    window.startGate = startGate;
    window.drawHomeScene = drawHomeScene;
})();
