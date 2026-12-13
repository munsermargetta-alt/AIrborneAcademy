/*
 * insignias.js — Arte de las insignias de AIrborne Academy (SVG dibujado a mano, sin imágenes).
 *
 * Uso:  AIrInsignias.svg('reyes-a380-dorado', 120)  → texto SVG listo para innerHTML
 *       AIrInsignias.DATOS['fundador']               → { nombre, detalle, marco, serie }
 *
 * Diseño:
 *   - Medalla redonda con aro metálico. El aro dice qué tan especial es:
 *       plata  = de colección
 *       oro    = segura de temporada o permanente
 *       oro + destellos = rara (Los Tres Reyes en el A321, el A380 dorado y el Capitán)
 *   - Fondo azul marino de la marca; Navidad con cielo nevado, Reyes con un tono real (morado).
 *   - Abajo, una cinta con una etiqueta corta (año o tipo de avión).
 * Los nombres y descripciones son los mismos que usa el servidor (lib/eventos.mjs).
 * Cada dibujo usa identificadores únicos, así se pueden mostrar muchas insignias en la misma pantalla.
 */
(function (raiz) {
  'use strict';

  // ---------- Catálogo visual (nombre igual que en el servidor) ----------
  const DATOS = {
    'fundador': { nombre: 'Fundador', detalle: 'Apartó el precio fundador durante la beta.', marco: 'oro', serie: 'base', cinta: 'FUNDADOR' },
    'beta-tester-2026': { nombre: 'Beta tester 2026', detalle: 'Voló con nosotros la beta abierta.', marco: 'oro', serie: 'base', cinta: 'BETA 2026' },
    'despegue-anticipado': { nombre: 'Despegue anticipado', detalle: 'Entró antes que nadie, del 24 al 27 de diciembre.', marco: 'oro', serie: 'base', cinta: '24 DIC' },
    'navidad-2026': { nombre: 'Feliz Navidad, aviadores 2026', detalle: 'Abrió su regalo en la cabecera de la pista.', marco: 'oro', serie: 'navidad', cinta: 'NAVIDAD 2026' },
    'nav-estrella-polar': { nombre: 'Estrella Polar', detalle: 'El primer instrumento de navegación.', marco: 'plata', serie: 'navidad', cinta: 'POLARIS' },
    'nav-reno-lider': { nombre: 'Reno líder', detalle: 'Encabeza la formación.', marco: 'plata', serie: 'navidad', cinta: 'LÍDER' },
    'nav-luces-pista': { nombre: 'Luces de pista', detalle: 'La pista encendida en Nochebuena.', marco: 'plata', serie: 'navidad', cinta: 'RWY 24' },
    'nav-torre-control': { nombre: 'Torre de control', detalle: 'Autorizado a despegar.', marco: 'plata', serie: 'navidad', cinta: 'TORRE' },
    'nav-trineo': { nombre: 'Trineo en ascenso', detalle: 'Positive rate, gear up.', marco: 'plata', serie: 'navidad', cinta: 'V2' },
    'reyes-2027': { nombre: 'Primer oficial de la Rosca 2027', detalle: 'Charreteras de tres barras de ate: amarillo, verde y rojo.', marco: 'oro', serie: 'reyes', cinta: 'REYES 2027' },
    'reyes-capitan-2027': { nombre: 'Capitán de la Rosca 2027', detalle: 'La cuarta barra, de pasta dulce de la rosca: te salió el muñequito.', marco: 'rara', serie: 'reyes', cinta: 'CAPITÁN' },
    'reyes-melchor-c172': { nombre: 'Melchor · Cessna 172', detalle: 'El primer Rey Mago, en el entrenador de siempre.', marco: 'plata', serie: 'reyes', cinta: 'C172' },
    'reyes-gaspar-c310': { nombre: 'Gaspar · Cessna 310', detalle: 'El segundo Rey Mago, en bimotor.', marco: 'plata', serie: 'reyes', cinta: 'C310' },
    'reyes-baltazar-lj35': { nombre: 'Baltazar · Learjet 35', detalle: 'El tercer Rey Mago, en jet ejecutivo.', marco: 'plata', serie: 'reyes', cinta: 'LJ35' },
    'reyes-trio-a321': { nombre: 'Los Tres Reyes · A321', detalle: 'Melchor de PIC, Gaspar de SIC y Baltazar en el jumpseat.', marco: 'rara', serie: 'reyes', cinta: 'A321' },
    'reyes-a380-dorado': { nombre: 'A380 dorado · el muñequito', detalle: 'La máxima. Te toca invitar los tamales el 2 de febrero.', marco: 'rara', serie: 'reyes', cinta: 'A380' },
  };

  // ---------- Arte semirrealista (imágenes generadas en Gemini) ----------
  // Cuando una insignia tiene imagen, se usa en lugar del dibujo vectorial.
  //   escala: tamaño de la imagen respecto al campo de la medalla (1 = el círculo completo)
  //   dy:     cuánto subir (−) o bajar (+) la imagen para que no la tape la cinta
  // Las que aún no tienen imagen siguen con su dibujo vectorial.
  const ARTE = {
    'fundador': { escala: 1.14, dy: -4 },
    'beta-tester-2026': { escala: 1.18, dy: -4 },
    'despegue-anticipado': { escala: 1.22, dy: -3 },
    'navidad-2026': { escala: 1.12, dy: -5 },
    'nav-estrella-polar': { escala: 1.1, dy: -4 },
    'nav-trineo': { escala: 1.15, dy: -4 },
    'nav-torre-control': { escala: 1.08, dy: -2 },
    'nav-reno-lider': { escala: 1.25, dy: 0 },
    'nav-luces-pista': { escala: 1.12, dy: -6 },
    'reyes-trio-a321': { escala: 1.0, dy: 2 },
    'reyes-a380-dorado': { escala: 1.25, dy: 4 },
    'reyes-2027': { escala: 1.18, dy: -9 },
    'reyes-capitan-2027': { escala: 1.1, dy: -6 },
    'reyes-melchor-c172': { escala: 1.28, dy: 2 },
    'reyes-gaspar-c310': { escala: 1.28, dy: 4 },
    'reyes-baltazar-lj35': { escala: 1.28, dy: 4 },
  };
  let base = 'insignias/'; // carpeta de las imágenes (se puede cambiar con AIrInsignias.base('…'))

  let n = 0; // contador para identificadores únicos

  // ---------- Piezas comunes ----------
  // Corona de Rey Mago (16 de ancho). joya = color de la piedra central.
  const corona = (x, y, joya, k = 1) => `
    <g transform="translate(${x},${y}) scale(${k})">
      <path d="M0 9 L0 1 L4 5 L8 -1.5 L12 5 L16 1 L16 9 Z" fill="url(#ORO)" stroke="#6d5014" stroke-width=".7"/>
      <rect x="-.5" y="8.2" width="17" height="2.6" rx="1" fill="url(#ORO)" stroke="#6d5014" stroke-width=".6"/>
      <circle cx="8" cy="5.6" r="1.7" fill="${joya}" stroke="#fff" stroke-opacity=".6" stroke-width=".4"/>
      <circle cx="0" cy="1" r=".9" fill="#fff4c4"/><circle cx="8" cy="-1.5" r=".9" fill="#fff4c4"/><circle cx="16" cy="1" r=".9" fill="#fff4c4"/>
    </g>`;

  // Barra de charretera: ate (color) o higo
  const barraAte = (y, grad) => `
    <g transform="translate(0,${y})"><rect width="24" height="5" rx="1.6" fill="url(#${grad})"/>
    <rect x="1" y=".6" width="22" height="1.5" rx=".75" fill="#fff" opacity=".55"/>
    <circle cx="5" cy="3.2" r=".35" fill="#fff"/><circle cx="12" cy="3.6" r=".3" fill="#fff"/><circle cx="18" cy="3" r=".35" fill="#fff"/></g>`;
  // Barra de pasta dulce (la costra de azúcar de la rosca), craquelada y dorada en las orillas
  const barraPasta = (y) => `
    <g transform="translate(0,${y})"><rect width="24" height="5.6" rx="2.2" fill="url(#PASTA)"/>
    <path d="M3 1.5 l2 2 l-1 2 M9 1 l-1.5 2.2 l2 2 M15 1.4 l1.5 2 l-1.2 2 M20 1 l-1.4 2.3" stroke="#b9874a" stroke-width=".45" fill="none" opacity=".8"/>
    <rect x="1" y=".6" width="22" height="1.3" rx=".65" fill="#fff" opacity=".5"/></g>`;
  const barraHigo = (y) => `
    <g transform="translate(0,${y})"><rect width="24" height="5.4" rx="2" fill="#4a2209"/>
    <ellipse cx="4" cy="2.7" rx="3.6" ry="2.6" fill="url(#HIGO)"/><ellipse cx="10" cy="2.7" rx="3.6" ry="2.6" fill="url(#HIGO)"/>
    <ellipse cx="16" cy="2.7" rx="3.6" ry="2.6" fill="url(#HIGO)"/><ellipse cx="21" cy="2.7" rx="2.6" ry="2.4" fill="url(#HIGO)"/>
    <circle cx="4" cy="2.4" r=".3" fill="#f3d28c"/><circle cx="10" cy="3" r=".3" fill="#f3d28c"/><circle cx="16" cy="2.4" r=".3" fill="#f3d28c"/></g>`;
  // Par de charreteras con barras (lista de funciones que dibujan cada barra de arriba a abajo)
  const charreteras = (barras) => {
    const una = (x) => `<g transform="translate(${x},28)">
      <path d="M2 54 L2 10 Q2 7 4.5 5.8 L13 1.2 Q15 .2 17 1.2 L25.5 5.8 Q28 7 28 10 L28 54 Q28 56 26 56 L4 56 Q2 56 2 54Z" fill="#14213f" stroke="#2c3f6e" stroke-width=".8"/>
      <circle cx="15" cy="9.5" r="3" fill="url(#ORO)" stroke="#5c4310" stroke-width=".4"/>
      <g transform="translate(3,${54 - barras.length * 7.4})">${barras.map((b, i) => b(i * 7.4)).join('')}</g></g>`;
    return una(28) + una(62);
  };

  // ---------- Dibujos (centro de la medalla en 60,58) ----------
  const DIBUJOS = {
    'fundador': () => `
      <g fill="url(#ORO)" stroke="#6d5014" stroke-width=".6">
        <path d="M52 56 C40 52 26 50 14 46 C20 52 26 55 34 57 C26 57 20 57 16 56 C24 61 36 62 50 62 Z"/>
        <path d="M68 56 C80 52 94 50 106 46 C100 52 94 55 86 57 C94 57 100 57 104 56 C96 61 84 62 70 62 Z"/>
        <path d="M60 40 L72 45 L72 58 C72 66 66 72 60 75 C54 72 48 66 48 58 L48 45 Z"/>
      </g>
      <path d="M60 47 L62.6 53.4 L69.4 53.6 L64 57.8 L66 64.4 L60 60.6 L54 64.4 L56 57.8 L50.6 53.6 L57.4 53.4 Z" fill="#14213f"/>`,
    'beta-tester-2026': () => `
      <circle cx="60" cy="56" r="25" fill="#0a2a24" stroke="#3ccf8e" stroke-opacity=".6" stroke-width="1.2"/>
      <circle cx="60" cy="56" r="16" fill="none" stroke="#3ccf8e" stroke-opacity=".35"/>
      <circle cx="60" cy="56" r="8" fill="none" stroke="#3ccf8e" stroke-opacity=".3"/>
      <path d="M60 56 L60 31 A25 25 0 0 1 82 44 Z" fill="#3ccf8e" opacity=".28"/>
      <text x="60" y="66" text-anchor="middle" font-family="Georgia, 'Times New Roman', serif" font-size="30" font-style="italic" fill="#c9ffe6">β</text>
      <circle cx="73" cy="44" r="1.8" fill="#c9ffe6"/>`,
    'despegue-anticipado': () => `
      <circle cx="60" cy="74" r="22" fill="url(#AMANECER)"/>
      <rect x="10" y="74" width="100" height="20" fill="#0e1a36"/>
      <path d="M10 74 L110 74" stroke="#f2c35a" stroke-width="1.2"/>
      <g transform="translate(60,52) rotate(-18)" filter="url(#SOMBRA)">
        <path d="M-34 -2 C-34 -6 -28 -7 -20 -7 L22 -7 C30 -7 36 -4 38 0 C36 4 30 5 22 5 L-20 5 C-28 5 -34 3 -34 -2 Z" fill="url(#FUS)"/>
        <path d="M-30 -6 L-38 -20 L-31 -20 L-20 -7 Z" fill="url(#FUS)"/>
        <path d="M-36 -1 L-24 -1 L-24 1.4 L-36 1.4 Z" fill="#c9d1df"/>
        <path d="M-6 2 L14 2 L4 14 L-2 14 Z" fill="#c9d1df"/>
        <ellipse cx="4" cy="8" rx="6.5" ry="2.6" fill="url(#FUS)" stroke="#8b96aa" stroke-width=".4"/>
        ${[-16, -11, -6, -1, 4, 9, 14, 19].map((x) => `<circle cx="${x}" cy="-3" r=".9" fill="#2e5d9a"/>`).join('')}
        <path d="M28 -4.5 L34 -3 L36 -0.5 L29 -1.5 Z" fill="url(#VIDRIO)"/>
        <path d="M-28 -6 C-10 -7 10 -7 24 -6" stroke="#fff" stroke-width=".8" opacity=".8" fill="none"/>
      </g>`,
    'navidad-2026': () => `
      <g>${[0, 1, 2, 3, 4, 5].map((i) => `<rect x="${31 + i * 10}" y="80" width="6" height="12" fill="#e9eef7" opacity=".9"/>`).join('')}</g>
      <rect x="40" y="48" width="40" height="30" rx="2" fill="url(#CAJA)"/>
      <rect x="37" y="42" width="46" height="9" rx="2" fill="#24407a" stroke="#152a55" stroke-width=".6"/>
      <rect x="56" y="42" width="8" height="36" fill="url(#ORO)"/>
      <path d="M60 42 C52 30 40 32 46 40 C49 43 56 42 60 42 C64 42 71 43 74 40 C80 32 68 30 60 42Z" fill="url(#ORO)" stroke="#6d5014" stroke-width=".6"/>
      <circle cx="60" cy="41" r="2.6" fill="#f2c35a" stroke="#6d5014" stroke-width=".5"/>`,
    'nav-estrella-polar': () => `
      <g stroke="#9fb0cf" stroke-opacity=".5">${Array.from({ length: 24 }, (_, i) => { const a = i * 15 * Math.PI / 180, r1 = i % 6 ? 26 : 22; return `<line x1="${(60 + Math.sin(a) * r1).toFixed(1)}" y1="${(56 - Math.cos(a) * r1).toFixed(1)}" x2="${(60 + Math.sin(a) * 29).toFixed(1)}" y2="${(56 - Math.cos(a) * 29).toFixed(1)}"/>`; }).join('')}</g>
      <text x="60" y="24" text-anchor="middle" font-family="Barlow, sans-serif" font-weight="700" font-size="7" fill="#f2c35a">N</text>
      <circle cx="60" cy="56" r="14" fill="url(#BRILLO)"/>
      <path d="M60 30 L64 52 L86 56 L64 60 L60 82 L56 60 L34 56 L56 52 Z" fill="#fffbe9"/>
      <path d="M60 42 L62 54 L74 56 L62 58 L60 70 L58 58 L46 56 L58 54 Z" fill="#f2c35a" opacity=".55" transform="rotate(45 60 56)"/>`,
    'nav-reno-lider': () => `
      <path d="M48 40 C42 30 40 24 44 18 M44 26 C40 24 37 25 35 22 M46 32 C42 32 39 34 36 32 M72 40 C78 30 80 24 76 18 M76 26 C80 24 83 25 85 22 M74 32 C78 32 81 34 84 32" stroke="#c99a58" stroke-width="3" stroke-linecap="round" fill="none"/>
      <path d="M60 36 C72 36 78 46 76 58 C74 70 68 78 60 80 C52 78 46 70 44 58 C42 46 48 36 60 36Z" fill="#8a5a2b"/>
      <path d="M44 46 C38 44 35 47 36 51 C40 52 43 51 46 50 Z M76 46 C82 44 85 47 84 51 C80 52 77 51 74 50 Z" fill="#6e4520"/>
      <ellipse cx="60" cy="66" rx="10" ry="9" fill="#c49a6c"/>
      <circle cx="53" cy="54" r="2.4" fill="#14213f"/><circle cx="67" cy="54" r="2.4" fill="#14213f"/>
      <circle cx="53.8" cy="53.2" r=".7" fill="#fff"/><circle cx="67.8" cy="53.2" r=".7" fill="#fff"/>
      <ellipse cx="60" cy="63" rx="5" ry="3.8" fill="#2b1d14"/><circle cx="58.6" cy="61.9" r="1.1" fill="#fff" opacity=".45"/>
      <path d="M42 50 C42 34 78 34 78 50" stroke="#2b2f36" stroke-width="2.4" fill="none"/>
      <rect x="37" y="48" width="8" height="11" rx="3" fill="#2b2f36"/><rect x="75" y="48" width="8" height="11" rx="3" fill="#2b2f36"/>
      <path d="M41 58 C42 66 48 70 54 70" stroke="#2b2f36" stroke-width="1.4" fill="none"/><circle cx="55" cy="70" r="1.6" fill="#2b2f36"/>`,
    'nav-luces-pista': () => `
      <path d="M30 86 L52 34 L68 34 L90 86 Z" fill="#1b2438"/>
      <path d="M60 36 L60 84" stroke="#e9eef7" stroke-width="1.2" stroke-dasharray="4 3"/>
      ${Array.from({ length: 7 }, (_, i) => { const t = i / 6, y = 34 + t * 52, xl = 52 - t * 22, xr = 68 + t * 22, r = 1 + t * 1.6; return `<circle cx="${xl.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fff6d0"/><circle cx="${xr.toFixed(1)}" cy="${y.toFixed(1)}" r="${r.toFixed(1)}" fill="#fff6d0"/>`; }).join('')}
      ${[0, 1, 2, 3].map((i) => `<circle cx="${38 + i * 3}" cy="90" r="1.6" fill="${i < 2 ? '#ffffff' : '#ff4d4d'}"/>`).join('')}
      ${[0, 1, 2, 3, 4].map((i) => `<rect x="${47 + i * 5.4}" y="84" width="3" height="5" fill="#e9eef7"/>`).join('')}
      <circle cx="60" cy="34" r="6" fill="url(#BRILLO)"/>`,
    'nav-torre-control': () => `
      <path d="M54 86 L56 50 L64 50 L66 86 Z" fill="#cfd6e4"/>
      <path d="M56 50 L64 50 L64 86" fill="#a9b3c7"/>
      <path d="M44 42 L76 42 L72 52 L48 52 Z" fill="#2a3a5f"/>
      <path d="M47 43.5 L73 43.5 L70.5 50.5 L49.5 50.5 Z" fill="#7fd4ff" opacity=".85"/>
      <path d="M53 43.5 L52 50.5 M60 43.5 L60 50.5 M67 43.5 L68 50.5" stroke="#2a3a5f" stroke-width="1"/>
      <rect x="42" y="38" width="36" height="4" rx="1" fill="#e9eef7"/>
      <rect x="58.5" y="28" width="3" height="10" fill="#e9eef7"/>
      <path d="M60 16 L62 22 L68 22 L63 25.6 L65 31.6 L60 28 L55 31.6 L57 25.6 L52 22 L58 22 Z" fill="#f2c35a"/>
      <circle cx="60" cy="24" r="9" fill="url(#BRILLO)"/>`,
    'nav-trineo': () => `
      <g transform="rotate(-22 66 54)">
        <path d="M46 58 L84 58 C88 58 90 54 88 50 L82 50 L80 44 L56 44 C52 44 50 50 46 50 Z" fill="#c62828"/>
        <path d="M56 44 L80 44 L81 47 L55 47 Z" fill="url(#ORO)"/>
        <path d="M44 64 L88 64 C94 64 96 58 92 56" stroke="url(#ORO)" stroke-width="2.4" fill="none" stroke-linecap="round"/>
        <path d="M54 58 L52 64 M78 58 L80 64" stroke="url(#ORO)" stroke-width="1.8"/>
        <path d="M60 44 C60 36 70 34 74 40 L72 44 Z" fill="#7a4a1d"/>
      </g>
      ${[[30, 40], [40, 30], [88, 26], [94, 40]].map(([x, y]) => `<path d="M${x} ${y - 3} L${x + .8} ${y - .8} L${x + 3} ${y} L${x + .8} ${y + .8} L${x} ${y + 3} L${x - .8} ${y + .8} L${x - 3} ${y} L${x - .8} ${y - .8} Z" fill="#fffbe9"/>`).join('')}`,
    'reyes-2027': () => charreteras([(y) => barraAte(y, 'ATEA'), (y) => barraAte(y, 'ATEV'), (y) => barraAte(y, 'ATER')]),
    'reyes-capitan-2027': () => charreteras([(y) => barraPasta(y), (y) => barraAte(y, 'ATEA'), (y) => barraAte(y, 'ATEV'), (y) => barraAte(y, 'ATER')]),
    // Cessna 172: ala alta con montante, tren fijo, hélice
    'reyes-melchor-c172': () => `
      <g transform="translate(-2,2)">
        <path d="M24 60 C30 58 44 56 58 55 L80 55 C86 55 90 57 93 60 C94 62 92 64 88 65 L58 67 C46 68 32 66 24 63 Z" fill="url(#FUS)"/>
        <path d="M24 60 L19 45 L27 45 L37 57 Z" fill="url(#FUS)"/><path d="M17 61 L34 61 L34 63.2 L17 63.2 Z" fill="url(#ALA)"/>
        <path d="M30 62 L88 61" stroke="#1d4fa3" stroke-width="1.6"/>
        <path d="M30 58 C46 56 66 55.5 86 56" stroke="#fff" stroke-width=".9" opacity=".85" fill="none"/>
        <path d="M64 56.5 L78 56.5 L83 59.5 L66 60.2 Z" fill="url(#VIDRIO)"/>
        <rect x="56" y="51" width="32" height="4" rx="2" fill="url(#ALA)"/>
        <path d="M81 55 L70 65.5" stroke="#9aa6bd" stroke-width="1.2"/>
        <path d="M66 67 L63.5 74 M88 65 L89 72.5" stroke="#55607a" stroke-width="1.4"/>
        <circle cx="63" cy="75" r="3" fill="#2b2f36"/><circle cx="89.3" cy="73.8" r="2.4" fill="#2b2f36"/>
        <ellipse cx="94" cy="60.5" rx="2.4" ry="2" fill="#c8ced9"/>
        <path d="M96 49 L96 72" stroke="#c8ced9" stroke-width="1.4" opacity=".75"/>
      </g>
      ${corona(64, 33, '#ffffff', 1.05)}`,
    // Cessna 310: ala baja, dos motores con hélice, tanques en las puntas
    'reyes-gaspar-c310': () => `
      <g transform="translate(-4,0)">
        <path d="M22 60 C30 57 48 55 62 55 L80 56 C90 57 96 60 98 62 C96 64 90 65 80 65 L60 66 C44 66 30 64 22 62 Z" fill="url(#FUS)"/>
        <path d="M22 60 L15 43 L23 43 L35 57 Z" fill="url(#FUS)"/><path d="M13 60 L32 60 L32 62.2 L13 62.2 Z" fill="url(#ALA)"/>
        <path d="M26 61.5 L96 62" stroke="#b3202a" stroke-width="1.6"/>
        <path d="M28 58 C46 56 70 55.5 92 58" stroke="#fff" stroke-width=".9" opacity=".85" fill="none"/>
        <path d="M62 57 L80 57.5 L85 60 L64 60.2 Z" fill="url(#VIDRIO)"/>
        <path d="M48 64.5 L82 64.5 L84 67.5 L48 67.5 Z" fill="url(#ALA)"/>
        <ellipse cx="64" cy="69.5" rx="9" ry="2.6" fill="url(#FUS)" stroke="#c8ced9" stroke-width=".5"/>
        <ellipse cx="76" cy="63.5" rx="12" ry="4.2" fill="url(#FUS)" stroke="#b8c0cf" stroke-width=".6"/>
        <path d="M89 55.5 L89 71.5" stroke="#c8ced9" stroke-width="1.4" opacity=".75"/>
      </g>
      ${corona(62, 35, '#d62839', 1.05)}`,
    // Learjet 35: cola en T, motores atrás, tanques en las puntas
    'reyes-baltazar-lj35': () => `
      <g transform="translate(-4,2)">
        <path d="M20 60 C30 57 50 55 70 55 L84 56 C94 57 100 60 102 62 C100 64 94 65 84 65 L50 66 C36 66 26 64 20 62 Z" fill="url(#FUS)"/>
        <path d="M24 59 L15 39 L23 39 L37 57 Z" fill="url(#FUS)"/><path d="M9 38.5 L31 38.5 L31 41 L9 41 Z" fill="url(#ALA)"/>
        <path d="M28 61 L100 62" stroke="#1f6b4f" stroke-width="1.4"/>
        <path d="M26 58 C46 56 72 55.5 96 58" stroke="#fff" stroke-width=".9" opacity=".85" fill="none"/>
        <ellipse cx="39" cy="54" rx="10" ry="3.4" fill="url(#ALA)" stroke="#b8c0cf" stroke-width=".6"/>
        <path d="M44 56.5 L47 58" stroke="#b8c0cf" stroke-width="1.2"/>
        ${[56, 61, 66, 71, 76].map((x) => `<circle cx="${x}" cy="59" r="1.3" fill="url(#VIDRIO)"/>`).join('')}
        <path d="M86 57.2 L94 58.6 L97.5 61 L88 60.2 Z" fill="url(#VIDRIO)"/>
        <path d="M52 64 L78 64 L80 66.6 L52 66.6 Z" fill="url(#ALA)"/>
        <ellipse cx="70" cy="68" rx="9" ry="2.6" fill="url(#FUS)" stroke="#c8ced9" stroke-width=".5"/>
      </g>
      ${corona(68, 35, '#2fa36b', 1.05)}`,
    // A321: parabrisas visto de frente con los tres Reyes en cabina
    'reyes-trio-a321': () => `
      <ellipse cx="60" cy="66" rx="36" ry="27" fill="url(#NARIZ)"/>
      <path d="M30 56 C40 46 80 46 90 56 L86 64 C76 58 44 58 34 64 Z" fill="#1d2b4a"/>
      <path d="M33 57.5 L44 52 L47 60.5 L36 63 Z M47.5 51 L58.5 49.6 L58.5 59 L49.5 60 Z M61.5 49.6 L72.5 51 L70.5 60 L61.5 59 Z M76 52 L87 57.5 L84 63 L73 60.5 Z" fill="#7fd4ff" opacity=".9"/>
      ${corona(46.5, 50.4, '#ffffff', .62)}${corona(63.5, 50.4, '#d62839', .62)}${corona(56, 46.6, '#2fa36b', .5)}
      <text x="60" y="80" text-anchor="middle" font-family="Barlow, sans-serif" font-weight="700" font-size="5" fill="#55607a" letter-spacing=".4">PIC · JUMPSEAT · SIC</text>`,
    // A380 dorado: doble cubierta, cuatro motores (dos visibles), y el muñequito encima
    'reyes-a380-dorado': () => `
      <g transform="translate(-2,0)">
        <path d="M14 66 C14 56 24 50 40 49 L86 49 C96 49 104 54 108 60 C110 64 106 70 96 71 L28 71 C20 71 14 69 14 66 Z" fill="url(#ORO)" stroke="#6d5014" stroke-width=".7"/>
        <path d="M18 57 L9 30 L22 30 L37 50 Z" fill="url(#ORO)" stroke="#6d5014" stroke-width=".7"/>
        <path d="M5 58 L28 58 L28 61 L5 61 Z" fill="url(#ORO)" stroke="#6d5014" stroke-width=".5"/>
        ${Array.from({ length: 12 }, (_, i) => `<circle cx="${36 + i * 5}" cy="55" r=".95" fill="#6d5014"/>`).join('')}
        ${Array.from({ length: 13 }, (_, i) => `<circle cx="${32 + i * 5}" cy="63" r=".95" fill="#6d5014"/>`).join('')}
        <path d="M99 55 L105 57.2 L106 59.4 L100 58.4 Z" fill="#3b2a08"/>
        <path d="M46 67.5 L84 67.5 L88 71 L46 72 Z" fill="url(#ORO)" stroke="#6d5014" stroke-width=".5"/>
        <ellipse cx="60" cy="74" rx="7.5" ry="3" fill="url(#ORO)" stroke="#6d5014" stroke-width=".5"/>
        <ellipse cx="78" cy="73" rx="7.5" ry="3" fill="url(#ORO)" stroke="#6d5014" stroke-width=".5"/>
        <path d="M20 52 C40 50 70 50 96 51" stroke="#fff8d8" stroke-width="1.2" opacity=".7" fill="none"/>
      </g>
      <g transform="translate(55,38)">
        <ellipse cx="5" cy="5" rx="6" ry="3.4" fill="#fdfdfb" stroke="#cfc8bb" stroke-width=".6"/>
        <circle cx="12" cy="4.2" r="2.9" fill="#fdfdfb" stroke="#cfc8bb" stroke-width=".6"/>
      </g>`,
  };

  // ---------- Medalla completa ----------
  function svg(clave, tam = 120) {
    const d = DATOS[clave];
    const dibujo = DIBUJOS[clave];
    if (!d || !dibujo) return '';
    const id = 'ins' + (++n);
    const fondo = d.serie === 'reyes' ? ['#3a2463', '#140b2e'] : d.serie === 'navidad' ? ['#1d3a6e', '#081530'] : ['#1d3466', '#0b1630'];
    const aro = d.marco === 'plata' ? ['#ffffff', '#c3cbda', '#7d889c'] : ['#fff4c4', '#e2bf5b', '#8a6418'];
    const rara = d.marco === 'rara';
    // Los dibujos usan #ORO, #ATEA… como nombres cortos; aquí se vuelven únicos para esta medalla
    const arte = ARTE[clave];
    const cuerpo = arte
      // Imagen centrada, con orillas que se desvanecen en el fondo para que no se note el cuadro
      ? (() => { const t = 98 * arte.escala, x = 60 - t / 2, y = 60 - t / 2 + (arte.dy || 0);
          return `<image href="${base}${clave}.webp" x="${x}" y="${y}" width="${t}" height="${t}" preserveAspectRatio="xMidYMid slice" mask="url(#${id}DIFUSO)"/>`; })()
      : dibujo().replace(/url\(#([A-Z]+)\)/g, `url(#${id}$1)`);
    const nieve = d.serie === 'navidad' ? Array.from({ length: 16 }, (_, i) => `<circle cx="${(18 + (i * 37) % 84)}" cy="${(16 + (i * 53) % 70)}" r="${(i % 3) * .35 + .5}" fill="#fff" opacity="${.25 + (i % 4) * .12}"/>`).join('') : '';
    const polvo = d.serie === 'reyes' ? Array.from({ length: 12 }, (_, i) => `<circle cx="${(20 + (i * 41) % 80)}" cy="${(18 + (i * 29) % 66)}" r=".6" fill="#f2c35a" opacity="${.25 + (i % 3) * .15}"/>`).join('') : '';
    const destellos = rara ? [[14, 20], [106, 24], [12, 96], [108, 92]].map(([x, y]) => `<path class="ins-destello" d="M${x} ${y - 5} L${x + 1.2} ${y - 1.2} L${x + 5} ${y} L${x + 1.2} ${y + 1.2} L${x} ${y + 5} L${x - 1.2} ${y + 1.2} L${x - 5} ${y} L${x - 1.2} ${y - 1.2} Z" fill="#fff4c4"/>`).join('') : '';
    return `<svg class="insignia${rara ? ' rara' : ''}" viewBox="0 0 120 120" width="${tam}" height="${tam}" role="img" aria-label="Insignia: ${d.nombre}">
      <defs>
        <radialGradient id="${id}FONDO" cx=".5" cy=".35" r=".75"><stop offset="0" stop-color="${fondo[0]}"/><stop offset="1" stop-color="${fondo[1]}"/></radialGradient>
        <linearGradient id="${id}ARO" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${aro[0]}"/><stop offset=".45" stop-color="${aro[1]}"/><stop offset="1" stop-color="${aro[2]}"/></linearGradient>
        <radialGradient id="${id}ORO" cx=".35" cy=".3" r=".9"><stop offset="0" stop-color="#fff4c4"/><stop offset=".4" stop-color="#e8c463"/><stop offset=".85" stop-color="#a47b22"/><stop offset="1" stop-color="#6d5014"/></radialGradient>
        <linearGradient id="${id}ATEA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffe98a"/><stop offset=".4" stop-color="#f5c22b"/><stop offset="1" stop-color="#c98a06"/></linearGradient>
        <linearGradient id="${id}ATEV" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#c8f08a"/><stop offset=".4" stop-color="#6fbf2a"/><stop offset="1" stop-color="#3c7d12"/></linearGradient>
        <linearGradient id="${id}ATER" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ff9a8a"/><stop offset=".4" stop-color="#e0362c"/><stop offset="1" stop-color="#9c1414"/></linearGradient>
        <linearGradient id="${id}PASTA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff3d6"/><stop offset=".55" stop-color="#f0d5a0"/><stop offset="1" stop-color="#c99a58"/></linearGradient>
        <radialGradient id="${id}HIGO" cx=".4" cy=".35" r=".75"><stop offset="0" stop-color="#d79b4a"/><stop offset=".55" stop-color="#8a4b1c"/><stop offset="1" stop-color="#4a2209"/></radialGradient>
        <linearGradient id="${id}CAJA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#2d4f94"/><stop offset="1" stop-color="#14264f"/></linearGradient>
        <radialGradient id="${id}BRILLO"><stop offset="0" stop-color="#fffbe9" stop-opacity=".9"/><stop offset="1" stop-color="#fffbe9" stop-opacity="0"/></radialGradient>
        <radialGradient id="${id}AMANECER" cx=".5" cy=".9" r=".9"><stop offset="0" stop-color="#ffd27a"/><stop offset=".6" stop-color="#f28b4b"/><stop offset="1" stop-color="#f28b4b" stop-opacity="0"/></radialGradient>
        <radialGradient id="${id}NARIZ" cx=".45" cy=".35" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".7" stop-color="#d9dfea"/><stop offset="1" stop-color="#9aa6bd"/></radialGradient>
        <clipPath id="${id}CAMPO"><circle cx="60" cy="60" r="49"/></clipPath>
        <radialGradient id="${id}DIFUSOG" cx=".5" cy=".5" r=".5"><stop offset=".72" stop-color="#fff"/><stop offset="1" stop-color="#000"/></radialGradient>
        <mask id="${id}DIFUSO" maskContentUnits="objectBoundingBox"><rect width="1" height="1" fill="url(#${id}DIFUSOG)"/></mask>
        <linearGradient id="${id}FUS" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#eef2f8"/><stop offset=".8" stop-color="#c3cbda"/><stop offset="1" stop-color="#8f9bb0"/></linearGradient>
        <linearGradient id="${id}ALA" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#f3f6fb"/><stop offset="1" stop-color="#a9b4c7"/></linearGradient>
        <linearGradient id="${id}VIDRIO" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#cdeeff"/><stop offset=".45" stop-color="#4f86c6"/><stop offset="1" stop-color="#1c3b6e"/></linearGradient>
        <radialGradient id="${id}VINETA" cx=".5" cy=".42" r=".62"><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".45"/></radialGradient>
        <linearGradient id="${id}BISEL" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".9"/><stop offset=".35" stop-color="#fff" stop-opacity="0"/><stop offset=".7" stop-color="#000" stop-opacity="0"/><stop offset="1" stop-color="#000" stop-opacity=".35"/></linearGradient>
        <filter id="${id}SOMBRA" x="-20%" y="-20%" width="140%" height="160%"><feDropShadow dx="0" dy="2.2" stdDeviation="1.6" flood-color="#000" flood-opacity=".45"/></filter>
      </defs>
      ${rara ? `<circle cx="60" cy="60" r="58" fill="none" stroke="#f2c35a" stroke-opacity=".35" stroke-width="2"/>` : ''}
      <circle cx="60" cy="60" r="55" fill="url(#${id}ARO)"/>
      <circle cx="60" cy="60" r="51" fill="none" stroke="#000" stroke-opacity=".25"/>
      <circle cx="60" cy="60" r="49" fill="url(#${id}FONDO)"/>
      <g clip-path="url(#${id}CAMPO)">${nieve}${polvo}${arte ? cuerpo : `<g filter="url(#${id}SOMBRA)">${cuerpo}</g>`}<circle cx="60" cy="60" r="49" fill="url(#${id}VINETA)"/></g>
      <circle cx="60" cy="60" r="53" fill="none" stroke="url(#${id}BISEL)" stroke-width="3"/>
      <path d="M22 34 A44 44 0 0 1 60 12" stroke="#fff" stroke-opacity=".35" stroke-width="1.2" fill="none" stroke-linecap="round"/>
      <path d="M26 92 Q60 102 94 92 L96 104 Q60 114 24 104 Z" fill="url(#${id}ARO)" stroke="#000" stroke-opacity=".2" stroke-width=".6"/>
      <text x="60" y="104.5" text-anchor="middle" font-family="Barlow, 'Helvetica Neue', Arial, sans-serif" font-weight="700" font-size="${d.cinta.length > 9 ? 6.6 : 8.2}" letter-spacing="${d.cinta.length > 9 ? .3 : .8}" fill="#1a2440">${d.cinta}</text>
      ${destellos}
    </svg>`;
  }

  const api = { DATOS, ARTE, svg, base: (b) => { base = b; } };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.AIrInsignias = api;
})(typeof window !== 'undefined' ? window : globalThis);
