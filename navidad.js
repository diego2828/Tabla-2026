// ===================================
// NAVIDAD: del 1 de diciembre al 15 de enero, todos los años
// ===================================

// El <head> de index.html decide la fecha y pone is-xmas en <html>. Si no
// está, este archivo no hace nada. La escena del asado (landing.js) pone sus
// propios gorros, arbolito, nieve y fuegos; acá va lo del resto de la app:
// la frase, la nieve de fondo y el acebo en el sombrero del mexicano.

// Los <symbol> del gag mexicano están al final del <body>, después de los
// scripts: por eso todo corre cuando el documento terminó de cargar.
function decorateXmas() {
    if (!document.documentElement.classList.contains('is-xmas')) return;

    // la frase de la portada y del inicio
    document.querySelectorAll('.landing .lede').forEach(p => {
        if (!p.dataset.xmas) {
            p.dataset.xmas = '1';
            p.textContent = `${p.textContent.trim()} Felices fiestas.`;
        }
    });

    // El sombrero del mexicano (la tabla, el muro, la lotería): acebo en la
    // cinta. Se agrega al <symbol>, así lo tienen todos los <use>.
    const hat = document.getElementById('mx-sombrero');
    if (hat && !hat.querySelector('.xmas-holly')) {
        hat.insertAdjacentHTML('beforeend', `<g class="xmas-holly" transform="translate(60 31) scale(0.8)">
            <path d="M0 0 q-10 -10 -24 -6 q4 -4 2 -9 q8 3 12 0 q2 6 10 15z" fill="var(--xmas-green)" stroke="var(--scene-ink)" stroke-width="2"/>
            <path d="M0 0 q10 -10 24 -6 q-4 -4 -2 -9 q-8 3 -12 0 q-2 6 -10 15z" fill="var(--xmas-green)" stroke="var(--scene-ink)" stroke-width="2"/>
            <circle cx="-4" cy="-2" r="5" fill="var(--xmas-red)"/><circle cx="4" cy="-3" r="5" fill="var(--xmas-red)"/><circle cx="0" cy="3" r="5" fill="var(--xmas-red)"/></g>`);
    }

    // la nieve de fondo de las tablas: pocos copos, fijos por índice
    const snow = document.createElement('div');
    snow.className = 'xmas-snow';
    snow.setAttribute('aria-hidden', 'true');
    snow.innerHTML = Array.from({ length: 22 }, (_, i) => {
        const d = 14 + (i * 5) % 11;
        return `<i style="--x:${(i * 4.7 + 2) % 100}%;--s:${3 + (i % 3)}px;--d:${d}s;--delay:${-((i * 2.3) % d).toFixed(1)}s;--sway:${i % 2 ? 24 : -24}px"></i>`;
    }).join('');
    document.body.appendChild(snow);
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', decorateXmas, { once: true });
else decorateXmas();
