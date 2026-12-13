/*
 * radionav_ui.js — Pantalla del Entrenador de radionavegación (#/radionav). PRO.
 *
 * Aquí se DIBUJA y se JUEGA. Las cuentas viven en otros archivos ya probados:
 *   - radionav.js          (window.AIrRadionav)        física: radial, CDI, RMI, DME, viento, virajes, simulación.
 *   - radionav_explica.js  (window.AIrRadionavExplica) el "porqué" en español, como lo diría un instructor.
 *   - radioayudas_mx.js    (window.AIrRadioayudas)     79 VOR y 24 NDB de México (OurAirports, dominio público).
 *   - vendor/geographiclib.js                          geodesia WGS-84 (la usa radionav.js).
 * Esos cuatro archivos se cargan SOLO al abrir la herramienta (carga perezosa), para no hacer lenta la app.
 *
 * Dos modos de práctica:
 *   1. INTERCEPTAR: el avión aparece en un punto al azar; el alumno debe interceptar un radial y quedarse
 *      establecido 20 s. Vuela con el selector de rumbo y el OBS. Al final recibe una revisión con números.
 *   2. ¿DÓNDE ESTOY?: el avión queda congelado en un punto escondido; con el RMI, el VOR y el DME el alumno
 *      toca el mapa donde cree estar. Luego ve las líneas de posición y qué tan cerca quedó.
 *
 * Partes del archivo:
 *   A. LÓGICA PURA (sin pantalla; se prueba en node con pruebas_radionav_ui.js): escenarios, ejercicios al azar,
 *      proyección del mapa y seguimiento de "establecido".
 *   B. DIBUJO: instrumentos y mapa en SVG (texto puro, también se prueba en node).
 *   C. PANTALLA: estado, ciclo de simulación, botones, teclado y toque en el mapa.
 */
(function (raiz) {
  'use strict';
  const enNode = typeof module !== 'undefined' && module.exports;
  // En node se cargan de una vez (para las pruebas); en el navegador se cargan al abrir la herramienta.
  const mod = enNode ? {
    R: require('./radionav.js'), X: require('./radionav_explica.js'), RA: require('./radioayudas_mx.js').RADIOAYUDAS,
  } : {};
  const R = () => mod.R || raiz.AIrRadionav;
  const X = () => mod.X || raiz.AIrRadionavExplica;
  const RA = () => mod.RA || (raiz.AIrRadioayudas && raiz.AIrRadioayudas.RADIOAYUDAS) || [];

  const F = (a) => R().formatoRumbo(a);                     // rumbo de cabina: 3 dígitos, 360 en vez de 000
  const uno = (x) => (Math.round(x * 10) / 10).toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const RAD = Math.PI / 180;

  /* =====================================================================================
   * A. LÓGICA PURA
   * ===================================================================================== */

  /**
   * ESCENARIOS: pares de radioayudas reales. La primera es NAV 1 (VOR con DME: la del ejercicio);
   * la segunda va en la aguja doble del RMI (otro VOR o un NDB) y sirve para el modo ¿Dónde estoy?.
   * Se eligieron pares a 25–90 NM: suficientemente separados para que las líneas de posición se corten bien.
   * Excepción: Acapulco y Mazatlán no tienen otra radioayuda cerca; su pareja está a ~110–117 NM (la costa
   * del Pacífico). Ahí el ejercicio cae entre las dos, donde se reciben ambas a la altitud de práctica.
   * Las zonas cubren los aeropuertos que más aparecen en los exámenes del CIAAC y de las escuelas (RVOE).
   */
  const ESCENARIOS = [
    { id: 'tlc', titulo: 'Toluca · TLC y México MEX (dos VOR)', nav1: ['TLC', 'VOR'], nav2: ['MEX', 'VOR'] },
    { id: 'mex', titulo: 'México MEX y NDB Tepexpan TPX (VOR + NDB)', nav1: ['MEX', 'VOR'], nav2: ['TPX', 'NDB'] },
    { id: 'bajio', titulo: 'Querétaro QET y León BJX (dos VOR)', nav1: ['QET', 'VOR'], nav2: ['BJX', 'VOR'] },
    { id: 'gdl', titulo: 'Guadalajara GDL y NDB Guadalajara GD (VOR + NDB)', nav1: ['GDL', 'VOR'], nav2: ['GD', 'NDB'] },
    { id: 'mty', titulo: 'Monterrey MTY y Saltillo SLW (dos VOR)', nav1: ['MTY', 'VOR'], nav2: ['SLW', 'VOR'] },
    { id: 'pbc', titulo: 'Puebla PBC y Apan APN (dos VOR)', nav1: ['PBC', 'VOR'], nav2: ['APN', 'VOR'] },
    { id: 'aca', titulo: 'Acapulco ACA y Zihuatanejo ZIH (dos VOR)', nav1: ['ACA', 'VOR'], nav2: ['ZIH', 'VOR'] },
    { id: 'mzt', titulo: 'Mazatlán MZT y Culiacán CUL (dos VOR)', nav1: ['MZT', 'VOR'], nav2: ['CUL', 'VOR'] },
    { id: 'mid', titulo: 'Mérida MID y NDB Progreso MPG (VOR + NDB)', nav1: ['MID', 'VOR'], nav2: ['MPG', 'NDB'] },
    { id: 'cun', titulo: 'Cancún CUN y Cozumel CZM (dos VOR)', nav1: ['CUN', 'VOR'], nav2: ['CZM', 'VOR'] },
  ];

  // Busca una radioayuda por identificador y tipo (hay identificadores repetidos: CZM es VOR y también NDB)
  function estacion(id, tipo) {
    const e = RA().find((r) => r.id === id && (tipo === 'NDB' ? r.tipo === 'NDB' : r.tipo !== 'NDB'));
    if (!e) throw new Error('No encontré la radioayuda ' + id + ' (' + tipo + ')');
    return e;
  }
  const estacionesDe = (esc0) => [estacion(...esc0.nav1), estacion(...esc0.nav2)];

  // Altitud del ejercicio: 3,000 ft sobre la estación más alta, redondeada al siguiente múltiplo de 500.
  // (Así hay señal VHF a buena distancia y no se vuela "dentro" de la sierra de Toluca.)
  const altitudEjercicio = (ests) => Math.ceil((Math.max(...ests.map((e) => e.elevPies || 0)) + 3000) / 500) * 500;

  // Generador de números al azar con semilla (para que las pruebas sean repetibles)
  function azar(semilla) {
    let s = (semilla >>> 0) || 1;
    return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
  }
  const entre = (rnd, a, b) => a + (b - a) * rnd();

  /**
   * Un ejercicio de INTERCEPTACIÓN al azar.
   * El avión aparece a 12–28 NM de NAV 1 y se pide volar HACIA la estación (bandera TO) o DESDE ella (FROM).
   * El radial objetivo queda a 20°–50° del radial donde está si vas HACIA la estación (más lejos, el avión
   * llegaría a la estación antes de poder interceptar con buena técnica) y a 30°–70° si te alejas.
   */
  function nuevoEjercicio(ests, rnd = Math.random, conViento = true) {
    const R0 = R();
    const nav1 = ests[0];
    const alt = altitudEjercicio(ests);
    const radialInicio = Math.floor(entre(rnd, 0, 360));
    const dist = entre(rnd, 12, 28);
    const p = R0.directa(nav1.lat, nav1.lon, R0.norm360(radialInicio + nav1.varEstacion), dist);
    const lado = rnd() < 0.5 ? -1 : 1;
    const sentido = rnd() < 0.55 ? 'hacia' : 'desde';
    const [sepMin, sepMax] = sentido === 'hacia' ? [20, 50] : [30, 70];
    let objetivo = Math.round(R0.norm360(radialInicio + lado * entre(rnd, sepMin, sepMax)) / 10) * 10;
    objetivo = R0.norm360(objetivo) || 360;
    const curso = sentido === 'hacia' ? R0.norm360(objetivo + 180) : objetivo;
    const viento = conViento ? { de: Math.round(entre(rnd, 0, 36)) * 10 || 360, kt: Math.round(entre(rnd, 5, 22)) } : { de: 360, kt: 0 };
    // Rumbo inicial: más o menos hacia la estación, con ±60° de desorden, para que haya que pensar
    const haciaEst = R0.inversa(p.lat, p.lon, nav1.lat, nav1.lon).rumboSalida;
    const rumboV = R0.norm360(haciaEst + entre(rnd, -60, 60));
    return {
      avion: { lat: p.lat, lon: p.lon, altPies: alt, rumboV, tas: 110 },
      radial: objetivo, sentido, curso, bandera: sentido === 'hacia' ? 'TO' : 'FROM', viento,
      obsInicial: Math.round(entre(rnd, 0, 36)) * 10 || 360,       // el OBS arranca en cualquier lado: el alumno lo pone
    };
  }

  /**
   * Una posición al azar para ¿DÓNDE ESTOY?: entre las dos estaciones, a más de 6 NM de cada una y con un
   * ángulo de corte entre las líneas de posición de 30° a 150° (si se cruzan casi paralelas, el punto no se
   * puede sacar bien ni en la vida real) y dentro del alcance de las dos estaciones.
   */
  function nuevaPosicion(ests, rnd = Math.random) {
    const R0 = R();
    const [a, b] = ests;
    const ab = R0.inversa(a.lat, a.lon, b.lat, b.lon);
    const medio = R0.directa(a.lat, a.lon, ab.rumboSalida, ab.distNM / 2);
    const radio = ab.distNM * 0.75 + 10;
    for (let i = 0; i < 200; i++) {
      const p = R0.directa(medio.lat, medio.lon, entre(rnd, 0, 360), radio * Math.sqrt(rnd()));
      const da = R0.inversa(p.lat, p.lon, a.lat, a.lon), db = R0.inversa(p.lat, p.lon, b.lat, b.lon);
      if (da.distNM < 6 || db.distNM < 6) continue;
      const corte = Math.abs(R0.norm180(da.rumboSalida - db.rumboSalida));
      if (corte < 30 || corte > 150) continue;
      const av = { lat: p.lat, lon: p.lon, altPies: altitudEjercicio(ests), rumboV: 0, tas: 110 };
      if (!R0.instrumentos(av, ests, { obs: [0, 0] }).nav.every((n) => n.senal)) continue;   // que se reciban las dos
      return { lat: p.lat, lon: p.lon, altPies: altitudEjercicio(ests), rumboV: Math.floor(entre(rnd, 0, 360)), tas: 110 };
    }
    // Respaldo (casi imposible llegar aquí): 15 NM al este del punto medio
    const p = R0.directa(medio.lat, medio.lon, 90, 15);
    return { lat: p.lat, lon: p.lon, altPies: altitudEjercicio(ests), rumboV: 0, tas: 110 };
  }

  /** Proyección sencilla para DIBUJAR (las cuentas se hacen sobre el elipsoide en radionav.js). Unidades: NM. */
  function proyector(lat0, lon0) {
    const k = Math.cos(lat0 * RAD) * 60;
    return {
      x: (lat, lon) => (lon - lon0) * k,
      y: (lat) => -(lat - lat0) * 60,
      inversa: (x, y) => ({ lat: lat0 - y / 60, lon: lon0 + x / k }),
    };
  }

  /**
   * SEGUIMIENTO de un ejercicio de interceptación. Cada segundo de simulación se le da una muestra.
   * "Establecido" = 20 s seguidos con menos de 2° (un punto de la escala) de desviación, con la bandera que pide el ejercicio
   * y con la nariz a menos de 30° del curso (para no contar cuando solo se cruza el curso de lado).
   */
  function seguimiento(ej) {
    const muestras = [];
    let desde = null, establecido = false, angulo = null, distCruce = null;
    return {
      muestras,
      agregar(t, cdi, rumboM, distNM) {
        const R0 = R();
        // Desviación respecto al curso del ejercicio (con su signo), aunque el alumno tenga otro OBS puesto
        const g = cdi.bandera === 'OFF' ? null : cdi.grados;
        if (g == null) { desde = null; return establecido; }
        muestras.push({ t, grados: g, rumboM });
        // Ángulo con el que llegó al curso y distancia en ese momento (para explicar la anticipación)
        if (angulo == null && Math.abs(g) < 5) { angulo = Math.abs(R0.norm180(rumboM - ej.curso)); distCruce = distNM; }
        const bien = Math.abs(g) < 2 && cdi.bandera === ej.bandera && Math.abs(R0.norm180(rumboM - ej.curso)) < 30;
        if (bien) { if (desde == null) desde = t; if (t - desde >= 20) establecido = true; } else desde = null;
        return establecido;
      },
      get establecido() { return establecido; },
      get segundosEstable() { return desde == null ? 0 : (muestras.length ? muestras[muestras.length - 1].t - desde : 0); },
      meta() { return { angulo: Math.max(10, Math.min(90, angulo ?? 45)), distNM: distCruce ?? 10 }; },
    };
  }

  /**
   * PREDICCIÓN DE INTERCEPCIÓN (matemática pura, sin reglas de dedo):
   *   1. Derrota y GS reales con el triángulo de viento (rumbo + viento).
   *   2. ¿Dónde cruza esa derrota el radial objetivo? Intersección de dos rectas en un plano local centrado en la
   *      estación (a menos de 60 NM el error contra el elipsoide es de metros).
   *   3. ¿Dónde empezar a virar para quedar SOBRE el curso, sin pasarse ni quedarse corto?
   *        radio de viraje  R = GS / ω        (ω = 3°/s en viraje estándar → R ≈ GS / 188.5 NM)
   *        anticipación     A = R · tan(Δ/2)   (Δ = cuánto hay que virar para quedar en el curso)
   *      El viraje empieza A millas ANTES del punto de cruce, medido sobre tu derrota.
   * Devuelve null si con la derrota actual NO cruzas el radial (vas paralelo o te alejas de él).
   */
  function prediccion(avion, est, radial, sentido, viento = { de: 0, kt: 0 }) {
    const R0 = R();
    const tv = R0.trianguloViento(avion.rumboV, avion.tas, viento.de, viento.kt);
    const derrota = tv.derrota, gs = tv.gs;
    const pr = proyector(est.lat, est.lon);
    const px = pr.x(avion.lat, avion.lon), py = pr.y(avion.lat);
    const dx = Math.sin(derrota * RAD), dy = -Math.cos(derrota * RAD);                // derrota (norte arriba)
    const radV = R0.norm360(radial + est.varEstacion);                                  // radial en grados verdaderos
    const rx = Math.sin(radV * RAD), ry = -Math.cos(radV * RAD);
    // px + t·dx = u·rx ;  py + t·dy = u·ry   →  t (NM sobre la derrota), u (NM desde la estación, sobre el radial)
    const det = dx * (-ry) - dy * (-rx);
    if (Math.abs(det) < 1e-6) return null;                                              // paralelos
    const t = ((-px) * (-ry) - (-py) * (-rx)) / det;
    const u = (dx * (-py) - dy * (-px)) / det;
    if (t <= 0.05 || u <= 0) return null;                                               // el cruce quedó atrás o del otro lado
    const cursoV = R0.norm360(sentido === 'hacia' ? radV + 180 : radV);
    const delta = Math.abs(R0.norm180(cursoV - derrota));
    const { gradosPorSeg } = R0.regimenViraje(avion.tas);
    const radio = (gs / 3600) / (gradosPorSeg * RAD);
    const anticip = radio * Math.tan((Math.min(delta, 179) / 2) * RAD);
    const cruce = pr.inversa(px + t * dx, py + t * dy);
    const tv0 = Math.max(0, t - anticip);
    const viraje = pr.inversa(px + tv0 * dx, py + tv0 * dy);
    return {
      cruce: { ...cruce, distNM: t, min: (t / gs) * 60, dmeNM: u },
      viraje: { ...viraje, distNM: tv0, min: (tv0 / gs) * 60, anticipNM: anticip, tarde: t < anticip },
      radioNM: radio, angulo: delta, gs, derrota,
      sobreEstacion: u < 2,                     // cruzarías encima de la estación: ahí la aguja no sirve (cono)
    };
  }

  /* =====================================================================================
   * B. DIBUJO (SVG en texto)
   * ===================================================================================== */
  const COL = { fondo: '#0b1630', bisel: '#22304f', blanco: '#eef2fa', gris: '#8796b3', oro: '#f2c35a', cian: '#5ec8e5', rojo: '#e5484d', verde: '#3ccf8e' };
  // Paletas de las carátulas. 'airborne' = colores de la marca; 'real' = como los instrumentos análogos de cabina
  // (cara negra mate, marcas blancas, selector y avioncito naranja, bisel cuadrado con 4 tornillos).
  const PALETAS = {
    airborne: { ...COL, real: false },
    // En el RMI la aguja sencilla va ámbar y la doble cian, los MISMOS colores que cada estación en el mapa:
    // así el alumno relaciona aguja ↔ estación de un vistazo (muchos RMI reales tienen ambas agujas blancas o amarillas).
    real: { fondo: '#121315', bisel: '#2b2d31', blanco: '#f3f3ef', gris: '#9ea2a9', oro: '#ffab2e', cian: '#6fcbe6', rojo: '#d93a2b', verde: '#3ccf8e', real: true },
  };
  let PAL = PALETAS.real;          // carátulas realistas por decisión de Munser (7 dic 2026)
  const usarPaleta = (n) => { PAL = PALETAS[n] || PALETAS.real; };
  const NUM = (a) => ({ 0: 'N', 90: 'E', 180: 'S', 270: 'W' }[a] ?? String(a / 10));

  // Rosa de rumbos (la usan el indicador de rumbo, el VOR y el RMI). r = radio exterior.
  function rosa(r, opciones = {}) {
    let s = '';
    for (let a = 0; a < 360; a += 5) {
      const largo = a % 30 === 0 ? 11 : a % 10 === 0 ? 8 : 5;
      s += `<line x1="0" y1="${-r}" x2="0" y2="${-r + largo}" transform="rotate(${a})" stroke="${PAL.blanco}" stroke-width="${a % 10 === 0 ? 1.6 : 1}"/>`;
    }
    for (let a = 0; a < 360; a += 30) {
      const t = NUM(a);
      s += `<text transform="rotate(${a}) translate(0 ${-r + 25})" text-anchor="middle" font-size="${t.length > 1 ? 13 : 15}" font-weight="700" fill="${a % 90 === 0 && opciones.cardinalOro && !PAL.real ? PAL.oro : PAL.blanco}">${t}</text>`;
    }
    return s;
  }
  // Bisel: redondo (marca) o cuadrado con 4 tornillos (realista). Sin reflejo de vidrio: a este tamaño se veía
  // como una mancha gris y no aportaba nada.
  const tornillo = (x, y) => `<g transform="translate(${x} ${y})"><circle r="5.5" fill="#3a3c41" stroke="#0a0a0b" stroke-width="1"/><path d="M-3.5 -1.2 L3.5 1.2" stroke="#16171a" stroke-width="1.6"/></g>`;
  /**
   * Perilla en una esquina del bisel (HDG en el indicador de rumbo, OBS en el VOR). Su dibujo gira 4° por
   * cada grado del valor, para que se VEA que se mueve.
   * La perilla es solo dibujo: el giro se hace arrastrando en círculo sobre todo el instrumento (ver activarPerillas).
   */
  const perillaSvg = (k) => {
    let estrias = '';
    for (let a = 0; a < 360; a += 20) estrias += `<line x1="0" y1="-15" x2="0" y2="-11" transform="rotate(${a})" stroke="#0c0c0e" stroke-width="2"/>`;
    return `<g transform="translate(${k.x} ${k.y})"><circle r="16.5" fill="#0b0b0c"/><g transform="rotate(${(k.giro * 4) % 360})"><circle r="15" fill="#34363b"/>${estrias}
      <line x1="0" y1="-10" x2="0" y2="-3" stroke="${PAL.blanco}" stroke-width="2.2" stroke-linecap="round"/></g>
      <text y="${k.y > 0 ? -20 : 27}" text-anchor="middle" font-size="9" font-weight="800" fill="${PAL.gris}">${k.etiqueta}</text></g>`;
  };
  const bisel = (k) => {
    const esquinas = [[-88, -88], [88, -88], [-88, 88], [88, 88]].filter(([x, y]) => !k || Math.sign(x) !== Math.sign(k.x) || Math.sign(y) !== Math.sign(k.y));
    return PAL.real
      ? `<rect x="-100" y="-100" width="200" height="200" rx="14" fill="${PAL.bisel}"/>${esquinas.map(([x, y]) => tornillo(x, y)).join('')}<circle r="96" fill="#060607"/><circle r="92" fill="${PAL.fondo}"/>`
      : `<circle r="98" fill="${PAL.fondo}" stroke="${PAL.bisel}" stroke-width="4"/>`;
  };
  const marco = (contenido, titulo, etiqueta, k) => `<svg viewBox="-100 -100 200 200" class="rn-svg" role="img" aria-label="${esc(etiqueta)}">
    ${bisel(k)}${contenido}${k ? perillaSvg(k) : ''}
    ${titulo ? `<text x="-92" y="-84" font-size="11" fill="${PAL.gris}" font-weight="600">${esc(titulo)}</text>` : ''}</svg>`;

  /** Indicador de rumbo (giróscopo direccional) con selector de rumbo (bug dorado). */
  function svgRumbo(rumboM, bugM) {
    const bug = `<path d="M-7 -86 L7 -86 L7 -78 L3 -78 L0 -82 L-3 -78 L-7 -78 Z" fill="${PAL.oro}" transform="rotate(${bugM})"/>`;
    const avion = `<g fill="none" stroke="${PAL.oro}" stroke-width="3" stroke-linecap="round"><path d="M0 -26 V24"/><path d="M-24 -2 H24"/><path d="M-9 20 H9"/></g>`;
    return marco(`<g transform="rotate(${-rumboM})">${rosa(86, { cardinalOro: true })}${bug}</g>
      <path d="M0 -92 L-7 -102 L7 -102 Z" fill="${PAL.oro}" transform="translate(0 6)"/>${avion}
      <rect x="-24" y="34" width="48" height="22" rx="4" fill="#000" stroke="${PAL.bisel}"/>
      <text y="50" text-anchor="middle" font-size="16" font-weight="700" fill="${PAL.blanco}" font-family="ui-monospace,monospace">${F(rumboM)}</text>`,
    'RUMBO', `Indicador de rumbo: rumbo magnético ${F(rumboM)}, selector en ${F(bugM)}`, { x: 82, y: 82, etiqueta: 'HDG', giro: bugM });
  }

  /** VOR con OBS: la carátula gira con el OBS; la aguja se mueve 2° por punto; bandera TO, FROM u OFF. */
  function svgVOR(obs, cdi, nombre) {
    const paso = 11;                                      // separación de los puntos en el dibujo
    let puntos = '';
    for (let i = -5; i <= 5; i++) if (i) puntos += `<circle cx="${i * paso}" cy="0" r="2.8" fill="none" stroke="${PAL.blanco}" stroke-width="1.4"/>`;
    const off = cdi.bandera === 'OFF';
    const x = off ? 0 : Math.max(-5.4, Math.min(5.4, cdi.puntos)) * paso;
    const bandera = off
      ? `<rect x="-48" y="-36" width="34" height="16" fill="${PAL.rojo}"/><text x="-31" y="-24" text-anchor="middle" font-size="11" font-weight="800" fill="#fff">OFF</text>`
      : cdi.bandera === 'TO'
        ? `<path d="M30 -12 L44 -12 L37 -24 Z" fill="${PAL.blanco}"/><text x="37" y="-29" text-anchor="middle" font-size="11" font-weight="800" fill="${PAL.blanco}">TO</text>`
        : `<path d="M30 12 L44 12 L37 24 Z" fill="${PAL.blanco}"/><text x="37" y="37" text-anchor="middle" font-size="11" font-weight="800" fill="${PAL.blanco}">FR</text>`;
    return marco(`<g transform="rotate(${-obs})">${rosa(86)}</g>
      <path d="M0 -60 L-7 -72 L7 -72 Z" fill="${PAL.oro}"/><path d="M0 60 L-5 70 L5 70 Z" fill="${PAL.gris}"/>
      <circle r="58" fill="${PAL.fondo}" opacity=".92"/>${puntos}<circle r="5" fill="none" stroke="${PAL.oro}" stroke-width="1.6"/>
      ${bandera}<line x1="${x}" y1="-52" x2="${x}" y2="52" stroke="${off ? PAL.gris : PAL.blanco}" stroke-width="3.4" stroke-linecap="round"/>
      <rect x="-24" y="62" width="48" height="20" rx="4" fill="#000" stroke="${PAL.bisel}"/>
      <text y="77" text-anchor="middle" font-size="14" font-weight="700" fill="${PAL.oro}" font-family="ui-monospace,monospace">${F(obs)}</text>`,
    nombre, `VOR ${nombre}: OBS ${F(obs)}, bandera ${cdi.bandera}${off ? '' : `, aguja ${uno(Math.abs(cdi.puntos))} puntos a la ${cdi.puntos >= 0 ? 'derecha' : 'izquierda'}`}`, { x: -82, y: 82, etiqueta: 'OBS', giro: obs });
  }

  /** RMI: carátula con el rumbo; aguja sencilla (dorada) = NAV 1; aguja doble (cian) = NAV 2 (VOR o NDB). */
  function svgRMI(rumboM, n1, n2, nombres) {
    const aguja = (n, doble, color) => {
      const sin = !n.senal;
      const ang = sin ? 90 : n.relativa;                  // sin señal, la aguja se estaciona a las 3 en punto
      const cuerpo = doble
        ? `<path d="M-3.5 64 V-58 M3.5 64 V-58" stroke="${color}" stroke-width="2.6" fill="none"/><path d="M0 -78 L-10 -56 L10 -56 Z" fill="none" stroke="${color}" stroke-width="2.6"/><path d="M-9 72 L0 62 L9 72" fill="none" stroke="${color}" stroke-width="2.6"/>`
        : `<path d="M0 64 V-58" stroke="${color}" stroke-width="4.2"/><path d="M0 -80 L-9 -56 L9 -56 Z" fill="${color}"/><path d="M-8 72 L0 62 L8 72" fill="none" stroke="${color}" stroke-width="3"/>`;
      return `<g transform="rotate(${ang})" opacity="${sin ? 0.35 : 1}">${cuerpo}</g>`;
    };
    return marco(`<g transform="rotate(${-rumboM})">${rosa(86)}</g><path d="M0 -92 L-7 -102 L7 -102 Z" fill="${PAL.oro}" transform="translate(0 6)"/>
      ${aguja(n2, true, PAL.cian)}${aguja(n1, false, PAL.oro)}<circle r="6" fill="${PAL.bisel}"/>
      <text x="-92" y="92" font-size="11" font-weight="700" fill="${PAL.oro}">━ ${esc(nombres[0])}</text>
      <text x="92" y="92" text-anchor="end" font-size="11" font-weight="700" fill="${PAL.cian}">═ ${esc(nombres[1])}</text>`,
    'RMI', `RMI: aguja sencilla ${nombres[0]} ${n1.senal ? 'QDM ' + F(n1.qdm) : 'sin señal'}; aguja doble ${nombres[1]} ${n2.senal ? 'QDM ' + F(n2.qdm) : 'sin señal'}`);
  }

  /**
   * MAPA (norte verdadero arriba). ctx:
   *   ests, proy, vb {x,y,w,h}, avion?, rastro [[x,y]...], verAvion, objetivo? {radial, sentido},
   *   marca? {lat,lon}, real? {lat,lon} (al revisar ¿Dónde estoy?), lineas? true para dibujar líneas de posición
   */
  function svgMapa(ctx) {
    const { ests, proy, vb } = ctx;
    const R0 = R();
    const fs = vb.w / 34;                                       // tamaño de letra proporcional al zoom
    const P = (lat, lon) => [proy.x(lat, lon), proy.y(lat)];
    const pt = (lat, lon) => P(lat, lon).map((v) => v.toFixed(2)).join(' ');
    const n1 = ests[0];
    let s = `<rect x="${vb.x}" y="${vb.y}" width="${vb.w}" height="${vb.h}" fill="var(--rn-mapa)"/>`;
    // Anillos de distancia alrededor de NAV 1 (cada 10 NM) y radiales cada 30° (magnéticos de la estación)
    const [cx, cy] = P(n1.lat, n1.lon);
    for (let d = 10; d <= 60; d += 10) s += `<circle cx="${cx.toFixed(2)}" cy="${cy.toFixed(2)}" r="${d}" fill="none" stroke="var(--rn-reticula)" stroke-width="1" vector-effect="non-scaling-stroke"/>`
      + `<text x="${(cx + 1).toFixed(2)}" y="${(cy - d - 0.6).toFixed(2)}" font-size="${(fs * 0.7).toFixed(2)}" fill="var(--rn-texto2)">${d} NM</text>`;
    for (let r = 0; r < 360; r += 30) {
      const q = R0.directa(n1.lat, n1.lon, R0.norm360(r + n1.varEstacion), 62);
      const e = R0.directa(n1.lat, n1.lon, R0.norm360(r + n1.varEstacion), 25);   // la etiqueta a 25 NM (donde vuela el ejercicio)
      s += `<line x1="${cx.toFixed(2)}" y1="${cy.toFixed(2)}" x2="${proy.x(q.lat, q.lon).toFixed(2)}" y2="${proy.y(q.lat).toFixed(2)}" stroke="var(--rn-reticula)" stroke-width="1" vector-effect="non-scaling-stroke"/>`
        + `<text x="${proy.x(e.lat, e.lon).toFixed(2)}" y="${proy.y(e.lat).toFixed(2)}" font-size="${(fs * 0.75).toFixed(2)}" text-anchor="middle" fill="var(--rn-texto2)">R${F(r)}</text>`;
    }
    // Radial del ejercicio (dorado, punteado) con flechas en el sentido de vuelo
    if (ctx.objetivo) {
      const o = ctx.objetivo, tv = R0.norm360(o.radial + n1.varEstacion);
      const lejos = R0.directa(n1.lat, n1.lon, tv, 62);
      s += `<line class="rn-flujo${o.sentido === 'hacia' ? ' rn-flujo-in' : ''}" x1="${cx.toFixed(2)}" y1="${cy.toFixed(2)}" x2="${proy.x(lejos.lat, lejos.lon).toFixed(2)}" y2="${proy.y(lejos.lat).toFixed(2)}" stroke="${COL.oro}" stroke-width="3" stroke-dasharray="8 6" vector-effect="non-scaling-stroke"/>`;
      for (const d of [12, 30, 48]) {
        const m = R0.directa(n1.lat, n1.lon, tv, d);
        const giro = o.sentido === 'hacia' ? tv + 180 : tv;   // la flecha apunta hacia donde se vuela
        s += `<path d="M0 ${-fs * 0.7} L${fs * 0.45} ${fs * 0.35} L${-fs * 0.45} ${fs * 0.35} Z" fill="${COL.oro}" transform="translate(${pt(m.lat, m.lon)}) rotate(${giro.toFixed(1)})"/>`;
      }
    }
    // Líneas de posición (al revisar ¿Dónde estoy?): desde cada estación hacia el avión y un poco más allá
    // (posLineas = posición real para trazarlas SIN mostrar el avión: así la lección dibuja las líneas antes de revelar)
    const pl = ctx.posLineas || ctx.real;
    if (ctx.lineas && pl) {
      ests.forEach((e, i) => {
        const r = R0.inversa(e.lat, e.lon, pl.lat, pl.lon);
        const fin = R0.directa(e.lat, e.lon, r.rumboSalida, r.distNM + 12);
        s += `<line x1="${proy.x(e.lat, e.lon).toFixed(2)}" y1="${proy.y(e.lat).toFixed(2)}" x2="${proy.x(fin.lat, fin.lon).toFixed(2)}" y2="${proy.y(fin.lat).toFixed(2)}" stroke="${i ? COL.cian : COL.oro}" stroke-width="2.4" vector-effect="non-scaling-stroke"/>`;
      });
    }
    // Estaciones: VOR = hexágono; NDB = círculo punteado
    ests.forEach((e, i) => {
      const [x, y] = P(e.lat, e.lon), z = fs * 0.75, col = i ? COL.cian : COL.oro;
      s += e.tipo === 'NDB'
        ? `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><circle r="${z}" fill="none" stroke="${col}" stroke-width="2" stroke-dasharray="2 2" vector-effect="non-scaling-stroke"/><circle r="${z * 0.25}" fill="${col}"/></g>`
        : `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})"><path d="${[0, 60, 120, 180, 240, 300].map((a, k) => `${k ? 'L' : 'M'}${(z * Math.sin(a * RAD)).toFixed(2)} ${(-z * Math.cos(a * RAD)).toFixed(2)}`).join(' ')} Z" fill="var(--rn-mapa)" stroke="${col}" stroke-width="2" vector-effect="non-scaling-stroke"/><circle r="${z * 0.2}" fill="${col}"/></g>`;
      s += `<text x="${(x + z * 1.3).toFixed(2)}" y="${(y + fs * 0.35).toFixed(2)}" font-size="${fs.toFixed(2)}" font-weight="700" fill="${col}" paint-order="stroke" stroke="var(--rn-mapa)" stroke-width="${(fs * 0.25).toFixed(2)}">${esc(e.id)} ${e.tipo === 'NDB' ? e.frecuencia : e.frecuencia.toFixed(1)}</text>`;
    });
    // Hacia dónde vas: tu trayectoria de los próximos 2 minutos, punteada y con flecha al frente
    if (ctx.fantasma && ctx.avion) {
      const a = ctx.avion, trk = a.derrotaV ?? a.rumboV, d = R0.directa(a.lat, a.lon, trk, (a.gs || a.tas) / 30);
      const x2 = proy.x(d.lat, d.lon), y2 = proy.y(d.lat);
      s += `<line x1="${proy.x(a.lat, a.lon).toFixed(2)}" y1="${proy.y(a.lat).toFixed(2)}" x2="${x2.toFixed(2)}" y2="${y2.toFixed(2)}" stroke="${COL.verde}" stroke-width="2.2" stroke-dasharray="2 4" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`
        + `<path d="M0 ${-fs * 0.55} L${fs * 0.4} ${fs * 0.25} L${-fs * 0.4} ${fs * 0.25} Z" fill="${COL.verde}" transform="translate(${x2.toFixed(2)} ${y2.toFixed(2)}) rotate(${trk.toFixed(1)})"/>`;
    }
    // Predicción: dónde cruzarás el radial (◎) y dónde empezar a virar (◆), con la matemática de prediccion()
    if (ctx.pred && !ctx.pred.sobreEstacion) {
      const pc = ctx.pred, z = fs * 0.55;
      const [cx2, cy2] = P(pc.cruce.lat, pc.cruce.lon), [vx, vy] = P(pc.viraje.lat, pc.viraje.lon);
      s += `<g transform="translate(${cx2.toFixed(2)} ${cy2.toFixed(2)})"><circle r="${z * 1.4}" fill="none" stroke="${COL.oro}" stroke-width="2" vector-effect="non-scaling-stroke"/><circle r="${z * 0.45}" fill="${COL.oro}"/></g>`;
      if (pc.viraje.anticipNM > 0.05 && !pc.viraje.tarde) {
        s += `<path d="M0 ${-z} L${z} 0 L0 ${z} L${-z} 0 Z" fill="${COL.verde}" stroke="var(--rn-mapa)" stroke-width="1.5" vector-effect="non-scaling-stroke" transform="translate(${vx.toFixed(2)} ${vy.toFixed(2)})"/>`
          + `<text x="${(vx + z * 1.6).toFixed(2)}" y="${(vy + z * 0.4).toFixed(2)}" font-size="${(fs * 0.8).toFixed(2)}" font-weight="700" fill="${COL.verde}" paint-order="stroke" stroke="var(--rn-mapa)" stroke-width="${(fs * 0.25).toFixed(2)}">vira aquí</text>`;
      }
    }
    // Rastro y avión
    if (ctx.verAvion && ctx.rastro && ctx.rastro.length > 1) s += `<polyline points="${ctx.rastro.map(([x, y]) => x.toFixed(2) + ',' + y.toFixed(2)).join(' ')}" fill="none" stroke="var(--rn-texto)" stroke-width="1.6" stroke-dasharray="3 3" vector-effect="non-scaling-stroke" opacity=".7"/>`;
    // Silueta de avión visto desde arriba (unidad = 1, nariz hacia arriba), girada a su RUMBO (no a la derrota)
    const AVION = 'M0 -1 C0.07 -1 0.1 -0.86 0.1 -0.62 L0.1 -0.22 L0.98 0.12 L0.98 0.25 L0.1 0.08 L0.07 0.58 L0.36 0.76 L0.36 0.87 L0 0.8 L-0.36 0.87 L-0.36 0.76 L-0.07 0.58 L-0.1 0.08 L-0.98 0.25 L-0.98 0.12 L-0.1 -0.22 L-0.1 -0.62 C-0.1 -0.86 -0.07 -1 0 -1 Z';
    const avionSvg = (lat, lon, rumbo, col) => `<path d="${AVION}" fill="${col}" stroke="var(--rn-mapa)" stroke-width="1.2" vector-effect="non-scaling-stroke" transform="translate(${pt(lat, lon)}) rotate(${rumbo.toFixed(1)}) scale(${(fs * 1.35).toFixed(2)})"/>`;
    if (ctx.verAvion && ctx.avion) s += avionSvg(ctx.avion.lat, ctx.avion.lon, ctx.avion.rumboV, 'var(--rn-texto)');
    if (ctx.real) s += avionSvg(ctx.real.lat, ctx.real.lon, ctx.real.rumboV, COL.verde);
    if (ctx.marca) {
      const [x, y] = P(ctx.marca.lat, ctx.marca.lon), z = fs * 0.8;
      s += `<g transform="translate(${x.toFixed(2)} ${y.toFixed(2)})" stroke="${COL.rojo}" stroke-width="3" vector-effect="non-scaling-stroke"><line x1="${-z}" y1="${-z}" x2="${z}" y2="${z}" vector-effect="non-scaling-stroke"/><line x1="${z}" y1="${-z}" x2="${-z}" y2="${z}" vector-effect="non-scaling-stroke"/></g>`;
    }
    // Flecha del norte verdadero y escala
    s += `<g transform="translate(${(vb.x + vb.w - fs * 1.6).toFixed(2)} ${(vb.y + fs * 2).toFixed(2)})"><path d="M0 ${-fs} L${fs * 0.5} ${fs * 0.6} L0 ${fs * 0.25} L${-fs * 0.5} ${fs * 0.6} Z" fill="var(--rn-texto)"/><text y="${fs * 1.7}" font-size="${(fs * 0.75).toFixed(2)}" text-anchor="middle" fill="var(--rn-texto)">NV</text></g>`;
    return `<svg viewBox="${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}" preserveAspectRatio="xMidYMid meet" class="rn-mapa-svg">${varsAEstilo(s)}</svg>`;
  }
  // Los colores del tema (claro u oscuro) son variables de CSS. Los atributos fill="..." y stroke="..." de SVG
  // no aceptan var() en todos los navegadores, así que aquí se pasan a style="fill:var(...)", que sí funciona.
  function varsAEstilo(svg) {
    return svg.replace(/<([a-z]+)([^>]*?)(\/?)>/g, (m, tag, attrs, cierre) => {
      let st = '';
      const resto = attrs.replace(/\s(fill|stroke)="(var\([^"]+\))"/g, (_, k, v) => { st += `${k}:${v};`; return ''; });
      return st ? `<${tag}${resto} style="${st}"${cierre}>` : m;
    });
  }

  // Encuadre del mapa: que quepan las estaciones y el avión, con margen; mínimo 50 NM de ancho
  function encuadre(puntosXY, aspecto = 1.25) {
    const xs = puntosXY.map((p) => p[0]), ys = puntosXY.map((p) => p[1]);
    let x0 = Math.min(...xs) - 10, x1 = Math.max(...xs) + 10, y0 = Math.min(...ys) - 10, y1 = Math.max(...ys) + 10;
    let w = Math.max(50, x1 - x0), h = Math.max(50 / aspecto, y1 - y0);
    if (w / h > aspecto) h = w / aspecto; else w = h * aspecto;
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    return { x: cx - w / 2, y: cy - h / 2, w, h };
  }

  /* =====================================================================================
   * C. PANTALLA (solo navegador)
   *   Dos niveles con la misma cabina:
   *   - PRINCIPIANTE: lecciones de radionav_lecciones.js. El "motor de lección" decide cuándo corre el tiempo,
   *     qué brilla y qué dice el instructor; aquí solo se dibuja y se le pasan los botones.
   *   - PRO: los modos libres Interceptar y ¿Dónde estoy?, sin ayudas en el mapa.
   *   En los dos hay un recorrido «¿Cómo se usa?» que termina con «Cómo interceptar en 5 pasos».
   * ===================================================================================== */
  const GUARDA = 'air_radionav';
  const $ = (s, el = document) => el.querySelector(s);
  const ajustesIniciales = () => ({ nivel: 'principiante', lec: 0, hechas: {}, tour: {}, modo: 'interceptar', esc: 'tlc', ayuda: true, verAvion: true, viento: true, vel: 1,
    stats: { intentos: 0, logrados: 0, mejor: null, dondeIntentos: 0, dondeAciertos: 0 } });
  let A = ajustesIniciales();
  const leer = () => { try { return JSON.parse(localStorage.getItem(GUARDA) || 'null'); } catch (e) { return null; } };
  const guardar = () => { try { localStorage.setItem(GUARDA, JSON.stringify(A)); } catch (e) { /* sin almacenamiento */ } };
  const LEC = () => raiz.AIrRadionavLecciones;
  const pri = () => A.nivel === 'principiante';
  // **negritas** del texto de las lecciones → <b>, después de escapar todo lo demás
  const md = (t) => esc(t).replace(/\*\*(.+?)\*\*/g, '<b>$1</b>');

  // Estado del vuelo (no se guarda: cada vez que entras empieza un ejercicio nuevo)
  let V = null;
  let raf = 0, ultimoCuadro = 0, ultimoPintado = 0, ultimoTexto = 0, teclaActual = null;

  // Carga perezosa de los archivos de cálculo, en orden (cada uno necesita al anterior)
  let carga = null;
  function cargarMotor() {
    if (raiz.AIrRadionav && raiz.AIrRadionavExplica && raiz.AIrRadioayudas && raiz.AIrRadionavLecciones) return Promise.resolve();
    if (carga) return carga;
    const uno1 = (src, listo) => new Promise((ok, mal) => {
      if (listo()) return ok();
      const s = document.createElement('script'); s.src = src;
      s.onload = () => (listo() ? ok() : mal(new Error(src))); s.onerror = () => mal(new Error(src));
      document.head.appendChild(s);
    });
    carga = uno1('vendor/geographiclib.js', () => raiz.geodesic)
      .then(() => uno1('radionav.js', () => raiz.AIrRadionav))
      .then(() => uno1('radionav_explica.js', () => raiz.AIrRadionavExplica))
      .then(() => uno1('radioayudas_mx.js', () => raiz.AIrRadioayudas))
      .then(() => uno1('radionav_lecciones.js', () => raiz.AIrRadionavLecciones))
      .catch((e) => { carga = null; throw e; });
    return carga;
  }

  const escenario = () => ESCENARIOS.find((e) => e.id === A.esc) || ESCENARIOS[0];
  const aspectoMapa = () => { const c = $('#rnMapa'); return c && c.clientWidth > 0 && c.clientHeight > 0 ? c.clientWidth / c.clientHeight : 1.25; };

  // Encuadre de la zona de ¿Dónde estoy?: toda el área donde puede estar el avión (así no se delata la posición)
  function puntosZona(ests, proy) {
    const ab = R().inversa(ests[0].lat, ests[0].lon, ests[1].lat, ests[1].lon);
    const m = R().directa(ests[0].lat, ests[0].lon, ab.rumboSalida, ab.distNM / 2), rad = ab.distNM * 0.75 + 10;
    const mx = proy.x(m.lat, m.lon), my = proy.y(m.lat);
    return [[mx - rad, my - rad], [mx + rad, my + rad]];
  }

  /* ---------- Arrancar un ejercicio (Pro) o una lección (Principiante) ---------- */
  function nuevo() {
    const ests = estacionesDe(escenario());
    const proy = proyector(ests[0].lat, ests[0].lon);
    const pts = ests.map((e) => [proy.x(e.lat, e.lon), proy.y(e.lat)]);
    if (pri()) {
      const lec = LEC().LECCIONES[A.lec] || LEC().LECCIONES[0];
      const ses = LEC().crearSesion(lec, ests);
      V = { ests, proy, ses, pausa: false, iPaso: -1, logros: 0, rastro: ses.S.rastro };
      sincronizar();
      pts.push([proy.x(V.avion.lat, V.avion.lon), proy.y(V.avion.lat)]);
      if (lec.id === 'donde') pts.push(...puntosZona(ests, proy));
    } else if (A.modo === 'interceptar') {
      const ej = nuevoEjercicio(ests, Math.random, A.viento);
      V = { ests, proy, ej, avion: ej.avion, obs: ej.obsInicial, bugM: null, t: 0, tMuestra: 0, rastro: [], seg: seguimiento(ej), fin: null, pausa: false };
      V.bugM = Math.round(R().instrumentos(V.avion, ests, { obs: [V.obs, 0] }).rumboM);
      A.stats.intentos++; guardar();
      pts.push([proy.x(V.avion.lat, V.avion.lon), proy.y(V.avion.lat)]);
    } else {
      const av = nuevaPosicion(ests);
      V = { ests, proy, avion: av, obs: Math.round(Math.random() * 35 + 1) * 10, bugM: null, marca: null, revisado: null, rastro: [] };
      V.bugM = Math.round(R().instrumentos(av, ests, { obs: [V.obs, 0] }).rumboM);
      pts.push(...puntosZona(ests, proy));
    }
    V.vb = encuadre(pts, aspectoMapa());
    V.dmeHist = [];
    pintarCabecera(); pintar(true);
  }
  // En Principiante la verdad la tiene la sesión de la lección: se copian sus datos para dibujar
  function sincronizar() {
    const S = V.ses.S;
    V.avion = S.avion; V.obs = S.obs; V.bugM = S.bugM; V.t = S.t; V.marca = S.marca; V.rastro = S.rastro; V.ej = S.ej;
  }

  // Lo de arriba de la cabina: misión (Pro) o lecciones + tarjeta del instructor (Principiante)
  function pintarCabecera() {
    document.querySelectorAll('.rn-solo-pro').forEach((x) => { x.hidden = pri(); });
    document.querySelectorAll('.rn-solo-pri').forEach((x) => { x.hidden = !pri(); });
    document.querySelectorAll('.rn [data-nivel]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.nivel === A.nivel)));
    if (pri()) { pintarLecciones(); return; }
    const caja = $('#rnMision'); if (!caja || !V) return;
    const [n1, n2] = V.ests;
    if (A.modo === 'interceptar') {
      const e = V.ej;
      caja.innerHTML = `<b>Misión:</b> intercepta el <b>radial ${F(e.radial)}</b> de ${esc(n1.nombre)} (${n1.id} ${n1.frecuencia.toFixed(1)}) y vuela <b>${e.sentido === 'hacia' ? 'HACIA' : 'DESDE'}</b> la estación: curso <b>${F(e.curso)}°</b> con bandera <b>${e.bandera === 'TO' ? 'TO' : 'FROM'}</b>. Quédate establecido 20 segundos.`
        + `<span class="rn-viento">Viento en altura (pronóstico): ${e.viento.kt ? `${F(e.viento.de)}° / ${e.viento.kt} kt` : 'calma'} · TAS 110 kt · ${V.avion.altPies.toLocaleString('es-MX')} ft</span>`;
    } else {
      caja.innerHTML = `<b>¿Dónde estoy?</b> Tu avión está congelado en algún punto cerca de ${esc(n1.nombre)} y ${esc(n2.nombre)}. Lee el RMI (las <b>colas</b> de las agujas), gira el OBS y mira el DME. Luego <b>toca el mapa</b> donde crees que estás y presiona <b>Revisar</b>.`;
    }
  }
  function pintarLecciones() {
    const caja = $('#rnLecciones'); if (!caja) return;
    caja.innerHTML = LEC().LECCIONES.map((l, i) => `<button type="button" class="rn-lec${i === A.lec ? ' activa' : ''}${A.hechas[l.id] ? ' hecha' : ''}" data-lec="${i}" aria-pressed="${i === A.lec}">
      <span class="n">${A.hechas[l.id] ? '✓' : i + 1}</span><span class="t"><b>${esc(l.titulo)}</b><small>${esc(l.resumen)}</small></span></button>`).join('');
  }

  /* ---------- Tarjeta del instructor (Principiante) ---------- */
  const FOCOS = { mapa: '.rn-mapa-caja', rumbo: '#rnRumboF', vor: '#rnVorF', rmi: '#rnRmiF', dme: '#rnDmeF', obs: '#rnObsFila', bug: '#rnBugFila' };
  function pintarCoach() {
    const caja = $('#rnCoach'); if (!caja || !V || !V.ses) return;
    const ses = V.ses, S = ses.S, lec = S.lec, total = lec.pasos.length;
    const nLec = LEC().LECCIONES.indexOf(lec);
    document.querySelectorAll('.rn-foco').forEach((x) => x.classList.remove('rn-foco'));
    if (S.fin) {
      const sig = LEC().LECCIONES[nLec + 1];
      caja.innerHTML = `<div class="rn-coach-top"><span>Lección ${nLec + 1} de ${LEC().LECCIONES.length} · ${esc(lec.titulo)}</span><div class="rn-prog"><i style="width:100%"></i></div></div>
        <p class="rn-coach-txt rn-fin-lec">🏁 <b>¡Lección terminada!</b> ${sig ? `Sigue con «${esc(sig.titulo)}».` : 'Terminaste todas las lecciones. Ya estás listo para el nivel Pro.'}</p>
        <div class="rn-coach-bot">${sig ? `<button type="button" class="boton oro" data-acc="sigLec">Siguiente lección ▸</button>` : `<button type="button" class="boton oro" data-nivel="pro">Ir al nivel Pro ▸</button>`}
        <button type="button" class="boton sec" data-acc="nuevo">Repetir esta lección</button></div>`;
      return;
    }
    const p = ses.paso();
    (p.foco || []).forEach((k) => { const el = $(FOCOS[k]); if (el) el.classList.add('rn-foco'); });
    let botones = '';
    if (p.tipo === 'leer') botones = `<button type="button" class="boton oro" data-acc="entendido">Entendido ▸</button>`;
    else if (p.tipo === 'pregunta') botones = `<div class="rn-opciones">${S.opciones.map((o, i) => `<button type="button" class="boton sec" data-resp="${i}">${esc(o.t)}</button>`).join('')}</div>`;
    else if (p.tipo === 'mapa') botones = `<span class="rn-estado">👆 Toca el mapa</span>`;
    else botones = `<span class="rn-estado">${p.quieto ? '⏸ El tiempo está congelado mientras lo haces' : '✈️ El avión está volando'}</span>`;
    caja.innerHTML = `<div class="rn-coach-top"><span>Lección ${nLec + 1} de ${LEC().LECCIONES.length} · ${esc(lec.titulo)} · paso ${S.i + 1} de ${total}</span>
        <div class="rn-prog"><i style="width:${Math.round(S.i / total * 100)}%"></i></div></div>
      <p class="rn-coach-txt" id="rnCoachTxt">${md(ses.texto())}</p>
      <p class="rn-coach-aviso" id="rnCoachAviso" ${S.aviso ? '' : 'hidden'}>${md(S.aviso || '')}</p>
      <div class="rn-coach-bot">${botones}
        ${p.pista ? '<button type="button" class="boton sec" data-acc="pista">💡 Pista</button>' : ''}
        <button type="button" class="enlace" data-acc="nuevo">Repetir lección</button></div>`;
    // La velocidad que pide el paso (el alumno la puede cambiar)
    if (p.vel && !p.quieto) { A.vel = p.vel; V.pausa = false; }
  }
  // Animación de "¡bien!" cuando se completa un paso
  function celebrar() {
    const c = $('#rnCoach'); if (!c) return;
    c.classList.remove('rn-bien'); void c.offsetWidth; c.classList.add('rn-bien');
  }

  /* ---------- Ciclo: avanza la simulación y pinta (unas 15 veces por segundo) ---------- */
  function cuadro(ts) {
    if (!document.getElementById('rnMapa')) { raf = 0; return; }        // el alumno se fue a otra pantalla
    const dtReal = Math.min(0.25, ultimoCuadro ? (ts - ultimoCuadro) / 1000 : 0);
    ultimoCuadro = ts;
    if (V && !document.hidden && !V.pausa && !$('.rn-tour')) {
      if (pri()) {
        V.ses.avanzar(dtReal * A.vel); sincronizar();
        revisarCambioDePaso();
      } else if (A.modo === 'interceptar' && !V.fin) {
        let t = dtReal * A.vel;
        while (t > 1e-6) {
          const d = Math.min(0.5, t); t -= d;
          const varAvion = R().variacionLocal(V.avion, V.ests);
          V.avion = R().avanzar(V.avion, d, { rumboObjetivoV: R().norm360(V.bugM + varAvion) }, V.ej.viento);
          V.t += d;
          if (V.t - V.tMuestra >= 1) { V.tMuestra = V.t; muestra(); if (V.fin) break; }
        }
      }
    }
    if (V && V.avion) reencuadrar();
    if (ts - ultimoPintado > 66) { ultimoPintado = ts; pintar(false); }
    raf = requestAnimationFrame(cuadro);
  }
  // ¿La lección pasó a otro paso? Entonces se celebra y se vuelve a pintar todo
  function revisarCambioDePaso() {
    const S = V.ses.S;
    if (S.logros !== V.logros) {
      const subio = S.logros > V.logros;
      V.logros = S.logros;
      if (S.fin) { A.hechas[S.lec.id] = true; guardar(); pintarLecciones(); if (raiz.AIrProgreso && raiz.AIrProgreso.registrar) { try { raiz.AIrProgreso.registrar('radionav'); } catch (e) { /* opcional */ } } }
      if (subio) celebrar();
      pintar(true);
    }
  }
  // Si el avión se sale del cuadro del mapa, se vuelve a encuadrar
  function reencuadrar() {
    const p = V.proy, x = p.x(V.avion.lat, V.avion.lon), y = p.y(V.avion.lat), vb = V.vb;
    if (x < vb.x + 3 || x > vb.x + vb.w - 3 || y < vb.y + 3 || y > vb.y + vb.h - 3) {
      V.vb = encuadre([...V.ests.map((e) => [p.x(e.lat, e.lon), p.y(e.lat)]), [x, y]], aspectoMapa());
    }
  }

  // Pro, cada segundo de simulación: guarda rastro, revisa si ya se estableció o si se salió del área
  function muestra() {
    const p = V.proy;
    V.rastro.push([p.x(V.avion.lat, V.avion.lon), p.y(V.avion.lat)]);
    if (V.rastro.length > 900) V.rastro.shift();
    const ins = R().instrumentos(V.avion, V.ests, { obs: [V.obs, 0] });
    const n1 = ins.nav[0];
    const cdiObj = (n1.senal && !n1.cono) ? R().cdi(n1.radial, V.ej.curso) : { bandera: 'OFF', grados: 0, puntos: 0 };
    const dist = R().inversa(V.avion.lat, V.avion.lon, V.ests[0].lat, V.ests[0].lon).distNM;
    if (V.seg.agregar(V.t, cdiObj, ins.rumboM, dist)) terminar(true);
    else if (dist > 60) terminar(false, 'Te alejaste más de 60 NM de la estación.');
    else if (V.ej.sentido === 'hacia' && dist < 1.5 && !V.seg.establecido) terminar(false, 'Llegaste a la estación sin establecerte en el curso.');
    else if (V.t > 1200) terminar(false, 'Pasaron 20 minutos de vuelo sin establecerte.');
  }

  function terminar(logrado, motivo) {
    const ins = R().instrumentos(V.avion, V.ests, { obs: [V.obs, 0] });
    const n1 = { ...ins.nav[0], obs: V.ej.curso, cdi: R().cdi(ins.nav[0].radial, V.ej.curso) };
    const sug = X().sugerirInterceptacion({ n: n1, est: V.ests[0], varAvion: ins.varAvion, tas: V.avion.tas, viento: V.ej.viento });
    const m = V.seg.meta();
    const rev = X().revisarInterceptacion(V.seg.muestras, { tas: V.avion.tas, angulo: m.angulo, distNM: m.distNM, rumboFinalIdealM: sug ? sug.rumboFinalM : null, vientoKt: V.ej.viento ? V.ej.viento.kt : null });
    V.fin = { logrado, motivo, rev };
    if (logrado) {
      A.stats.logrados++;
      const tiempo = Math.round(V.t);
      if (A.stats.mejor == null || tiempo < A.stats.mejor) A.stats.mejor = tiempo;
      guardar();
      if (raiz.AIrProgreso && raiz.AIrProgreso.registrar) { try { raiz.AIrProgreso.registrar('radionav'); } catch (e) { /* opcional */ } }
    }
    pintar(true);
  }

  /* ---------- Pintar la cabina ---------- */
  const leyenda = (id, html) => { const el = $(id); if (el) el.innerHTML = html; };
  function pintar(todo) {
    if (!V || !$('#rnMapa')) return;
    const ins = R().instrumentos(V.avion, V.ests, { obs: [V.obs, 0] });
    const [n1, n2] = ins.nav;
    const nombres = V.ests.map((e) => e.id);
    const lec = pri() ? V.ses.S.lec : null, paso = pri() ? V.ses.paso() : null;
    $('#rnRumbo').innerHTML = svgRumbo(ins.rumboM, V.bugM);
    $('#rnVor').innerHTML = svgVOR(V.obs, n1.cdi, 'NAV 1 · ' + nombres[0]);
    $('#rnRmi').innerHTML = svgRMI(ins.rumboM, n1, n2, nombres);
    // DME: distancia, y "velocidad" y minutos por el cambio de distancia (así lo calcula un DME real)
    const dmeTxt = n1.dme != null ? uno(n1.dme) : '---';
    let gs = '', tte = '';
    const vuela = pri() ? !V.ses.quieto() : A.modo === 'interceptar';
    if (vuela && n1.dme != null) {
      V.dmeHist = (V.dmeHist || []).concat([[V.t, n1.dme]]).filter(([t]) => V.t - t <= 6);
      const [t0, d0] = V.dmeHist[0];
      if (V.t - t0 > 2) { const v = Math.abs((n1.dme - d0) / (V.t - t0) * 3600); gs = Math.round(v); tte = v > 20 && n1.dme < d0 ? Math.round(n1.dme / v * 60) : ''; }
    }
    const cuarto = pri() ? ['Lección', `${LEC().LECCIONES.indexOf(lec) + 1} de ${LEC().LECCIONES.length}`]
      : A.modo === 'interceptar' ? ['Tiempo', reloj(V.t)] : ['Intentos', `${A.stats.dondeAciertos}/${A.stats.dondeIntentos}`];
    $('#rnDme').innerHTML = `<div class="rn-dme"><span class="k">DME ${esc(nombres[0])}</span><span class="v">${dmeTxt}<small> NM</small></span>
        <span class="k2">${gs !== '' ? `${gs} kt` : '— kt'} · ${tte !== '' ? `${tte} min` : '— min'}</span></div>
      <div class="rn-datos"><div><span>Rumbo</span><b>${F(ins.rumboM)}°</b></div><div><span>Altitud</span><b>${V.avion.altPies.toLocaleString('es-MX')} ft</b></div>
      <div><span>Variación</span><b>${uno(Math.abs(ins.varAvion))}° ${ins.varAvion >= 0 ? 'E' : 'W'}</b></div>
      <div><span>${cuarto[0]}</span><b>${cuarto[1]}</b></div></div>`;
    // Mapa
    const enDonde = pri() ? lec.id === 'donde' : A.modo === 'donde';
    const revelado = pri() ? !!(paso && paso.revelar) || V.ses.S.fin : !!V.revisado;
    // Solo se vuelve a dibujar si cambió algo: si se reemplaza el dibujo a la mitad de un toque, el navegador pierde el toque
    // Ayudas de predicción: siempre en Principiante; en Pro solo con «Ayuda del instructor» y el avión visible
    const ayudas = !enDonde && (pri() || (A.modo === 'interceptar' && A.ayuda && A.verAvion && !V.fin));
    const pred = ayudas && V.ej && n1.senal ? prediccion(V.avion, V.ests[0], V.ej.radial, V.ej.sentido, pri() ? V.ses.S.viento : V.ej.viento) : null;
    // La predicción sirve mientras te acercas al radial; ya establecido (a menos de 1° del curso) se oculta
    const cercaCurso = V.ej && n1.senal && !n1.cono && Math.abs(R().cdi(n1.radial, V.ej.curso).grados) < 1;
    const mapaHtml = svgMapa({ ests: V.ests, proy: V.proy, vb: V.vb, avion: V.avion, rastro: V.rastro,
      verAvion: pri() ? !enDonde : (A.modo === 'interceptar' && A.verAvion),
      fantasma: ayudas, pred: cercaCurso ? null : pred,
      objetivo: V.ej && (pri() || A.modo === 'interceptar') ? { radial: V.ej.radial, sentido: V.ej.sentido } : null,
      marca: V.marca, real: enDonde && revelado ? V.avion : null, posLineas: V.avion,
      lineas: enDonde && (pri() ? !!(paso && paso.lineas) || V.ses.S.fin : revelado) });
    if (mapaHtml !== V.mapaHtml) { V.mapaHtml = mapaHtml; $('#rnMapa').innerHTML = mapaHtml; }
    $('#rnOcultoAviso').hidden = !(enDonde && !revelado);
    // Letrero "Radial actual" (solo Principiante y si el avión se ve)
    const badge = $('#rnBadge');
    if (badge) {
      badge.hidden = !(ayudas && n1.senal);
      if (!badge.hidden) {
        let extra = '';
        if (V.ej && !cercaCurso) {
          extra = !pred ? '<br><small>Con esta derrota <b>no cruzas</b> el radial: vira hacia él.</small>'
            : pred.sobreEstacion ? '<br><small>Vas directo a la estación: cruzarías el radial <b>encima de ella</b>, donde la aguja no sirve. Intercepta antes.</small>'
            : pred.viraje.tarde ? `<br><small>Cruce en ${uno(pred.cruce.distNM)} NM · <b>¡vira ya!</b> (necesitas ${uno(pred.viraje.anticipNM)} NM para virar ${Math.round(pred.angulo)}°)</small>`
              : `<br><small>Cruce en ${uno(pred.cruce.distNM)} NM · ◆ vira en ${uno(pred.viraje.distNM)} NM (${reloj(pred.viraje.min * 60)}) · radio ${uno(pred.radioNM)} NM</small>`;
        }
        badge.innerHTML = `Radial actual <b>${F(n1.radial)}</b> · ${uno(n1.dme ?? 0)} NM de ${esc(nombres[0])}${extra}`;
      }
    }
    $('#rnObsTxt').textContent = F(V.obs);
    $('#rnBugTxt').textContent = F(V.bugM);
    // Leyendas en palabras bajo cada instrumento (solo Principiante)
    if (pri()) {
      const g = n1.cdi;
      leyenda('#rnRumboL', `La nariz apunta al <b>${F(ins.rumboM)}</b> (${cardinal(ins.rumboM)}). Selector en ${F(V.bugM)}.`);
      leyenda('#rnVorL', g.bandera === 'OFF' ? 'Bandera <b>OFF</b>: el OBS está atravesado (o estás sobre la estación).'
        : `${Math.abs(g.grados) < 1 ? 'Aguja <b>centrada</b>' : `Aguja a la <b>${g.puntos > 0 ? 'derecha' : 'izquierda'}</b> → el curso está a tu ${g.puntos > 0 ? 'derecha' : 'izquierda'}`} · <b>${g.bandera}</b> = ${g.bandera === 'TO' ? 'vas hacia la estación' : 'te alejas'}.`);
      const rel = n1.relativa, haciaD = rel < 5 || rel > 355 ? 'al frente' : rel > 175 && rel < 185 ? 'atrás' : rel < 180 ? 'a tu derecha' : 'a tu izquierda';
      leyenda('#rnRmiL', `${esc(nombres[0])} está <b>${haciaD}</b>. La cola dorada marca tu radial ${F(n1.radial)}.`);
      leyenda('#rnDmeL', n1.dme != null ? `Estás a <b>${uno(n1.dme)} NM</b> de ${esc(nombres[0])}.` : 'Sin señal de DME.');
    } else ['#rnRumboL', '#rnVorL', '#rnRmiL', '#rnDmeL'].forEach((id) => leyenda(id, ''));
    // Textos: como mucho una vez por segundo, salvo que se pida todo
    const ahora = (typeof performance !== 'undefined' ? performance.now() : Date.now());
    if (todo || ahora - ultimoTexto > 1000) {
      ultimoTexto = ahora;
      if (pri()) {
        if (todo || !$('#rnCoachTxt')) { pintarCoach(); V.iPaso = V.ses.S.i; }
        else if (!V.ses.S.fin) { const t = $('#rnCoachTxt'); if (t) t.innerHTML = md(V.ses.texto()); }
        // En el celular los controles quedan lejos de la tarjeta del instructor: se repite el paso junto a ellos
        const mini = $('#rnMini');
        if (mini) { const p = V.ses.paso(); mini.hidden = V.ses.S.fin || !p || p.tipo !== 'accion'; if (!mini.hidden) mini.innerHTML = '👉 ' + md(V.ses.texto()); }
      } else pintarExplicacion(ins);
    }
    if (todo) pintarMandos();
  }
  const reloj = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const cardinal = (a) => ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'][Math.round(R().norm360(a) / 45) % 8];

  // Panel del instructor del nivel Pro
  function pintarExplicacion(ins) {
    const caja = $('#rnExplica'); if (!caja) return;
    const [n1, n2] = ins.nav, [e1, e2] = V.ests;
    const lineas2 = () => n2.tipo === 'NDB'
      ? X().explicarNDB(n2, ins.rumboM, e2.nombre)
      : (!n2.senal ? [`Sin señal de ${e2.id}.`] : [`Aguja doble (VOR ${e2.id}): apunta a QDM ${F(n2.qdm)}; su cola marca tu radial ${F(n2.radial)} de ${e2.nombre}.`]);
    if (A.modo === 'interceptar' && V.fin) {
      const r = V.fin.rev;
      caja.innerHTML = `<div class="${V.fin.logrado ? 'ok' : 'error'} rn-fin"><b>${V.fin.logrado ? `¡Establecido en el radial ${F(V.ej.radial)}! Tiempo total: ${reloj(V.t)}.` : esc(V.fin.motivo)}</b></div>
        ${r ? `<h3>Revisión del instructor</h3><ul>${r.notas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>` : ''}
        <p class="nota">Llevas ${A.stats.logrados} de ${A.stats.intentos} ejercicios logrados${A.stats.mejor != null ? ` · tu mejor tiempo: ${reloj(A.stats.mejor)}` : ''}.</p>`;
      return;
    }
    if (A.modo === 'donde') {
      if (V.revisado) {
        caja.innerHTML = `<h3>Así se saca la posición</h3><ul>${V.revisado.lineas.map((x) => `<li>${esc(x)}</li>`).join('')}</ul>
          <p class="nota">La X roja es donde marcaste; el avión verde es la posición real. Llevas ${A.stats.dondeAciertos} aciertos (a menos de 3 NM) de ${A.stats.dondeIntentos}.</p>`;
      } else if (A.ayuda) {
        caja.innerHTML = `<h3>Pista del instructor</h3><ul><li>Aguja sencilla (dorada, ${esc(e1.id)}): lee su <b>cola</b>; esa es la línea (radial) en la que estás.</li>
          <li>Aguja doble (cian, ${esc(e2.id)}): igual, la cola${n2.tipo === 'NDB' ? ' es tu QDR del NDB' : ' es tu radial'}.</li>
          <li>Otra forma con el VOR: gira el OBS hasta centrar la aguja con bandera <b>FROM</b>; el número del OBS es tu radial.</li>
          <li>El DME (${n1.dme != null ? uno(n1.dme) + ' NM' : 'sin señal'}) te dice a qué distancia de ${esc(e1.id)} estás: usa los anillos del mapa.</li></ul>`;
      } else caja.innerHTML = '<p class="nota">Ayuda del instructor apagada. Tú puedes.</p>';
      return;
    }
    if (!A.ayuda) { caja.innerHTML = '<p class="nota">Ayuda del instructor apagada: vuela solo con los instrumentos. Actívala arriba cuando la necesites.</p>'; return; }
    const lin = X().explicarVOR(n1, ins.rumboM, e1.nombre);
    const nObj = n1.senal && !n1.cono ? { ...n1, obs: V.ej.curso, cdi: R().cdi(n1.radial, V.ej.curso) } : n1;
    const sug = X().sugerirInterceptacion({ n: nObj, est: e1, varAvion: ins.varAvion, tas: V.avion.tas, viento: V.ej.viento });
    const obsBien = Math.round(R().norm360(V.obs)) === Math.round(R().norm360(V.ej.curso));
    const paso = !obsBien
      ? `Primero pon el OBS en <b>${F(V.ej.curso)}</b> (el curso de la misión). Ahora está en ${F(V.obs)}.`
      : (sug ? esc(sug.texto) : 'Acércate al curso para que la aguja se mueva.');
    const est = V.seg.segundosEstable;
    caja.innerHTML = `<h3>Instructor</h3><p class="rn-paso">${paso}${est > 0 ? ` <span class="rn-est">Establecido ${Math.floor(est)} de 20 s</span>` : ''}</p>
      <ul>${lin.map((x) => `<li>${esc(x)}</li>`).join('')}${lineas2().map((x) => `<li>${esc(x)}</li>`).join('')}</ul>`;
  }

  // Botones de abajo: cambian según el nivel, el modo y si el ejercicio ya terminó
  function pintarMandos() {
    const caja = $('#rnAcciones'); if (!caja || !V) return;
    const vel = () => `<div class="seg rn-vel" role="group" aria-label="Velocidad de la simulación">
        <button type="button" data-vel="0" aria-pressed="${V.pausa}">❚❚ Pausa</button>
        ${(pri() ? [1, 2, 4] : [1, 4, 8]).map((v) => `<button type="button" data-vel="${v}" aria-pressed="${!V.pausa && A.vel === v}">×${v}</button>`).join('')}</div>`;
    if (pri()) {
      const enDonde = V.ses.S.lec.id === 'donde';
      caja.innerHTML = enDonde ? '' : vel();
      $('#rnBugFila').hidden = enDonde;
    } else if (A.modo === 'interceptar') {
      caja.innerHTML = V.fin ? `<button type="button" class="boton oro" data-acc="nuevo">Otro ejercicio</button>`
        : `${vel()}<button type="button" class="boton sec" data-acc="nuevo">Nuevo ejercicio</button>`;
      $('#rnBugFila').hidden = false;
    } else {
      caja.innerHTML = V.revisado
        ? `<button type="button" class="boton oro" data-acc="nuevo">Otra posición</button>`
        : `<button type="button" class="boton oro" data-acc="revisar" ${V.marca ? '' : 'disabled'}>Revisar</button>
           <span class="nota">${V.marca ? 'Puedes mover tu marca tocando otra vez.' : 'Toca el mapa para marcar dónde crees que estás.'}</span>`;
      $('#rnBugFila').hidden = true;
    }
    document.querySelectorAll('.rn-solo-vuelo').forEach((x) => { x.hidden = A.modo === 'donde'; });
  }

  function revisarPosicion() {
    if (!V || !V.marca) return;
    const ins = R().instrumentos(V.avion, V.ests, { obs: [V.obs, 0] });
    V.revisado = X().explicarPosicion(ins.nav, V.ests.map((e) => e.nombre), V.avion, V.marca);
    A.stats.dondeIntentos++;
    if (V.revisado.errorNM != null && V.revisado.errorNM < 3) A.stats.dondeAciertos++;
    guardar();
    pintar(true);
  }

  /* ---------- Controles (los dos niveles) ---------- */
  function accionLeccion(a) { V.ses.accion(a); sincronizar(); revisarCambioDePaso(); }
  function cambiarRumbo(d) {
    if (!V) return;
    if (pri()) { if (V.ses.S.lec.id !== 'donde') accionLeccion({ bug: d }); pintar(false); return; }
    if (A.modo !== 'interceptar' || V.fin) return;
    V.bugM = R().norm360(Math.round(V.bugM + d)) || 360; pintar(false);
  }
  function cambiarOBS(d) {
    if (!V) return;
    if (pri()) { accionLeccion({ obs: d }); pintar(false); return; }
    V.obs = R().norm360(Math.round(V.obs + d)) || 360; pintar(true);
  }
  function mostrarPista() {
    const t = V && V.ses && V.ses.pista(); const el = $('#rnCoachAviso');
    if (t && el) { el.innerHTML = '💡 ' + md(t); el.hidden = false; }
  }

  /**
   * PERILLAS: el indicador de rumbo y el VOR se pueden girar directamente, como una perilla.
   *  - Arrastra en círculo sobre el instrumento (ratón, dedo o pluma): a favor del reloj sube el valor y en contra
   *    baja, 1° de valor por cada 1° que gira tu dedo alrededor del centro. Es exacto: igual que los botones ±1.
   *  - Rueda del ratón encima: ±1° por "clic" (con Mayús, ±10°).
   *  - Con el instrumento seleccionado (Tab): flechas ↑ → suben, ↓ ← bajan (con Mayús, de 10 en 10).
   * Se escucha en la caja del instrumento (que nunca se reemplaza) y se "captura" el puntero: el giro sigue
   * aunque el dedo salga del círculo. El centro (un 15 % del radio) se ignora porque ahí el ángulo brinca.
   */
  function activarPerillas() {
    const perillas = [['#rnRumbo', (d) => cambiarRumbo(d), 'Selector de rumbo'], ['#rnVor', (d) => cambiarOBS(d), 'OBS del VOR']];
    perillas.forEach(([sel, cambiar, nombre]) => {
      const el = $(sel); if (!el) return;
      el.classList.add('rn-girable');
      el.tabIndex = 0; el.setAttribute('role', 'slider'); el.setAttribute('aria-label', nombre + ': arrastra en círculo para girar');
      let ult = null, acum = 0;
      const angulo = (ev) => {
        const r = el.getBoundingClientRect(), cx = r.left + r.width / 2, cy = r.top + r.height / 2;
        const dx = ev.clientX - cx, dy = ev.clientY - cy;
        if (Math.hypot(dx, dy) < r.width * 0.075) return null;   // demasiado cerca del centro
        return Math.atan2(dx, -dy) / RAD;                        // 0° arriba, a favor del reloj
      };
      el.addEventListener('pointerdown', (ev) => {
        if (ev.button > 0) return;
        ult = angulo(ev); acum = 0;
        el.setPointerCapture(ev.pointerId); el.classList.add('rn-girando');
        ev.preventDefault();
      });
      el.addEventListener('pointermove', (ev) => {
        if (!el.classList.contains('rn-girando')) return;
        const a = angulo(ev); if (a == null) return;
        if (ult == null) { ult = a; return; }
        acum += R().norm180(a - ult); ult = a;
        const pasos = Math.trunc(acum);
        if (pasos) { acum -= pasos; cambiar(pasos); }
      });
      // Al soltar, lo que quedó a medias se redondea (así 35° de giro dan 35, no 34 por los píxeles)
      const soltar = () => {
        if (el.classList.contains('rn-girando') && Math.abs(acum) >= 0.5) cambiar(Math.sign(acum));
        el.classList.remove('rn-girando'); ult = null; acum = 0;
      };
      el.addEventListener('pointerup', soltar); el.addEventListener('pointercancel', soltar);
      el.addEventListener('wheel', (ev) => { ev.preventDefault(); cambiar((ev.deltaY < 0 ? 1 : -1) * (ev.shiftKey ? 10 : 1)); }, { passive: false });
      el.addEventListener('keydown', (ev) => {
        const k = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1 }[ev.key]; if (!k) return;
        ev.preventDefault(); ev.stopPropagation(); cambiar(k * (ev.shiftKey ? 10 : 1));
      });
    });
  }

  function activarControles() {
    activarPerillas();
    const raizV = $('.rn');
    raizV.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.dataset.bug) cambiarRumbo(+b.dataset.bug);
      else if (b.dataset.obs) cambiarOBS(+b.dataset.obs);
      else if (b.dataset.vel != null) { const v = +b.dataset.vel; if (v === 0) V.pausa = !V.pausa; else { A.vel = v; V.pausa = false; guardar(); } pintarMandos(); }
      else if (b.dataset.resp != null) { accionLeccion({ respuesta: +b.dataset.resp }); if (V.ses.S.aviso) { const el = $('#rnCoachAviso'); el.innerHTML = md(V.ses.S.aviso); el.hidden = false; el.classList.remove('rn-mal'); void el.offsetWidth; el.classList.add('rn-mal'); } }
      else if (b.dataset.lec != null) { A.lec = +b.dataset.lec; guardar(); nuevo(); }
      else if (b.dataset.nivel) { cambiarNivel(b.dataset.nivel); }
      else if (b.dataset.acc === 'nuevo') nuevo();
      else if (b.dataset.acc === 'entendido') accionLeccion({ entendido: true });
      else if (b.dataset.acc === 'pista') mostrarPista();
      else if (b.dataset.acc === 'sigLec') { A.lec = Math.min(A.lec + 1, LEC().LECCIONES.length - 1); guardar(); nuevo(); window.scrollTo({ top: $('.rn-barra').offsetTop - 70, behavior: 'smooth' }); }
      else if (b.dataset.acc === 'revisar') revisarPosicion();
      else if (b.dataset.acc === 'tour') abrirTour();
      else if (b.dataset.acc === 'centrarTo') { // pone el OBS en el rumbo directo a la estación (centrar con TO)
        const ins = R().instrumentos(V.avion, V.ests, { obs: [V.obs, 0] });
        if (ins.nav[0].senal) { if (pri()) accionLeccion({ obsA: ins.nav[0].qdm }); else V.obs = Math.round(ins.nav[0].qdm) || 360; pintar(true); }
      } else if (b.dataset.modo) {
        A.modo = b.dataset.modo; guardar();
        raizV.querySelectorAll('[data-modo]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        nuevo();
      }
    });
    // Mantener presionado el botón repite (para girar rápido el OBS o el rumbo)
    let rep = 0;
    raizV.addEventListener('pointerdown', (ev) => {
      const b = ev.target.closest('button[data-bug],button[data-obs]'); if (!b) return;
      clearInterval(rep);
      const t0 = setTimeout(() => { rep = setInterval(() => b.click(), 90); }, 450);
      const parar = () => { clearTimeout(t0); clearInterval(rep); window.removeEventListener('pointerup', parar); window.removeEventListener('pointercancel', parar); };
      window.addEventListener('pointerup', parar); window.addEventListener('pointercancel', parar);
    });
    $('#rnEsc').addEventListener('change', (e) => { A.esc = e.target.value; guardar(); nuevo(); });
    [['rnAyuda', 'ayuda'], ['rnVerAvion', 'verAvion'], ['rnViento', 'viento']].forEach(([id, k]) => {
      $('#' + id).addEventListener('change', (e) => { A[k] = e.target.checked; guardar(); if (k === 'viento') nuevo(); else pintar(true); });
    });
    // Tocar el mapa (¿Dónde estoy?): convierte el punto de la pantalla a latitud/longitud.
    // Se escucha pointerdown/pointerup en la caja del mapa (que nunca se reemplaza), no "click":
    // así el toque cuenta aunque el dedo tarde en levantarse. Si el dedo se movió (estaba desplazando la página), no cuenta.
    let toque = null;
    $('#rnMapa').addEventListener('pointerdown', (ev) => { toque = { x: ev.clientX, y: ev.clientY }; });
    $('#rnMapa').addEventListener('pointerup', (ev) => {
      if (!V || !toque) return;
      const movio = Math.hypot(ev.clientX - toque.x, ev.clientY - toque.y) > 12; toque = null;
      if (movio) return;
      const puede = pri() ? V.ses.paso() && V.ses.paso().tipo === 'mapa' : A.modo === 'donde' && !V.revisado;
      if (!puede) {
        // En la lección ¿Dónde estoy?, tocar antes de tiempo: se le dice qué falta
        if (pri() && V.ses.S.lec.id === 'donde' && !V.ses.S.fin && V.ses.paso().tipo !== 'leer') { V.ses.S.aviso = 'Primero contesta la pregunta de arriba; el mapa se toca en el siguiente paso.'; pintar(true); }
        return;
      }
      const svg = $('#rnMapa svg'); if (!svg || !svg.getScreenCTM) return;
      const p = svg.createSVGPoint(); p.x = ev.clientX; p.y = ev.clientY;
      const q = p.matrixTransform(svg.getScreenCTM().inverse());
      const marca = V.proy.inversa(q.x, q.y);
      if (pri()) {
        accionLeccion({ marca });
        if (V.ses.paso() && V.ses.paso().tipo === 'mapa') V.ses.S.aviso = 'Todavía no: tu marca quedó lejos del cruce de las dos líneas. Toca justo donde se tocan.';
      } else V.marca = marca;
      pintar(true);
    });
    // Teclado: ← → rumbo (5°; con Mayús 1°), Z X el OBS, espacio pausa, Esc cierra el recorrido
    if (teclaActual) document.removeEventListener('keydown', teclaActual);
    const tecla = teclaActual = (ev) => {
      if (!document.getElementById('rnMapa')) { document.removeEventListener('keydown', tecla); teclaActual = null; return; }
      if (ev.key === 'Escape' && $('.rn-tour')) { cerrarTour(); return; }
      if (/^(INPUT|SELECT|TEXTAREA)$/.test(ev.target.tagName) || $('.rn-tour')) return;
      const paso = ev.shiftKey ? 1 : 5;
      if (ev.key === 'ArrowLeft') { cambiarRumbo(-paso); ev.preventDefault(); }
      else if (ev.key === 'ArrowRight') { cambiarRumbo(paso); ev.preventDefault(); }
      else if (ev.key === 'z' || ev.key === 'Z') cambiarOBS(-paso);
      else if (ev.key === 'x' || ev.key === 'X') cambiarOBS(paso);
      else if (ev.key === ' ' && V) { V.pausa = !V.pausa; pintarMandos(); ev.preventDefault(); }
    };
    document.addEventListener('keydown', tecla);
  }

  function cambiarNivel(n) {
    A.nivel = n === 'pro' ? 'pro' : 'principiante'; guardar();
    document.querySelectorAll('.rn-foco').forEach((x) => x.classList.remove('rn-foco'));
    nuevo();
    if (!A.tour[A.nivel]) setTimeout(abrirTour, 500);
  }

  /* ---------- Recorrido «¿Cómo se usa?» (los dos niveles) ---------- */
  // Animación: cómo se intercepta un radial en 5 pasos (el avión sigue la trayectoria en bucle)
  const CINCO_PASOS = `<svg viewBox="0 0 340 190" class="rn-5p" role="img" aria-label="Animación: el avión vira hacia el radial, lo cruza y sigue por el curso hasta la estación">
    <rect width="340" height="190" rx="12" fill="#0b1630"/>
    <line x1="14" y1="70" x2="300" y2="70" stroke="#f2c35a" stroke-width="3" stroke-dasharray="8 6"/>
    <text x="16" y="60" font-size="11" fill="#f2c35a" font-weight="700">radial (tu curso hacia la estación →)</text>
    <g transform="translate(306 70)"><path d="M0 -9 L8 -4.5 L8 4.5 L0 9 L-8 4.5 L-8 -4.5 Z" fill="#0b1630" stroke="#f2c35a" stroke-width="2"/><circle r="2" fill="#f2c35a"/></g>
    <path id="rnRuta5" d="M24 172 L70 160 C 84 156 92 150 100 144 L 160 98 C 176 84 186 72 206 70 L 296 70" fill="none" stroke="#3ccf8e" stroke-width="2" stroke-dasharray="3 4" opacity=".8"/>
    <path d="M10 0 L-7 -6 L-3 0 L-7 6 Z" fill="#eef2fa"><animateMotion dur="7s" repeatCount="indefinite" rotate="auto"><mpath href="#rnRuta5"/></animateMotion></path>
    ${[[30, 166, 1], [74, 150, 2], [120, 124, 3], [168, 88, 4], [236, 82, 5]].map(([x, y, n]) => `<g transform="translate(${x} ${y})"><circle r="10" fill="#f2c35a"/><text y="4" text-anchor="middle" font-size="12" font-weight="800" fill="#0b1630">${n}</text></g>`).join('')}
  </svg>
  <ol class="rn-5p-lista">
    <li><b>Pon el OBS en el curso</b> (hacia la estación: radial + 180).</li>
    <li><b>Mira la aguja:</b> de ese lado está el radial.</li>
    <li><b>Vira hacia la aguja</b> con el doble de la desviación (máx. 45° si te alejas, 90° si vas hacia la estación).</li>
    <li><b>Espera</b> a que la aguja empiece a moverse al centro.</li>
    <li><b>Gira al curso</b> (con corrección de viento) y corrige hacia la aguja hasta que se quede quieta.</li>
  </ol>`;
  const TOUR = {
    principiante: [
      ['.rn-niveles', 'Dos niveles', '<b>Principiante</b>: lecciones que te llevan de la mano. <b>Pro</b>: vuelas tú solo, como en el examen. Puedes cambiar cuando quieras.'],
      ['#rnLecciones', 'Las lecciones', 'Van en orden: radiales, OBS y TO/FROM, ir a la estación, interceptar, interceptar con viento y ¿dónde estoy?. Las terminadas se marcan con ✓.'],
      ['#rnCoach', 'Tu instructor', 'Aquí te digo qué hacer, un paso a la vez. Cuando lo haces bien, avanzo solo. Si te atoras, toca <b>💡 Pista</b>. Mientras haces algo importante, <b>congelo el tiempo</b>.'],
      ['.rn-mapa-caja', 'El mapa', 'La estación es el hexágono, las líneas que salen de ella son los <b>radiales</b>, los círculos están cada 10 NM. Tu avión es la silueta y la línea verde punteada con flecha es <b>hacia dónde vas</b> en los próximos 2 minutos. El círculo dorado ◎ es <b>dónde cruzarás el radial</b> y el rombo verde ◆ es <b>dónde empezar a virar</b> para quedar justo sobre el curso (radio de viraje = velocidad ÷ 188.5 en un viraje estándar).'],
      ['.rn-tablero', 'Los instrumentos', 'Lo que brilla en dorado es lo que importa en ese paso. Abajo de cada uno te explico en palabras lo que marca.'],
      ['.rn-mandos', 'Tus controles', '<b>Rumbo</b>: hacia dónde vira el avión. <b>OBS</b>: la perilla del VOR. Mantén presionado un botón para girar rápido. <b>También puedes girar el instrumento</b>: arrastra en círculo sobre el indicador de rumbo o el VOR, como una perilla (o usa la rueda del ratón). En computadora: ← → para el rumbo, Z y X para el OBS.'],
      [null, 'Cómo interceptar en 5 pasos', CINCO_PASOS + '<p>No te lo tienes que aprender ahora: la <b>lección 4</b> te lleva paso a paso. Empieza por la <b>lección 1</b>.</p>'],
    ],
    pro: [
      ['.rn-niveles', 'Nivel Pro', 'Aquí vuelas solo, sin ayudas en el mapa. Si algo no queda claro, el nivel <b>Principiante</b> tiene lecciones guiadas.'],
      ['.rn-modos', 'Dos modos', '<b>Interceptar un radial</b> con viento, contra reloj, y <b>¿Dónde estoy?</b>: sacar tu posición con el RMI y el DME.'],
      ['#rnMision', 'La misión', 'Qué radial interceptar, hacia o desde la estación, el curso y la bandera que debes ver, y el viento pronosticado.'],
      ['.rn-mapa-caja', 'El mapa', 'Norte verdadero arriba. Radiales cada 30° (magnéticos de la estación), anillos cada 10 NM y el radial objetivo en dorado. Con «Ayuda del instructor» ves tu trayectoria, el punto de cruce ◎ y dónde virar ◆; escóndelo todo (y tu avión) para volar solo con instrumentos.'],
      ['#rnRumboF', 'Indicador de rumbo', 'Tu rumbo magnético. La marca ámbar es el selector: el avión vira hacia él a régimen 1 (3°/s). Gíralo como perilla: arrastra en círculo sobre el instrumento, o rueda del ratón (con Mayús, de 10 en 10).'],
      ['#rnVorF', 'VOR (CDI)', 'La aguja marca de qué lado está el curso del OBS (2° por punto, 10° a fondo). Bandera TO, FROM u OFF. El número de abajo es el OBS: gíralo arrastrando en círculo sobre el VOR o con la rueda del ratón. Ojo con la sensibilidad inversa si vuelas al revés del curso.'],
      ['#rnRmiF', 'RMI', 'Aguja dorada: NAV 1. Aguja doble azul: el segundo VOR o el NDB. La punta es el rumbo a la estación; la cola, tu radial o QDR.'],
      ['#rnDmeF', 'DME', 'Distancia inclinada a la estación. La velocidad y los minutos salen del cambio de distancia: solo son tu GS real si vuelas directo hacia o desde la estación.'],
      ['.rn-mandos', 'Controles', 'Rumbo y OBS (o ← → y Z X), «Centrar TO» para ir directo a la estación, pausa y velocidad ×1, ×4, ×8.'],
      ['#rnExplica', 'Instructor', 'Te dice qué está pasando y, al terminar, te califica: tiempo, sobrepaso, anticipación del viraje y corrección de viento. Lo puedes apagar arriba.'],
      [null, 'Cómo interceptar en 5 pasos', CINCO_PASOS],
    ],
  };
  let tourI = 0;
  function abrirTour() { tourI = 0; A.tour[A.nivel] = true; guardar(); pintarTour(); }
  function cerrarTour() {
    ['.rn-tour', '.rn-tour-velo', '.rn-tour-hueco'].forEach((sel) => { const x = $(sel); if (x) x.remove(); });
  }
  // Un "hueco" fijo sobre la parte que se explica: todo lo demás queda oscuro. Sigue a la parte si la página se mueve.
  function seguirHueco(el) {
    const h = $('.rn-tour-hueco'); if (!h || !el.isConnected) return;
    const r = el.getBoundingClientRect(), m = 6;
    Object.assign(h.style, { top: (r.top - m) + 'px', left: (r.left - m) + 'px', width: (r.width + 2 * m) + 'px', height: (r.height + 2 * m) + 'px' });
    requestAnimationFrame(() => seguirHueco(el));
  }
  function pintarTour() {
    cerrarTour();
    // Se saltan las partes que no se ven en este momento
    const pasos = TOUR[A.nivel].filter(([sel]) => !sel || ($(sel) && $(sel).offsetParent !== null));
    if (tourI >= pasos.length) return;
    const [sel, titulo, html] = pasos[tourI];
    if (sel) {
      const el = $(sel);
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      document.body.insertAdjacentHTML('beforeend', '<div class="rn-tour-hueco"></div>');
      seguirHueco(el);
    } else document.body.insertAdjacentHTML('beforeend', '<div class="rn-tour-velo"></div>');
    document.body.insertAdjacentHTML('beforeend', `<div class="rn-tour${sel ? '' : ' grande'}" role="dialog" aria-modal="true" aria-label="Cómo se usa">
      <div class="rn-tour-cab"><span>${tourI + 1} de ${pasos.length}</span><button type="button" class="rn-tour-x" aria-label="Cerrar">✕</button></div>
      <h3>${titulo}</h3><div class="rn-tour-txt">${html}</div>
      <div class="rn-tour-bot">${tourI ? '<button type="button" class="boton sec" data-t="-1">◂ Anterior</button>' : ''}
        <button type="button" class="boton oro" data-t="1">${tourI === pasos.length - 1 ? '¡A volar!' : 'Siguiente ▸'}</button></div></div>`);
    const caja = $('.rn-tour');
    caja.addEventListener('click', (ev) => {
      const b = ev.target.closest('button'); if (!b) return;
      if (b.classList.contains('rn-tour-x')) return cerrarTour();
      tourI += +b.dataset.t;
      if (tourI >= pasos.length) cerrarTour(); else pintarTour();
    });
    caja.querySelector('[data-t="1"]').focus({ preventScroll: true });
  }

  const botonesGiro = (tipo, txt) => `<button type="button" data-${tipo}="-10" aria-label="${txt} menos 10 grados">−10</button><button type="button" data-${tipo}="-1" aria-label="${txt} menos 1 grado">−1</button>`
    + `<output id="rn${tipo === 'bug' ? 'Bug' : 'Obs'}Txt" class="rn-num">---</output>`
    + `<button type="button" data-${tipo}="1" aria-label="${txt} más 1 grado">+1</button><button type="button" data-${tipo}="10" aria-label="${txt} más 10 grados">+10</button>`;
  const instrumento = (id, extra = '') => `<figure class="rn-inst${extra}" id="${id}F"><div class="rn-dial" id="${id}"></div><figcaption id="${id}L"></figcaption></figure>`;

  const radionav = {
    titulo: 'Entrenador de radionavegación',
    resumen: 'VOR, RMI, NDB y DME: lecciones guiadas para empezar y un nivel Pro para interceptar radiales y sacar tu posición.',
    render() {
      return `<section class="calc guia rn">
        <div class="rn-cab"><h1>Entrenador de radionavegación</h1><button type="button" class="boton sec" data-acc="tour">❓ ¿Cómo se usa?</button></div>
        <p class="intro">Aprende a volar con VOR, RMI, NDB y DME con radioayudas reales de México. Si estás empezando, el nivel <b>Principiante</b> te lleva de la mano; en <b>Pro</b> vuelas solo, con la física real de los instrumentos.</p>
        <div class="aviso"><b>Herramienta de estudio.</b> Las frecuencias y posiciones vienen de datos públicos y pueden no estar al día. Para volar, usa siempre el PIA (AIP) de México y los NOTAM vigentes.</div>
        <div class="card rn-barra">
          <div class="seg rn-niveles" role="group" aria-label="Nivel">
            <button type="button" data-nivel="principiante" aria-pressed="true">Principiante<small>te llevo de la mano</small></button>
            <button type="button" data-nivel="pro" aria-pressed="false">Pro<small>vuelas solo</small></button>
          </div>
          <div class="campo"><label for="rnEsc">Zona</label><select id="rnEsc">${ESCENARIOS.map((e) => `<option value="${e.id}">${esc(e.titulo)}</option>`).join('')}</select></div>
          <div class="seg rn-modos rn-solo-pro" role="group" aria-label="Modo de práctica">
            <button type="button" data-modo="interceptar" aria-pressed="true">Interceptar un radial</button>
            <button type="button" data-modo="donde" aria-pressed="false">¿Dónde estoy?</button>
          </div>
          <div class="rn-checks rn-solo-pro">
            <label><input type="checkbox" id="rnAyuda"> Ayuda del instructor</label>
            <label class="rn-solo-vuelo"><input type="checkbox" id="rnVerAvion"> Ver mi avión en el mapa</label>
            <label class="rn-solo-vuelo"><input type="checkbox" id="rnViento"> Con viento</label>
          </div>
        </div>
        <div class="rn-lecciones rn-solo-pri" id="rnLecciones"></div>
        <div class="card rn-coach rn-solo-pri" id="rnCoach" aria-live="polite"></div>
        <p class="rn-mision rn-solo-pro" id="rnMision">Cargando radioayudas…</p>
        <div class="rn-cols">
          <div class="rn-mapa-caja"><div id="rnMapa" class="rn-mapa" aria-label="Mapa de práctica"></div>
            <div class="rn-badge" id="rnBadge" hidden></div>
            <div class="rn-oculto" id="rnOcultoAviso" hidden>Tu avión está escondido. Toca el mapa donde crees que estás.</div></div>
          <div class="rn-tablero">${instrumento('rnRumbo')}${instrumento('rnVor')}${instrumento('rnRmi')}${instrumento('rnDme', ' rn-dmecaja')}</div>
        </div>
        <div class="card rn-mandos">
          <p class="rn-mini rn-solo-pri" id="rnMini" aria-hidden="true"></p>
          <div class="rn-mando" id="rnBugFila"><span class="rn-et">Rumbo<small>← →</small></span><div class="rn-giro">${botonesGiro('bug', 'Rumbo')}</div></div>
          <div class="rn-mando" id="rnObsFila"><span class="rn-et">OBS<small>Z X</small></span><div class="rn-giro">${botonesGiro('obs', 'OBS')}</div>
            <button type="button" class="boton sec rn-centrar rn-solo-pro" data-acc="centrarTo" title="Pone el OBS en el rumbo directo a la estación">Centrar TO</button></div>
          <div class="rn-acciones" id="rnAcciones"></div>
        </div>
        <div class="card rn-explica rn-solo-pro" id="rnExplica" aria-live="polite"></div>
        <p class="nota">Radioayudas: OurAirports (dominio público). Geodesia WGS-84 con GeographicLib. El avión vuela a régimen 1 (3°/s) como en un viraje estándar.</p>
      </section>`;
    },
    activar() {
      A = Object.assign(ajustesIniciales(), leer() || {});
      A.stats = Object.assign(ajustesIniciales().stats, A.stats || {});
      A.hechas = A.hechas || {}; A.tour = A.tour || {};
      cargarMotor().then(() => {
        if (!$('#rnMapa')) return;
        $('#rnEsc').value = A.esc; $('#rnAyuda').checked = A.ayuda; $('#rnVerAvion').checked = A.verAvion; $('#rnViento').checked = A.viento;
        document.querySelectorAll('.rn [data-modo]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modo === A.modo)));
        activarControles();
        nuevo();
        cancelAnimationFrame(raf); ultimoCuadro = 0; raf = requestAnimationFrame(cuadro);
        if (!A.tour[A.nivel]) setTimeout(abrirTour, 700);     // la primera vez en cada nivel, el recorrido se abre solo
      }).catch(() => { const m = $('#rnMision'); if (m) { m.hidden = false; m.innerHTML = '<span class="error">No pude cargar las radioayudas. Conéctate a internet una vez para guardarlas en tu dispositivo.</span>'; } });
    },
  };

  const publico = { prediccion, usarPaleta, varsAEstilo, ESCENARIOS, estacion, estacionesDe, altitudEjercicio, azar, nuevoEjercicio, nuevaPosicion, proyector, seguimiento, encuadre, svgRumbo, svgVOR, svgRMI, svgMapa };
  if (enNode) module.exports = publico;
  else {
    raiz.AIrRadionavUI = publico;
    raiz.AIrGuias = raiz.AIrGuias || {};
    raiz.AIrGuias.radionav = radionav;
  }
})(typeof window !== 'undefined' ? window : globalThis);
