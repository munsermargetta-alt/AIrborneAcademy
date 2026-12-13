/*
 * mecanicos.js — Sección "Mantenimiento aeronáutico" para técnicos en mantenimiento (PRO).
 *
 * Pantallas (cada una se registra en window.AIrGuias y aparece en el catálogo):
 *   #/torque       Torquímetros: conversión de unidades, adaptadores y extensiones, torque de arrastre.
 *   #/medidas      Medidas SAE ↔ métricas (llaves y fracciones) y decodificador de tornillería AN.
 *   #/ata          Capítulos ATA (iSpec 2200) con buscador.
 *   #/herramientas Herramientas de taller explicadas (torquímetros, cuadros, medición, frenado).
 *   #/tma          Licencia de Técnico en Mantenimiento Clase I y II y temario oficial de la AFAC.
 *
 * Fuentes:
 *   - Reglamento para la Expedición de Permisos, Licencias y Certificados de Capacidad del Personal
 *     Técnico Aeronáutico (última reforma DOF 2-ago-2023), artículos 82, 84 a 87 y 106.
 *   - AFAC, Guía de estudio del examen práctico de mantenimiento (7-mar-2023): toma como referencia el
 *     Aviation Maintenance Technician Handbook de la FAA (General y Airframe, 2018).
 *   - FAA AC 43.13-1B, capítulo 7 (torque y torque de arrastre) y FAA-H-8083-30 (tornillería AN, herramientas).
 *   - Conversiones exactas: 1 in = 25.4 mm; 1 lb = 4.4482216 N (lbf); 1 kgf = 9.80665 N; 1 ft = 12 in.
 *
 * La lógica (parte 1) se exporta para Node: pruebas_mecanicos.js.
 */
(function (raiz) {
  'use strict';

  /* ======================= 1. LÓGICA ======================= */

  // Torque: todo pasa por N·m. Factores exactos a partir de las definiciones de pulgada, libra-fuerza y kgf.
  const N_POR_LBF = 4.4482216152605, M_POR_IN = 0.0254;
  const A_NM = {
    'lb·in': N_POR_LBF * M_POR_IN,            // 0.112984829 N·m
    'lb·ft': N_POR_LBF * M_POR_IN * 12,       // 1.355817948 N·m (una libra-pie = 12 libras-pulgada)
    'oz·in': (N_POR_LBF * M_POR_IN) / 16,     // 16 onzas = 1 libra
    'N·m': 1,
    'kgf·cm': 9.80665 / 100,
    'kgf·m': 9.80665,
  };
  const UNIDADES_TORQUE = Object.keys(A_NM);
  function convertirTorque(valor, de, a) {
    if (!(de in A_NM) || !(a in A_NM)) return null;
    return (valor * A_NM[de]) / A_NM[a];
  }

  /* Ajuste del torquímetro cuando un adaptador (crowfoot, llave de corona, extensión acodada) ALARGA o ACORTA
   * el brazo. La fuerza de tu mano es la misma, pero el brazo hasta el tornillo cambia:
   *   lectura del torquímetro  Y = T · L / (L + E·cos θ)
   *   T = torque que pide el manual, L = largo efectivo del torquímetro (del centro del cuadro al punto de la mano),
   *   E = largo del adaptador (del centro del cuadro al centro del tornillo), θ = ángulo del adaptador respecto al
   *   eje del torquímetro: 0° = en línea hacia afuera (alarga), 90° = en escuadra (no cambia), 180° = hacia atrás (acorta).
   * Extensiones en línea con el cuadro (dados largos, barras de extensión, reducciones de cuadro) NO cambian el brazo.
   * Si hay torque de arrastre (tuercas autofrenantes), primero se suma al torque deseado (AC 43.13-1B). */
  function ajusteTorque({ torque, L, E = 0, angulo = 0, arrastre = 0 }) {
    if (!(torque > 0)) return { error: 'Escribe el torque que pide el manual.' };
    if (!(L > 0)) return { error: 'Escribe el largo efectivo del torquímetro.' };
    if (!(E >= 0)) return { error: 'El largo del adaptador no puede ser negativo.' };
    if (!(arrastre >= 0)) return { error: 'El torque de arrastre no puede ser negativo.' };
    const final = torque + arrastre;                       // "final torque" de la AC 43.13-1B
    const brazo = L + E * Math.cos((angulo * Math.PI) / 180);
    if (!(brazo > 0.05 * L)) return { error: 'Con ese ángulo el adaptador anula el brazo del torquímetro: cambia la posición.' };
    const lectura = (final * L) / brazo;
    return { final, lectura, brazo, factor: L / brazo };
  }

  // Pulgadas (fracción, mixto o decimal) → número. "9/16", "1-1/8", "1 1/8", "0.5625"
  function leerPulgadas(txt) {
    const t = String(txt || '').trim().replace(/["”″]|in$/gi, '').trim();
    let m;
    if ((m = /^(\d+)[\s-]+(\d+)\/(\d+)$/.exec(t))) return +m[3] ? +m[1] + +m[2] / +m[3] : null;
    if ((m = /^(\d+)\/(\d+)$/.exec(t))) return +m[2] ? +m[1] / +m[2] : null;
    if ((m = /^\d*\.?\d+$/.exec(t))) return +t;
    return null;
  }
  // Número → fracción de pulgada más cercana en 64avos, simplificada ("1-1/8")
  function aFraccion(pulg, den = 64) {
    let n = Math.round(pulg * den), d = den;
    const ent = Math.floor(n / d); n -= ent * d;
    while (n && n % 2 === 0 && d % 2 === 0) { n /= 2; d /= 2; }
    return n ? (ent ? `${ent}-${n}/${d}` : `${n}/${d}`) : `${ent}`;
  }
  const mm = (pulg) => pulg * 25.4;

  // Llaves de uso común
  const LLAVES_SAE = ['1/4', '5/16', '11/32', '3/8', '7/16', '1/2', '9/16', '5/8', '11/16', '3/4', '13/16', '7/8', '15/16', '1', '1-1/16', '1-1/8', '1-1/4', '1-5/16', '1-3/8', '1-7/16', '1-1/2'];
  const LLAVES_MM = [5, 5.5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29, 30, 32, 34, 36, 38];
  // Llave métrica más cercana a una medida en mm y la diferencia
  function metricaCercana(mmVal) {
    const m = LLAVES_MM.reduce((a, b) => (Math.abs(b - mmVal) < Math.abs(a - mmVal) ? b : a));
    return { mm: m, dif: m - mmVal };
  }
  function saeCercana(mmVal) {
    const s = LLAVES_SAE.reduce((a, b) => (Math.abs(mm(leerPulgadas(b)) - mmVal) < Math.abs(mm(leerPulgadas(a)) - mmVal) ? b : a));
    return { sae: s, dif: mm(leerPulgadas(s)) - mmVal };
  }

  /* Tornillería AN (Army-Navy), pernos de cabeza hexagonal AN3 a AN20 (FAA-H-8083-30, cap. 7):
   *   AN + diámetro en 16avos de pulgada (AN4 = 4/16 = 1/4 in)
   *   letras opcionales tras el diámetro: H = cabeza perforada para alambre de seguridad,
   *     C = acero resistente a la corrosión (inoxidable), DD = aleación de aluminio 2024
   *     (sin C ni DD: acero aleado con baño de cadmio)
   *   guion + largo: el último dígito son octavos de pulgada y los anteriores, pulgadas enteras
   *     (-7 = 7/8 in, -10 = 1 in, -12 = 1-1/4 in, -24 = 2-1/2 in); el largo se mide de debajo de la cabeza a la punta
   *   A al final = vástago SIN perforar (sin agujero para chaveta); sin A = vástago perforado. */
  const ROSCA_AN = { 3: '10-32', 4: '1/4-28', 5: '5/16-24', 6: '3/8-24', 7: '7/16-20', 8: '1/2-20', 9: '9/16-18', 10: '5/8-18', 12: '3/4-16', 14: '7/8-14', 16: '1-14', 18: '1-1/8-12', 20: '1-1/4-12' };
  function decodificarAN(txt) {
    const t = String(txt || '').toUpperCase().replace(/\s+/g, '');
    const m = /^AN(\d{1,2})(H)?(C|DD)?(H)?-?(\d{1,2})(A)?$/.exec(t);
    if (!m) return { error: 'Escribe un perno AN como AN4-12A, AN6H-14 o AN3DD5A.' };
    const dia = +m[1], largo = +m[5];
    if (!ROSCA_AN[dia]) return { error: `AN${dia} no es un perno hexagonal estándar (van de AN3 a AN20: 3, 4, 5, 6, 7, 8, 9, 10, 12, 14, 16, 18 y 20).` };
    const octavos = largo % 10, enteras = Math.floor(largo / 10);
    if (octavos > 7) return { error: 'El último dígito del largo son octavos de pulgada: va de 0 a 7.' };
    if (!largo) return { error: 'Falta el largo después del guion.' };
    const largoIn = enteras + octavos / 8;
    const material = m[3] === 'C' ? 'acero resistente a la corrosión (inoxidable)' : m[3] === 'DD' ? 'aleación de aluminio 2024' : 'acero aleado con baño de cadmio';
    return {
      diametroIn: dia / 16, diametroTxt: aFraccion(dia / 16), rosca: `${ROSCA_AN[dia]} UNF`, largoIn, largoTxt: aFraccion(largoIn),
      material, cabezaPerforada: !!(m[2] || m[4]), vastagoPerforado: !m[6],
      dia, largo,
    };
  }

  /* Capítulos ATA (especificación iSpec 2200, antes ATA 100). Numeración común a los manuales de
   * mantenimiento de casi todos los fabricantes. */
  const ATA = [
    [0, 'Generalidades (introducción)', 'General'],
    ['01–04', 'Reservados para uso del operador (políticas de mantenimiento, operaciones, apoyo, límites de aeronavegabilidad)', 'Reserved for airline use'],
    [5, 'Límites de tiempo y revisiones de mantenimiento', 'Time limits / maintenance checks'],
    [6, 'Dimensiones y áreas', 'Dimensions and areas'],
    [7, 'Levantamiento y apuntalamiento', 'Lifting and shoring'],
    [8, 'Nivelación y pesaje', 'Leveling and weighing'],
    [9, 'Remolque y rodaje', 'Towing and taxiing'],
    [10, 'Estacionamiento, amarre, almacenamiento y regreso a servicio', 'Parking, mooring, storage and return to service'],
    [11, 'Letreros y marcas', 'Placards and markings'],
    [12, 'Servicio (abastecimiento de fluidos y lubricación)', 'Servicing'],
    [18, 'Análisis de vibración y ruido (helicópteros)', 'Vibration and noise analysis (helicopter only)'],
    [20, 'Prácticas estándar de estructura', 'Standard practices – airframe'],
    [21, 'Aire acondicionado y presurización', 'Air conditioning'],
    [22, 'Vuelo automático', 'Auto flight'],
    [23, 'Comunicaciones', 'Communications'],
    [24, 'Energía eléctrica', 'Electrical power'],
    [25, 'Equipo y mobiliario', 'Equipment / furnishings'],
    [26, 'Protección contra fuego', 'Fire protection'],
    [27, 'Controles de vuelo', 'Flight controls'],
    [28, 'Combustible', 'Fuel'],
    [29, 'Potencia hidráulica', 'Hydraulic power'],
    [30, 'Protección contra hielo y lluvia', 'Ice and rain protection'],
    [31, 'Sistemas indicadores y de registro', 'Indicating / recording systems'],
    [32, 'Tren de aterrizaje', 'Landing gear'],
    [33, 'Luces', 'Lights'],
    [34, 'Navegación', 'Navigation'],
    [35, 'Oxígeno', 'Oxygen'],
    [36, 'Neumático', 'Pneumatic'],
    [37, 'Vacío', 'Vacuum'],
    [38, 'Agua y desechos', 'Water / waste'],
    [39, 'Paneles eléctricos y electrónicos y componentes multipropósito', 'Electrical – electronic panels and multipurpose components'],
    [41, 'Lastre de agua', 'Water ballast'],
    [44, 'Sistemas de cabina', 'Cabin systems'],
    [45, 'Sistema central de mantenimiento', 'Central maintenance system'],
    [46, 'Sistemas de información', 'Information systems'],
    [47, 'Sistema de gas inerte (generación de nitrógeno)', 'Inert gas system'],
    [48, 'Abastecimiento de combustible en vuelo', 'In-flight fuel dispensing'],
    [49, 'Unidad de potencia auxiliar (APU)', 'Airborne auxiliary power'],
    [50, 'Compartimentos de carga y de accesorios', 'Cargo and accessory compartments'],
    [51, 'Prácticas estándar y estructuras en general', 'Standard practices and structures – general'],
    [52, 'Puertas', 'Doors'],
    [53, 'Fuselaje', 'Fuselage'],
    [54, 'Góndolas y pilones', 'Nacelles / pylons'],
    [55, 'Estabilizadores', 'Stabilizers'],
    [56, 'Ventanas', 'Windows'],
    [57, 'Alas', 'Wings'],
    [60, 'Prácticas estándar de hélice y rotor', 'Standard practices – propeller / rotor'],
    [61, 'Hélices', 'Propellers / propulsors'],
    [62, 'Rotor(es)', 'Rotor(s)'],
    [63, 'Transmisión del rotor', 'Rotor drive(s)'],
    [64, 'Rotor de cola', 'Tail rotor'],
    [65, 'Transmisión del rotor de cola', 'Tail rotor drive'],
    [66, 'Palas plegables y pilón', 'Folding blades / pylon'],
    [67, 'Controles de vuelo del rotor', 'Rotors flight control'],
    [70, 'Prácticas estándar de motor', 'Standard practices – engine'],
    [71, 'Planta de potencia', 'Power plant'],
    [72, 'Motor (turbina, turbohélice, turbofan)', 'Engine'],
    [73, 'Combustible y control del motor', 'Engine fuel and control'],
    [74, 'Encendido', 'Ignition'],
    [75, 'Aire del motor (sangrado y enfriamiento)', 'Air'],
    [76, 'Controles del motor', 'Engine controls'],
    [77, 'Indicación del motor', 'Engine indicating'],
    [78, 'Escape (incluye reversa)', 'Exhaust'],
    [79, 'Aceite', 'Oil'],
    [80, 'Arranque', 'Starting'],
    [81, 'Turbinas (turbocargadores de motor recíproco)', 'Turbines'],
    [82, 'Inyección de agua', 'Water injection'],
    [83, 'Cajas de accesorios', 'Accessory gear boxes'],
    [84, 'Aumento de empuje', 'Propulsion augmentation'],
    [91, 'Cartas y diagramas', 'Charts'],
    [115, 'Sistemas del simulador de vuelo', 'Flight simulator systems'],
    [116, 'Sistemas de movimiento y visual del simulador', 'Flight simulator cueing system'],
  ];
  function buscarATA(q) {
    const s = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const x = s(q).trim();
    if (!x) return ATA;
    return ATA.filter(([n, es, en]) => String(n).padStart(2, '0').startsWith(x) || String(n) === x || (typeof n === 'string' && /^0[1-4]$/.test(x)) || s(es).includes(x) || s(en).includes(x));
  }

  const motor = { convertirTorque, UNIDADES_TORQUE, A_NM, ajusteTorque, leerPulgadas, aFraccion, mm, metricaCercana, saeCercana, LLAVES_SAE, LLAVES_MM, decodificarAN, ROSCA_AN, ATA, buscarATA };
  if (typeof module !== 'undefined' && module.exports) module.exports = motor;
  raiz.AIrMecanicos = motor;
  if (typeof document === 'undefined') return;

  /* ======================= 2. PANTALLAS ======================= */
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const num = (id) => { const t = ($(id).value || '').trim().replace(',', '.'); return t === '' ? undefined : Number(t); };
  const fmt = (v, dec) => (Math.round(v * 10 ** dec) / 10 ** dec).toLocaleString('es-MX', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  const dato = (k, v, u = '') => `<div class="dato"><div class="k">${k}</div><div class="v">${v}${u ? ` <small>${u}</small>` : ''}</div></div>`;
  const CLAVE = 'airborne-mecanicos';
  const leer = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; } };
  const guardar = (o) => { try { localStorage.setItem(CLAVE, JSON.stringify({ ...leer(), ...o })); } catch (e) { /* sin almacenamiento */ } };
  const recordar = (ids) => { const e = leer(); ids.forEach((k) => { if (e[k] != null && $('#' + k)) $('#' + k).value = e[k]; }); };
  const fuente = (t) => `<p class="fuente">${t}</p>`;
  const AVISO = 'Material de estudio. En el taller manda siempre el manual de mantenimiento del fabricante y los procedimientos aprobados de tu organización.';

  /* ---------- 2.1 Torquímetros ---------- */
  const opcionesU = (sel) => UNIDADES_TORQUE.map((u) => `<option${u === sel ? ' selected' : ''}>${u}</option>`).join('');
  const torque = {
    titulo: 'Torquímetros y adaptadores',
    resumen: 'lb·in ↔ lb·ft ↔ N·m, extensiones y crowfoot, torque de arrastre.',
    render: () => `<section class="calc guia mec"><h1>Torquímetros y adaptadores</h1>
      <p class="intro">Convierte unidades de torque y calcula qué marcar en el torquímetro cuando usas un adaptador que cambia el largo del brazo.</p>
      <h2 class="hz-sub">Convertir unidades</h2>
      <div class="cols"><div class="card">
        <div class="campo"><label for="mtVal">Valor</label><div class="fila"><input id="mtVal" type="text" inputmode="decimal" placeholder="300"><select id="mtDe">${opcionesU('lb·in')}</select></div></div>
      </div><div class="card res" aria-live="polite"><div id="mtConv"></div></div></div>
      <div class="explica"><b>¿Por qué ÷ 12 o × 12?</b> Una libra-pie (lb·ft) es una libra de fuerza aplicada a un pie de distancia, y un pie tiene 12 pulgadas. Por eso <b>lb·in ÷ 12 = lb·ft</b> y <b>lb·ft × 12 = lb·in</b>. Ejemplo: 300 lb·in ÷ 12 = 25 lb·ft. Los torques chicos (tornillería de 1/4 in o menos) suelen venir en lb·in; los grandes, en lb·ft.</div>

      <h2 class="hz-sub">Adaptador, crowfoot o extensión</h2>
      <div class="cols"><div class="card">
        <div class="campo"><label for="mtT">Torque que pide el manual</label><div class="fila"><input id="mtT" type="text" inputmode="decimal" placeholder="100"><select id="mtTu">${opcionesU('lb·in')}</select></div></div>
        <div class="campo"><label for="mtL">Largo efectivo del torquímetro (L)</label><div class="fila"><input id="mtL" type="text" inputmode="decimal" placeholder="10"><span class="u">in</span></div><div class="ayuda">Del centro del cuadro al punto donde va tu mano (la marca del mango).</div></div>
        <div class="campo"><label for="mtE">Largo del adaptador (E)</label><div class="fila"><input id="mtE" type="text" inputmode="decimal" placeholder="2"><span class="u">in</span></div><div class="ayuda">Del centro del cuadro del torquímetro al centro del tornillo. Misma unidad que L.</div></div>
        <div class="campo"><label>Posición del adaptador</label><div class="seg" id="mtAng"><button type="button" data-v="0">En línea (alarga)</button><button type="button" data-v="90">En escuadra 90°</button><button type="button" data-v="180">Hacia atrás (acorta)</button></div></div>
        <div class="campo"><label for="mtD">Torque de arrastre <small>(opcional)</small></label><div class="fila"><input id="mtD" type="text" inputmode="decimal" placeholder="0"><span class="u" id="mtDu">lb·in</span></div><div class="ayuda">Tuercas autofrenantes: mide el torque que hace falta para que la tuerca gire antes de asentar.</div></div>
      </div><div class="card res" aria-live="polite"><h2>Marca en el torquímetro</h2><div id="mtAdap"><p class="nota">Escribe el torque, L y E.</p></div></div></div>
      <div class="explica"><b>Por qué cambia.</b> El torquímetro mide la fuerza de tu mano por SU largo (L). Si el adaptador alarga el brazo hasta el tornillo (L + E), con la misma fuerza aprietas más. Por eso marcas menos: <b>Y = T × L ÷ (L + E)</b>. En escuadra (90°) el brazo no cambia y marcas el torque del manual. Hacia atrás, el brazo se acorta y marcas más. Las extensiones en línea con el cuadro (barras, dados largos, reducciones de 3/8 a 1/4) <b>no</b> cambian el brazo.</div>
      <div class="explica"><b>Torque de arrastre</b> (AC 43.13-1B): con tuercas autofrenantes, primero mide el torque de arrastre y súmalo al torque deseado ("torque final"). No excedas el máximo recomendado más el arrastre.</div>
      ${fuente(`Factores exactos desde 1 in = 25.4 mm y 1 lbf = 4.4482216 N. Fórmula del adaptador: misma fuerza en la mano, brazo efectivo L + E·cos θ. Torque de arrastre: FAA AC 43.13-1B, cap. 7. ${AVISO}`)}
    </section>`,
    activar() {
      recordar(['mtVal', 'mtT', 'mtL', 'mtE', 'mtD']);
      const e = leer(); if (e.mtDe) $('#mtDe').value = e.mtDe; if (e.mtTu) $('#mtTu').value = e.mtTu;
      const selAng = (v) => $('#mtAng').querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === String(v))));
      selAng(e.mtAng ?? 0);
      const conv = () => {
        const v = num('#mtVal'), de = $('#mtDe').value; guardar({ mtVal: $('#mtVal').value, mtDe: de });
        if (v === undefined) { $('#mtConv').innerHTML = '<p class="nota">Escribe un valor.</p>'; return; }
        if (!isFinite(v) || v < 0) { $('#mtConv').innerHTML = '<div class="error">Escribe un número positivo.</div>'; return; }
        $('#mtConv').innerHTML = `<div class="big">${UNIDADES_TORQUE.filter((u) => u !== de).map((u) => dato(u, fmt(convertirTorque(v, de, u), u === 'kgf·m' || u === 'lb·ft' || u === 'N·m' ? 2 : 1))).join('')}</div>`;
      };
      const adap = () => {
        const T = num('#mtT'), L = num('#mtL'), E = num('#mtE') || 0, D = num('#mtD') || 0, u = $('#mtTu').value;
        const ang = +$('#mtAng [aria-pressed="true"]').dataset.v;
        $('#mtDu').textContent = u;
        guardar({ mtT: $('#mtT').value, mtL: $('#mtL').value, mtE: $('#mtE').value, mtD: $('#mtD').value, mtTu: u, mtAng: ang });
        if (T === undefined || L === undefined) { $('#mtAdap').innerHTML = '<p class="nota">Escribe el torque, L y E.</p>'; return; }
        if ([T, L, E, D].some((x) => !isFinite(x))) { $('#mtAdap').innerHTML = '<div class="error">Escribe solo números.</div>'; return; }
        const r = ajusteTorque({ torque: T, L, E, angulo: ang, arrastre: D });
        if (r.error) { $('#mtAdap').innerHTML = `<div class="error">${esc(r.error)}</div>`; return; }
        const otra = u === 'lb·in' ? 'lb·ft' : u === 'lb·ft' ? 'lb·in' : 'lb·in';
        $('#mtAdap').innerHTML = `<div class="big">${dato('Marca', fmt(r.lectura, 1), u)}${dato('Equivale a', fmt(convertirTorque(r.lectura, u, otra), otra === 'lb·ft' ? 2 : 1), otra)}</div>
          <p class="explica">${D ? `Torque final = ${fmt(T, 1)} + ${fmt(D, 1)} de arrastre = ${fmt(r.final, 1)} ${u}. ` : ''}${ang === 90 ? 'En escuadra el brazo no cambia: marcas el torque del manual.' : `Y = ${fmt(r.final, 1)} × ${fmt(L, 2)} ÷ ${fmt(r.brazo, 2)} = <b>${fmt(r.lectura, 1)} ${u}</b>.`}</p>`;
      };
      ['#mtVal', '#mtDe'].forEach((s) => $(s).addEventListener('input', conv));
      ['#mtT', '#mtTu', '#mtL', '#mtE', '#mtD'].forEach((s) => $(s).addEventListener('input', adap));
      $('#mtAng').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; selAng(b.dataset.v); adap(); });
      conv(); adap();
    },
  };

  /* ---------- 2.2 Medidas SAE ↔ métricas y tornillería AN ---------- */
  const medidas = {
    titulo: 'Medidas SAE ↔ métricas y tornillos AN',
    resumen: 'Fracciones de pulgada a mm, llave equivalente y qué significa AN4-12A.',
    render: () => `<section class="calc guia mec"><h1>Medidas SAE ↔ métricas y tornillos AN</h1>
      <h2 class="hz-sub">Convertir una medida</h2>
      <div class="cols"><div class="card">
        <div class="campo"><label for="mdIn">Pulgadas <small>(fracción o decimal)</small></label><input id="mdIn" type="text" inputmode="text" placeholder="9/16 o 1-1/8 o 0.5625"></div>
        <div class="campo"><label for="mdMm">Milímetros</label><div class="fila"><input id="mdMm" type="text" inputmode="decimal" placeholder="14"><span class="u">mm</span></div></div>
      </div><div class="card res" aria-live="polite"><div id="mdRes"><p class="nota">Escribe en cualquiera de los dos campos.</p></div></div></div>
      <p class="nota">En aviación usa siempre la llave del sistema correcto. Una llave "casi igual" redondea las cabezas y los dados; la tabla sirve para identificar la medida, no para cambiar de llave.</p>
      <details class="regla"><summary>Tabla de llaves SAE con su equivalente en mm</summary><div class="scroll"><table class="hz-tabla"><thead><tr><th>SAE</th><th>mm exactos</th><th>Métrica más cercana</th></tr></thead><tbody>
        ${LLAVES_SAE.map((s) => { const v = mm(leerPulgadas(s)), c = metricaCercana(v); return `<tr><th>${s}"</th><td>${fmt(v, 2)}</td><td>${c.mm} mm <small>(${c.dif >= 0 ? '+' : '−'}${fmt(Math.abs(c.dif), 2)})</small></td></tr>`; }).join('')}
      </tbody></table></div></details>

      <h2 class="hz-sub">Decodificar un perno AN</h2>
      <div class="cols"><div class="card">
        <div class="campo"><label for="mdAn">Número de parte</label><input id="mdAn" type="text" autocapitalize="characters" spellcheck="false" placeholder="AN4-12A"></div>
        <div class="ejemplos">${['AN3-5A', 'AN4-12A', 'AN6H-14', 'AN3DD5A', 'AN5C-20'].map((x) => `<button type="button" class="boton" data-an="${x}">${x}</button>`).join('')}</div>
      </div><div class="card res" aria-live="polite"><div id="mdAnRes"><p class="nota">Escribe un perno AN (AN3 a AN20).</p></div></div></div>
      <div class="explica"><b>Cómo se lee:</b> AN + diámetro en <b>16avos de pulgada</b> (AN4 = 4/16 = 1/4 in). Tras el diámetro puede ir <b>H</b> (cabeza perforada para alambre de seguridad), <b>C</b> (acero inoxidable) o <b>DD</b> (aluminio 2024); sin C ni DD es acero aleado con baño de cadmio. Después del guion va el <b>largo</b>: el último dígito son <b>octavos</b> y los anteriores, pulgadas enteras (-12 = 1-2/8 = 1-1/4 in). Una <b>A</b> al final indica vástago <b>sin</b> perforar (no lleva chaveta); sin A, el vástago está perforado.</div>
      ${fuente(`1 in = 25.4 mm exactos. Tornillería AN: FAA-H-8083-30, cap. 7 (Aircraft Hardware). Roscas UNF de la serie AN3 a AN20. ${AVISO}`)}
    </section>`,
    activar() {
      const res = $('#mdRes');
      // Diferencia en mm con signo; si es menor a 0.005 mm la medida coincide
      const dif = (d) => (Math.abs(d) < 0.005 ? 'exacta' : `${d > 0 ? '+' : '−'}${fmt(Math.abs(d), 2)} mm`);
      const pintar = (pulg) => {
        const v = mm(pulg), c = metricaCercana(v), s = saeCercana(v);
        res.innerHTML = `<div class="big">${dato('Pulgadas', fmt(pulg, 4), 'in')}${dato('Fracción', aFraccion(pulg))}${dato('Milímetros', fmt(v, 2), 'mm')}</div>
          <p class="nota">Llave métrica más cercana: ${c.mm} mm (${dif(c.dif)}). Llave SAE más cercana: ${s.sae}" (${dif(s.dif)}).${Math.abs(pulg * 64 - Math.round(pulg * 64)) > 0.01 ? ' La fracción mostrada es la más cercana en 64avos.' : ''}</p>`;
      };
      $('#mdIn').addEventListener('input', () => {
        const p = leerPulgadas($('#mdIn').value); if ($('#mdIn').value.trim() === '') { res.innerHTML = '<p class="nota">Escribe en cualquiera de los dos campos.</p>'; return; }
        if (p == null || !(p > 0)) { res.innerHTML = '<div class="error">Escribe la medida como 9/16, 1-1/8 o 0.5625.</div>'; return; }
        $('#mdMm').value = fmt(mm(p), 2).replace(/,/g, ''); pintar(p);
      });
      $('#mdMm').addEventListener('input', () => {
        const v = num('#mdMm'); if (v === undefined) { res.innerHTML = '<p class="nota">Escribe en cualquiera de los dos campos.</p>'; return; }
        if (!(v > 0)) { res.innerHTML = '<div class="error">Escribe un número positivo.</div>'; return; }
        $('#mdIn').value = aFraccion(v / 25.4); pintar(v / 25.4);
      });
      const an = () => {
        const t = $('#mdAn').value.trim(), caja = $('#mdAnRes');
        if (!t) { caja.innerHTML = '<p class="nota">Escribe un perno AN (AN3 a AN20).</p>'; return; }
        const r = decodificarAN(t);
        if (r.error) { caja.innerHTML = `<div class="error">${esc(r.error)}</div>`; return; }
        caja.innerHTML = `<div class="big">${dato('Diámetro', r.diametroTxt, 'in')}${dato('Largo', r.largoTxt, 'in')}${dato('Rosca', r.rosca)}</div>
          <ul class="lista"><li><b>Material:</b> ${r.material}</li><li><b>Cabeza:</b> ${r.cabezaPerforada ? 'perforada para alambre de seguridad (H)' : 'sin perforar'}</li><li><b>Vástago:</b> ${r.vastagoPerforado ? 'perforado (lleva tuerca almenada y chaveta)' : 'sin perforar (A): tuerca autofrenante o plana'}</li>
          <li><b>En milímetros:</b> diámetro ${fmt(mm(r.diametroIn), 2)} mm, largo ${fmt(mm(r.largoIn), 1)} mm (de debajo de la cabeza a la punta)</li></ul>`;
      };
      $('#mdAn').addEventListener('input', an);
      document.querySelectorAll('[data-an]').forEach((b) => b.addEventListener('click', () => { $('#mdAn').value = b.dataset.an; an(); }));
    },
  };

  /* ---------- 2.3 Capítulos ATA ---------- */
  const ata = {
    titulo: 'Capítulos ATA',
    resumen: 'La numeración de los manuales de mantenimiento, con buscador.',
    render: () => `<section class="calc guia mec"><h1>Capítulos ATA</h1>
      <p class="intro">Los manuales de mantenimiento, los catálogos de partes y las bitácoras de casi todos los fabricantes ordenan la aeronave por capítulos ATA (especificación iSpec 2200, antes ATA 100). Saberlos te ahorra tiempo en el taller y en el examen: 32 es tren de aterrizaje en un Cessna y en un Boeing.</p>
      <div class="card"><div class="campo"><label for="ataQ">Buscar por número o palabra</label><input id="ataQ" type="search" placeholder="32, tren, fuel, hélice…" autocomplete="off"></div></div>
      <div id="ataLista"></div>
      <p class="nota">Dentro de cada capítulo, el número completo tiene tres pares: capítulo-sección-tema. Por ejemplo, 32-40-00 es tren de aterrizaje → ruedas y frenos.</p>
      <div class="explica"><b>¿Van del 01 al 100?</b> No. "ATA 100" es el nombre de la especificación original (ATA Spec 100, hoy iSpec 2200), no el último capítulo. La numeración no es corrida: hay números sin asignar y otros reservados. A grandes rasgos: <b>00–12</b> generalidades, <b>20–49</b> sistemas, <b>51–57</b> estructura, <b>60–67</b> hélice y rotor, <b>70–84</b> planta de potencia, <b>91</b> cartas, y <b>115–116</b> simuladores de vuelo.</div>
      ${fuente('Numeración estándar iSpec 2200 de Airlines for America (antes ATA 100). Algunos fabricantes de aviación general usan variantes; confirma en el índice del manual de tu aeronave.')}
    </section>`,
    activar() {
      const pintar = () => {
        const l = buscarATA($('#ataQ').value);
        $('#ataLista').innerHTML = l.length ? `<div class="card"><table class="hz-tabla"><tbody>${l.map(([n, es, en]) => `<tr><th>${String(n).padStart(2, '0')}</th><td>${esc(es)}<br><small>${esc(en)}</small></td></tr>`).join('')}</tbody></table></div>` : '<p class="nota">No encontré ese capítulo.</p>';
      };
      $('#ataQ').addEventListener('input', pintar); pintar();
    },
  };

  /* ---------- 2.4 Herramientas ---------- */
  const seccion = (t, cuerpo) => `<details class="regla"><summary>${t}</summary>${cuerpo}</details>`;
  const herramientas = {
    titulo: 'Herramientas de taller explicadas',
    resumen: 'Torquímetros, cuadros, medición de precisión y frenado.',
    render: () => `<section class="calc guia mec"><h1>Herramientas de taller explicadas</h1>
      <p class="intro">Lo que tienes que saber de cada herramienta para usarla bien y explicarla en el examen práctico.</p>
      ${seccion('Torquímetros: tipos', `<ul class="lista">
        <li><b>De clic (micrométrico):</b> se ajusta el valor en el mango y "truena" al llegarle. El más común en taller. Guárdalo en el valor más bajo de su escala, nunca forzado al máximo, para no fatigar el resorte (sigue lo que diga su fabricante).</li>
        <li><b>De viga (barra deflectora):</b> una aguja marca el torque sobre una escala. Sencillo y casi no se descalibra; hay que leerlo de frente.</li>
        <li><b>De carátula:</b> un reloj indica el torque; útil para medir el torque de arrastre de tuercas autofrenantes.</li>
        <li><b>Electrónico:</b> lectura digital, alarma y a veces registro; necesita batería y calibración como los demás.</li></ul>
        <p>Todos van en un programa de calibración del taller con fecha y etiqueta vigentes. No uses el torquímetro para aflojar ni como palanca. Tira de forma suave y continua, perpendicular al mango y desde el punto marcado.</p>`)}
      ${seccion('Cuadros de 1/4, 3/8, 1/2 y 3/4 de pulgada', `<p>El "cuadro" es el tamaño del conector cuadrado donde entra el dado. Más grande el cuadro, más torque soporta:</p><ul class="lista">
        <li><b>1/4 in:</b> trabajos finos, torques bajos (normalmente en lb·in): instrumentos, paneles, tornillería chica.</li>
        <li><b>3/8 in:</b> el más usado en aviación general: torques medios.</li>
        <li><b>1/2 in:</b> torques altos (en lb·ft): tren de aterrizaje, montantes, ruedas.</li>
        <li><b>3/4 in:</b> torques muy altos: componentes grandes de aviones de transporte.</li></ul>
        <p>Las <b>reducciones</b> (por ejemplo de 3/8 a 1/4) y las <b>barras de extensión</b> en línea no cambian el torque. Lo que sí lo cambia es un adaptador que alarga o acorta el brazo (crowfoot, llave de corona). Para eso está la calculadora de "Torquímetros y adaptadores". Usa el torquímetro cuyo rango cubra el valor cerca de su parte media: en los extremos de la escala la precisión es menor.</p>`)}
      ${seccion('Medición de precisión', `<ul class="lista">
        <li><b>Calibrador (vernier o pie de rey):</b> mide exteriores, interiores y profundidad; resolución típica de 0.001 in o 0.02 mm.</li>
        <li><b>Micrómetro:</b> más preciso que el calibrador; los de exteriores con vernier leen 0.0001 in. Usa el trinquete para no apretar de más y verifica el cero antes de medir.</li>
        <li><b>Lainas (calibrador de hojas):</b> miden holguras, por ejemplo el claro de válvulas o el juego entre piezas.</li>
        <li><b>Indicador de carátula:</b> mide desviaciones y descentramientos (runout) de ejes, discos y hélices.</li>
        <li><b>Calibradores telescópicos y de bolas:</b> transfieren medidas de agujeros pequeños al micrómetro.</li></ul>`)}
      ${seccion('Frenado: alambre de seguridad y chavetas', `<ul class="lista">
        <li><b>Alambre de seguridad:</b> se instala de modo que, si el tornillo intenta aflojarse, el alambre lo jale en el sentido de <b>apretar</b> ("tirón positivo"). Método de doble torzal con las pinzas de frenar; el remate final, doblado hacia adentro para que no corte.</li>
        <li><b>Chavetas:</b> una sola vez, nunca se reutilizan. Van con tuerca almenada en vástago perforado (pernos AN sin la letra A).</li>
        <li><b>Tuercas autofrenantes:</b> mide y suma el torque de arrastre. Revisa en el manual cuántas veces se pueden reutilizar.</li></ul>`)}
      ${seccion('Remachado y lámina', `<ul class="lista">
        <li><b>Pistola de remachar y contrabarra (bucking bar):</b> la contrabarra forma la cabeza de taller del remache sólido.</li>
        <li><b>Clecos:</b> sujetadores temporales que mantienen las láminas alineadas mientras se remacha.</li>
        <li><b>Calibrador de cabeza de taller:</b> verifica diámetro y altura de la cabeza formada contra la norma.</li></ul>`)}
      ${seccion('Electricidad', `<ul class="lista">
        <li><b>Multímetro:</b> voltaje, corriente y resistencia; para medir resistencia el circuito va sin energía.</li>
        <li><b>Megóhmetro:</b> prueba el aislamiento de cables y bobinados a alto voltaje.</li>
        <li><b>Pinzas de engarzar (crimpadoras):</b> calibradas y del tipo que pide el fabricante de la terminal.</li></ul>`)}
      ${fuente(`FAA-H-8083-30 (Aviation Maintenance Technician Handbook – General), cap. 7 y 11; FAA AC 43.13-1B, cap. 7. ${AVISO}`)}
    </section>`,
    activar() {},
  };

  /* ---------- 2.5 Licencia TMA y temario oficial ---------- */
  const temaFila = (cap, tema) => `<tr><th>Cap. ${cap}</th><td>${tema}</td></tr>`;
  const tma = {
    titulo: 'Licencia de Técnico en Mantenimiento y temario AFAC',
    resumen: 'Requisitos de Clase I y II y los capítulos que evalúa el examen práctico.',
    render: () => `<section class="calc guia mec"><h1>Licencia de Técnico en Mantenimiento</h1>
      <p class="intro">En México, el Reglamento del personal técnico aeronáutico incluye entre las licencias del personal de tierra las de técnico en mantenimiento <b>Clase I</b> y <b>Clase II</b>, junto con las de oficial de operaciones, controlador de tránsito aéreo y meteorólogo aeronáutico (art. 82).</p>
      <div class="card"><h2>Requisitos (Clase I, art. 84; Clase II, art. 86)</h2><ul class="lista">
        <li>Ser mayor de 18 años, además de los requisitos generales del art. 38 (fracciones I a VI).</li>
        <li>Haber aprobado un <b>curso teórico-práctico de al menos 18 meses</b>, con plan y programa autorizados por la AFAC e impartido por una institución aprobada por ella.</li>
        <li>Aprobar los <b>exámenes teórico-prácticos</b>.</li>
        <li>Acreditar <b>240 horas de práctica</b> en la especialidad, en un máximo de 3 meses, en un taller aeronáutico permisionado, bajo la supervisión de un titular con licencia y capacidad vigentes.</li>
        <li>Pagar los derechos de acuerdo con la Ley Federal de Derechos.</li></ul>
        <p class="nota">Con título de ingeniería aeronáutica (o en comunicaciones y electrónica para sistemas electrónicos de tierra y radioayudas, Clase II) se puede acreditar el nivel con el certificado de estudios o el título; aun así se exigen las 240 horas de práctica en taller con constancia del taller y del supervisor.</p></div>
      <div class="cols"><div class="card"><h2>Clase I (art. 85)</h2><p>Efectuar, anotar y firmar en la bitácora los servicios de mantenimiento, cambios de componentes y modificaciones, y <b>certificar el mantenimiento de la aeronavegabilidad</b> de aviones de ala fija y helicópteros, según su capacidad o habilitación. Cubre también globos, dirigibles, planeadores, ultraligeros y aeronaves pilotadas a distancia.</p>
        <p><b>Capacidades (art. 106):</b> ala fija, helicópteros, globos, sistemas de aeronaves pilotadas a distancia, dirigibles, planeadores, motores y hélices.</p></div>
      <div class="card"><h2>Clase II (art. 87)</h2><p>Reparaciones parciales y totales de aeronaves de ala fija y helicópteros, equipos, sistemas y componentes, y <b>certificar la aeronavegabilidad de los componentes</b>.</p>
        <p><b>Capacidades (art. 106):</b> sistemas electrónicos de las aeronaves; sistemas electrónicos de tierra y radioayudas; laministería y recubrimiento; motores; hélices; instrumentos mecánicos; sistemas hidráulicos y neumáticos; otros sistemas.</p></div></div>
      <h2 class="hz-sub">Temario del examen práctico (guía de estudio de la AFAC)</h2>
      <p>La guía de la AFAC toma como referencia el <b>Aviation Maintenance Technician Handbook</b> de la FAA (2018): el tomo General y el de Airframe. Son libros públicos y gratuitos en faa.gov.</p>
      ${seccion('Clase I', `<p><b>General:</b></p><table class="hz-tabla"><tbody>${temaFila(5, 'Física para aviación: fuerza, trabajo, potencia y torque')}${temaFila(7, 'Materiales, tornillería y procesos: sellos y tornillería')}${temaFila(8, 'Limpieza y control de corrosión: mantenimiento preventivo, limpieza de la aeronave')}${temaFila(9, 'Líneas y conexiones de fluidos: rígidas y flexibles')}${temaFila(10, 'Conceptos y técnicas de inspección: inspección básica')}${temaFila(11, 'Herramientas de mano y de medición: trazo y medición')}${temaFila(12, 'Electricidad y electrónica: instrumentos de medición de CD y CA')}</tbody></table>
        <p><b>Airframe:</b></p><table class="hz-tabla"><tbody>${temaFila(2, 'Aerodinámica, ensamble y reglaje: reglaje, revisión y frenado del sistema')}${temaFila(9, 'Sistema eléctrico: ley de Ohm, corriente, resistencia, voltaje')}${temaFila(11, 'Comunicación y navegación: aviónica y su mantenimiento')}${temaFila(12, 'Potencia hidráulica y neumática: sellos, empaques V, U, anillos de respaldo, juntas, instalación de O-rings; sistema hidráulico; sistema neumático')}${temaFila(13, 'Tren de aterrizaje: mantenimiento del sistema')}${temaFila(16, 'Control ambiental de cabina: inspección visual')}</tbody></table>`)}
      ${seccion('Clase II · Sistemas electrónicos', `<p><b>General:</b></p><table class="hz-tabla"><tbody>${temaFila(4, 'Dibujos de aeronaves: líneas y su significado, símbolos')}${temaFila(5, 'Física: fuerza, trabajo, potencia y torque')}${temaFila(7, 'Tornillería de aeronaves')}${temaFila(12, 'Instrumentos de medición de CD y CA')}</tbody></table>
        <p><b>Airframe:</b></p><table class="hz-tabla"><tbody>${temaFila(9, 'Sistema eléctrico: ley de Ohm, generación electromagnética, corriente alterna, oposición al flujo en CA, impedancia, baterías, generadores de CD y sus controles, instalación de cableado, componentes del sistema')}${temaFila(11, 'Comunicación y navegación: aviónica y mantenimiento, fundamentos de electrónica, electrónica analógica, válvulas de control electrónico')}</tbody></table>`)}
      ${seccion('Clase II · Laministería y recubrimiento', `<p><b>General:</b></p><table class="hz-tabla"><tbody>${temaFila(4, 'Dibujos: cuidado y uso, tipos y normas de dibujo')}${temaFila(7, 'Metales de aeronaves y tornillería')}${temaFila(11, 'Herramientas de trazo y medición')}</tbody></table>
        <p><b>Airframe (vol. 1):</b></p><table class="hz-tabla"><tbody>${temaFila(4, 'Reparación estructural metálica: dibujos, sujetadores estructurales, cambio de un panel, reparación de un área presurizada')}${temaFila(2, 'Ensamble del avión, inspección de cables, revisión y frenado del sistema')}</tbody></table>`)}
      <p class="nota">La guía publicada cubre Clase I y estas dos capacidades de Clase II. Para otras capacidades (motores, hélices, hidráulica), el tomo Powerplant de la misma serie (FAA-H-8083-32) es la referencia natural. Confirma con tu escuela el temario de tu capacidad.</p>
      ${fuente('Reglamento para la Expedición de Permisos, Licencias y Certificados de Capacidad del Personal Técnico Aeronáutico (última reforma DOF 2-ago-2023), arts. 82, 84 a 87 y 106. AFAC: Guía de estudio del examen práctico de mantenimiento (7-mar-2023). Verifica siempre la versión vigente en el sitio de la AFAC.')}
    </section>`,
    activar() {},
  };


  /* ---------- 2.6 MEL, MMEL y CDL ---------- */
  const mel = {
    titulo: 'MEL, MMEL y CDL',
    resumen: 'Volar con equipo inoperativo: qué lista manda, categorías de reparación y procedimientos (M) y (O).',
    render: () => `<section class="calc guia mec"><h1>MEL, MMEL y CDL</h1>
      <p class="intro">Cuando algo no funciona antes de un vuelo, la pregunta no es "¿se puede volar?", sino "¿lo permite la lista aprobada, y con qué condiciones?". Estas son las listas que lo deciden.</p>
      <div class="card"><table class="hz-tabla"><tbody>
        <tr><th>MMEL</th><td><b>Lista maestra de equipo mínimo.</b> La establece, para un tipo de aeronave, el organismo responsable de su diseño, con aprobación del Estado de diseño. Enumera los equipos de los que se podría prescindir al inicio de un vuelo, con sus condiciones, limitaciones o procedimientos.</td></tr>
        <tr><th>MEL</th><td><b>Lista de equipo mínimo.</b> La prepara cada operador a partir de la MMEL, para sus aeronaves y su tipo de operación, y la aprueba la autoridad (en México, la AFAC). <b>Nunca puede ser menos restrictiva que la MMEL.</b> Es la que se usa en el día a día.</td></tr>
        <tr><th>CDL</th><td><b>Lista de desviaciones respecto a la configuración.</b> La emite el diseñador del tipo con aprobación del Estado de diseño. Indica qué <b>partes externas</b> pueden faltar al inicio del vuelo (tapas, carenados, sellos, pequeñas piezas de la estructura) y casi siempre impone una penalización de performance: peso o resistencia.</td></tr>
      </tbody></table></div>
      <h2 class="hz-sub">Cómo se lee un renglón de la MEL</h2>
      <div class="card"><table class="hz-tabla"><thead><tr><th>Columna</th><th>Qué dice</th></tr></thead><tbody>
        <tr><th>Ítem</th><td>El sistema y el componente, ordenados por capítulo ATA (por ejemplo, 30 = protección contra hielo).</td></tr>
        <tr><th>Categoría</th><td>Cuánto tiempo hay para repararlo (ver abajo).</td></tr>
        <tr><th>Instalados</th><td>Cuántos tiene el avión.</td></tr>
        <tr><th>Requeridos</th><td>Cuántos deben funcionar para despachar.</td></tr>
        <tr><th>Observaciones</th><td>Las condiciones: "puede estar inoperativo siempre que…", y los procedimientos <b>(M)</b> y <b>(O)</b>.</td></tr></tbody></table></div>
      <h2 class="hz-sub">Categorías de reparación</h2>
      <div class="card"><table class="hz-tabla"><tbody>
        <tr><th>A</th><td>El plazo está escrito en las observaciones de ese ítem (días, vuelos u horas).</td></tr>
        <tr><th>B</th><td>3 días calendario consecutivos, sin contar el día en que se descubrió la falla.</td></tr>
        <tr><th>C</th><td>10 días calendario consecutivos, sin contar el día en que se descubrió.</td></tr>
        <tr><th>D</th><td>120 días calendario consecutivos, sin contar el día en que se descubrió.</td></tr></tbody></table>
        <p class="nota">Son los plazos estándar de la MMEL de la FAA. Manda siempre lo que diga la MEL aprobada de tu operador.</p></div>
      <h2 class="hz-sub">(M) y (O)</h2>
      <ul class="lista"><li><b>(M) Procedimiento de mantenimiento:</b> lo hace el técnico antes del despacho. Por ejemplo, desactivar, asegurar o aislar el equipo, y colocar el letrero de <b>INOPERATIVO</b>.</li>
      <li><b>(O) Procedimiento de operación:</b> lo cumple la tripulación (o despacho) durante la planeación o el vuelo. Por ejemplo, limitar la altitud, cargar combustible extra o evitar condiciones de hielo.</li></ul>
      <h2 class="hz-sub">El flujo, paso a paso</h2>
      <ol class="lista"><li>Se descubre la falla y se anota en la bitácora de la aeronave.</li><li>Mantenimiento busca el ítem en la MEL (por capítulo ATA) y revisa si se puede diferir y con qué condiciones.</li><li>Si aplica, cumple el procedimiento (M), coloca el letrero de inoperativo y registra el diferimiento con su categoría y fecha límite.</li><li>Despacho (oficial de operaciones) verifica que las condiciones (O) sean compatibles con el vuelo: ruta, clima, horario y aeropuertos.</li><li>El piloto al mando revisa el diferimiento y acepta la aeronave: la decisión final es suya.</li><li>La reparación se hace antes de que venza el plazo.</li></ol>
      <h2 class="hz-sub">Lo que no hay que olvidar</h2>
      <ul class="lista"><li>Lo que <b>no aparece</b> en la MEL debe funcionar, salvo que otra disposición aprobada diga lo contrario.</li><li>Varios ítems diferidos a la vez pueden sumar restricciones. Revisa que no se contradigan.</li><li>La MEL no reemplaza el juicio: aunque un ítem sea diferible, el piloto al mando puede rechazar el avión si las condiciones del vuelo lo hacen inseguro.</li></ul>
      ${fuente('Definiciones de MEL y MMEL: Circulares Obligatorias de la AFAC (por ejemplo, CO AV-08/22 R1 y CO AV-07.3/07 R3); el contenido del manual de vuelo y su apéndice de MEL, NOM-018-SICT3-2024. CDL: definición de OACI usada por SKYbrary. Categorías de reparación: MMEL de la FAA. Para ver una MMEL real de tu tipo de avión, la FAA las publica gratis en su sistema FSIMS. ' + AVISO)}
    </section>`,
    activar() {},
  };

  raiz.AIrGuias = raiz.AIrGuias || {};
  Object.assign(raiz.AIrGuias, { torque, medidas, ata, herramientas, tma, mel });
})(typeof window !== 'undefined' ? window : globalThis);
