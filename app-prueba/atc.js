/*
 * atc.js — Frecuencia ATC: vuelos completos de práctica de radio en inglés (#/atc). PRO.
 *
 * Qué es:
 *   Un vuelo de principio a fin, transmisión por transmisión. El "controlador" habla con voz sintética
 *   (con ruido de radio opcional) y tú respondes en voz alta o por escrito: colaciones (readback)
 *   y llamadas que tú inicias (pedir rodaje, reportar, declarar emergencia). La app compara lo que dijiste
 *   con la transmisión modelo palabra por palabra, como en el módulo de inglés.
 *
 * Honestidad:
 *   - Las voces son SINTÉTICAS (las del sistema del teléfono), no grabaciones reales de control de tránsito.
 *   - Los escenarios son DIDÁCTICOS: frecuencias, procedimientos, SID y circuitos son ficticios o
 *     simplificados. La fraseología sigue el Doc 9432 de la OACI. Para volar, lo publicado en el AIP manda.
 *   - El puntaje mide qué tanto de tu transmisión entendió el reconocedor de voz; no es una calificación OACI.
 *
 * Usa las herramientas de voz de ingles.js (window.AIrIngles): hablar(), escuchar(), comparar().
 *
 * Partes:
 *   1. ESCENARIOS (contenido; pruebas de formato en pruebas_atc.js)
 *   2. LÓGICA: resumenVuelo()
 *   3. PANTALLA: ruido de radio (Web Audio), pasos del vuelo y resultado
 */
(function (raiz) {
  'use strict';

  /* ======================= 1. ESCENARIOS ======================= */
  // Cada paso:
  //   ctx:  lo que está pasando (en español), para que sepas qué te toca.
  //   atc:  lo que dice el controlador (se reproduce con voz). Opcional: si falta, tú inicias la llamada.
  //   p:    la transmisión modelo del piloto (lo que se compara con tu respuesta).
  //   tip:  nota breve de fraseología (opcional).
  //   preguntas: en lugar de `p`, preguntas de comprensión (por ejemplo, para el ATIS).
  const XB = 'X-ray Bravo Alfa Bravo Charlie';
  const ESCENARIOS = [
    { id: 'vfr-toluca', titulo: 'VFR local en Toluca', nivel: 'Piloto privado', avion: 'Cessna 172 · XB-ABC', pasos: [
      { ctx: 'Antes de llamar, escucha el ATIS y anota lo importante.',
        atc: 'Toluca information Bravo, time one four zero zero. Runway one five in use. Wind one six zero degrees one zero knots. Visibility one zero kilometers. Few clouds at three thousand feet. Temperature one eight, dew point zero four. Altimeter three zero two eight. Advise on initial contact you have information Bravo.',
        preguntas: [['¿Qué pista está en uso?', ['15', '33', '05'], 0], ['¿Cuál es el ajuste altimétrico?', ['30.28 inHg', '30.82 inHg', '1028 hPa'], 0], ['¿Qué letra tiene esta información ATIS?', ['Alfa', 'Bravo', 'Charlie'], 1]] },
      { ctx: 'Estás en la plataforma de aviación general. Pide rodaje para un vuelo VFR local; menciona que tienes la información Bravo.',
        p: `Toluca Ground, ${XB}, Cessna one seven two at the general aviation apron, VFR local flight, information Bravo, request taxi.`,
        tip: 'Primera llamada: a quién llamas, quién eres, dónde estás, qué tienes (ATIS) y qué pides.' },
      { ctx: 'El control terrestre te autoriza. Colaciona.',
        atc: `${XB}, Toluca Ground, taxi to holding point runway one five via Alfa, altimeter three zero two eight.`,
        p: `Taxi to holding point runway one five via Alfa, altimeter three zero two eight, ${XB}.`,
        tip: 'El punto de espera, la ruta de rodaje y el altímetro siempre se colacionan.' },
      { ctx: 'Terminaste la prueba de motor y estás en el punto de espera. Llama a la torre.',
        p: `Toluca Tower, ${XB}, holding point runway one five, ready for departure.` },
      { ctx: 'La torre te autoriza a despegar. Colaciona.',
        atc: `${XB}, Toluca Tower, wind one six zero degrees one zero knots, runway one five, cleared for takeoff, report leaving the control zone.`,
        p: `Runway one five, cleared for takeoff, wilco, ${XB}.`,
        tip: 'El viento no se colaciona; la pista y la autorización sí. "Wilco" cubre la instrucción de reportar.' },
      { ctx: 'Vas saliendo de la zona de control. Repórtalo.',
        p: `${XB}, leaving the control zone.` },
      { ctx: 'De regreso, a 20 millas al sur y 10,500 ft, llama a la torre para aterrizar con la información Bravo.',
        p: `Toluca Tower, ${XB}, two zero miles south, one zero thousand five hundred feet, information Bravo, for landing.` },
      { ctx: 'Te dan instrucciones de incorporación. Colaciona.',
        atc: `${XB}, join right downwind runway one five, report downwind, altimeter three zero two seven.`,
        p: `Join right downwind runway one five, wilco, altimeter three zero two seven, ${XB}.` },
      { ctx: 'Estás en final. Colaciona la autorización.',
        atc: `${XB}, number one, wind one five zero degrees eight knots, runway one five, cleared to land.`,
        p: `Runway one five, cleared to land, ${XB}.` },
      { ctx: 'Aterrizaste. Colaciona la salida de pista y el cambio de frecuencia.',
        atc: `${XB}, vacate via Charlie, contact Ground one two one decimal niner.`,
        p: `Vacate via Charlie, Ground one two one decimal niner, ${XB}.` },
    ] },
    { id: 'ifr-salida', titulo: 'Salida IFR de la Ciudad de México', nivel: 'Piloto comercial', avion: 'Boeing 737 · Aeromexico 452', pasos: [
      { ctx: 'En la posición 12, pide tu autorización IFR a Cancún con la información Delta.',
        p: 'Mexico Delivery, Aeromexico four five two, Boeing seven three seven at gate one two, information Delta, request IFR clearance to Cancun.' },
      { ctx: 'Colaciona la autorización completa.',
        atc: 'Aeromexico four five two, cleared to Cancun via SUMAR one Alfa departure, flight planned route, climb via SID to flight level one five zero, squawk two three five one.',
        p: 'Cleared to Cancun via SUMAR one Alfa departure, flight planned route, climb via SID to flight level one five zero, squawk two three five one, Aeromexico four five two.',
        tip: 'Autorización: límite, ruta (SID), nivel y código. Todo se colaciona. (SID ficticia.)' },
      { ctx: 'Listo para retroceso. Pide remolque y encendido.',
        p: 'Mexico Ground, Aeromexico four five two, gate one two, request push and start.' },
      { ctx: 'Colaciona.',
        atc: 'Aeromexico four five two, push and start approved, facing west.',
        p: 'Push and start approved, facing west, Aeromexico four five two.' },
      { ctx: 'Colaciona el rodaje. Ojo con la instrucción de esperar antes de una pista.',
        atc: 'Aeromexico four five two, taxi to holding point runway zero five right via Bravo and Echo, hold short of runway zero five left.',
        p: 'Taxi to holding point runway zero five right via Bravo and Echo, holding short runway zero five left, Aeromexico four five two.',
        tip: '"Hold short" SIEMPRE se colaciona: es la defensa contra las incursiones en pista.' },
      { ctx: 'La torre te da entrada a la pista. Colaciona.',
        atc: 'Aeromexico four five two, line up and wait runway zero five right.',
        p: 'Lining up and waiting runway zero five right, Aeromexico four five two.' },
      { ctx: 'Autorización de despegue. Colaciona.',
        atc: 'Aeromexico four five two, wind zero four zero degrees one two knots, runway zero five right, cleared for takeoff.',
        p: 'Runway zero five right, cleared for takeoff, Aeromexico four five two.' },
      { ctx: 'Cambio a salidas. Colaciona.',
        atc: 'Aeromexico four five two, contact Mexico Departure one two four decimal one, good day.',
        p: 'Departure one two four decimal one, Aeromexico four five two, good day.' },
      { ctx: 'Primera llamada a salidas: pasando 9,500 ft, subiendo según la SID a FL150.',
        p: 'Mexico Departure, Aeromexico four five two, passing nine thousand five hundred feet, climbing via SID flight level one five zero.' },
      { ctx: 'Colaciona la nueva instrucción.',
        atc: 'Aeromexico four five two, radar contact, climb flight level two four zero, proceed direct SUMAR.',
        p: 'Climb flight level two four zero, direct SUMAR, Aeromexico four five two.' },
    ] },
    { id: 'ifr-llegada', titulo: 'Llegada ILS a Guadalajara', nivel: 'Piloto comercial', avion: 'Airbus A320 · Volaris 816', pasos: [
      { ctx: 'Control te baja. Colaciona.',
        atc: 'Volaris eight one six, descend flight level one two zero, expect ILS approach runway two eight.',
        p: 'Descend flight level one two zero, expect ILS approach runway two eight, Volaris eight one six.' },
      { ctx: 'Vectores y velocidad. Colaciona.',
        atc: 'Volaris eight one six, reduce speed two one zero knots, turn left heading two five zero.',
        p: 'Reduce speed two one zero knots, left heading two five zero, Volaris eight one six.' },
      { ctx: 'Descenso a altitud con altímetro. Colaciona.',
        atc: 'Volaris eight one six, descend to seven thousand feet, altimeter three zero one five.',
        p: 'Descend to seven thousand feet, altimeter three zero one five, Volaris eight one six.',
        tip: 'Debajo del nivel de transición: altitud en pies y ajuste altimétrico.' },
      { ctx: 'Autorización de aproximación. Colaciona.',
        atc: 'Volaris eight one six, turn right heading two eight zero, cleared ILS approach runway two eight, report established.',
        p: 'Right heading two eight zero, cleared ILS approach runway two eight, wilco, Volaris eight one six.' },
      { ctx: 'Ya estás establecido en el localizador. Repórtalo.',
        p: 'Volaris eight one six, established localizer runway two eight.' },
      { ctx: 'Cambio a torre. Colaciona.',
        atc: 'Volaris eight one six, contact Guadalajara Tower one one eight decimal one.',
        p: 'Tower one one eight decimal one, Volaris eight one six.' },
      { ctx: 'Primera llamada a la torre.',
        p: 'Guadalajara Tower, Volaris eight one six, established ILS runway two eight.' },
      { ctx: 'Autorización de aterrizaje. Colaciona.',
        atc: 'Volaris eight one six, wind two seven zero degrees one five knots, runway two eight, cleared to land.',
        p: 'Runway two eight, cleared to land, Volaris eight one six.' },
    ] },
    { id: 'emergencia', titulo: 'Emergencia: falla de motor', nivel: 'Piloto privado', avion: 'Cessna 172 · XB-ABC', pasos: [
      { ctx: 'Crucero a 9,500 ft, 20 millas al norte de Cuernavaca. El motor vibra fuerte y pierde potencia. Declara emergencia a Centro México (dos personas a bordo).',
        p: `Mayday, Mayday, Mayday, Mexico Center, ${XB}, Cessna one seven two, engine failure, two zero miles north of Cuernavaca, nine thousand five hundred feet, descending, request vectors to the nearest airport, two persons on board.`,
        tip: 'MAYDAY tres veces; luego quién eres, qué pasa, dónde estás, altitud, intenciones y personas a bordo.' },
      { ctx: 'El centro te responde. Colaciona.',
        atc: `${XB}, Mexico Center, roger Mayday, squawk seven seven zero zero, nearest airport Cuernavaca, turn right heading one eight zero, report field in sight.`,
        p: `Squawk seven seven zero zero, right heading one eight zero, wilco, ${XB}.` },
      { ctx: 'Ya ves el aeropuerto. Repórtalo.',
        p: `${XB}, field in sight.` },
      { ctx: 'Te transfieren con la torre, que ya está avisada. Colaciona.',
        atc: `${XB}, contact Cuernavaca Tower one one eight decimal three, they are advised of your emergency.`,
        p: `Cuernavaca Tower one one eight decimal three, ${XB}.` },
    ] },
  ];

  /* ======================= 2. LÓGICA ======================= */

  // Resumen de un vuelo: promedio de coincidencia de las transmisiones y aciertos de comprensión
  function resumenVuelo(resultados) {
    const tx = resultados.filter((r) => r.tipo === 'tx'), cp = resultados.filter((r) => r.tipo === 'comp');
    const prom = tx.length ? Math.round(tx.reduce((s, r) => s + r.pct, 0) / tx.length) : null;
    const comp = cp.length ? { a: cp.filter((r) => r.bien).length, t: cp.length } : null;
    const nivel = prom == null ? null : prom >= 90 ? 'Clara y completa' : prom >= 75 ? 'Buena, con detalles por pulir' : 'Practica de nuevo este vuelo';
    return { promedio: prom, comprension: comp, nivel, transmisiones: tx.length };
  }

  const logica = { ESCENARIOS, resumenVuelo };
  if (typeof module !== 'undefined') module.exports = logica;
  if (typeof window === 'undefined') return;

  /* ======================= 3. PANTALLA ======================= */

  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const I = () => raiz.AIrIngles;

  // --- Ruido de radio: estática filtrada (banda de voz) mientras habla el controlador, y un "clic" al soltar ---
  let ctxAudio = null, fuente = null;
  function iniciarRuido() {
    try {
      ctxAudio = ctxAudio || new (window.AudioContext || window.webkitAudioContext)();
      const seg = 2, buf = ctxAudio.createBuffer(1, ctxAudio.sampleRate * seg, ctxAudio.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
      fuente = ctxAudio.createBufferSource(); fuente.buffer = buf; fuente.loop = true;
      const filtro = ctxAudio.createBiquadFilter(); filtro.type = 'bandpass'; filtro.frequency.value = 1800; filtro.Q.value = 0.8;
      const vol = ctxAudio.createGain(); vol.gain.value = 0.035;   // muy bajo: ambiente, no estorbo
      fuente.connect(filtro).connect(vol).connect(ctxAudio.destination); fuente.start();
    } catch (e) { fuente = null; }
  }
  function detenerRuido() {
    try {
      if (fuente) { fuente.stop(); fuente = null; }
      if (ctxAudio) { // "clic" de squelch
        const o = ctxAudio.createOscillator(), g = ctxAudio.createGain(); o.frequency.value = 900; g.gain.value = 0.05;
        o.connect(g).connect(ctxAudio.destination); o.start(); o.stop(ctxAudio.currentTime + 0.04);
      }
    } catch (e) { /* sin audio: no pasa nada */ }
  }

  // Estado del vuelo en curso
  let V = null, reconocedor = null;
  const prefs = { radio: true, mostrar: false };

  function hablarATC(texto) {
    if (!I() || !I().tts) return;
    I().tts.cancel();
    if (prefs.radio) iniciarRuido();
    const u = I().hablar(texto, 'C');
    if (u) { u.onend = detenerRuido; u.onerror = detenerRuido; } else detenerRuido();
  }

  function vistaLista() {
    return `<div class="grid">${ESCENARIOS.map((e) => `<button type="button" class="tile escenario" data-esc="${e.id}">
      <span><h2>${esc(e.titulo)}</h2><p>${esc(e.avion)} · ${e.pasos.length} transmisiones</p><p class="nota">${esc(e.nivel)}</p></span></button>`).join('')}</div>
      <div class="card" style="margin-top:16px"><h2>Ajustes</h2>
        <label class="consent"><input type="checkbox" id="atcRadio" ${prefs.radio ? 'checked' : ''}><span>Efecto de radio (estática de fondo)</span></label>
        <label class="consent"><input type="checkbox" id="atcMostrar" ${prefs.mostrar ? 'checked' : ''}><span>Mostrar el texto del controlador (modo fácil)</span></label>
        ${I() && I().SR ? '' : '<p class="aviso">Tu navegador no tiene reconocimiento de voz: podrás escribir tus respuestas. Para hablar, usa Chrome (Android o computadora) o Safari reciente en iPhone.</p>'}
      </div>`;
  }

  function vistaPaso() {
    const e = V.esc, paso = e.pasos[V.i], r = V.res[V.i];
    const comp = paso.preguntas ? paso.preguntas.map((q, qi) => `<div class="campo"><label>${esc(q[0])}</label><div class="opciones">${q[1].map((o, oi) => {
      const el = V.compResp[qi]; let cls = '';
      if (el != null) { if (oi === q[2]) cls = ' correcta'; else if (oi === el) cls = ' incorrecta'; }
      return `<button type="button" class="opcion${cls}" data-q="${qi}" data-o="${oi}" ${el != null ? 'disabled' : ''}><span>${esc(o)}</span></button>`;
    }).join('')}</div></div>`).join('') : '';
    const listoComp = paso.preguntas && V.compResp.length === paso.preguntas.length && V.compResp.every((x) => x != null);
    return `<div class="excab"><span>${esc(e.titulo)} · ${V.i + 1} de ${e.pasos.length}</span><span>${esc(e.avion)}</span></div>
      <div class="progreso-barra"><i style="width:${Math.round((V.i / e.pasos.length) * 100)}%"></i></div>
      <div class="card">
        <p class="ctx">${esc(paso.ctx)}</p>
        ${paso.atc ? `<div class="ejemplos"><button type="button" class="boton" id="atcOir">▶ ${paso.preguntas ? 'Escuchar el ATIS' : 'Escuchar al controlador'}</button></div>
          ${prefs.mostrar ? `<p class="msg atc">${esc(paso.atc)}</p>` : '<details class="repaso"><summary>Ver lo que dijo el controlador</summary><p>' + esc(paso.atc) + '</p></details>'}` : '<p class="nota">Tú inicias esta llamada.</p>'}
        ${paso.preguntas ? comp : `
          <div class="ejemplos">${I() && I().SR ? '<button type="button" class="boton oro" id="atcHablar">🎙 Responder en voz alta</button>' : ''}</div>
          <p class="nota" id="atcVivo"></p>
          <div class="campo"><label for="atcTexto">O escríbela:</label><div class="fila"><input id="atcTexto" type="text" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Tu transmisión en inglés"><button type="button" class="boton" id="atcComparar">Comparar</button></div></div>
          <div id="atcRes">${r && r[0] && r[0].c ? I().pintarComparacion(r[0].c) : ''}</div>
          ${r ? `<details class="repaso" open><summary>Transmisión modelo</summary><p>${esc(paso.p)}</p>${paso.tip ? `<p class="nota">${esc(paso.tip)}</p>` : ''}</details>` : ''}`}
      </div>
      <div class="ejemplos exnav">
        ${(r || listoComp) ? `<button type="button" class="boton oro" id="atcSig">${V.i < e.pasos.length - 1 ? 'Siguiente transmisión ›' : 'Terminar el vuelo'}</button>` : `<button type="button" class="boton" id="atcSaltar">Saltar</button>`}
        <button type="button" class="boton enlace" id="atcSalir">Salir</button></div>`;
  }

  function vistaFin() {
    const s = resumenVuelo(V.res.filter(Boolean).flat());
    return `<div class="card resultado ${s.promedio == null || s.promedio >= 75 ? 'aprobado' : 'reprobado'}">
        <div class="calif"><span>${s.promedio ?? '—'}<small>${s.promedio == null ? '' : '%'}</small></span></div>
        <div><h2>${esc(s.nivel || 'Vuelo terminado')}</h2><p>${s.transmisiones} transmisiones evaluadas${s.comprension ? ` · comprensión ${s.comprension.a}/${s.comprension.t}` : ''}</p></div></div>
      <p class="nota">El porcentaje es la coincidencia promedio entre lo que el reconocedor entendió y la transmisión modelo. Mide claridad y precisión, no es una calificación OACI.</p>
      <div class="ejemplos"><button type="button" class="boton oro" id="atcRepetir">Volar de nuevo</button><button type="button" class="boton" id="atcSalir">Otros vuelos</button></div>`;
  }

  function pintar(html) { const v = $('#atcVista'); if (v) { v.innerHTML = html; conectar(); } }

  function comparar(texto) {
    const paso = V.esc.pasos[V.i];
    const c = I().comparar(texto, paso.p);
    V.res[V.i] = [{ tipo: 'tx', pct: c.pct, c }];
    pintar(vistaPaso());
  }

  function conectar() {
    const v = $('#atcVista'); if (!v) return;
    v.querySelectorAll('[data-esc]').forEach((b) => b.addEventListener('click', () => {
      V = { esc: ESCENARIOS.find((e) => e.id === b.dataset.esc), i: 0, res: [], compResp: [] };
      pintar(vistaPaso());
      const p0 = V.esc.pasos[0]; if (p0.atc) setTimeout(() => hablarATC(p0.atc), 300);
    }));
    const radio = $('#atcRadio'); if (radio) radio.addEventListener('change', () => { prefs.radio = radio.checked; });
    const mostrar = $('#atcMostrar'); if (mostrar) mostrar.addEventListener('change', () => { prefs.mostrar = mostrar.checked; });
    const oir = $('#atcOir'); if (oir) oir.addEventListener('click', () => hablarATC(V.esc.pasos[V.i].atc));
    v.querySelectorAll('.opcion[data-q]').forEach((b) => b.addEventListener('click', () => {
      const qi = Number(b.dataset.q), oi = Number(b.dataset.o), q = V.esc.pasos[V.i].preguntas[qi];
      V.compResp[qi] = oi;
      V.res[V.i] = (V.res[V.i] || []).filter((x) => x.q !== qi).concat([{ tipo: 'comp', q: qi, bien: oi === q[2] }]);
      pintar(vistaPaso());
    }));
    const hab = $('#atcHablar');
    if (hab) hab.addEventListener('click', () => {
      if (reconocedor) { reconocedor.stop(); return; }
      if (I().tts) I().tts.cancel();
      hab.textContent = '■ Terminar'; $('#atcVivo').textContent = 'Escuchando… habla como en la radio.';
      let fallo = false;   // el reconocedor avisa el error y DESPUÉS también "termina": solo atendemos el primero
      const aviso = (t) => { const el = $('#atcVivo'); if (el) el.textContent = t; const h = $('#atcHablar'); if (h) h.textContent = '🎙 Responder en voz alta'; };
      reconocedor = I().escuchar((t) => { const el = $('#atcVivo'); if (el) el.textContent = t; }, (err, final) => {
        reconocedor = null;
        if (err) { fallo = true; aviso(err); return; }
        if (fallo) return;
        if (!final) { aviso('No te escuché. Toca "Responder" y habla cerca del micrófono.'); return; }
        comparar(final);
      });
    });
    const txt = $('#atcTexto'), cmp = $('#atcComparar');
    if (cmp) cmp.addEventListener('click', () => { if (txt.value.trim()) comparar(txt.value); });
    if (txt) txt.addEventListener('keydown', (ev) => { if (ev.key === 'Enter' && txt.value.trim()) comparar(txt.value); });
    const sig = $('#atcSig');
    if (sig) sig.addEventListener('click', () => {
      if (V.i < V.esc.pasos.length - 1) {
        V.i++; V.compResp = []; pintar(vistaPaso()); window.scrollTo(0, 0);
        const p = V.esc.pasos[V.i]; if (p.atc) setTimeout(() => hablarATC(p.atc), 350);
      } else {
        if (raiz.AIrProgreso) raiz.AIrProgreso.registrar('atc');
        pintar(vistaFin());
      }
    });
    const saltar = $('#atcSaltar');
    if (saltar) saltar.addEventListener('click', () => { V.res[V.i] = null; if (V.i < V.esc.pasos.length - 1) { V.i++; V.compResp = []; pintar(vistaPaso()); const p = V.esc.pasos[V.i]; if (p.atc) setTimeout(() => hablarATC(p.atc), 350); } else pintar(vistaFin()); });
    const rep = $('#atcRepetir'); if (rep) rep.addEventListener('click', () => { V = { esc: V.esc, i: 0, res: [], compResp: [] }; pintar(vistaPaso()); const p0 = V.esc.pasos[0]; if (p0.atc) setTimeout(() => hablarATC(p0.atc), 300); });
    v.querySelectorAll('#atcSalir').forEach((b) => b.addEventListener('click', () => { if (I() && I().tts) I().tts.cancel(); detenerRuido(); if (reconocedor) reconocedor.stop(); V = null; pintar(vistaLista()); }));
  }

  const atc = {
    titulo: 'Frecuencia ATC',
    resumen: 'Vuelos completos de radio en inglés: escucha al controlador, colaciona y haz tus llamadas.',
    render() {
      return `<section class="calc guia examen"><h1>Frecuencia ATC</h1>
        <p class="intro">Vuela de principio a fin hablando con el control de tránsito aéreo en inglés. Escucha, colaciona y haz tus propias llamadas; la app compara tu transmisión con la fraseología modelo de la OACI.</p>
        <div id="atcVista">${vistaLista()}</div>
        <p class="fuente">Fraseología: OACI Doc 9432 y Doc 4444. Voces sintéticas del sistema. Escenarios didácticos: frecuencias, SID y circuitos son ficticios o simplificados.</p></section>`;
    },
    activar() { V = null; conectar(); },
  };
  raiz.AIrGuias = raiz.AIrGuias || {};
  raiz.AIrGuias.atc = atc;
})(typeof window !== 'undefined' ? window : globalThis);
