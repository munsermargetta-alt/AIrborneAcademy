/*
 * hojacarga.js — Hoja de carga (loadsheet) de un jet, para oficial de operaciones (#/carga). PRO.
 *
 * Qué enseña:
 *   El oficial de operaciones arma la hoja de carga de un jet de pasajeros: suma pasajeros por zona,
 *   carga en bodegas y combustible; calcula ZFW, TOW y LW contra sus máximos; el "peso permitido"
 *   y la carga disponible (underload); y el centro de gravedad con el sistema de ÍNDICES y %MAC,
 *   como en las hojas reales. También los cambios de último minuto (LMC).
 *
 * IMPORTANTE: el avión "AJ-321" es FICTICIO y DIDÁCTICO. Sus números tienen magnitudes realistas de un
 * reactor de pasillo único de ~180 asientos, pero NO son de ningún avión real. Para un vuelo real se usan
 * el manual de peso y balance del avión, los pesos estándar aprobados del operador y su sistema de despacho.
 *
 * Partes:
 *   1. LÓGICA (sin pantalla; pruebas en pruebas_carga.js): AVION, indice(), macDesdeIndice(), calcularCarga(), hojaTexto()
 *   2. PANTALLA
 */
(function (raiz) {
  'use strict';

  /* ======================= 1. LÓGICA ======================= */

  // Avión didáctico. Brazos en metros desde el datum; pesos en kg.
  const AVION = {
    nombre: 'AJ-321 (avión didáctico ficticio)',
    version: '12F168Y',                      // configuración de cabina (solo para el encabezado)
    dow: 42600,                              // peso básico operativo (DOW), con tripulación estándar 2/4
    doi: 50.0,                               // índice del DOW (DOI)
    mzfw: 62500, mtow: 78000, mlw: 66000,    // máximos estructurales
    // Fórmula de índice (como la de los fabricantes): Índice = peso × (brazo − brazoRef) ÷ C + K
    brazoRef: 18.85, C: 1000, K: 50,
    lemac: 17.80, mac: 4.19,                 // borde de ataque de la cuerda media (LEMAC) y largo de la MAC, m
    zonas: [                                 // cabina de pasajeros
      { id: 'OA', nombre: 'Zona OA (filas 1–10)', brazo: 13.5, asientos: 60 },
      { id: 'OB', nombre: 'Zona OB (filas 11–20)', brazo: 19.5, asientos: 60 },
      { id: 'OC', nombre: 'Zona OC (filas 21–30)', brazo: 25.5, asientos: 60 },
    ],
    bodegas: [                               // compartimentos de carga
      { id: '1', nombre: 'Bodega 1 (delantera)', brazo: 12.5, max: 3400 },
      { id: '3', nombre: 'Bodega 3 (trasera)', brazo: 24.5, max: 2400 },
      { id: '4', nombre: 'Bodega 4 (trasera)', brazo: 26.5, max: 2400 },
      { id: '5', nombre: 'Bodega 5 (granel)', brazo: 28.5, max: 1500 },
    ],
    brazoCombustible: 18.6,                  // simplificación didáctica: brazo fijo del combustible
    pesoAdulto: 84, pesoNino: 35, pesoInfante: 0, // pesos estándar de EJEMPLO (con equipaje de mano)
    limiteLMC: 500,                          // cambios de último minuto permitidos sin nueva hoja (kg)
    // Envolventes (%MAC, peso): se recorren en orden alrededor
    envZFW: [[18, 40000], [20, 62500], [36, 62500], [38, 40000]],
    envTOW: [[17, 40000], [17, 60000], [23, 78000], [33, 78000], [38, 40000]],
  };

  const r1 = (x) => Math.round(x * 10) / 10;

  // Cambio de índice que aporta un peso en un brazo
  function indice(peso, brazo, a = AVION) { return (peso * (brazo - a.brazoRef)) / a.C; }
  // Del índice total y el peso total, al brazo del CG y al %MAC
  function macDesdeIndice(ind, peso, a = AVION) {
    const brazo = ((ind - a.K) * a.C) / peso + a.brazoRef;
    return { brazo, mac: ((brazo - a.lemac) / a.mac) * 100 };
  }
  // ¿Punto dentro de un polígono? (rayo horizontal)
  function dentro(pol, x, y) {
    let d = false;
    for (let i = 0, j = pol.length - 1; i < pol.length; j = i++) {
      const [xi, yi] = pol[i], [xj, yj] = pol[j];
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) d = !d;
    }
    return d;
  }

  /*
   * calcularCarga(datos):
   *   datos.pax   = { OA: {ad, ni, inf}, OB: {...}, OC: {...} }
   *   datos.carga = { '1': kg, '3': kg, '4': kg, '5': kg }
   *   datos.tof (combustible de despegue, kg), datos.trip (combustible de viaje, kg)
   *   datos.lmc = { kg, zona } (opcional: + suma, − resta; zona = id de zona o de bodega)
   */
  function calcularCarga(datos, a = AVION) {
    const errores = [], avisos = [];
    const num = (x) => (Number.isFinite(+x) ? +x : 0);

    // Pasajeros por zona
    const zonas = a.zonas.map((z) => {
      const p = (datos.pax || {})[z.id] || {};
      const ad = num(p.ad), ni = num(p.ni), inf = num(p.inf);
      const peso = ad * a.pesoAdulto + ni * a.pesoNino + inf * a.pesoInfante;
      if (ad + ni > z.asientos) errores.push(`${z.nombre}: ${ad + ni} pasajeros con asiento y solo hay ${z.asientos} asientos.`);
      if (inf > ad) errores.push(`${z.nombre}: hay más infantes (${inf}) que adultos (${ad}); cada infante viaja en brazos de un adulto.`);
      return { ...z, ad, ni, inf, peso, ind: indice(peso, z.brazo, a) };
    });
    // Bodegas
    const bodegas = a.bodegas.map((b) => {
      const peso = num((datos.carga || {})[b.id]);
      if (peso > b.max) errores.push(`${b.nombre}: ${peso} kg pasa su máximo de ${b.max} kg.`);
      return { ...b, peso, ind: indice(peso, b.brazo, a) };
    });

    // Cambio de último minuto (LMC)
    let lmc = null;
    if (datos.lmc && num(datos.lmc.kg) !== 0) {
      const kg = num(datos.lmc.kg);
      const destino = [...zonas, ...bodegas].find((x) => x.id === datos.lmc.zona);
      if (!destino) errores.push('LMC: escoge en qué zona o bodega va el cambio.');
      else {
        lmc = { kg, id: destino.id, nombre: destino.nombre, ind: indice(kg, destino.brazo, a), dentroLimite: Math.abs(kg) <= a.limiteLMC };
        if (!lmc.dentroLimite) errores.push(`LMC de ${kg} kg pasa el límite de ±${a.limiteLMC} kg: hay que emitir una hoja de carga nueva.`);
        if (bodegas.includes(destino) && destino.peso + kg > destino.max) errores.push(`Con el LMC, ${destino.nombre} pasa su máximo.`);
      }
    }

    const pesoPax = zonas.reduce((s, z) => s + z.peso, 0);
    const pesoCarga = bodegas.reduce((s, b) => s + b.peso, 0);
    const trafico = pesoPax + pesoCarga + (lmc ? lmc.kg : 0);      // carga de pago (traffic load)
    const tof = num(datos.tof), trip = num(datos.trip);
    if (trip > tof) errores.push('El combustible de viaje no puede ser mayor que el de despegue.');
    if (tof <= 0) errores.push('Escribe el combustible de despegue.');

    // Pesos
    const zfw = a.dow + trafico, tow = zfw + tof, lw = tow - trip;
    // Peso de despegue permitido: el menor de los tres límites
    const lim = [
      { cual: 'MTOW', valor: a.mtow },
      { cual: 'MZFW + combustible de despegue', valor: a.mzfw + tof },
      { cual: 'MLW + combustible de viaje', valor: a.mlw + trip },
    ].sort((x, y) => x.valor - y.valor);
    const permitido = lim[0];
    const underload = permitido.valor - tow;                   // carga que aún cabe (negativo = sobrepeso)

    // Índices
    const indTrafico = zonas.reduce((s, z) => s + z.ind, 0) + bodegas.reduce((s, b) => s + b.ind, 0) + (lmc ? lmc.ind : 0);
    const lizfw = a.doi + indTrafico;
    const litow = lizfw + indice(tof, a.brazoCombustible, a);
    const lilw = litow - indice(trip, a.brazoCombustible, a);
    const cgZ = macDesdeIndice(lizfw, zfw, a), cgT = macDesdeIndice(litow, tow, a), cgL = macDesdeIndice(lilw, lw, a);

    const punto = (nombre, peso, max, ind, cg, env) => ({
      nombre, peso, max, ind: r1(ind), mac: r1(cg.mac),
      pesoOk: peso <= max, cgOk: dentro(env, cg.mac, peso),
    });
    const puntos = {
      zfw: punto('ZFW', zfw, a.mzfw, lizfw, cgZ, a.envZFW),
      tow: punto('TOW', tow, a.mtow, litow, cgT, a.envTOW),
      lw: punto('LW', lw, a.mlw, lilw, cgL, a.envTOW),
    };
    Object.values(puntos).forEach((p) => {
      if (!p.pesoOk) errores.push(`${p.nombre} de ${p.peso.toLocaleString('en-US')} kg pasa su máximo de ${p.max.toLocaleString('en-US')} kg.`);
      if (!p.cgOk) errores.push(`CG del ${p.nombre} (${p.mac} % MAC) fuera de la envolvente.`);
    });
    if (underload < 0) errores.push(`Sobrepeso de ${(-underload).toLocaleString('en-US')} kg respecto al peso permitido (${permitido.cual}). Hay que bajar carga o combustible.`);
    if (pesoPax === 0) avisos.push('Sin pasajeros: revisa que sea un vuelo de carga o de traslado.');

    const pasajeros = zonas.reduce((s, z) => ({ ad: s.ad + z.ad, ni: s.ni + z.ni, inf: s.inf + z.inf }), { ad: 0, ni: 0, inf: 0 });
    return { zonas, bodegas, lmc, pesoPax, pesoCarga, trafico, tof, trip, zfw, tow, lw, permitido, limites: lim, underload,
      doi: a.doi, lizfw: r1(lizfw), litow: r1(litow), lilw: r1(lilw), puntos, pasajeros, errores, avisos, ok: errores.length === 0 };
  }

  // Hoja de carga en el formato de texto de las hojas computarizadas (abreviaturas en inglés, como en la operación)
  function hojaTexto(r, v = {}, a = AVION) {
    const p = (x, n) => String(x).padStart(n), l = (x, n) => String(x).padEnd(n);
    const k = (x) => Math.round(x).toLocaleString('en-US');
    const pax = r.pasajeros;
    const carga = r.bodegas.filter((b) => b.peso > 0).map((b) => `${b.id}/${Math.round(b.peso)}`).join(' ') || 'NIL';
    const mzfwAdj = r.permitido.cual.startsWith('MZFW') ? ' L' : '';
    const mtowAdj = r.permitido.cual === 'MTOW' ? ' L' : '';
    const mlwAdj = r.permitido.cual.startsWith('MLW') ? ' L' : '';
    return [
      `LOADSHEET           ${r.lmc ? 'FINAL + LMC' : 'FINAL'}   ${v.hora || '0000'}     EDNO ${v.edicion || 1}`,
      'ALL WEIGHTS IN KILOS',
      'FROM/TO   FLIGHT    A/C REG   VERSION    CREW   DATE',
      `${l((v.origen || 'MMMX') + ' ' + (v.destino || 'MMUN'), 10)}${l(v.vuelo || 'AIR123', 10)}${l(v.matricula || 'XA-AIR', 10)}${l(a.version, 11)}${l('2/4', 7)}${v.fecha || ''}`,
      `${l('', 22)}WEIGHT      DISTRIBUTION`,
      `LOAD IN COMPARTMENTS ${p(k(r.pesoCarga), 7)}      ${carga}`,
      `PASSENGER/CABIN BAG  ${p(k(r.pesoPax), 7)}      ${pax.ad}/${pax.ni}/${pax.inf}  TTL ${pax.ad + pax.ni}`,
      r.lmc ? `LMC ${r.lmc.kg > 0 ? '+' : ''}${Math.round(r.lmc.kg)} ${l(r.lmc.id, 12)}${p('', 0)}` : null,
      `TOTAL TRAFFIC LOAD   ${p(k(r.trafico), 7)}`,
      `DRY OPERATING WEIGHT ${p(k(a.dow), 7)}`,
      `ZERO FUEL WEIGHT ACTUAL ${p(k(r.zfw), 7)}  MAX ${p(k(a.mzfw), 7)}${mzfwAdj}`,
      `TAKE OFF FUEL        ${p(k(r.tof), 7)}`,
      `TAKE OFF WEIGHT  ACTUAL ${p(k(r.tow), 7)}  MAX ${p(k(a.mtow), 7)}${mtowAdj}`,
      `TRIP FUEL            ${p(k(r.trip), 7)}`,
      `LANDING WEIGHT   ACTUAL ${p(k(r.lw), 7)}  MAX ${p(k(a.mlw), 7)}${mlwAdj}`,
      '',
      `UNDERLOAD BEFORE LMC ${p(k(r.underload), 7)}            LMC TOTAL +/- ${a.limiteLMC}`,
      '',
      `DOI ${r.doi.toFixed(1)}   LIZFW ${r.lizfw.toFixed(1)}   LITOW ${r.litow.toFixed(1)}   LILAW ${r.lilw.toFixed(1)}`,
      `MACZFW ${r.puntos.zfw.mac.toFixed(1)}   MACTOW ${r.puntos.tow.mac.toFixed(1)}   MACLAW ${r.puntos.lw.mac.toFixed(1)}`,
      '',
      'L = LIMITING WEIGHT',
      'PREPARED BY  ________________      APPROVED  ________________',
      'END   *** EJERCICIO DIDACTICO — AVION FICTICIO — NO VALIDO PARA VUELO ***',
    ].filter((x) => x !== null).join('\n');
  }

  const logica = { AVION, indice, macDesdeIndice, dentro, calcularCarga, hojaTexto };
  if (typeof module !== 'undefined') module.exports = logica;
  if (typeof window === 'undefined') return;

  /* ======================= 2. PANTALLA ======================= */
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const GUARDA = 'air_carga';
  const leer = () => { try { return JSON.parse(localStorage.getItem(GUARDA) || 'null'); } catch (e) { return null; } };
  const guardar = (d) => { try { localStorage.setItem(GUARDA, JSON.stringify(d)); } catch (e) { /* sin almacenamiento */ } };
  const k = (x) => Math.round(x).toLocaleString('en-US');

  // Ejercicio inicial: vuelo MMMX–MMUN casi lleno
  const EJEMPLO = {
    vuelo: { origen: 'MMMX', destino: 'MMUN', vuelo: 'AIR123', matricula: 'XA-AIR', hora: '0845', fecha: '' },
    pax: { OA: { ad: 52, ni: 3, inf: 1 }, OB: { ad: 55, ni: 2, inf: 1 }, OC: { ad: 50, ni: 4, inf: 0 } },
    carga: { 1: 1450, 3: 900, 4: 750, 5: 300 },
    tof: 9800, trip: 6400, lmc: { kg: 0, zona: 'OC' },
  };

  // Dibujo de las envolventes con los tres puntos
  function dibujo(r) {
    const W = 520, H = 300, m = { l: 56, r: 14, t: 14, b: 38 };
    const x0 = 14, x1 = 40, y0 = 38000, y1 = 80000;
    const X = (v) => m.l + ((v - x0) / (x1 - x0)) * (W - m.l - m.r);
    const Y = (v) => H - m.b - ((v - y0) / (y1 - y0)) * (H - m.t - m.b);
    const pol = (env) => env.map(([a, b]) => `${X(a).toFixed(1)},${Y(b).toFixed(1)}`).join(' ');
    const gx = [15, 20, 25, 30, 35, 40], gy = [40000, 50000, 60000, 70000, 80000];
    const pt = (p, color) => `<g><circle cx="${X(p.mac)}" cy="${Y(p.peso)}" r="6" fill="${p.cgOk && p.pesoOk ? color : '#dc2626'}" stroke="#fff" stroke-width="2"/><text x="${X(p.mac) + 9}" y="${Y(p.peso) + 4}" font-size="12" font-weight="700" fill="currentColor">${p.nombre}</text></g>`;
    return `<svg class="dib" viewBox="0 0 ${W} ${H}" role="img" aria-label="Envolvente de centro de gravedad en %MAC con ZFW, TOW y LW">
      ${gx.map((g) => `<line x1="${X(g)}" x2="${X(g)}" y1="${m.t}" y2="${H - m.b}" stroke="currentColor" stroke-opacity=".1"/><text x="${X(g)}" y="${H - m.b + 16}" font-size="11" text-anchor="middle" fill="currentColor" opacity=".7">${g}%</text>`).join('')}
      ${gy.map((g) => `<line x1="${m.l}" x2="${W - m.r}" y1="${Y(g)}" y2="${Y(g)}" stroke="currentColor" stroke-opacity=".1"/><text x="${m.l - 6}" y="${Y(g) + 4}" font-size="11" text-anchor="end" fill="currentColor" opacity=".7">${g / 1000} t</text>`).join('')}
      <polygon points="${pol(AVION.envTOW)}" fill="#2563eb" fill-opacity=".10" stroke="#2563eb" stroke-width="2"/>
      <polygon points="${pol(AVION.envZFW)}" fill="#f2c35a" fill-opacity=".18" stroke="#c99a2e" stroke-width="2" stroke-dasharray="6 4"/>
      <line x1="${X(r.puntos.zfw.mac)}" y1="${Y(r.zfw)}" x2="${X(r.puntos.tow.mac)}" y2="${Y(r.tow)}" stroke="currentColor" stroke-opacity=".4"/>
      <line x1="${X(r.puntos.tow.mac)}" y1="${Y(r.tow)}" x2="${X(r.puntos.lw.mac)}" y2="${Y(r.lw)}" stroke="currentColor" stroke-opacity=".4"/>
      ${pt(r.puntos.zfw, '#c99a2e')}${pt(r.puntos.tow, '#2563eb')}${pt(r.puntos.lw, '#16a34a')}
      <text x="${(m.l + W - m.r) / 2}" y="${H - 4}" font-size="12" text-anchor="middle" fill="currentColor">% MAC</text>
    </svg>
    <p class="nota">Azul: envolvente de despegue y aterrizaje. Punteada dorada: envolvente sin combustible (ZFW).</p>`;
  }

  const carga = {
    titulo: 'Hoja de carga de jet',
    resumen: 'Loadsheet de un reactor de 180 asientos: pesos, underload, índices, %MAC y cambios de último minuto.',
    render() {
      const d = leer() || EJEMPLO;
      const campo = (id, label, val, u = 'kg', ayuda = '') => `<div class="campo"><label for="${id}">${label}</label><div class="fila"><input id="${id}" type="text" inputmode="numeric" value="${esc(val)}"><span class="u">${u}</span></div>${ayuda ? `<div class="ayuda">${ayuda}</div>` : ''}</div>`;
      const texto = (id, label, val) => `<div class="campo"><label for="${id}">${label}</label><input id="${id}" type="text" value="${esc(val)}" autocomplete="off" style="text-transform:uppercase"></div>`;
      const zona = (z) => `<fieldset class="campo"><legend>${z.nombre} · brazo ${z.brazo} m · ${z.asientos} asientos</legend><div class="fila">
          <label class="mini">Adultos<input data-pax="${z.id}" data-t="ad" type="text" inputmode="numeric" value="${esc(d.pax[z.id].ad)}"></label>
          <label class="mini">Niños<input data-pax="${z.id}" data-t="ni" type="text" inputmode="numeric" value="${esc(d.pax[z.id].ni)}"></label>
          <label class="mini">Infantes<input data-pax="${z.id}" data-t="inf" type="text" inputmode="numeric" value="${esc(d.pax[z.id].inf)}"></label></div></fieldset>`;
      const opciones = [...AVION.zonas, ...AVION.bodegas].map((x) => `<option value="${x.id}"${d.lmc.zona === x.id ? ' selected' : ''}>${x.nombre}</option>`).join('');
      return `<section class="calc guia">
        <h1>Hoja de carga de jet</h1>
        <p class="intro">El trabajo diario del oficial de operaciones: con la carga real del vuelo, comprobar que ningún peso pase su máximo, cuánta carga cabe todavía y que el centro de gravedad quede dentro de la envolvente, con índices y %MAC como en las hojas reales.</p>
        <div class="aviso"><b>Avión ficticio y didáctico.</b> El AJ-321 tiene números realistas de un reactor de pasillo único, pero no es ningún avión real. En la operación se usan el manual de peso y balance del avión, los pesos estándar aprobados del operador y su sistema de despacho.</div>
        <div class="cols">
          <form class="card" id="formCarga" onsubmit="return false">
            <h2>Vuelo</h2>
            <div class="fila2">${texto('cg_origen', 'Origen', d.vuelo.origen)}${texto('cg_destino', 'Destino', d.vuelo.destino)}${texto('cg_vuelo', 'Vuelo', d.vuelo.vuelo)}${texto('cg_matricula', 'Matrícula', d.vuelo.matricula)}</div>
            <h2>Pasajeros</h2>
            <p class="nota">Pesos estándar de ejemplo: adulto ${AVION.pesoAdulto} kg, niño ${AVION.pesoNino} kg, infante ${AVION.pesoInfante} kg (incluyen equipaje de mano). Cada operador usa los suyos, aprobados por la autoridad.</p>
            ${AVION.zonas.map(zona).join('')}
            <h2>Bodegas</h2>
            ${AVION.bodegas.map((b) => campo('cg_b' + b.id, `${b.nombre} · brazo ${b.brazo} m`, d.carga[b.id], 'kg', `Máximo ${k(b.max)} kg`)).join('')}
            <h2>Combustible</h2>
            ${campo('cg_tof', 'Combustible de despegue (TOF)', d.tof, 'kg', 'Lo que hay a bordo al iniciar el despegue (sin el de rodaje).')}
            ${campo('cg_trip', 'Combustible de viaje (TRIP)', d.trip, 'kg', 'Lo que se quema del despegue al aterrizaje.')}
            <h2>Cambio de último minuto (LMC)</h2>
            <div class="fila2">${campo('cg_lmc', 'Peso del cambio (+ sube, − baja)', d.lmc.kg, 'kg', `Sin hoja nueva hasta ±${AVION.limiteLMC} kg`)}
            <div class="campo"><label for="cg_lmczona">¿Dónde?</label><select id="cg_lmczona">${opciones}</select></div></div>
            <p><button type="button" class="boton" id="cgEjemplo">Volver al ejercicio de ejemplo</button></p>
          </form>
          <div class="card res" aria-live="polite"><h2>Resultado</h2><div id="cgRes"></div></div>
        </div>
        <details class="repaso"><summary>Repaso: cómo se arma una hoja de carga</summary>
          <ol>
            <li><b>DOW y DOI:</b> peso básico operativo (avión listo con tripulación, sin pasajeros, carga ni combustible) y su índice. Vienen del manual de peso y balance y cambian con la tripulación y el equipo.</li>
            <li><b>Carga de pago (traffic load):</b> pasajeros con sus pesos estándar más la carga, el correo y el equipaje en bodegas.</li>
            <li><b>ZFW = DOW + carga de pago.</b> No debe pasar el MZFW: limita los esfuerzos en la raíz del ala, que el combustible en las alas alivia.</li>
            <li><b>TOW = ZFW + combustible de despegue.</b> No debe pasar el MTOW (ni el de performance de la pista y el día).</li>
            <li><b>LW = TOW − combustible de viaje.</b> No debe pasar el MLW.</li>
            <li><b>Peso de despegue permitido</b> = el menor entre MTOW, MZFW + TOF y MLW + TRIP. El que manda se marca con "L" (limitante).</li>
            <li><b>Underload</b> = permitido − TOW real: lo que todavía se puede subir. Si sale negativo, sobra peso.</li>
            <li><b>Índices:</b> cada peso suma o resta índice según su brazo: Índice = peso × (brazo − ${AVION.brazoRef}) ÷ ${AVION.C}. Sumar índices es más rápido y seguro que sumar momentos enormes.</li>
            <li><b>%MAC:</b> el índice total se convierte en brazo del CG y luego en porcentaje de la cuerda media aerodinámica: %MAC = (brazo − LEMAC) ÷ MAC × 100. Debe quedar dentro de la envolvente en ZFW, TOW y LW.</li>
            <li><b>LMC:</b> cambios de último minuto pequeños (aquí ±${AVION.limiteLMC} kg) se anotan sin rehacer la hoja; si se pasa, se emite una edición nueva.</li>
          </ol>
          <p class="formula">Índice = W × (brazo − ${AVION.brazoRef} m) ÷ ${AVION.C} + ${AVION.K} · %MAC = (brazo − ${AVION.lemac} m) ÷ ${AVION.mac} m × 100</p>
        </details>
        <p class="fuente">[OACI] Anexo 6, Parte I (el explotador debe controlar la masa y el centrado de cada vuelo). Formato de la hoja: práctica común de las hojas computarizadas (IATA Airport Handling Manual). Avión, pesos e índices: ficticios, solo para estudio.</p>
      </section>`;
    },
    activar() {
      const leerForm = () => {
        const n = (id) => $(id).value.trim().replace(',', '');
        const pax = {};
        AVION.zonas.forEach((z) => { pax[z.id] = {}; ['ad', 'ni', 'inf'].forEach((t) => { pax[z.id][t] = $(`[data-pax="${z.id}"][data-t="${t}"]`).value.trim(); }); });
        const cargaB = {}; AVION.bodegas.forEach((b) => { cargaB[b.id] = n('#cg_b' + b.id); });
        return {
          vuelo: { origen: n('#cg_origen').toUpperCase(), destino: n('#cg_destino').toUpperCase(), vuelo: n('#cg_vuelo').toUpperCase(), matricula: n('#cg_matricula').toUpperCase(), hora: '', fecha: '' },
          pax, carga: cargaB, tof: n('#cg_tof'), trip: n('#cg_trip'), lmc: { kg: n('#cg_lmc'), zona: $('#cg_lmczona').value },
        };
      };
      const pintar = () => {
        const d = leerForm(); guardar(d);
        const r = calcularCarga(d);
        const ahora = new Date();
        const v = { ...d.vuelo, hora: `${String(ahora.getUTCHours()).padStart(2, '0')}${String(ahora.getUTCMinutes()).padStart(2, '0')}`,
          fecha: ahora.toUTCString().slice(5, 16).replace(/ /g, '').toUpperCase() };
        const fila = (p) => `<tr><td><b>${p.nombre}</b></td><td>${k(p.peso)}</td><td>${k(p.max)}</td><td>${p.ind.toFixed(1)}</td><td>${p.mac.toFixed(1)} %</td><td>${p.pesoOk && p.cgOk ? '✅' : '❌'}</td></tr>`;
        $('#cgRes').innerHTML = `<div class="${r.ok ? 'ok' : 'error'}">${r.ok ? 'Hoja correcta: pesos y centro de gravedad dentro de límites.' : '<b>No se puede despachar así:</b><ul>' + r.errores.map((e) => `<li>${esc(e)}</li>`).join('') + '</ul>'}</div>
          ${r.avisos.map((a) => `<div class="aviso">${esc(a)}</div>`).join('')}
          <div class="tabla"><table><thead><tr><th></th><th>Real (kg)</th><th>Máximo</th><th>Índice</th><th>CG</th><th></th></tr></thead><tbody>${fila(r.puntos.zfw)}${fila(r.puntos.tow)}${fila(r.puntos.lw)}</tbody></table></div>
          <p><b>Peso de despegue permitido:</b> ${k(r.permitido.valor)} kg, limitado por <b>${esc(r.permitido.cual)}</b>. <b>${r.underload >= 0 ? 'Underload' : 'Sobrepeso'}:</b> ${k(Math.abs(r.underload))} kg.</p>
          ${dibujo(r)}
          <h3>Hoja de carga</h3><pre class="msg hoja">${esc(hojaTexto(r, v))}</pre>`;
      };
      $('#formCarga').addEventListener('input', pintar);
      $('#formCarga').addEventListener('change', pintar);
      $('#cgEjemplo').addEventListener('click', () => { guardar(EJEMPLO); location.reload(); });
      pintar();
    },
  };
  raiz.AIrGuias = raiz.AIrGuias || {};
  raiz.AIrGuias.carga = carga;
})(typeof window !== 'undefined' ? window : globalThis);
