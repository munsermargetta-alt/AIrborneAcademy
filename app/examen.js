/*
 * examen.js — Simulador de examen teórico por licencia y materia (#/examen). PRO.
 *
 * Tres formas de estudiar:
 *   1. PRÁCTICA: eliges materias; cada respuesta se califica al momento con su explicación y referencia.
 *   2. EXAMEN: N preguntas al azar con cronómetro, sin ver respuestas hasta el final (como el real).
 *      Al terminar: calificación, desglose por materia y repaso de lo que fallaste.
 *   3. REPASO: solo las preguntas que "tocan" hoy según tu historial (repetición espaciada).
 *
 * Repetición espaciada (sistema de cajas de Leitner):
 *   Cada pregunta que ves entra a una caja. Si la aciertas sube de caja y vuelve a aparecer más tarde
 *   (1, 3, 7, 14 y 30 días); si la fallas regresa a la caja 1 y aparece mañana. Así repasas justo lo que
 *   se te olvida, no lo que ya dominas.
 *
 * Las preguntas están en banco_preguntas.js (originales de AIrborne, NO reactivos oficiales de la AFAC).
 *
 * Partes:
 *   1. LÓGICA (sin pantalla; pruebas en pruebas_examen.js): azar(), barajar(), armar(), calificar(),
 *      actualizarCaja(), pendientes(), resumenMaterias()
 *   2. ALMACÉN (localStorage 'air_examen')
 *   3. PANTALLA
 */
(function (raiz) {
  'use strict';

  /* ======================= 1. LÓGICA ======================= */

  // Generador de azar con semilla (mulberry32): con la misma semilla da la misma secuencia,
  // lo que permite probar el armado del examen de forma repetible.
  function azar(semilla) {
    let a = semilla >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  // Revuelve una copia del arreglo (Fisher–Yates)
  function barajar(arr, rnd) {
    const a = arr.slice();
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    return a;
  }

  // Días de espera según la caja (caja 1 = mañana, caja 5 = en un mes)
  const INTERVALOS = [0, 1, 3, 7, 14, 30];
  function sumarDias(clave, n) { const [a, m, d] = clave.split('-').map(Number); const f = new Date(a, m - 1, d + n, 12); return `${f.getFullYear()}-${String(f.getMonth() + 1).padStart(2, '0')}-${String(f.getDate()).padStart(2, '0')}`; }

  // Mueve una pregunta de caja según si la acertó
  function actualizarCaja(reg, correcta, hoy) {
    const r = reg ? { ...reg } : { caja: 0, vistas: 0, fallos: 0 };
    r.vistas += 1;
    if (correcta) r.caja = Math.min(5, r.caja + 1);
    else { r.caja = 1; r.fallos += 1; }
    r.proxima = sumarDias(hoy, INTERVALOS[r.caja]);
    return r;
  }

  // Preguntas a repasar hoy: ya vistas y con fecha de repaso vencida; primero las de caja más baja
  function pendientes(preguntas, cajas, hoy) {
    return preguntas.filter((q) => cajas[q.id] && cajas[q.id].proxima <= hoy)
      .sort((x, y) => cajas[x.id].caja - cajas[y.id].caja || (cajas[x.id].proxima < cajas[y.id].proxima ? -1 : 1));
  }

  // Arma la lista de preguntas. Cada una trae el orden revuelto de sus opciones.
  //   op: { lic, mats (lista de materias), n, modo: 'practica'|'examen'|'repaso', cajas, hoy, rnd }
  function armar(banco, op) {
    const filtradas = banco.filter((q) => q.lic.includes(op.lic) && (!op.mats || !op.mats.length || op.mats.includes(q.mat)));
    let lista;
    if (op.modo === 'repaso') {
      lista = pendientes(filtradas, op.cajas || {}, op.hoy);
    } else if (op.modo === 'practica') {
      // Práctica: primero lo que toca repasar, luego lo que nunca has visto, luego lo demás
      const cajas = op.cajas || {}, pend = pendientes(filtradas, cajas, op.hoy), ids = new Set(pend.map((q) => q.id));
      const nuevas = barajar(filtradas.filter((q) => !cajas[q.id]), op.rnd);
      const resto = barajar(filtradas.filter((q) => cajas[q.id] && !ids.has(q.id)), op.rnd);
      lista = [...pend, ...nuevas, ...resto];
    } else {
      lista = barajar(filtradas, op.rnd);   // examen: azar puro, como el real
    }
    return lista.slice(0, op.n).map((q) => ({ q, orden: barajar(q.o.map((_, i) => i), op.rnd) }));
  }

  // Califica. `respuestas[i]` es el índice ORIGINAL de la opción elegida (o null si no contestó).
  function calificar(items, respuestas) {
    const porMateria = {};
    let aciertos = 0;
    items.forEach((it, i) => {
      const bien = respuestas[i] === it.q.c;
      if (bien) aciertos++;
      const m = porMateria[it.q.mat] || (porMateria[it.q.mat] = { a: 0, t: 0 });
      m.t++; if (bien) m.a++;
    });
    return { aciertos, total: items.length, pct: items.length ? Math.round((aciertos / items.length) * 100) : 0, porMateria };
  }

  // Estadística acumulada por materia → % y si es "débil" (al menos 5 respondidas y menos de 70 %)
  function resumenMaterias(acum, nombres) {
    return Object.keys(nombres).map((k) => {
      const m = acum[k] || { a: 0, t: 0 };
      const pct = m.t ? Math.round((m.a / m.t) * 100) : null;
      return { id: k, nombre: nombres[k], a: m.a, t: m.t, pct, debil: m.t >= 5 && pct < 70 };
    });
  }

  const logica = { azar, barajar, armar, calificar, actualizarCaja, pendientes, resumenMaterias, INTERVALOS, sumarDias };
  if (typeof module !== 'undefined') module.exports = logica;
  if (typeof window === 'undefined') return;

  /* ======================= 2. ALMACÉN ======================= */

  const CLAVE = 'air_examen';
  const vacio = () => ({ cajas: {}, mats: {}, historial: [], meta: 80, lic: 'PP' });
  function leer() { try { return Object.assign(vacio(), JSON.parse(localStorage.getItem(CLAVE)) || {}); } catch (e) { return vacio(); } }
  function guardar(e) { try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch (err) { /* sin espacio: seguimos sin guardar */ } }
  const hoyClave = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };

  // Guarda el resultado de UNA respuesta (caja de repaso y estadística de la materia)
  function anotar(q, correcta) {
    const e = leer();
    e.cajas[q.id] = actualizarCaja(e.cajas[q.id], correcta, hoyClave());
    const m = e.mats[q.mat] || (e.mats[q.mat] = { a: 0, t: 0 });
    m.t++; if (correcta) m.a++;
    guardar(e);
  }

  /* ======================= 3. PANTALLA ======================= */

  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const LIC = [['PP', 'Piloto privado'], ['PC', 'Piloto comercial'], ['OOA', 'Oficial de operaciones']];
  const LETRAS = 'ABCD';
  const banco = () => (raiz.AIrBanco ? raiz.AIrBanco.PREGUNTAS : []);
  const nombres = () => (raiz.AIrBanco ? raiz.AIrBanco.MATERIAS : {});

  // Estado de la sesión en curso (solo en memoria)
  let S = null, reloj = null;

  function mmss(seg) { seg = Math.max(0, Math.round(seg)); return `${Math.floor(seg / 60)}:${String(seg % 60).padStart(2, '0')}`; }

  // ---- Pantalla de inicio del simulador ----
  function vistaInicio() {
    const e = leer(), hoy = hoyClave();
    const matsLic = Object.keys(nombres()).filter((k) => banco().some((q) => q.mat === k && q.lic.includes(e.lic)));
    const pend = pendientes(banco().filter((q) => q.lic.includes(e.lic)), e.cajas, hoy).length;
    const res = resumenMaterias(e.mats, nombres()).filter((m) => matsLic.includes(m.id));
    const ult = e.historial.slice(-5).reverse();
    const totalLic = banco().filter((q) => q.lic.includes(e.lic)).length;
    return `<div class="card">
        <h2>¿Para qué licencia estudias?</h2>
        <div class="seg" id="exLic">${LIC.map(([k, t]) => `<button type="button" data-v="${k}" aria-pressed="${k === e.lic}">${t}</button>`).join('')}</div>
        <p class="nota">${totalLic} preguntas disponibles para esta licencia.</p>
      </div>
      <div class="modos">
        <button type="button" class="modo" data-modo="practica"><b>Práctica</b><span>Respuesta y explicación al momento. Ideal para aprender.</span></button>
        <button type="button" class="modo" data-modo="examen"><b>Examen</b><span>Con cronómetro y calificación al final, como el real.</span></button>
        <button type="button" class="modo${pend ? ' urgente' : ''}" data-modo="repaso" ${pend ? '' : 'disabled'}><b>Repaso de hoy${pend ? ` · ${pend}` : ''}</b><span>${pend ? 'Las preguntas que se te están olvidando.' : 'Nada pendiente hoy. ¡Bien!'}</span></button>
      </div>
      <div class="card">
        <h2>Materias</h2>
        <p class="nota">Toca para elegir. Sin ninguna marcada, entran todas.</p>
        <div class="chips" id="exMats">${matsLic.map((k) => `<button type="button" class="chip" data-mat="${k}">${esc(nombres()[k])}</button>`).join('')}</div>
        <div class="dos">
          <div class="campo"><label for="exN">Preguntas</label><select id="exN">${[10, 20, 40, 60].map((n) => `<option value="${n}"${n === 20 ? ' selected' : ''}>${n}</option>`).join('')}</select></div>
          <div class="campo"><label for="exMeta">Mínimo aprobatorio</label><select id="exMeta">${[70, 75, 80, 85, 90].map((n) => `<option value="${n}"${n === e.meta ? ' selected' : ''}>${n} %</option>`).join('')}</select></div>
        </div>
        <p class="nota">Confirma con tu escuela o en la convocatoria de la AFAC el mínimo aprobatorio vigente de tu examen.</p>
      </div>
      <div class="card"><h2>Tu desempeño por materia</h2>
        ${res.some((m) => m.t) ? `<div class="barras">${res.map((m) => `<div class="barra${m.debil ? ' debil' : ''}"><span class="bn">${esc(m.nombre)}${m.debil ? ' · <b>refuérzala</b>' : ''}</span>
          <span class="bt"><i style="width:${m.pct ?? 0}%"></i></span><span class="bp">${m.t ? m.pct + ' %' : '—'}</span></div>`).join('')}</div>
          <p class="nota">Se marca para reforzar una materia con 5 o más respuestas y menos de 70 % de aciertos.</p>`
          : '<p class="nota">Aún no respondes preguntas. Empieza con una práctica corta.</p>'}
      </div>
      ${ult.length ? `<div class="card"><h2>Tus últimos exámenes</h2><div class="tabla"><table><thead><tr><th>Fecha</th><th>Licencia</th><th>Preguntas</th><th>Calificación</th><th>Tiempo</th></tr></thead><tbody>
        ${ult.map((h) => `<tr><td>${esc(h.fecha)}</td><td>${esc(h.lic)}</td><td>${h.n}</td><td><b>${h.pct} %</b> ${h.pct >= h.meta ? '✅' : '❌'}</td><td>${mmss(h.seg)}</td></tr>`).join('')}</tbody></table></div></div>` : ''}`;
  }

  // ---- Una pregunta ----
  function vistaPregunta() {
    const it = S.items[S.i], q = it.q, elegida = S.resp[S.i], revisada = S.modo !== 'examen' && elegida != null;
    const opciones = it.orden.map((orig, k) => {
      let cls = '';
      if (revisada) { if (orig === q.c) cls = ' correcta'; else if (orig === elegida) cls = ' incorrecta'; }
      else if (orig === elegida) cls = ' elegida';
      return `<button type="button" class="opcion${cls}" data-o="${orig}" ${revisada ? 'disabled' : ''}><span class="letra">${LETRAS[k]}</span><span>${esc(q.o[orig])}</span></button>`;
    }).join('');
    const pct = Math.round(((S.i + (elegida != null ? 1 : 0)) / S.items.length) * 100);
    return `<div class="excab">
        <span>${S.modo === 'examen' ? 'Examen' : S.modo === 'repaso' ? 'Repaso' : 'Práctica'} · ${S.i + 1} de ${S.items.length}</span>
        ${S.modo === 'examen' ? `<span class="reloj" id="exReloj" aria-live="off">${mmss(S.limite - (Date.now() - S.inicio) / 1000)}</span>` : `<span>${S.aciertos} ${S.aciertos === 1 ? 'acierto' : 'aciertos'}</span>`}
      </div>
      <div class="progreso-barra"><i style="width:${pct}%"></i></div>
      <div class="card pregunta">
        <p class="matq">${esc(nombres()[q.mat])}</p>
        <h2>${esc(q.p)}</h2>
        <div class="opciones">${opciones}</div>
        ${revisada ? `<div class="${elegida === q.c ? 'ok' : 'error'}"><b>${elegida === q.c ? 'Correcto.' : 'Incorrecto.'}</b> ${esc(q.e)}</div><p class="fuente">Estudia: ${esc(q.ref)}</p>` : ''}
      </div>
      <div class="ejemplos exnav">
        ${S.modo === 'examen' && S.i > 0 ? '<button type="button" class="boton" id="exAnt">‹ Anterior</button>' : ''}
        ${S.modo !== 'examen' && !revisada ? '' : (S.i < S.items.length - 1 ? '<button type="button" class="boton oro" id="exSig">Siguiente ›</button>' : '<button type="button" class="boton oro" id="exFin">Terminar y calificar</button>')}
        ${S.modo === 'examen' && S.i < S.items.length - 1 ? '<button type="button" class="boton" id="exFin">Terminar ya</button>' : ''}
        <button type="button" class="boton enlace" id="exSalir">Salir</button>
      </div>`;
  }

  // ---- Resultado ----
  function vistaResultado(r) {
    const aprobado = r.pct >= S.meta;
    const malas = S.items.map((it, i) => ({ it, r: S.resp[i] })).filter((x) => x.r !== x.it.q.c);
    return `<div class="card resultado ${aprobado ? 'aprobado' : 'reprobado'}">
        <div class="calif"><span>${r.pct}<small>%</small></span></div>
        <div><h2>${aprobado ? '¡Aprobado!' : 'Aún no: sigue practicando'}</h2>
          <p>${r.aciertos} de ${r.total} correctas · mínimo ${S.meta} %${S.modo === 'examen' ? ` · tiempo ${mmss((S.fin - S.inicio) / 1000)}` : ''}</p></div>
      </div>
      <div class="card"><h2>Por materia</h2><div class="barras">${Object.entries(r.porMateria).map(([k, m]) => {
        const p = Math.round((m.a / m.t) * 100);
        return `<div class="barra${p < 70 ? ' debil' : ''}"><span class="bn">${esc(nombres()[k])}</span><span class="bt"><i style="width:${p}%"></i></span><span class="bp">${m.a}/${m.t}</span></div>`;
      }).join('')}</div></div>
      ${malas.length ? `<div class="card"><h2>Repasa lo que fallaste</h2>${malas.map(({ it, r: rr }) => `<details class="repaso"><summary>${esc(it.q.p)}</summary>
        <p>${rr == null ? '<b>Sin responder.</b>' : `Tu respuesta: <s>${esc(it.q.o[rr])}</s>`}<br>Correcta: <b>${esc(it.q.o[it.q.c])}</b></p><p>${esc(it.q.e)}</p><p class="fuente">Estudia: ${esc(it.q.ref)}</p></details>`).join('')}
        <p class="nota">Estas preguntas volverán mañana en tu "Repaso de hoy".</p></div>` : '<div class="ok">Sin errores. Estas preguntas regresarán en unos días para confirmar que no se te olvidan.</div>'}
      <div class="card compartir-res"><h2>Comparte tu avance</h2>
        <p class="nota">Una imagen lista para tu estado de WhatsApp o tu historia de Instagram. No lleva tu nombre ni tu correo.</p>
        <p><button type="button" class="boton oro" id="exCompartir">Compartir mi resultado</button> <span class="nota" id="exCompartirAviso" role="status"></span></p></div>
      <div class="ejemplos"><button type="button" class="boton oro" id="exOtra">Otra ronda</button><button type="button" class="boton" id="exSalir">Volver al simulador</button></div>`;
  }
  // Datos para la tarjeta: calificación, licencia y la mejor materia (con al menos 3 preguntas, para que sea justa)
  function datosTarjeta(r) {
    const mejor = Object.entries(r.porMateria).filter(([, m]) => m.t >= 3)
      .map(([k, m]) => ({ nombre: nombres()[k], pct: Math.round((m.a / m.t) * 100) }))
      .sort((a, b) => b.pct - a.pct)[0] || null;
    return { pct: r.pct, aciertos: r.aciertos, total: r.total, aprobado: r.pct >= S.meta, mejor,
      licNombre: (LIC.find(([k]) => k === S.lic) || [null, S.lic])[1] };
  }

  // ---- Flujo ----
  function pintar(html) { const v = $('#exVista'); if (v) { v.innerHTML = html; conectar(); } }

  function empezar(modo) {
    const e = leer();
    const mats = [...document.querySelectorAll('#exMats .chip.activo')].map((b) => b.dataset.mat);
    const n = modo === 'repaso' ? 60 : Number($('#exN').value);
    e.meta = Number($('#exMeta').value); guardar(e);
    const items = armar(banco(), { lic: e.lic, mats, n, modo, cajas: e.cajas, hoy: hoyClave(), rnd: azar(Date.now() & 0xffffffff) });
    if (!items.length) { pintar(vistaInicio() + '<div class="aviso">No hay preguntas con esa combinación. Elige otras materias.</div>'); return; }
    S = { modo, items, i: 0, resp: new Array(items.length).fill(null), aciertos: 0, inicio: Date.now(), limite: items.length * 72, meta: e.meta, lic: e.lic };
    if (modo === 'examen') {
      // 72 segundos por pregunta; al acabarse, se califica sola
      clearInterval(reloj);
      reloj = setInterval(() => {
        if (!$('#exVista')) { clearInterval(reloj); return; }   // el alumno salió del simulador
        const queda = S.limite - (Date.now() - S.inicio) / 1000, el = $('#exReloj');
        if (el) { el.textContent = mmss(queda); el.classList.toggle('poco', queda < 60); }
        if (queda <= 0) terminar();
      }, 500);
    }
    pintar(vistaPregunta());
  }

  function terminar() {
    clearInterval(reloj); reloj = null;
    if (!S) return;
    S.fin = Date.now();
    const r = calificar(S.items, S.resp);
    if (S.modo === 'examen') {
      // En examen se anota todo al final (en práctica ya se anotó cada respuesta)
      S.items.forEach((it, i) => anotar(it.q, S.resp[i] === it.q.c));
      const e = leer();
      e.historial.push({ fecha: new Date().toLocaleDateString('es-MX', { day: '2-digit', month: 'short' }), lic: S.lic, n: r.total, pct: r.pct, meta: S.meta, seg: Math.round((S.fin - S.inicio) / 1000) });
      e.historial = e.historial.slice(-30); guardar(e);
    }
    if (raiz.AIrProgreso) raiz.AIrProgreso.registrar('examen', { preguntas: S.resp.filter((x) => x != null).length, aciertos: r.aciertos });
    S.r = r; // para la tarjeta de compartir
    pintar(vistaResultado(r));
    window.scrollTo(0, 0);
  }

  function conectar() {
    const v = $('#exVista'); if (!v) return;
    // Inicio
    const lic = $('#exLic');
    if (lic) lic.addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; const e = leer(); e.lic = b.dataset.v; guardar(e); pintar(vistaInicio()); });
    v.querySelectorAll('#exMats .chip').forEach((b) => b.addEventListener('click', () => b.classList.toggle('activo')));
    // Si se llega desde los Apuntes (#/examen?mat=aero), deja preseleccionada esa materia
    const pre = new URLSearchParams(location.hash.split('?')[1] || '').get('mat');
    if (pre) v.querySelectorAll(`#exMats .chip[data-mat="${pre}"]`).forEach((b) => b.classList.add('activo'));
    v.querySelectorAll('.modo').forEach((b) => b.addEventListener('click', () => empezar(b.dataset.modo)));
    // Pregunta
    v.querySelectorAll('.opcion').forEach((b) => b.addEventListener('click', () => {
      const orig = Number(b.dataset.o), it = S.items[S.i];
      S.resp[S.i] = orig;
      if (S.modo !== 'examen') {
        const bien = orig === it.q.c;
        if (bien) S.aciertos++;
        anotar(it.q, bien);
      }
      pintar(vistaPregunta());
    }));
    const sig = $('#exSig'); if (sig) sig.addEventListener('click', () => { S.i++; pintar(vistaPregunta()); window.scrollTo(0, 0); });
    const ant = $('#exAnt'); if (ant) ant.addEventListener('click', () => { S.i--; pintar(vistaPregunta()); });
    // Compartir resultado (tarjeta.js)
    const comp = $('#exCompartir'); if (comp) comp.addEventListener('click', async () => {
      const aviso = $('#exCompartirAviso');
      if (!raiz.AIrTarjeta || !S || !S.r) return;
      comp.disabled = true; aviso.textContent = 'Preparando tu imagen…';
      try {
        const r = await raiz.AIrTarjeta.compartir(datosTarjeta(S.r));
        aviso.textContent = r === 'descargada' ? 'Listo: la imagen se descargó. Súbela a tu estado o historia.' : r === 'compartida' ? '¡Gracias por compartir!' : '';
      } catch (e) { aviso.textContent = 'No se pudo preparar la imagen. Intenta de nuevo.'; }
      comp.disabled = false;
    });
    const fin = $('#exFin'); if (fin) fin.addEventListener('click', () => {
      const sinResp = S.resp.filter((x) => x == null).length;
      if (S.modo === 'examen' && sinResp && !fin.dataset.seguro) { fin.dataset.seguro = '1'; fin.textContent = `Te faltan ${sinResp}. Toca otra vez para calificar`; return; }
      terminar();
    });
    const salir = $('#exSalir'); if (salir) salir.addEventListener('click', () => {
      clearInterval(reloj);
      // Si sales a la mitad de una práctica, lo que respondiste sí cuenta para tu racha
      if (S && S.modo !== 'examen' && !S.fin && raiz.AIrProgreso) { const n = S.resp.filter((x) => x != null).length; if (n) raiz.AIrProgreso.registrar('examen', { preguntas: n, aciertos: S.aciertos }); }
      S = null; pintar(vistaInicio()); window.scrollTo(0, 0);
    });
    const otra = $('#exOtra'); if (otra) otra.addEventListener('click', () => { S = null; pintar(vistaInicio()); window.scrollTo(0, 0); });
  }

  const examen = {
    titulo: 'Simulador de examen',
    resumen: 'Práctica y exámenes cronometrados por licencia y materia, con repaso de lo que fallas.',
    render() {
      return `<section class="calc guia examen"><h1>Simulador de examen</h1>
        <p class="intro">Practica los temas del examen teórico de tu licencia. Las preguntas son originales de AIrborne Academy para estudiar; no son reactivos oficiales de la AFAC.</p>
        <div id="exVista">${vistaInicio()}</div></section>`;
    },
    activar() {
      S = null; clearInterval(reloj);
      // Versión web: si el banco no viene en los archivos, se pide al servidor (contenido.js) antes de empezar
      const C = raiz.AIrContenido;
      if (banco().length || !C || !C.banco) { conectar(); return; }
      const caja = document.getElementById('exVista');
      if (caja) caja.innerHTML = '<p class="nota">Cargando preguntas…</p>';
      C.banco(Object.keys(nombres()))
        .then((lista) => {
          if (raiz.AIrBanco) raiz.AIrBanco.PREGUNTAS.push(...lista);   // queda en memoria mientras la pestaña está abierta
          if (caja && document.body.contains(caja)) { caja.innerHTML = vistaInicio(); conectar(); }
        })
        .catch((e) => { if (caja && document.body.contains(caja)) caja.innerHTML = C.tarjetaError(e); });
    },
  };

  raiz.AIrGuias = raiz.AIrGuias || {};
  raiz.AIrGuias.examen = examen;
})(typeof window !== 'undefined' ? window : globalThis);
