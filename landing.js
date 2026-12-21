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

    // Navidad (1/12 al 15/1): la decide el <head> con la clase is-xmas.
    const xmas = () => document.documentElement.classList.contains('is-xmas');
    const XMAS_LIGHTS = ['var(--xmas-red)', 'var(--xmas-green)', 'var(--gold)', 'var(--scene-wave)'];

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
            // se para en el hueco entre el asador y el del brindis: los gorros de Navidad no lo tapan
            mex: { x: 1480, y: 470, stop: -420, end: -700 },
            // el globo, al costado de la cara: siempre dentro de lo que se ve
            bubble: { side: 1, x: 56, y: -84, s: 1.4 },
            // navidad: el arbolito en el pasto con regalos, y fuegos en el cielo libre
            tree: { x: 1450, y: 615, s: 0.95, front: true },
            fireworks: [[980, 150], [1250, 80], [1390, 290]]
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
            bubble: { side: -1, x: -56, y: -30, s: 1.8 },
            // en retrato el arbolito asoma detrás del cerco (el mexicano pasa por delante)
            tree: { x: 470, y: 478, s: 0.85, front: false },
            fireworks: [[220, 130], [520, 70], [720, 250]]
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
            ${arm(-1, arms[0])}${arm(1, arms[1])}${headSVG(f, 0, -178, 46)}${xmas() ? santaHatSVG() : ''}`;
    }

    // El gorro de Papá Noel: apoyado en la cabeza (centro -178, radio 46), la punta cae a la derecha.
    function santaHatSVG() {
        return `<g class="santa"><path class="ink" d="M-40 -216 Q-36 -284 6 -292 Q48 -294 64 -254 Q44 -268 26 -262 Q36 -242 40 -216 Z" fill="var(--xmas-red)"/>
            <rect class="ink" x="-50" y="-232" width="100" height="22" rx="11" fill="var(--xmas-snow)"/>
            <circle class="ink pompom" cx="64" cy="-252" r="11" fill="var(--xmas-snow)"/></g>`;
    }

    // Una ramita de acebo: dos hojas y tres bolitas, centrada en el origen.
    function hollySVG(s = 1) {
        return `<g transform="scale(${s})"><path class="ink" d="M0 0 q-10 -10 -24 -6 q4 -4 2 -9 q8 3 12 0 q2 6 10 15z" fill="var(--xmas-green)" stroke-width="2"/>
            <path class="ink" d="M0 0 q10 -10 24 -6 q-4 -4 -2 -9 q-8 3 -12 0 q-2 6 -10 15z" fill="var(--xmas-green)" stroke-width="2"/>
            <circle cx="-4" cy="-2" r="4.5" fill="var(--xmas-red)"/><circle cx="4" cy="-3" r="4.5" fill="var(--xmas-red)"/><circle cx="0" cy="3" r="4.5" fill="var(--xmas-red)"/></g>`;
    }

    // El arbolito: tres pisos, bolas, guirnalda, estrella; regalos si está en el pasto.
    function treeSVG({ x, y, s, front }) {
        const tiers = [[80, -18, -122], [66, -78, -178], [50, -134, -232]];
        const tier = ([w, b, t]) => `<path class="ink" d="M${-w} ${b} Q0 ${b + 14} ${w} ${b} L0 ${t} Z" fill="var(--xmas-pine)"/>`;
        const baubles = [[-40, -38, 0], [32, -32, 1], [2, -64, 2], [-28, -100, 3], [26, -108, 0], [-14, -150, 1], [18, -160, 2], [0, -192, 3]]
            .map(([bx, by, c], i) => `<circle class="ink bauble" style="--i:${i}" cx="${bx}" cy="${by}" r="8" fill="${XMAS_LIGHTS[c]}" stroke-width="2"/>`).join('');
        const garland = `<path d="M-60 -48 Q0 -24 56 -56 M-46 -112 Q0 -90 44 -120 M-30 -168 Q0 -152 28 -176" fill="none" stroke="var(--gold)" stroke-width="3" stroke-linecap="round" opacity=".8"/>`;
        const pts = Array.from({ length: 10 }, (_, i) => {
            const a = -Math.PI / 2 + i * Math.PI / 5, r = i % 2 ? 9 : 20;
            return `${(Math.cos(a) * r).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
        }).join(' ');
        const star = `<g transform="translate(0 -238)"><g class="tree-star"><polygon class="ink" points="${pts}" fill="var(--gold)" stroke-width="2.5"/></g></g>`;
        const gifts = front
            ? `<rect class="ink" x="-82" y="-30" width="42" height="34" rx="5" fill="var(--xmas-red)"/>
               <rect x="-64" y="-30" width="7" height="34" fill="var(--gold)"/><rect x="-82" y="-16" width="42" height="7" fill="var(--gold)"/>
               <rect class="ink" x="38" y="-24" width="46" height="28" rx="5" fill="var(--scene-water)"/>
               <rect x="58" y="-24" width="7" height="28" fill="var(--xmas-snow)"/>
               <rect class="ink" x="-30" y="-18" width="30" height="22" rx="4" fill="var(--xmas-green)"/><rect x="-18" y="-18" width="6" height="22" fill="var(--xmas-red)"/>`
            : '';
        return `<g transform="translate(${x} ${y}) scale(${s})"><g class="xmas-tree">
            <rect class="ink" x="-12" y="-26" width="24" height="30" rx="4" fill="var(--scene-meat)"/>
            ${tiers.map(tier).join('')}${garland}${baubles}${star}${gifts}</g></g>`;
    }

    // La nieve: copos que caen por toda la escena, con fase y velocidad fijas por copo.
    function snowSVG(w, h, n) {
        return `<g class="snow">${Array.from({ length: n }, (_, i) => {
            const x = (i * 137 + 23) % w, r = 2 + (i % 3);
            const dur = 9 + (i * 7) % 8, delay = -((i * 3.1) % dur);
            return `<g transform="translate(${x} -20)"><circle class="flake" cx="0" cy="0" r="${r}" fill="var(--xmas-snow)" style="--fall:${h + 40}px;--sway:${i % 2 ? 18 : -18}px;animation-duration:${dur}s;animation-delay:${delay.toFixed(1)}s"/></g>`;
        }).join('')}</g>`;
    }

    // Fuegos artificiales de Nochebuena: rayos que se abren y se apagan, uno tras otro.
    function fireworksSVG(spots) {
        return spots.map(([x, y], k) => {
            const c = [XMAS_LIGHTS[2], XMAS_LIGHTS[0], XMAS_LIGHTS[1]][k % 3];
            const rays = Array.from({ length: 12 }, (_, i) => {
                const a = i * Math.PI / 6, c1 = Math.cos(a), s1 = Math.sin(a);
                return `M${(c1 * 14).toFixed(1)} ${(s1 * 14).toFixed(1)} L${(c1 * 46).toFixed(1)} ${(s1 * 46).toFixed(1)}`;
            }).join(' ');
            return `<g transform="translate(${x} ${y})"><g class="firework" style="--fw-delay:${(k * 1.7).toFixed(1)}s">
                <path d="${rays}" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/><circle r="5" fill="${c}"/></g></g>`;
        }).join('');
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
        if (xmas()) return mexicanXmasSVG(f, L, k);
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

    // ---------- Franco en Navidad ----------
    // El mismo de siempre (sombrero, bigote, maracas, "FUA!!! No manchen :(")
    // pero de posada: asoma más alto por el cerco con sarape navideño, el
    // sombrero con borde blanco, pompón de Papá Noel, nochebuena y lucecitas,
    // la piñata de siete picos al hombro y, al irse, canta "Feliz Navidad".

    const MX_S = 1.15;   // un poco más grande que los del asado: es el show
    const note = (cls, x, y) => `<g transform="translate(${x} ${y})"><g class="${cls}"><path d="M7 22 V4 L18 1 V18" fill="none" stroke="var(--text)" stroke-width="2.5" stroke-linejoin="round"/>
        <ellipse cx="5" cy="23" rx="5" ry="4" fill="var(--text)"/><ellipse cx="15" cy="19" rx="5" ry="4" fill="var(--text)"/></g></g>`;

    // La nochebuena: flor mexicana de Navidad, ocho brácteas rojas y el centro amarillo.
    function poinsettiaSVG(s = 1) {
        const leaves = [30, 150].map(a => `<ellipse class="ink" cx="0" cy="-15" rx="6" ry="13" fill="var(--xmas-green)" stroke-width="1.5" transform="rotate(${a})"/>`).join('');
        const petals = Array.from({ length: 8 }, (_, i) =>
            `<ellipse class="ink" cx="0" cy="${i % 2 ? -10 : -13}" rx="${i % 2 ? 4.5 : 5.5}" ry="${i % 2 ? 10 : 13}" fill="${i % 2 ? '#b02a33' : 'var(--xmas-red)'}" stroke-width="1.5" transform="rotate(${i * 45})"/>`).join('');
        return `<g transform="scale(${s})">${leaves}${petals}<circle cx="-2" cy="-1" r="2.4" fill="var(--gold)"/><circle cx="2.5" cy="0" r="2.4" fill="var(--gold)"/><circle cx="0" cy="3" r="2.4" fill="var(--gold)"/></g>`;
    }

    // La piñata de siete picos de las posadas: bola roja con picos de colores y tiritas.
    function pinataSVG() {
        const colors = ['var(--gold)', 'var(--xmas-green)', 'var(--scene-wave)', 'var(--xmas-snow)', 'var(--gold)', 'var(--xmas-green)', 'var(--negative)'];
        const spikes = Array.from({ length: 7 }, (_, i) => {
            const a = -90 + 180 / 7 + i * 360 / 7;
            return `<g transform="rotate(${a.toFixed(1)})"><path class="ink" d="M18 -8 L48 0 L18 8 Z" fill="${colors[i]}" stroke-width="2"/>
                <circle class="ink" cx="52" cy="0" r="5" fill="${colors[(i + 3) % 7]}" stroke-width="1.5"/></g>`;
        }).join('');
        // tiras de papel colgando de abajo
        const ribbons = [[-12, 'var(--xmas-green)'], [0, 'var(--gold)'], [12, 'var(--scene-wave)']].map(([rx, c]) =>
            `<path d="M${rx} 18 q-5 10 0 20 q5 10 0 20" fill="none" stroke="${c}" stroke-width="4" stroke-linecap="round"/>`).join('');
        return `${ribbons}${spikes}<circle class="ink" r="22" fill="var(--xmas-red)"/>
            <path d="M-20 -4 l6 -6 l6 6 l6 -6 l6 6 l6 -6 l6 6" fill="none" stroke="var(--gold)" stroke-width="3.5" stroke-linejoin="round"/>
            <path d="M-19 8 h38" stroke="var(--xmas-snow)" stroke-width="3"/>`;
    }

    // El papel picado navideño colgado sobre el cerco, justo donde se para.
    function picadoSVG(L) {
        const cx = L.mex.x + L.mex.stop, y0 = L.fenceTop - 150, n = 7, w = 300;
        const colors = ['var(--xmas-red)', 'var(--xmas-green)', 'var(--xmas-snow)', 'var(--gold)'];
        const flags = Array.from({ length: n }, (_, i) => {
            const t = i / (n - 1), fx = cx - w / 2 + t * w, fy = y0 + Math.sin(Math.PI * t) * 34;
            return `<g transform="translate(${(fx - 14).toFixed(1)} ${fy.toFixed(1)})"><g class="picado-flag" style="--i:${i}"><use href="#mx-picado" width="28" height="34" style="color:${colors[i % 4]}"/></g></g>`;
        }).join('');
        return `<path d="M${cx - w / 2 - 20} ${y0 - 4} Q${cx} ${y0 + 64} ${cx + w / 2 + 20} ${y0 - 4}" fill="none" stroke="var(--muted)" stroke-width="2" opacity=".6"/>${flags}`;
    }

    function mexicanXmasSVG(f, L, k) {
        const { x, y, stop, end } = L.mex;
        const side = L.bubble.side, back = -side;   // la piñata, del lado contrario al globo
        const font = 'Barlow Condensed, Arial Narrow, sans-serif';
        const lights = Array.from({ length: 11 }, (_, i) => {
            const a = Math.PI * (0.08 + 0.84 * i / 10);
            return `<circle class="bulb" cx="${(Math.cos(a) * 70).toFixed(1)}" cy="${(-94 + Math.sin(a) * 14).toFixed(1)}" r="4.5" fill="${XMAS_LIGHTS[i % 4]}"/>`;
        }).join('');
        const arm = (s, cls, color) => `<path class="ink" d="M${s * 28} -16 Q${s * 74} -10 ${s * 90} -34" fill="none" stroke="${f.hue}" stroke-width="13"/>
            <circle class="ink" cx="${s * 90}" cy="-36" r="7" fill="var(--scene-skin)" stroke-width="2"/>
            <g transform="translate(${s * 90} -38)"><g class="maraca ${cls}"><line x1="0" y1="0" x2="0" y2="-26" stroke="var(--scene-meat)" stroke-width="5"/>
                <ellipse class="ink" cx="0" cy="-36" rx="13" ry="16" fill="${color}"/>
                <path d="M-8 -38 q8 5 16 0" fill="none" stroke="var(--xmas-snow)" stroke-width="2.5" opacity=".8"/>
                <circle cx="0" cy="-53" r="4" fill="var(--gold)"/></g></g>`;
        return `<g transform="translate(${x} ${y})"><g class="mex is-xmas" style="--mex-stop:${stop}px;--mex-end:${end}px;--mex-delay:${3 + k * 8}s"><g class="mex-body">
            <g transform="scale(${MX_S})">
            <path d="M${back * 22} -22 L${back * 112} -196" stroke="var(--scene-meat)" stroke-width="6" stroke-linecap="round"/>
            <g transform="translate(${back * 112} -196)"><g class="pinata-swing"><line x1="0" y1="0" x2="0" y2="40" stroke="var(--muted)" stroke-width="2"/>
                <g transform="translate(0 62)">${pinataSVG()}</g></g></g>
            <defs><clipPath id="mx-torso${L.w}"><path d="M-36 80 V-4 Q-36 -28 -12 -30 H12 Q36 -28 36 -4 V80 Z"/></clipPath></defs>
            <path class="ink" d="M-36 80 V-4 Q-36 -28 -12 -30 H12 Q36 -28 36 -4 V80 Z" fill="${f.hue}"/>
            <g clip-path="url(#mx-torso${L.w})"><g transform="rotate(${side * -38})">
                <rect x="-80" y="-14" width="160" height="34" fill="var(--xmas-red)"/>
                <rect x="-80" y="-8" width="160" height="5" fill="var(--xmas-snow)"/><rect x="-80" y="4" width="160" height="6" fill="var(--xmas-green)"/>
                <rect x="-80" y="14" width="160" height="3" fill="var(--gold)"/></g></g>
            ${arm(-1, 'l', 'var(--xmas-green)')}${arm(1, 'r', 'var(--xmas-red)')}
            ${headSVG(f, 0, -70, 38)}
            <path class="ink" d="M-24 -50 q12 -11 24 -2 q12 -9 24 2 q-6 11 -24 5 q-18 6 -24 -5z" fill="var(--scene-ink)" stroke-width="2"/>
            <g transform="translate(0 -12)"><g class="hat">
                <ellipse class="ink" cx="0" cy="-92" rx="78" ry="16" fill="var(--xmas-snow)"/>
                <ellipse cx="0" cy="-93" rx="68" ry="12" fill="var(--scene-straw)"/>
                <path d="M-46 -98 q46 -12 92 0" fill="none" stroke="var(--xmas-snow)" stroke-width="5" stroke-linecap="round" opacity=".9"/>
                <path class="ink" d="M-27 -96 q4 -46 27 -48 q23 2 27 48z" fill="var(--scene-straw)"/>
                <path d="M-27 -108 q27 6 54 0 l-1 -10 q-26 5 -52 0z" fill="var(--xmas-red)"/>
                <path d="M-24 -112 l6 -4 l6 4 l6 -4 l6 4 l6 -4 l6 4 l6 -4 l6 4" fill="none" stroke="var(--xmas-green)" stroke-width="3"/>
                <path class="ink" d="M-7 -142 Q6 -168 30 -160 Q18 -152 9 -141 Z" fill="var(--xmas-red)" stroke-width="2"/>
                <circle class="ink pompom" cx="31" cy="-159" r="8" fill="var(--xmas-snow)" stroke-width="2"/>
                <g transform="translate(${side * -15} -111)">${poinsettiaSVG(0.9)}</g>
                ${lights}</g></g>
            </g>
            <g transform="translate(0 -40)">${bubbleSVG(L.bubble)}</g>
            <g transform="translate(${side * 82} -216)"><g class="sing">
                <text text-anchor="middle" font-family="${font}" font-weight="700" font-size="30" fill="var(--text)" stroke="var(--scene-ink)" stroke-width="6" paint-order="stroke">♪ Feliz Navidad ♪</text></g></g>
            <g transform="translate(${side * 82} -184)"><g class="sing sing-2">
                <text text-anchor="middle" font-family="${font}" font-weight="700" font-size="22" fill="var(--gold)" stroke="var(--scene-ink)" stroke-width="6" paint-order="stroke">próspero año y felicidad</text></g></g>
            ${note('note', back * 80, -150)}${note('note note-2', back * 40, -176)}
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
            const fill = xmas() ? XMAS_LIGHTS[i % XMAS_LIGHTS.length] : 'var(--pill-ember-ink)';
            return `<circle class="bulb" cx="${bx.toFixed(1)}" cy="${(by + 8).toFixed(1)}" r="6" fill="${fill}"/>`;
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
        const x = xmas();
        const H = L.w === 1600 ? 900 : 1100;
        const tree = x ? treeSVG(L.tree) : '';
        return `<rect width="100%" height="100%" fill="var(--ground)"/>${moon}${stars}${x ? fireworksSVG(L.fireworks) : ''}${wire}<g>${bulbs}</g>
            ${L.tree.front ? '' : tree}
            ${x && outs.length ? picadoSVG(L) : ''}${outs.map((f, k) => mexicanSVG(f, L, k)).join('')}${fence}
            <rect x="0" y="${L.grassTop}" width="${L.w}" height="2000" fill="var(--scene-grass)"/>
            ${pool}${grill}${L.tree.front ? tree : ''}${people.join('')}${ball}${x ? snowSVG(L.w, H, L.w === 1600 ? 46 : 34) : ''}`;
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
        let extra = '';
        if (xmas()) {
            // una guirnalda de luces de punta a punta y la nieve
            const lights = Array.from({ length: 25 }, (_, i) => {
                const t = i / 24, lx = t * 1600, ly = 26 + Math.sin(Math.PI * t) * 70;
                return `<circle class="bulb" cx="${lx.toFixed(0)}" cy="${(ly + 8).toFixed(0)}" r="7" fill="${XMAS_LIGHTS[i % 4]}"/>`;
            }).join('');
            extra = `<path d="M0 26 Q800 166 1600 26" fill="none" stroke="var(--nested)" stroke-width="2"/>${lights}${snowSVG(1600, 900, 50)}`;
        }
        sky.innerHTML = `${stars.join('')}<circle cx="1380" cy="150" r="56" fill="var(--nested)"/><circle cx="1400" cy="138" r="56" fill="var(--ground)"/>${extra}`;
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
