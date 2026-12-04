/*
 * notam.js — Decodificador de NOTAM en formato OACI (#/notam). PRO.
 *
 * Qué hace:
 *   Pegas un NOTAM (o varios) y la app lo explica en español, casilla por casilla:
 *     - Encabezado: serie, número, año y tipo (NOTAMN nuevo, NOTAMR reemplaza, NOTAMC cancela).
 *     - Línea Q): FIR, código Q (de qué se trata y qué le pasa), tipo de tránsito, propósito, alcance,
 *       límites verticales y el círculo de afectación (coordenadas y radio).
 *     - A) lugar, B) inicio, C) fin (con PERM y EST), D) horario, E) el texto, F) y G) límites.
 *     - Las fechas se muestran en UTC y en la hora local del lugar del NOTAM (zona horaria real del aeropuerto,
 *       de la base de "Horarios"); si esa base no está disponible, en hora del centro de México (UTC−6), dicho así.
 *     - El texto E) se "traduce" abreviatura por abreviatura (RWY → pista, CLSD → cerrada…).
 *
 * Fuentes del formato: OACI Anexo 15 y Doc 10066 (PANS-AIM); códigos Q y abreviaturas: Doc 8126 y Doc 8400.
 * La tabla de códigos incluye los más usados; si llega uno que no está, se avisa en vez de inventar.
 *
 * Partes:
 *   1. TABLAS (códigos Q y abreviaturas)
 *   2. LÓGICA (sin pantalla; pruebas en pruebas_notam.js): separarNotams(), decodificar(), fecha(), expandirTexto()
 *   3. PANTALLA
 */
(function (raiz) {
  'use strict';

  /* ======================= 1. TABLAS ======================= */

  // Letras 2 y 3 del código Q: ¿de QUÉ se trata?
  const ASUNTO = {
    // Aeródromo: área de movimiento
    MR: 'Pista', MX: 'Calle de rodaje', MA: 'Área de movimiento', MN: 'Plataforma', MK: 'Área de estacionamiento', MP: 'Posiciones de estacionamiento de aeronaves',
    MS: 'Zona de parada (stopway)', MT: 'Umbral', MD: 'Distancias declaradas', MB: 'Capacidad portante (resistencia del pavimento)',
    // Luces
    LA: 'Sistema de luces de aproximación', LB: 'Faro de aeródromo', LC: 'Luces de eje de pista', LE: 'Luces de borde de pista', LH: 'Luces de pista de alta intensidad',
    LI: 'Luces de identificación de extremo de pista', LP: 'PAPI', LV: 'VASIS', LT: 'Luces de umbral', LX: 'Luces de eje de calle de rodaje', LY: 'Luces de borde de calle de rodaje', LZ: 'Luces de zona de toma de contacto',
    // Radioayudas
    IC: 'ILS', ID: 'DME asociado al ILS', IG: 'Trayectoria de planeo (ILS)', IL: 'Localizador (ILS)', IM: 'Radiobaliza intermedia (ILS)', IO: 'Radiobaliza exterior (ILS)',
    NA: 'Todas las radioayudas', NB: 'NDB', ND: 'DME', NV: 'VOR', NM: 'VOR/DME', NN: 'TACAN', NT: 'VORTAC', NL: 'Localizador (locator)',
    GA: 'GNSS (operaciones en el aeródromo)', GW: 'GNSS (en toda el área)',
    // Servicios y comunicaciones
    SA: 'ATIS', ST: 'Torre de control de aeródromo', SP: 'Control de aproximación', SC: 'Centro de control de área', CA: 'Comunicaciones aire–tierra', CS: 'Radar secundario (SSR)',
    FA: 'Aeródromo', FF: 'Servicio de salvamento y extinción de incendios', FU: 'Disponibilidad de combustible',
    // Espacio aéreo y procedimientos
    AC: 'Zona de control (CTR)', AE: 'Área de control (CTA)', AF: 'Región de información de vuelo (FIR)', AT: 'Área de control terminal (TMA)', AR: 'Ruta ATS', AP: 'Punto de notificación',
    RA: 'Reserva de espacio aéreo', RD: 'Zona peligrosa', RP: 'Zona prohibida', RR: 'Zona restringida', RT: 'Zona restringida temporal',
    PI: 'Procedimiento de aproximación por instrumentos', PD: 'Salida normalizada por instrumentos (SID)', PA: 'Llegada normalizada por instrumentos (STAR)',
    // Avisos para la navegación
    WA: 'Exhibición aérea', WB: 'Vuelo acrobático', WC: 'Globo cautivo o cometa', WD: 'Demolición de explosivos', WE: 'Ejercicios', WF: 'Reabastecimiento en vuelo',
    WG: 'Vuelo de planeadores', WJ: 'Remolque de pancartas o blancos', WL: 'Ascenso de globo libre', WM: 'Lanzamiento de misiles, disparos o cohetes', WP: 'Ejercicio de paracaidismo',
    WS: 'Quema o escape de gas', WT: 'Movimiento masivo de aeronaves', WU: 'Aeronaves no tripuladas (drones)', WV: 'Vuelo en formación', WW: 'Actividad volcánica significativa', WZ: 'Vuelo de aeromodelos',
    OB: 'Obstáculo', OL: 'Luces de obstáculo',
  };
  // Letras 4 y 5: ¿qué le PASA?
  const CONDICION = {
    AS: 'fuera de servicio', AU: 'no disponible', AW: 'retirado por completo', AO: 'en operación', AL: 'en operación con las limitaciones publicadas antes',
    CA: 'activado', CD: 'desactivado', CH: 'cambiado', CS: 'instalado', CE: 'erigido', CM: 'desplazado', CC: 'terminado',
    LC: 'cerrado', LT: 'limitado a', LP: 'prohibido para', LH: 'fuera de servicio para aeronaves más pesadas que', LS: 'sujeto a interrupción', LW: 'se llevará a cabo',
    HW: 'trabajos en curso', HX: 'concentración de aves', XX: 'ver el texto en lenguaje claro (casilla E)',
  };
  const TRAFICO = { I: 'IFR', V: 'VFR', IV: 'IFR y VFR', K: 'NOTAM de lista de verificación' };
  const PROPOSITO = { N: 'atención inmediata de los pilotos', B: 'incluido en el boletín de información previa al vuelo (PIB)', O: 'importante para las operaciones IFR', M: 'misceláneo (no entra en el PIB, a solicitud)', K: 'lista de verificación' };
  const ALCANCE = { A: 'aeródromo', E: 'en ruta', W: 'aviso para la navegación', AE: 'aeródromo y en ruta', AW: 'aeródromo y aviso para la navegación', K: 'lista de verificación' };

  // Abreviaturas frecuentes en la casilla E) (Doc 8400)
  const ABREV = {
    ACFT: 'aeronave', AD: 'aeródromo', ADJ: 'adyacente', AGL: 'sobre el nivel del terreno', ALT: 'altitud', AMSL: 'sobre el nivel medio del mar', APCH: 'aproximación',
    APN: 'plataforma', ARR: 'llegada(s)', ATC: 'control de tránsito aéreo', AVBL: 'disponible', BTN: 'entre', CAT: 'categoría', CLSD: 'cerrado(a)', COORD: 'coordenadas',
    DEP: 'salida(s)', DLY: 'diariamente', DUE: 'debido a', ELEV: 'elevación', EST: 'estimado', EXC: 'excepto', FLW: 'como sigue', FM: 'desde', FREQ: 'frecuencia',
    GND: 'tierra / superficie', HGT: 'altura', HR: 'horas', INSTL: 'instalado', LDG: 'aterrizaje', LGT: 'luces / iluminado', LTD: 'limitado', MAINT: 'mantenimiento',
    MAX: 'máximo', MIL: 'militar', MIN: 'mínimo / minutos', NML: 'normal', NR: 'número', OBST: 'obstáculo', OPN: 'abierto', OPR: 'operando / operador', OPS: 'operaciones',
    OUT: 'fuera', PERM: 'permanente', PJE: 'ejercicio de paracaidismo', PPR: 'se requiere permiso previo', PSN: 'posición', RAD: 'radio', REF: 'referencia', RTE: 'ruta',
    RWY: 'pista', SER: 'servicio', SFC: 'superficie', SR: 'salida del sol', SS: 'puesta del sol', STAND: 'posición', THR: 'umbral', TIL: 'hasta', TKOF: 'despegue',
    TWY: 'calle de rodaje', TWR: 'torre', 'U/S': 'fuera de servicio', UFN: 'hasta nuevo aviso', UNL: 'ilimitado', UNREL: 'no confiable', VIS: 'visibilidad',
    WEF: 'con efecto desde', WI: 'dentro de', WIP: 'trabajos en curso', WKN: 'debilitamiento', HEL: 'helicóptero', REQ: 'solicitar / se requiere',
    TFC: 'tránsito', TEMPO: 'temporalmente', ACT: 'activo', FL: 'nivel de vuelo', FT: 'pies', NM: 'millas náuticas', KM: 'kilómetros',
    MON: 'lunes', TUE: 'martes', WED: 'miércoles', THU: 'jueves', FRI: 'viernes', SAT: 'sábado', SUN: 'domingo', H24: 'las 24 horas', PAPI: 'PAPI', ILS: 'ILS', VOR: 'VOR', DME: 'DME', NDB: 'NDB', GNSS: 'GNSS',
    RNAV: 'RNAV', RNP: 'RNP', SID: 'SID', STAR: 'STAR', LOC: 'localizador', GP: 'trayectoria de planeo', CRANE: 'grúa', BIRD: 'ave(s)', BIRDS: 'aves', UAS: 'dron(es)',
  };

  /* ======================= 2. LÓGICA ======================= */

  const MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  // "2611220600" → { utc: Date, texto UTC, texto hora centro de México }. También PERM y "…EST".
  function fecha(txt) {
    const t = String(txt || '').trim().toUpperCase();
    if (!t) return null;
    if (t === 'PERM') return { perm: true, texto: 'Permanente' };
    const m = /^(\d{2})(\d{2})(\d{2})(\d{2})(\d{2})\s*(EST)?$/.exec(t);
    if (!m) return { texto: t, raro: true };
    const [, aa, mm, dd, hh, mi, est] = m;
    const utc = new Date(Date.UTC(2000 + Number(aa), Number(mm) - 1, Number(dd), Number(hh), Number(mi)));
    const loc = new Date(utc.getTime() - 6 * 3600 * 1000); // centro de México: UTC−6 todo el año
    const f = (d) => `${String(d.getUTCDate()).padStart(2, '0')} ${MESES[d.getUTCMonth()]} ${d.getUTCFullYear()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
    return { utc, estimado: Boolean(est), texto: `${f(utc)} UTC${est ? ' (estimado)' : ''}`, local: `${f(loc)} hora del centro de México (UTC−6)` };
  }

  // "1917N09904W005" → 19°17′N 099°04′W, radio 5 NM
  function coordenadas(t) {
    const m = /^(\d{2})(\d{2})([NS])(\d{3})(\d{2})([EW])(\d{3})$/.exec(String(t || '').trim());
    if (!m) return null;
    const [, la, lam, ns, lo, lom, ew, r] = m;
    return { texto: `${la}°${lam}′${ns} ${lo}°${lom}′${ew}`, radio: Number(r),
      lat: (Number(la) + Number(lam) / 60) * (ns === 'S' ? -1 : 1), lon: (Number(lo) + Number(lom) / 60) * (ew === 'W' ? -1 : 1) };
  }
  const nivel = (n) => { const v = Number(n); if (!Number.isFinite(v)) return n; return v === 0 ? 'superficie' : v === 999 ? 'sin límite superior' : `FL${String(v).padStart(3, '0')}`; };

  // Parte un texto con varios NOTAM en piezas (cada uno empieza con "A1234/26 NOTAM…")
  function separarNotams(texto) {
    const t = String(texto || '').replace(/\r/g, '');
    const inicios = [...t.matchAll(/(?:^|\n|\s)\(?([A-Z]\d{1,4}\/\d{2})\s+NOTAM[NRC]/g)].map((m) => m.index + m[0].indexOf(m[1]));
    if (!inicios.length) return t.trim() ? [t.trim()] : [];
    return inicios.map((ini, i) => t.slice(ini, inicios[i + 1] ?? t.length).trim().replace(/\)\s*$/, ''));
  }

  // Lee las casillas Q) A) B) C) D) E) F) G)
  function casillas(t) {
    const out = {}, re = /(?:^|\s)([QABCDEFG])\)\s*/g, marcas = [];
    let m;
    while ((m = re.exec(t))) marcas.push({ letra: m[1], ini: m.index, fin: re.lastIndex });
    marcas.forEach((mk, i) => { out[mk.letra] = t.slice(mk.fin, marcas[i + 1] ? marcas[i + 1].ini : t.length).trim(); });
    return out;
  }

  // Traduce el texto E) palabra por palabra (lo que no conoce lo deja igual)
  function expandirTexto(e) {
    const vistas = [];
    const palabras = String(e || '').split(/(\s+)/).map((p) => {
      const limpio = p.replace(/[.,;:()]/g, '').toUpperCase();
      if (ABREV[limpio]) { if (!vistas.some((v) => v[0] === limpio)) vistas.push([limpio, ABREV[limpio]]); return ABREV[limpio]; }
      // Pistas y rodajes con designador: "RWY 05L/23R" se queda; "05L/23R" no se toca
      return p;
    });
    return { texto: palabras.join('').replace(/\s+/g, ' ').trim(), glosario: vistas };
  }

  // Decodifica UN NOTAM
  function decodificar(texto) {
    const t = String(texto || '').replace(/\s+/g, ' ').trim();
    const r = { avisos: [] };
    const cab = /([A-Z])(\d{1,4})\/(\d{2})\s+NOTAM([NRC])(?:\s+([A-Z]\d{1,4}\/\d{2}))?/.exec(t);
    if (cab) {
      r.serie = cab[1]; r.numero = cab[2]; r.anio = 2000 + Number(cab[3]); r.id = `${cab[1]}${cab[2]}/${cab[3]}`;
      r.tipo = { N: 'Nuevo', R: 'Reemplaza a otro NOTAM', C: 'Cancela otro NOTAM' }[cab[4]];
      r.tipoLetra = cab[4]; r.refiere = cab[5] || null;
    } else r.avisos.push('No encontré el encabezado (por ejemplo "A1234/26 NOTAMN"). Revisa que esté completo.');

    const c = casillas(t);
    if (c.Q) {
      const partes = c.Q.split('/').map((x) => x.trim());
      const [fir, codigo, traf, prop, alc, inf, sup, coord] = partes;
      const q = { fir, codigo };
      if (/^Q[A-Z]{4}$/.test(codigo || '')) {
        const s = codigo.slice(1, 3), k = codigo.slice(3, 5);
        q.asunto = ASUNTO[s] || null; q.condicion = CONDICION[k] || null;
        if (!q.asunto) r.avisos.push(`El asunto "${s}" no está en la tabla de la app: consulta el Doc 8126 de la OACI.`);
        if (!q.condicion) r.avisos.push(`La condición "${k}" no está en la tabla de la app: consulta el Doc 8126 de la OACI.`);
      }
      q.trafico = TRAFICO[traf] || traf; q.proposito = (prop || '').split('').map((l) => PROPOSITO[l]).filter(Boolean);
      q.alcance = ALCANCE[alc] || alc; q.inferior = nivel(inf); q.superior = nivel(sup); q.circulo = coordenadas(coord);
      r.q = q;
    } else r.avisos.push('No hay línea Q). Algunos sistemas la omiten; el resto se puede leer igual.');

    r.lugar = c.A || null;
    r.desde = fecha(c.B); r.hasta = fecha(c.C);
    r.horario = c.D || null;
    r.texto = c.E || null; r.textoEs = c.E ? expandirTexto(c.E) : null;
    r.inferior = c.F || null; r.superior = c.G || null;
    if (r.desde && r.hasta && r.desde.utc && r.hasta.utc && r.hasta.utc < r.desde.utc) r.avisos.push('La fecha de fin es anterior a la de inicio: revisa B) y C).');
    if (r.tipoLetra === 'C' && !r.refiere) r.avisos.push('Un NOTAMC debe indicar qué NOTAM cancela.');

    // Resumen de una línea, como lo diría un despachador
    if (r.q && r.q.asunto) r.resumen = `${r.q.asunto}${r.q.condicion ? ' · ' + r.q.condicion : ''}${r.lugar ? ' · ' + r.lugar : ''}`;
    return r;
  }

  // ¿Está vigente en este momento?
  function vigencia(r, ahora = new Date()) {
    if (!r.desde || !r.desde.utc) return 'desconocida';
    if (ahora < r.desde.utc) return 'futuro';
    if (r.hasta && r.hasta.perm) return 'vigente';
    if (r.hasta && r.hasta.utc && ahora > r.hasta.utc) return r.hasta.estimado ? 'vencido (fin estimado: confirma si se canceló o se extendió)' : 'vencido';
    return 'vigente';
  }

  const logica = { decodificar, separarNotams, fecha, coordenadas, expandirTexto, vigencia, ASUNTO, CONDICION };
  if (typeof module !== 'undefined') module.exports = logica;
  if (typeof window === 'undefined') return;

  /* ======================= 3. PANTALLA ======================= */

  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  // Ejemplos FICTICIOS con formato real (para aprender a leerlos)
  const EJEMPLOS = [
    ['Pista cerrada', 'A1523/26 NOTAMN\nQ) MMFR/QMRLC/IV/NBO/A/000/999/1926N09904W005\nA) MMMX B) 2612020500 C) 2612021100\nD) DLY 0500-1100\nE) RWY 05L/23R CLSD DUE MAINT'],
    ['VOR fuera de servicio', 'A1610/26 NOTAMN\nQ) MMFR/QNVAS/IV/BO/AE/000/999/1918N09934W025\nA) MMTO B) 2612050000 C) 2612151800 EST\nE) VOR TLC U/S'],
    ['Drones en zona', 'B0420/26 NOTAMN\nQ) MMFR/QWULW/IV/BO/W/000/015/2040N10323W003\nA) MMGL B) 2612101500 C) 2612102300\nE) UAS OPS WI 3NM RADIUS 2040N10323W\nF) SFC G) 1500FT AGL'],
    ['Obstáculo nuevo', 'A1702/26 NOTAMR A1650/26\nQ) MMFR/QOBCE/IV/M/A/000/005/2052N10019W001\nA) MMQT B) 2612010000 C) PERM\nE) CRANE ERECTED 0.8NM SW THR RWY 27 HGT 120FT AGL LGT'],
  ];

  /* Hora local del lugar del NOTAM (casilla A): si la base de aeropuertos de "Horarios" está cargada, se usa la
   * zona horaria real de ese aeropuerto (Cancún UTC−5, Tijuana con horario de verano, Madrid…). Si no, se deja la
   * hora del centro de México, dicho así, para que nadie la confunda con la hora local de otro lugar. */
  function horaLocal(f, lugar) {
    const H = raiz.AIrHorarios;
    if (!f || !f.utc || !H || !lugar) return f && f.local;
    const a = H.buscar(String(lugar).split(/\s+/)[0]);
    if (!a) return f.local;
    const p = H.aLocal(f.utc.getTime(), a.zona), d = p.desfase, s = d < 0 ? '−' : '+';
    const off = `UTC${s}${Math.floor(Math.abs(d) / 60)}${Math.abs(d) % 60 ? ':' + String(Math.abs(d) % 60).padStart(2, '0') : ''}`;
    return `${String(p.d).padStart(2, '0')} ${MESES[p.m - 1]} ${p.y} ${String(p.h).padStart(2, '0')}:${String(p.mi).padStart(2, '0')} hora local de ${a.oaci} (${off})`;
  }

  function tarjeta(r, crudo) {
    const vig = vigencia(r);
    const fila = (k, v) => v ? `<tr><th>${k}</th><td>${v}</td></tr>` : '';
    return `<div class="card met notam">
      <div class="metcab"><b>${esc(r.id || 'NOTAM')}</b> <span class="chip ${/vigente/.test(vig) ? 'activo' : ''}">${esc(vig)}</span></div>
      ${r.resumen ? `<p class="resnotam">${esc(r.resumen)}</p>` : ''}
      <pre class="msg">${esc(crudo)}</pre>
      <div class="tabla"><table class="codigos"><tbody>
        ${fila('Tipo', esc(r.tipo) + (r.refiere ? ` (${esc(r.refiere)})` : ''))}
        ${r.q ? fila('FIR', esc(r.q.fir)) + fila('Código Q', `<code>${esc(r.q.codigo)}</code> · ${esc(r.q.asunto || '¿?')} — ${esc(r.q.condicion || '¿?')}`)
          + fila('Tránsito', esc(r.q.trafico)) + fila('Propósito', esc(r.q.proposito.join('; '))) + fila('Alcance', esc(r.q.alcance))
          + fila('Límites (Q)', `${esc(r.q.inferior)} a ${esc(r.q.superior)}`) + (r.q.circulo ? fila('Área', `${esc(r.q.circulo.texto)}, radio ${r.q.circulo.radio} NM`) : '') : ''}
        ${fila('Lugar (A)', esc(r.lugar))}
        ${r.desde ? fila('Desde (B)', esc(r.desde.texto) + (r.desde.local ? `<br><small>${esc(horaLocal(r.desde, r.lugar))}</small>` : '')) : ''}
        ${r.hasta ? fila('Hasta (C)', esc(r.hasta.texto) + (r.hasta.local ? `<br><small>${esc(horaLocal(r.hasta, r.lugar))}</small>` : '')) : ''}
        ${fila('Horario (D)', esc(r.horario))}
        ${r.textoEs ? fila('Texto (E)', `<code>${esc(r.texto)}</code><br>${esc(r.textoEs.texto)}`) : ''}
        ${fila('Límite inferior (F)', esc(r.inferior))}${fila('Límite superior (G)', esc(r.superior))}
      </tbody></table></div>
      ${r.textoEs && r.textoEs.glosario.length ? `<details class="repaso"><summary>Abreviaturas de este NOTAM</summary><p>${r.textoEs.glosario.map(([k, v]) => `<b>${esc(k)}</b> = ${esc(v)}`).join(' · ')}</p></details>` : ''}
      ${r.avisos.map((a) => `<div class="aviso">${esc(a)}</div>`).join('')}
    </div>`;
  }

  const notam = {
    titulo: 'Decodificador de NOTAM',
    resumen: 'Pega un NOTAM y entiéndelo casilla por casilla, con fechas en hora local.',
    render() {
      return `<section class="calc guia"><h1>Decodificador de NOTAM</h1>
        <p class="intro">Pega uno o varios NOTAM en formato OACI (de tu briefing o de la publicación de información aeronáutica). La app los explica en español y te dice si están vigentes ahora.</p>
        <div class="card"><label for="ntTexto"><b>NOTAM</b></label>
          <textarea id="ntTexto" rows="7" spellcheck="false" placeholder="A1234/26 NOTAMN&#10;Q) MMFR/QMRLC/IV/NBO/A/000/999/…&#10;A) MMMX B) … C) …&#10;E) RWY … CLSD"></textarea>
          <div class="ejemplos" style="margin-top:10px">${EJEMPLOS.map(([t], i) => `<button type="button" class="chip" data-ej="${i}">${esc(t)}</button>`).join('')}</div>
          <p class="nota">Los ejemplos son ficticios, con formato real. Para operar, usa siempre los NOTAM vigentes de la fuente oficial.</p>
          <p><a class="boton" href="https://notams.aim.faa.gov/notamSearch/nsapp.html#/" target="_blank" rel="noopener">Buscar NOTAM vigentes (FAA NOTAM Search) ↗</a></p>
          <p class="nota">Se abre el buscador público de la FAA. Busca por indicador OACI (por ejemplo MMMX), copia los NOTAM y pégalos aquí para leerlos en español.</p></div>
        <div id="ntRes" aria-live="polite"></div>
        <details class="repaso"><summary>Cómo se lee un NOTAM</summary>
          <ol><li><b>Encabezado:</b> serie, número/año y tipo: NOTAMN (nuevo), NOTAMR (reemplaza a otro) o NOTAMC (cancela otro).</li>
          <li><b>Q)</b> FIR / código Q / tránsito / propósito / alcance / límite inferior / superior / coordenadas y radio. El código Q tiene 5 letras: Q + asunto (2) + condición (2). Ejemplo: Q<b>MR</b><b>LC</b> = pista cerrada.</li>
          <li><b>A)</b> lugar (indicador OACI) · <b>B)</b> inicio · <b>C)</b> fin (PERM = permanente; EST = estimado) · <b>D)</b> horario · <b>E)</b> el texto · <b>F)</b>/<b>G)</b> límites inferior y superior.</li>
          <li>Las horas de B) y C) están en UTC con formato AAMMDDhhmm.</li></ol>
          <p class="fuente">[OACI] Anexo 15, Doc 10066 (PANS-AIM), Doc 8126 y Doc 8400.</p></details>
      </section>`;
    },
    activar() {
      const caja = $('#ntTexto');
      let registrado = false;
      const pintar = () => {
        const piezas = separarNotams(caja.value);
        $('#ntRes').innerHTML = piezas.map((p) => tarjeta(decodificar(p), p)).join('');
        if (piezas.length && !registrado && raiz.AIrProgreso) { registrado = true; raiz.AIrProgreso.registrar('notam'); }
      };
      caja.addEventListener('input', pintar);
      // Carga la base de aeropuertos (la misma de "Horarios") para mostrar la hora local real de cada lugar
      if (raiz.AIrHorarios) raiz.AIrHorarios.cargarAeropuertos().then(() => { if (caja.value.trim()) pintar(); }).catch(() => {});
      document.querySelectorAll('[data-ej]').forEach((b) => b.addEventListener('click', () => { caja.value = EJEMPLOS[Number(b.dataset.ej)][1]; pintar(); }));
    },
  };
  raiz.AIrGuias = raiz.AIrGuias || {};
  raiz.AIrGuias.notam = notam;
})(typeof window !== 'undefined' ? window : globalThis);
