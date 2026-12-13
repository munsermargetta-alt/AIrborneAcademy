/*
 * ruta.js — Mi ruta a la licencia: requisitos AFAC, avance con tu bitácora y vencimientos (#/ruta). PRO.
 *
 * Qué hace:
 *   1. REQUISITOS para expedir tu licencia (piloto privado, piloto comercial u oficial de operaciones),
 *      con el artículo del reglamento de donde sale cada uno. Las horas se calculan solas con la bitácora
 *      de AIrborne; lo demás (documentos, exámenes) lo marcas tú.
 *   2. VENCIMIENTOS: certificado de aptitud psicofísica (médico), licencia y competencia lingüística (la fecha
 *      que trae la constancia; nivel 6 no vence). La app calcula cuándo vence el
 *      médico según su clase y tu edad, te dice cuántos días faltan y genera un recordatorio para tu calendario.
 *   3. REVALIDACIÓN: qué te van a pedir y cuándo puedes iniciar el trámite.
 *
 * Fuentes (textos oficiales; si cambian, manda el texto vigente):
 *   - Reglamento para la Expedición de Permisos, Licencias y Certificados de Capacidad del Personal Técnico
 *     Aeronáutico (versión publicada por la AFAC, 30-ago-2023): arts. 39, 40, 41, 50, 54, 83, 88, 107.
 *   - Reglamento del Sistema de Medicina de Aviación Civil (DOF 02-ago-2023): art. 45 (vigencia del certificado).
 *
 * Partes:
 *   1. DATOS: REQUISITOS, VIGENCIA_MEDICA
 *   2. LÓGICA (sin pantalla; pruebas en pruebas_ruta.js): sumarMeses(), venceMedico(), diasEntre(), estado(),
 *      horasBitacora(), avance(), ics()
 *   3. PANTALLA
 */
(function (raiz) {
  'use strict';

  /* ======================= 1. DATOS ======================= */

  // Clase de certificado médico por licencia y vigencia en meses: [menor de 40, 40 o más]
  const VIGENCIA_MEDICA = { 1: [12, 6], 2: [24, 12], 3: [36, 12] };
  const LICENCIAS = {
    PP: { nombre: 'Piloto privado de ala fija', claseMedica: 2 },
    PC: { nombre: 'Piloto comercial de ala fija', claseMedica: 1 },
    OOA: { nombre: 'Oficial de operaciones de aeronaves', claseMedica: 3 },
  };

  // auto: de qué total de la bitácora sale la hora (ver horasBitacora); meta: horas mínimas
  const REQUISITOS = {
    PP: [
      { t: 'Al menos 40 horas de vuelo registradas y certificadas', art: 'Art. 50, fr. II', auto: 'total', meta: 40 },
      { t: '20 horas de doble mando VFR con instructor', art: 'Art. 50, fr. II, inciso a', auto: 'doble', meta: 20 },
      { t: '5 horas de vuelo solo', art: 'Art. 50, fr. II, inciso b', auto: 'solo', meta: 5 },
      { t: '5 horas de travesía, con una ruta de al menos 270 km (150 NM) y aterrizajes en dos puntos distintos', art: 'Art. 50, fr. II, inciso c', auto: 'travesia', meta: 5 },
      { t: '5 horas dentro de los dos meses previos a tu solicitud', art: 'Art. 50, fr. II, inciso d', auto: 'ultimos60', meta: 5 },
      { t: 'Permiso de formación vigente (pide educación media superior)', art: 'Art. 25' },
      { t: 'Certificado de aptitud psicofísica Clase 2 vigente', art: 'Art. 4, fr. II' },
      { t: 'Exámenes teórico y práctico aprobados', art: 'Requisitos AFAC' },
      { t: 'Bitácora de vuelo certificada', art: 'Art. 50' },
      { t: 'Comprobante de pago de derechos', art: 'Ley Federal de Derechos' },
    ],
    PC: [
      { t: 'Ser mayor de 18 años', art: 'Art. 54, fr. I' },
      { t: 'Licencia de piloto privado con capacidad de radiotelefonista (RTAR)', art: 'Art. 54, fr. II' },
      { t: 'Título y cédula profesional de piloto (o constancia de trámite)', art: 'Art. 54, fr. IV' },
      { t: '180 horas de vuelo de instrucción', art: 'Art. 54, fr. V', auto: 'total', meta: 180 },
      { t: '100 horas como piloto al mando, incluidas 20 de travesía (con un vuelo de al menos 540 km / 300 NM y dos aterrizajes)', art: 'Art. 54, fr. V, inciso a', auto: 'pic', meta: 100 },
      { t: '20 horas de vuelo solo', art: 'Art. 54, fr. V, inciso b', auto: 'solo', meta: 20 },
      { t: '50 horas en entrenador básico de vuelo por instrumentos, con 15 de vuelo real IFR y al menos 10 aterrizajes', art: 'Art. 54, fr. V, inciso c', auto: 'ifr', meta: 15 },
      { t: '5 horas de vuelo nocturno de doble mando, con 5 despegues y 5 aterrizajes como piloto al mando', art: 'Art. 54, fr. V, inciso f', auto: 'nocturno', meta: 5 },
      { t: '10 horas de vuelo real en multimotor de doble mando', art: 'Art. 54, fr. V, inciso g' },
      { t: '10 horas dentro de los dos meses previos a tu solicitud', art: 'Art. 54, fr. V, inciso i', auto: 'ultimos60', meta: 10 },
      { t: 'Certificado de aptitud psicofísica Clase 1 vigente', art: 'Art. 4, fr. II' },
      { t: 'Examen de competencia lingüística (RTARI) y exámenes AFAC aprobados', art: 'Requisitos AFAC' },
    ],
    OOA: [
      { t: 'Ser mayor de 18 años', art: 'Art. 88, fr. I' },
      { t: 'Curso teórico-práctico de oficial de operaciones de aeronaves, con capacidad de radiotelefonista (RTAR)', art: 'Art. 88, fr. II' },
      { t: '240 horas de práctica en una oficina de despacho autorizada, en un máximo de 3 meses (plan operacional, plan de vuelo y procedimientos de emergencia)', art: 'Art. 88, fr. III' },
      { t: 'Certificado de estudios expedido dentro de los dos meses anteriores a la solicitud', art: 'Art. 88, fr. III' },
      { t: 'Exámenes teórico-prácticos aprobados', art: 'Art. 88, fr. IV' },
      { t: 'Certificado de aptitud psicofísica vigente', art: 'Art. 4' },
    ],
  };
  const REVALIDACION = {
    PP: ['La licencia de piloto se otorga por 3 años (arts. 39 y 42).', 'Puedes iniciar el trámite desde 30 días naturales antes del vencimiento (art. 40).', 'Al menos 3 horas de vuelo en los últimos dos meses de vigencia (art. 41, fr. II, inciso e).', 'Certificado de aptitud psicofísica vigente (art. 41, fr. II, inciso b).'],
    PC: ['La licencia de piloto se otorga por 3 años (arts. 39 y 42).', 'Puedes iniciar el trámite desde 30 días naturales antes del vencimiento (art. 40).', '10 horas en los últimos dos meses o 100 en el último semestre; de ellas, 2 en instrumentos y 2 en multimotor (art. 41, fr. II, inciso g).', 'Certificado de aptitud psicofísica vigente (art. 41, fr. II, inciso b).'],
    OOA: ['Vigencia de 36 meses para el personal de tierra (art. 107, fr. II).', 'Presenta la solicitud 30 días hábiles antes del vencimiento (art. 83).', 'Curso anual reconocido aprobado durante la vigencia, por cada capacidad inscrita (arts. 83 y 109).', 'Certificado de aptitud psicofísica vigente y comprobante de pago de derechos (art. 83).'],
  };

  /* ======================= 2. LÓGICA ======================= */

  const clave = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const aFecha = (k) => { const [a, m, d] = String(k).split('-').map(Number); return new Date(a, m - 1, d, 12); };

  // Suma meses a una fecha 'AAAA-MM-DD'; si el día no existe (31 de febrero), usa el último día del mes
  function sumarMeses(k, meses) {
    const [a, m, d] = k.split('-').map(Number);
    const ultimo = new Date(a, m - 1 + meses + 1, 0, 12).getDate();
    return clave(new Date(a, m - 1 + meses, Math.min(d, ultimo), 12));
  }
  // Vencimiento del certificado médico: fecha del examen + vigencia de su clase según la edad
  function venceMedico(fechaExamen, claseMedica, cuarentaOMas) {
    const v = VIGENCIA_MEDICA[claseMedica]; if (!v || !fechaExamen) return null;
    return sumarMeses(fechaExamen, cuarentaOMas ? v[1] : v[0]);
  }
  const diasEntre = (desde, hasta) => Math.round((aFecha(hasta) - aFecha(desde)) / 86400000);
  // Semáforo de un vencimiento
  function estado(dias) {
    if (dias == null) return { k: 'sin', t: 'Sin dato' };
    if (dias < 0) return { k: 'vencido', t: `Vencido hace ${-dias} ${dias === -1 ? 'día' : 'días'}` };
    if (dias <= 30) return { k: 'urgente', t: `Vence en ${dias} ${dias === 1 ? 'día' : 'días'}` };
    if (dias <= 90) return { k: 'pronto', t: `Vence en ${dias} días` };
    return { k: 'ok', t: `Vigente: faltan ${dias} días` };
  }

  // Totales de la bitácora de AIrborne (horas). Cada vuelo tiene UN tipo; el simulador no cuenta como vuelo real.
  function horasBitacora(lista, hoy, calcular) {
    const h = { total: 0, doble: 0, solo: 0, pic: 0, travesia: 0, nocturno: 0, ifr: 0, sim: 0, ultimos60: 0 };
    const limite = clave(new Date(aFecha(hoy).getTime() - 60 * 86400000));
    (lista || []).forEach((v) => {
      const c = calcular(v), horas = (c.bloque || 0) / 60, tipo = v.tipoVuelo || '';
      if (/Simulador/i.test(tipo)) { h.sim += horas; return; }
      h.total += horas;
      if (/Doble mando/i.test(tipo)) h.doble += horas;
      if (/^Solo/i.test(tipo)) { h.solo += horas; h.pic += horas; }
      if (/Piloto al mando/i.test(tipo)) h.pic += horas;
      if (/Travesía/i.test(tipo)) h.travesia += horas;
      if (/Nocturno/i.test(tipo)) h.nocturno += horas;
      if (/Instrumentos/i.test(tipo)) h.ifr += horas;
      if (v.fecha && v.fecha >= limite && v.fecha <= hoy) h.ultimos60 += horas;
    });
    Object.keys(h).forEach((k) => { h[k] = Math.round(h[k] * 10) / 10; });
    return h;
  }

  // Avance de cada requisito: automático (horas) o manual (marcado por el alumno)
  function avance(lic, horas, marcas) {
    return REQUISITOS[lic].map((r, i) => {
      if (r.auto) { const v = horas[r.auto] || 0; return { ...r, i, valor: v, pct: Math.min(100, Math.round((v / r.meta) * 100)), listo: v >= r.meta }; }
      const listo = Boolean(marcas && marcas[`${lic}-${i}`]);
      return { ...r, i, listo, pct: listo ? 100 : 0 };
    });
  }

  // Archivo de calendario (.ics) con recordatorios 30 y 7 días antes, compatible con Google, Apple y Outlook
  function ics(eventos, ahora = new Date()) {
    // En los archivos .ics la coma, el punto y coma y la diagonal invertida se escriben "escapados"
    const txt = (t) => String(t || '').replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
    const sello = ahora.toISOString().replace(/[-:]/g, '').replace(/\.\d{3}/, '');
    const lineas = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//AIrborne Academy//Mi ruta//ES', 'CALSCALE:GREGORIAN'];
    eventos.forEach((e, i) => {
      const dia = e.fecha.replace(/-/g, ''), sig = clave(new Date(aFecha(e.fecha).getTime() + 86400000)).replace(/-/g, '');
      lineas.push('BEGIN:VEVENT', `UID:airborne-${dia}-${i}@airborneacademy.app`, `DTSTAMP:${sello}`, `DTSTART;VALUE=DATE:${dia}`, `DTEND;VALUE=DATE:${sig}`,
        `SUMMARY:${txt(e.titulo)}`, `DESCRIPTION:${txt(e.nota)}`,
        'BEGIN:VALARM', 'TRIGGER:-P30D', 'ACTION:DISPLAY', `DESCRIPTION:Faltan 30 días: ${txt(e.titulo)}`, 'END:VALARM',
        'BEGIN:VALARM', 'TRIGGER:-P7D', 'ACTION:DISPLAY', `DESCRIPTION:Faltan 7 días: ${txt(e.titulo)}`, 'END:VALARM', 'END:VEVENT');
    });
    lineas.push('END:VCALENDAR');
    return lineas.join('\r\n');
  }

  const logica = { LICENCIAS, REQUISITOS, REVALIDACION, VIGENCIA_MEDICA, sumarMeses, venceMedico, diasEntre, estado, horasBitacora, avance, ics };
  if (typeof module !== 'undefined') module.exports = logica;
  if (typeof window === 'undefined') return;

  /* ======================= 3. PANTALLA ======================= */

  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const CLAVE = 'air_ruta';
  const vacio = () => ({ lic: 'PP', marcas: {}, medico: '', cuarenta: false, licencia: '', idioma: '', nivel6: false });
  function leer() { try { return Object.assign(vacio(), JSON.parse(localStorage.getItem(CLAVE)) || {}); } catch (e) { return vacio(); } }
  function guardar(e) { try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch (err) { /* sin espacio */ } }
  function bitacora() { try { return JSON.parse(localStorage.getItem('air_bitacora') || '[]'); } catch (e) { return []; } }
  const fechaBonita = (k) => (k ? aFecha(k).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric' }) : '—');

  function pintar() {
    const e = leer(), hoy = clave(new Date()), lic = LICENCIAS[e.lic];
    const calcular = raiz.AIrBitacora ? raiz.AIrBitacora.calcularVuelo : () => ({ bloque: 0 });
    const vuelos = bitacora(), horas = horasBitacora(vuelos, hoy, calcular), av = avance(e.lic, horas, e.marcas);
    const hechos = av.filter((r) => r.listo).length;
    const vm = venceMedico(e.medico, lic.claseMedica, e.cuarenta), em = estado(vm ? diasEntre(hoy, vm) : null), el = estado(e.licencia ? diasEntre(hoy, e.licencia) : null);
    // Competencia lingüística: se usa la fecha que trae la constancia (la app no supone vigencias); nivel 6 no vence
    const ei = e.nivel6 ? { k: 'ok', t: 'Nivel 6: no requiere reevaluación' } : estado(e.idioma ? diasEntre(hoy, e.idioma) : null);
    $('#rtVista').innerHTML = `
      <div class="seg" id="rtLic">${Object.entries(LICENCIAS).map(([k, x]) => `<button type="button" data-v="${k}" aria-pressed="${k === e.lic}">${k === 'OOA' ? 'Oficial de operaciones' : x.nombre.replace(' de ala fija', '')}</button>`).join('')}</div>
      <div class="card" style="margin-top:14px"><h2>Tus vencimientos</h2>
        <div class="dos">
          <div class="campo"><label for="rtMed">Fecha de tu último examen médico</label><input id="rtMed" type="date" value="${esc(e.medico)}"></div>
          <div class="campo"><label for="rtLicV">Vencimiento de tu licencia</label><input id="rtLicV" type="date" value="${esc(e.licencia)}"></div>
          <div class="campo"><label for="rtIdi">Vencimiento de tu competencia lingüística (inglés OACI)</label><input id="rtIdi" type="date" value="${esc(e.idioma)}" ${e.nivel6 ? 'disabled' : ''}></div>
        </div>
        <label class="consent"><input type="checkbox" id="rtNivel6" ${e.nivel6 ? 'checked' : ''}><span>Mi competencia lingüística es nivel 6 (no vence)</span></label>
        <label class="consent"><input type="checkbox" id="rtCuarenta" ${e.cuarenta ? 'checked' : ''}><span>Tenía 40 años o más cuando hice el examen médico</span></label>
        <div class="vencimientos">
          <div class="venc ${em.k}"><span>Certificado médico (Clase ${lic.claseMedica})</span><b>${vm ? fechaBonita(vm) : '—'}</b><small>${esc(em.t)}</small></div>
          <div class="venc ${el.k}"><span>Licencia</span><b>${e.licencia ? fechaBonita(e.licencia) : '—'}</b><small>${esc(el.t)}</small></div>
          <div class="venc ${ei.k}"><span>Competencia lingüística</span><b>${e.nivel6 ? 'Nivel 6' : e.idioma ? fechaBonita(e.idioma) : '—'}</b><small>${esc(ei.t)}</small></div>
        </div>
        ${(vm || e.licencia || (e.idioma && !e.nivel6)) ? '<div class="ejemplos"><button type="button" class="boton oro" id="rtIcs">📅 Agregar recordatorios a mi calendario</button></div><p class="nota">Descarga un archivo de calendario con avisos 30 y 7 días antes. Ábrelo en tu teléfono para agregarlo.</p>' : ''}
        <p class="nota">Vigencia del certificado: Clase 1, 12 meses (6 desde los 40 años); Clase 2, 24 meses (12 desde los 40); Clase 3, 36 meses (12 desde los 40). Si tu médico examinador indicó otra, manda la de tu certificado. Competencia lingüística: escribe la fecha que trae tu constancia. Como referencia, la OACI (Anexo 1) recomienda reevaluar el nivel 4 al menos cada 3 años y el nivel 5 cada 6; el nivel 6 ya no se reevalúa.</p>
      </div>
      <div class="card"><h2>Requisitos para tu licencia de ${esc(lic.nombre.toLowerCase())}</h2>
        <div class="progreso-barra grande"><i style="width:${Math.round((hechos / av.length) * 100)}%"></i></div>
        <p class="nota">${hechos} de ${av.length} listos. ${vuelos.length ? `Las horas salen de tu bitácora de AIrborne (${vuelos.length} ${vuelos.length === 1 ? 'vuelo' : 'vuelos'}).` : 'Registra tus vuelos en la <a href="#/bitacora">bitácora</a> y las horas se calculan solas.'}</p>
        <ul class="requisitos">${av.map((r) => `<li class="${r.listo ? 'listo' : ''}">
          ${r.auto ? `<span class="marca">${r.listo ? '✓' : ''}</span>` : `<label class="marca-man"><input type="checkbox" data-req="${e.lic}-${r.i}" ${r.listo ? 'checked' : ''}></label>`}
          <div><p>${esc(r.t)}</p>${r.auto ? `<div class="bt"><i style="width:${r.pct}%"></i></div><small>${r.valor} de ${r.meta} h</small>` : ''}<small class="art">${esc(r.art)}</small></div></li>`).join('')}</ul>
        ${e.lic !== 'OOA' ? '<p class="nota">En la bitácora cada vuelo tiene un solo tipo. Si un vuelo fue, por ejemplo, de travesía y nocturno a la vez, confirma tus totales con tu bitácora certificada.</p>' : ''}
      </div>
      <div class="card"><h2>Para revalidar</h2><ul>${REVALIDACION[e.lic].map((t) => `<li>${esc(t)}</li>`).join('')}</ul></div>
      <p class="fuente">Fuentes: Reglamento para la Expedición de Permisos, Licencias y Certificados de Capacidad del Personal Técnico Aeronáutico (versión AFAC del 30-ago-2023) y Reglamento del Sistema de Medicina de Aviación Civil (DOF 02-ago-2023), art. 45. Esta guía te orienta; la AFAC tiene la última palabra y los requisitos pueden cambiar.</p>`;
    conectar();
  }

  function conectar() {
    $('#rtLic').addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; const e = leer(); e.lic = b.dataset.v; guardar(e); pintar(); });
    const cambio = () => { const e = leer(); e.medico = $('#rtMed').value; e.licencia = $('#rtLicV').value; e.idioma = $('#rtIdi').value; e.nivel6 = $('#rtNivel6').checked; e.cuarenta = $('#rtCuarenta').checked; guardar(e); pintar(); };
    ['#rtMed', '#rtLicV', '#rtIdi', '#rtNivel6', '#rtCuarenta'].forEach((s) => $(s).addEventListener('change', cambio));
    document.querySelectorAll('[data-req]').forEach((c) => c.addEventListener('change', () => { const e = leer(); e.marcas[c.dataset.req] = c.checked; guardar(e); pintar(); }));
    const b = $('#rtIcs');
    if (b) b.addEventListener('click', () => {
      const e = leer(), lic = LICENCIAS[e.lic], vm = venceMedico(e.medico, lic.claseMedica, e.cuarenta), ev = [];
      if (vm) ev.push({ fecha: vm, titulo: `Vence mi certificado médico (Clase ${lic.claseMedica})`, nota: 'Agenda tu examen con un médico examinador designado por la AFAC.' });
      if (e.licencia) ev.push({ fecha: e.licencia, titulo: `Vence mi licencia de ${lic.nombre.toLowerCase()}`, nota: 'La revalidación se puede iniciar desde 30 días antes del vencimiento.' });
      if (e.idioma && !e.nivel6) ev.push({ fecha: e.idioma, titulo: 'Vence mi competencia lingüística (inglés OACI)', nota: 'Agenda tu evaluación con anticipación.' });
      const url = URL.createObjectURL(new Blob([ics(ev)], { type: 'text/calendar' }));
      const a = document.createElement('a'); a.href = url; a.download = 'airborne-vencimientos.ics'; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
      if (raiz.AIrProgreso) raiz.AIrProgreso.registrar('ruta');
    });
  }

  const ruta = {
    titulo: 'Mi ruta a la licencia',
    resumen: 'Requisitos AFAC con tu avance de horas, vencimientos del médico y la licencia, y cómo revalidar.',
    render() {
      return `<section class="calc guia examen"><h1>Mi ruta a la licencia</h1>
        <p class="intro">Saber exactamente qué te pide el reglamento te protege: sabes cuánto te falta, qué te deben certificar y cuándo renovar.</p>
        <div id="rtVista"></div></section>`;
    },
    activar() { pintar(); },
  };
  raiz.AIrGuias = raiz.AIrGuias || {};
  raiz.AIrGuias.ruta = ruta;
})(typeof window !== 'undefined' ? window : globalThis);
