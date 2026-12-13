/*
 * cabina.js — Cabina: listas de verificación, briefings y callouts (#/cabina). PRO.
 *
 * Tres prácticas:
 *   1. LISTAS (desafío–respuesta): la app dice el "desafío" (opcional con voz) y tú respondes; las de
 *      EMERGENCIA se practican de memoria: piensas la respuesta, la destapas y te calificas con honestidad.
 *   2. BRIEFINGS: llenas los datos de tu salida o aproximación y la app arma el briefing completo,
 *      en español o inglés, para leerlo en voz alta como en la cabina.
 *   3. CALLOUTS: la app describe el momento ("el velocímetro empieza a moverse") y tú dices el callout.
 *      Se compara con el modelo usando el mismo reconocedor del módulo de inglés.
 *
 * MUY IMPORTANTE: las listas son GENÉRICAS de un monomotor de pistón de entrenamiento (tipo Cessna 172 /
 * Piper PA-28), para aprender el método y el orden lógico. No sustituyen al POH/AFM de TU avión ni a las
 * listas de tu escuela u operador: velocidades, cantidades y procedimientos cambian por modelo y año.
 * Por eso aquí no se dan velocidades: se escriben como "Vy de tu POH", "mejor planeo de tu POH", etc.
 *
 * Partes:
 *   1. CONTENIDO: LISTAS, BRIEFINGS, CALLOUTS (pruebas de formato en pruebas_cabina.js)
 *   2. LÓGICA: armarBriefing(), puntajeMemoria()
 *   3. PANTALLA
 */
(function (raiz) {
  'use strict';

  /* ======================= 1. CONTENIDO ======================= */
  // Cada renglón: [desafío, respuesta]
  const LISTAS = [
    { id: 'antes-encender', fase: 'Normal', titulo: 'Antes de encender', items: [
      ['Inspección prevuelo', 'Completa'], ['Briefing a pasajeros', 'Dado (cinturones, puertas, emergencias)'], ['Asientos y cinturones', 'Ajustados y asegurados'],
      ['Frenos', 'Probados y aplicados'], ['Interruptores eléctricos y aviónica', 'Apagados'], ['Selector de combustible', 'Ambos / tanque correcto'], ['Disyuntores (circuit breakers)', 'Revisados'] ] },
    { id: 'encendido', fase: 'Normal', titulo: 'Encendido', items: [
      ['Mezcla', 'Rica'], ['Calefacción del carburador', 'Fría (apagada)'], ['Acelerador', 'Abierto 1/4 de pulgada'], ['Cebado (primer)', 'Según temperatura, luego asegurado'],
      ['Batería (master)', 'Encendida'], ['Luz anticolisión (beacon)', 'Encendida'], ['Área de la hélice', '¡Libre! (gritado y verificado)'], ['Magnetos', 'Arranque; soltar al encender'],
      ['Presión de aceite', 'Subiendo, en verde en 30 segundos'], ['Aviónica', 'Encendida'] ] },
    { id: 'prueba-motor', fase: 'Normal', titulo: 'Prueba de motor (run-up)', items: [
      ['Frenos', 'Aplicados'], ['Controles de vuelo', 'Libres y correctos'], ['Instrumentos de vuelo', 'Ajustados y revisados'], ['Selector de combustible', 'Ambos'],
      ['Mezcla', 'Rica (o ajustada para altitud de densidad según POH)'], ['Acelerador', 'RPM de prueba según POH'], ['Magnetos', 'Revisados: caída dentro de límites del POH'],
      ['Calefacción del carburador', 'Probada (caída de RPM), luego fría'], ['Instrumentos del motor y amperímetro', 'En verde, cargando'], ['Succión / vacío', 'En verde'],
      ['Acelerador', 'Ralentí probado, luego RPM de rodaje'] ] },
    { id: 'antes-despegue', fase: 'Normal', titulo: 'Antes del despegue', items: [
      ['Puertas y ventanas', 'Cerradas y aseguradas'], ['Flaps', 'Posición de despegue según POH'], ['Compensador (trim)', 'Despegue'], ['Transpondedor', 'ALT / código asignado'],
      ['Luces', 'Aterrizaje, estroboscópicas encendidas'], ['Briefing de despegue', 'Completo'], ['Autorización', 'Recibida y colacionada'], ['Rumbo vs. pista', 'Verificados'] ] },
    { id: 'antes-aterrizar', fase: 'Normal', titulo: 'Antes de aterrizar (GUMPS)', items: [
      ['Gasolina (selector)', 'Ambos / tanque más lleno'], ['Tren (Undercarriage)', 'Abajo y asegurado (o fijo)'], ['Mezcla', 'Rica'], ['Prop (hélice)', 'Alta RPM (si es de paso variable)'],
      ['Seguridad (Safety)', 'Cinturones asegurados, luces de aterrizaje encendidas'] ] },
    { id: 'despues-aterrizar', fase: 'Normal', titulo: 'Después de aterrizar', items: [
      ['Flaps', 'Arriba'], ['Calefacción del carburador', 'Fría'], ['Transpondedor', 'Según el aeródromo'], ['Luces estroboscópicas y de aterrizaje', 'Apagadas / según necesidad'], ['Mezcla', 'Empobrecida para rodaje'] ] },
    { id: 'falla-tras-despegue', fase: 'Emergencia', titulo: 'Falla de motor justo después del despegue', items: [
      ['Velocidad', 'Mejor planeo de tu POH: bajar la nariz de inmediato'], ['Dirección', 'Al frente (±30°); NO regresar a la pista a baja altura'], ['Mezcla', 'Corte (idle cut-off)'],
      ['Selector de combustible', 'Cerrado'], ['Magnetos', 'Apagados'], ['Flaps', 'Según necesidad'], ['Batería (master)', 'Apagada antes del contacto'], ['Puertas', 'Destrabadas antes del contacto'] ] },
    { id: 'falla-en-vuelo', fase: 'Emergencia', titulo: 'Falla de motor en vuelo (ABC)', items: [
      ['A — Airspeed', 'Mejor planeo de tu POH y compensar'], ['B — Best field', 'Elegir el mejor campo al alcance, de preferencia contra el viento'],
      ['C — Checklist', 'Intentar reencendido: combustible, mezcla, calefacción del carburador, magnetos, cebador asegurado'],
      ['Comunicar', 'MAYDAY en la frecuencia en uso o 121.5; transpondedor 7700'], ['Preparar el aterrizaje forzoso', 'Lista de aterrizaje forzoso: cortes, cinturones, puertas destrabadas'] ] },
    { id: 'fuego-motor', fase: 'Emergencia', titulo: 'Fuego de motor en vuelo', items: [
      ['Mezcla', 'Corte (idle cut-off)'], ['Selector de combustible', 'Cerrado'], ['Batería (master)', 'Apagada'], ['Calefacción y aire de cabina', 'Cerrados según POH'],
      ['Velocidad', 'La que indique el POH para apagar el fuego'], ['Aterrizaje forzoso', 'Ejecutar sin intentar reencender'] ] },
    { id: 'fuego-electrico', fase: 'Emergencia', titulo: 'Fuego eléctrico en vuelo', items: [
      ['Batería (master)', 'Apagada'], ['Ventilación y calefacción', 'Cerradas'], ['Extintor', 'Activar si hay'], ['Aviónica e interruptores', 'Apagados'],
      ['Ventilar la cabina', 'Cuando el fuego esté extinguido'], ['Aterrizar', 'Lo antes posible'] ] },
  ];

  // Callouts: [momento (lo que pasa), callout modelo en inglés]
  const CALLOUTS = [
    { id: 'despegue', titulo: 'Despegue', items: [
      ['Aplicas potencia y el velocímetro empieza a moverse.', 'Airspeed alive'],
      ['Los instrumentos del motor están en verde durante la carrera.', 'Engine instruments green'],
      ['Alcanzas la velocidad de rotación.', 'Rotate'],
      ['El variómetro y el altímetro indican que subes.', 'Positive rate'],
      ['Pasas la altitud a la que reduces a potencia de ascenso.', 'Climb power set'] ] },
    { id: 'aproximacion', titulo: 'Aproximación IFR', items: [
      ['El localizador empieza a moverse desde el tope.', 'Localizer alive'],
      ['La senda de planeo empieza a moverse.', 'Glideslope alive'],
      ['Faltan 1,000 ft para la altitud mínima.', 'One thousand to minimums'],
      ['Faltan 100 ft para la altitud mínima.', 'One hundred above minimums'],
      ['Llegas a la altitud de decisión sin ver la pista.', 'Minimums, no contact, go around'],
      ['Llegas a la altitud de decisión y ves las luces de aproximación.', 'Minimums, approach lights in sight, continue'] ] },
    { id: 'frustrada', titulo: 'Aproximación frustrada', items: [
      ['Decides frustrar y aplicas potencia máxima.', 'Go around, max power'],
      ['El avión ya sube con régimen positivo.', 'Positive rate, flaps up as published'],
      ['Llegas a la altitud de la frustrada publicada.', 'Missed approach altitude, level off'] ] },
  ];

  // Briefings: campos a llenar → texto
  const BRIEFINGS = {
    despegue: { titulo: 'Briefing de despegue (monomotor VFR)', campos: [
      ['pista', 'Pista', '15'], ['viento', 'Viento', '160/10'], ['rotacion', 'Velocidad de rotación (POH)', '55 kt'], ['vy', 'Velocidad de ascenso Vy (POH)', '74 kt'],
      ['giro', 'Altitud para virar', '700 ft AGL'], ['salida', 'Salida / dirección', 'por la derecha hacia el sur'], ['campo', 'Campo de emergencia al frente', 'campos de cultivo al sur'] ],
      es: (d) => `Despegue por la pista ${d.pista}, viento ${d.viento}. Rotación a ${d.rotacion} y ascenso a ${d.vy}. A ${d.giro} viramos ${d.salida}. `
        + `Cualquier falla antes de rotar: cortamos potencia, frenamos y abortamos. Falla después de despegar con pista remanente: aterrizamos de frente sobre la pista. `
        + `Falla sin pista remanente: bajamos la nariz, mejor planeo y aterrizamos al frente, más o menos 30 grados, en ${d.campo}. No regresamos a la pista a baja altura. ¿Preguntas?`,
      en: (d) => `Takeoff runway ${d.pista}, wind ${d.viento}. Rotate at ${d.rotacion}, climb at ${d.vy}. At ${d.giro} we turn ${d.salida}. `
        + `Any malfunction before rotation: power idle, brakes, abort. Engine failure after liftoff with runway remaining: land straight ahead on the runway. `
        + `Engine failure with no runway remaining: nose down, best glide, land straight ahead within 30 degrees, ${d.campo}. We will not turn back at low altitude. Any questions?` },
    aproximacion: { titulo: 'Briefing de aproximación (IFR)', campos: [
      ['carta', 'Aproximación y carta', 'ILS pista 28'], ['curso', 'Curso final', '280°'], ['frec', 'Frecuencia del localizador', '110.10'],
      ['faf', 'Altitud en el FAF', '7,000 ft'], ['minimos', 'Mínimos (DA/MDA)', '5,450 ft'], ['frustrada', 'Aproximación frustrada', 'ascenso a 8,000 ft rumbo 280, luego directo al VOR'],
      ['notas', 'Notas (NOTAM, luces, pista)', 'sin novedades'] ],
      es: (d) => `Aproximación ${d.carta}. Curso final ${d.curso}, localizador en ${d.frec}. Cruzamos el FAF a ${d.faf}. Mínimos ${d.minimos}. `
        + `Si a los mínimos no tenemos la pista o sus luces, frustramos: ${d.frustrada}. Notas: ${d.notas}. ¿Preguntas?`,
      en: (d) => `Approach briefing: ${d.carta}. Final approach course ${d.curso}, localizer frequency ${d.frec}. FAF crossing altitude ${d.faf}. Minimums ${d.minimos}. `
        + `If at minimums we do not have the runway environment in sight, we go around: ${d.frustrada}. Notes: ${d.notas}. Any questions?` },
  };

  /* ======================= 2. LÓGICA ======================= */

  // Arma el texto del briefing (campos vacíos se marcan para que el alumno no los olvide)
  function armarBriefing(tipo, datos, idioma) {
    const b = BRIEFINGS[tipo]; if (!b) return '';
    const d = {};
    b.campos.forEach(([k]) => { const v = String((datos && datos[k]) || '').trim(); d[k] = v || '[falta]'; });
    return (idioma === 'en' ? b.en : b.es)(d);
  }
  // Calificación de una lista de memoria: cuántos renglones supiste
  function puntajeMemoria(marcas) {
    const t = marcas.length, a = marcas.filter(Boolean).length;
    return { a, t, pct: t ? Math.round((a / t) * 100) : 0 };
  }

  const logica = { LISTAS, CALLOUTS, BRIEFINGS, armarBriefing, puntajeMemoria };
  if (typeof module !== 'undefined') module.exports = logica;
  if (typeof window === 'undefined') return;

  /* ======================= 3. PANTALLA ======================= */

  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  let L = null, rec = null, pesta = 'listas';

  // Voz en español para leer los desafíos (si el teléfono la tiene)
  function decir(texto, idioma) {
    const tts = window.speechSynthesis; if (!tts) return;
    tts.cancel();
    const u = new SpeechSynthesisUtterance(texto);
    const v = tts.getVoices().find((x) => (idioma === 'en' ? /^en/i : /^es/i).test(x.lang));
    if (v) u.voice = v; u.lang = idioma === 'en' ? 'en-US' : 'es-MX'; u.rate = 1;
    tts.speak(u);
  }

  function vistaListas() {
    const grupo = (fase) => LISTAS.filter((l) => l.fase === fase).map((l) => `<button type="button" class="chip" data-lista="${l.id}">${esc(l.titulo)}</button>`).join('');
    return `<div class="card"><h2>Normales</h2><div class="chips">${grupo('Normal')}</div>
      <h2>Emergencias (de memoria)</h2><div class="chips">${grupo('Emergencia')}</div>
      <p class="nota">Listas genéricas de un monomotor de entrenamiento para aprender el método. Usa siempre las del POH de tu avión y de tu escuela.</p></div>`;
  }
  function vistaLista() {
    const l = L.lista, memoria = l.fase === 'Emergencia';
    if (L.i >= l.items.length) {
      const s = puntajeMemoria(L.marcas);
      if (!L.registrado && raiz.AIrProgreso) { L.registrado = true; raiz.AIrProgreso.registrar('cabina'); }
      return `<div class="card resultado ${!memoria || s.pct >= 80 ? 'aprobado' : 'reprobado'}"><div class="calif"><span>${memoria ? s.pct : '✓'}<small>${memoria ? '%' : ''}</small></span></div>
        <div><h2>${esc(l.titulo)}: ${memoria ? (s.pct === 100 ? '¡de memoria!' : 'repásala otra vez') : 'completa'}</h2><p>${memoria ? `${s.a} de ${s.t} renglones sin ayuda.` : `${l.items.length} renglones revisados.`}</p></div></div>
        <div class="ejemplos"><button type="button" class="boton oro" data-lista="${l.id}">Repetir</button><button type="button" class="boton" id="cbVolver">Otras listas</button></div>`;
    }
    const [des, res] = l.items[L.i];
    return `<div class="excab"><span>${esc(l.titulo)} · ${L.i + 1} de ${l.items.length}</span><span>${memoria ? 'De memoria' : 'Desafío–respuesta'}</span></div>
      <div class="progreso-barra"><i style="width:${Math.round((L.i / l.items.length) * 100)}%"></i></div>
      <div class="card checklist"><p class="desafio">${esc(des)}</p>
        ${memoria && !L.destapada ? '<p class="nota">Di la respuesta en voz alta y luego destápala.</p>' : `<p class="respuesta">${esc(res)}</p>`}
        <div class="ejemplos">${'speechSynthesis' in window ? '<button type="button" class="boton" id="cbDecir">🔊 Leer desafío</button>' : ''}
        ${memoria && !L.destapada ? '<button type="button" class="boton oro" id="cbDestapar">Destapar</button>'
          : memoria ? '<button type="button" class="boton oro" data-sabia="1">La sabía</button><button type="button" class="boton" data-sabia="0">No la sabía</button>'
            : '<button type="button" class="boton oro" id="cbCheck">✓ Revisado</button>'}</div></div>
      <div class="ejemplos"><button type="button" class="boton enlace" id="cbVolver">Salir</button></div>`;
  }

  function vistaBriefing(tipo = 'despegue', idioma = 'es') {
    const b = BRIEFINGS[tipo];
    return `<div class="card"><div class="seg" id="cbTipo">${Object.entries(BRIEFINGS).map(([k, x]) => `<button type="button" data-v="${k}" aria-pressed="${k === tipo}">${k === 'despegue' ? 'Despegue' : 'Aproximación'}</button>`).join('')}</div>
      <h2 style="margin-top:12px">${esc(b.titulo)}</h2>
      <form id="cbForm" onsubmit="return false">${b.campos.map(([k, et, ej]) => `<div class="campo"><label for="cb_${k}">${esc(et)}</label><input id="cb_${k}" data-k="${k}" type="text" placeholder="${esc(ej)}" value="${esc(ej)}"></div>`).join('')}</form>
      <div class="seg" id="cbIdioma"><button type="button" data-v="es" aria-pressed="${idioma === 'es'}">Español</button><button type="button" data-v="en" aria-pressed="${idioma === 'en'}">English</button></div>
      <p class="msg" id="cbTexto" style="margin-top:12px"></p>
      <div class="ejemplos">${'speechSynthesis' in window ? '<button type="button" class="boton oro" id="cbLeerBr">🔊 Escuchar el briefing</button>' : ''}</div>
      <p class="nota">Los valores de ejemplo son ficticios. Llénalos con los de tu avión, tu carta y tus NOTAM.</p></div>`;
  }

  function vistaCallouts() {
    return `<div class="card"><p>La app te dice el momento del vuelo; tú dices el callout en voz alta (o lo escribes). Sirve para automatizar la disciplina de cabina.</p>
      ${CALLOUTS.map((g) => `<h2>${esc(g.titulo)}</h2>${g.items.map(([mom, call], i) => `<div class="ej card" data-co="${g.id}-${i}"><p>${esc(mom)}</p>
        <div class="fila">${raiz.AIrIngles && raiz.AIrIngles.SR ? `<button type="button" class="boton oro" data-hablar="${g.id}-${i}">🎙</button>` : ''}<input type="text" data-txt="${g.id}-${i}" placeholder="Tu callout" autocomplete="off" autocapitalize="off"><button type="button" class="boton" data-cmp="${g.id}-${i}">Comparar</button></div>
        <div data-res="${g.id}-${i}"></div><details class="repaso"><summary>Ver el callout</summary><p><b>${esc(call)}</b></p></details></div>`).join('')}`).join('')}
      <p class="nota">Los callouts exactos cambian por operador: en la línea aérea usarás los de su manual (SOP).</p></div>`;
  }

  function pintar() {
    const v = $('#cbVista'); if (!v) return;
    v.innerHTML = pesta === 'listas' ? (L ? vistaLista() : vistaListas()) : pesta === 'briefing' ? vistaBriefing((L && L.tipo) || 'despegue', (L && L.idioma) || 'es') : vistaCallouts();
    conectar();
  }

  function conectar() {
    const v = $('#cbVista'); if (!v) return;
    v.querySelectorAll('[data-lista]').forEach((b) => b.addEventListener('click', () => { L = { lista: LISTAS.find((x) => x.id === b.dataset.lista), i: 0, marcas: [], destapada: false }; pintar(); }));
    const volver = $('#cbVolver'); if (volver) volver.addEventListener('click', () => { L = null; pintar(); });
    const dec = $('#cbDecir'); if (dec) dec.addEventListener('click', () => decir(L.lista.items[L.i][0], 'es'));
    const dest = $('#cbDestapar'); if (dest) dest.addEventListener('click', () => { L.destapada = true; pintar(); });
    v.querySelectorAll('[data-sabia]').forEach((b) => b.addEventListener('click', () => { L.marcas.push(b.dataset.sabia === '1'); L.i++; L.destapada = false; pintar(); }));
    const chk = $('#cbCheck'); if (chk) chk.addEventListener('click', () => { L.marcas.push(true); L.i++; pintar(); });
    // Briefing
    const form = $('#cbForm');
    if (form) {
      const tipo = (L && L.tipo) || 'despegue', idioma = (L && L.idioma) || 'es';
      const actualizar = () => { const d = {}; form.querySelectorAll('input').forEach((i) => { d[i.dataset.k] = i.value; }); $('#cbTexto').textContent = armarBriefing(tipo, d, idioma); };
      form.addEventListener('input', actualizar); actualizar();
      $('#cbTipo').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; L = { tipo: b.dataset.v, idioma }; pintar(); });
      $('#cbIdioma').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; L = { tipo, idioma: b.dataset.v }; pintar(); });
      const leer = $('#cbLeerBr'); if (leer) leer.addEventListener('click', () => { decir($('#cbTexto').textContent, idioma); if (raiz.AIrProgreso) raiz.AIrProgreso.registrar('cabina'); });
    }
    // Callouts
    const modelo = (id) => { const [g, i] = id.split('-'); const grupo = CALLOUTS.find((x) => x.id === g); return grupo.items[Number(i)][1]; };
    const calificar = (id, texto) => {
      const I = raiz.AIrIngles; if (!I) return;
      const c = I.comparar(texto, modelo(id));
      v.querySelector(`[data-res="${id}"]`).innerHTML = I.pintarComparacion(c);
      if (raiz.AIrProgreso) raiz.AIrProgreso.registrar('cabina', { preguntas: 1, aciertos: c.pct >= 90 ? 1 : 0 });
    };
    v.querySelectorAll('[data-cmp]').forEach((b) => b.addEventListener('click', () => { const t = v.querySelector(`[data-txt="${b.dataset.cmp}"]`).value; if (t.trim()) calificar(b.dataset.cmp, t); }));
    v.querySelectorAll('[data-hablar]').forEach((b) => b.addEventListener('click', () => {
      const I = raiz.AIrIngles; if (!I) return;
      if (rec) { rec.stop(); return; }
      const id = b.dataset.hablar; b.textContent = '■';
      let fallo = false;
      rec = I.escuchar((t) => { v.querySelector(`[data-txt="${id}"]`).value = t; }, (err, final) => {
        rec = null; b.textContent = '🎙';
        if (err) { fallo = true; v.querySelector(`[data-res="${id}"]`).innerHTML = `<div class="aviso">${esc(err)}</div>`; return; }
        if (!fallo && final) calificar(id, final);
      });
    }));
  }

  const cabina = {
    titulo: 'Cabina: listas, briefings y callouts',
    resumen: 'Practica checklists (también de emergencia, de memoria), arma tus briefings y entrena los callouts.',
    render() {
      return `<section class="calc guia examen"><h1>Cabina</h1>
        <p class="intro">La disciplina de cabina se entrena como un músculo: listas en orden, briefings completos y callouts a tiempo.</p>
        <div class="seg" id="cbPesta"><button type="button" data-v="listas" aria-pressed="true">Listas</button><button type="button" data-v="briefing" aria-pressed="false">Briefings</button><button type="button" data-v="callouts" aria-pressed="false">Callouts</button></div>
        <div id="cbVista" style="margin-top:14px"></div>
        <p class="fuente">Contenido genérico para estudio. Manda siempre el POH/AFM de tu avión y los procedimientos de tu escuela u operador.</p></section>`;
    },
    activar() {
      L = null; pesta = 'listas'; pintar();
      $('#cbPesta').addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        pesta = b.dataset.v; L = null;
        document.querySelectorAll('#cbPesta button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        pintar();
      });
    },
  };
  raiz.AIrGuias = raiz.AIrGuias || {};
  raiz.AIrGuias.cabina = cabina;
})(typeof window !== 'undefined' ? window : globalThis);
