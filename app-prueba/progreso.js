/*
 * progreso.js — Racha de estudio y progreso visible (tarjeta en el inicio y #/progreso).
 *
 * Qué hace:
 *   Cada módulo de estudio (simulador de examen, práctica ATC, checklists…) avisa aquí cuando el alumno
 *   estudia: window.AIrProgreso.registrar('examen', { preguntas: 10, aciertos: 8 }).
 *   Con eso se calcula:
 *     - la RACHA: cuántos días seguidos ha estudiado (si hoy aún no estudia, la racha de ayer sigue viva
 *       hasta medianoche, para no "romperla" a las 8 de la mañana);
 *     - la META DIARIA: preguntas o actividades por día que el alumno elige (por defecto 10);
 *     - el MAPA de las últimas 4 semanas (un cuadrito por día, más oscuro = más estudio).
 *
 * Dónde se guarda: en el propio teléfono (localStorage 'air_progreso'). No sale del equipo.
 * Más adelante se puede sincronizar con la cuenta (Supabase) para no perderlo al cambiar de teléfono.
 *
 * Partes:
 *   1. LÓGICA (sin pantalla; pruebas en pruebas_progreso.js): claveDia(), racha(), resumenDia(), mapa()
 *   2. ALMACÉN: leer/guardar y registrar()
 *   3. PANTALLA: tarjeta del inicio y pantalla #/progreso
 */
(function (raiz) {
  'use strict';

  /* ======================= 1. LÓGICA ======================= */

  // Clave de día en hora LOCAL del alumno ('2026-11-22'). No usamos UTC: estudiar a las 11 p.m. en México
  // debe contar para ese día, no para el siguiente.
  function claveDia(fecha) {
    const d = fecha instanceof Date ? fecha : new Date(fecha);
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  }
  // Suma (o resta) días a una clave, pasando por mediodía para evitar sorpresas con horario de verano
  function sumarDias(clave, n) {
    const [a, m, d] = clave.split('-').map(Number);
    return claveDia(new Date(a, m - 1, d + n, 12));
  }

  // Racha: días seguidos con actividad. `dias` es un objeto { '2026-11-22': {...}, ... }.
  // Si hoy no hay actividad todavía, se cuenta desde ayer (la racha "sigue viva" hasta que acabe el día).
  function racha(dias, hoy) {
    const activo = (k) => Boolean(dias[k] && dias[k].actividades > 0);
    let k = activo(hoy) ? hoy : sumarDias(hoy, -1);
    let n = 0;
    while (activo(k)) { n++; k = sumarDias(k, -1); }
    // La mejor racha de la historia (para el récord personal)
    const claves = Object.keys(dias).filter(activo).sort();
    let mejor = 0, actual = 0, previo = null;
    for (const c of claves) { actual = previo && sumarDias(previo, 1) === c ? actual + 1 : 1; mejor = Math.max(mejor, actual); previo = c; }
    return { actual: n, mejor: Math.max(mejor, n), hoyListo: activo(hoy) };
  }

  // Lo de un día: preguntas, aciertos, actividades y minutos; y si ya cumplió la meta
  function resumenDia(dias, clave, meta) {
    const d = dias[clave] || { actividades: 0, preguntas: 0, aciertos: 0, minutos: 0, modulos: {} };
    const hecho = d.preguntas + (d.actividades - (d.actividadesConPreguntas || 0)); // cada actividad sin preguntas cuenta como 1
    return { ...d, hecho, meta, cumplida: hecho >= meta, pct: Math.min(100, Math.round((hecho / Math.max(1, meta)) * 100)) };
  }

  // Mapa de las últimas `semanas` semanas, terminando hoy: nivel 0–4 según lo estudiado ese día
  function mapa(dias, hoy, meta, semanas = 4) {
    const total = semanas * 7, out = [];
    for (let i = total - 1; i >= 0; i--) {
      const k = sumarDias(hoy, -i), r = resumenDia(dias, k, meta);
      const nivel = r.hecho === 0 ? 0 : r.hecho < meta / 2 ? 1 : r.hecho < meta ? 2 : r.hecho < meta * 2 ? 3 : 4;
      out.push({ dia: k, nivel, hecho: r.hecho });
    }
    return out;
  }

  // Suma una actividad al registro (función pura: recibe el estado y devuelve el nuevo)
  function sumar(estado, modulo, datos, ahora) {
    const k = claveDia(ahora), e = JSON.parse(JSON.stringify(estado));
    const d = e.dias[k] || { actividades: 0, preguntas: 0, aciertos: 0, minutos: 0, modulos: {}, actividadesConPreguntas: 0 };
    d.actividades += 1;
    if (datos && datos.preguntas) { d.preguntas += datos.preguntas; d.aciertos += datos.aciertos || 0; d.actividadesConPreguntas = (d.actividadesConPreguntas || 0) + 1; }
    if (datos && datos.minutos) d.minutos += datos.minutos;
    d.modulos[modulo] = (d.modulos[modulo] || 0) + 1;
    e.dias[k] = d;
    // Solo guardamos ~1 año de días, para que no crezca sin fin
    const limite = sumarDias(k, -400);
    Object.keys(e.dias).forEach((x) => { if (x < limite) delete e.dias[x]; });
    return e;
  }

  const logica = { claveDia, sumarDias, racha, resumenDia, mapa, sumar };
  if (typeof module !== 'undefined') module.exports = logica;
  if (typeof window === 'undefined') return;

  /* ======================= 2. ALMACÉN ======================= */

  const CLAVE = 'air_progreso';
  const vacio = () => ({ meta: 10, dias: {} });
  function leer() { try { return Object.assign(vacio(), JSON.parse(localStorage.getItem(CLAVE)) || {}); } catch (e) { return vacio(); } }
  function guardar(e) { try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch (err) { /* sin espacio o modo privado: no pasa nada */ } }

  // Lo que llaman los demás módulos
  function registrar(modulo, datos) {
    const nuevo = sumar(leer(), modulo, datos, new Date());
    guardar(nuevo);
    return racha(nuevo.dias, claveDia(new Date()));
  }

  /* ======================= 3. PANTALLA ======================= */

  const $ = (s) => document.querySelector(s);
  const NOMBRES = { examen: 'Simulador de examen', atc: 'Frecuencia ATC', cabina: 'Cabina: checklists y callouts', ingles: 'Inglés RTARI', notam: 'NOTAM', ruta: 'Mi ruta', radionav: 'Entrenador de radionavegación' };
  const FLAMA = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 22c4.4 0 7-2.9 7-6.8 0-3.6-2.4-6.3-4.3-8.2-.4 2-1.6 3.4-2.9 3.9.2-3.2-1.2-6.2-3.8-7.9.2 3.3-1.6 5.6-3.2 7.6C3.6 12.1 5 14 5 15.2 5 19.1 7.6 22 12 22z"/></svg>';

  // Tarjeta compacta para el inicio
  function tarjeta() {
    const e = leer(), hoy = claveDia(new Date()), r = racha(e.dias, hoy), d = resumenDia(e.dias, hoy, e.meta);
    const frase = r.actual === 0 ? 'Empieza tu racha hoy: una sesión corta basta.'
      : r.hoyListo ? (d.cumplida ? '¡Meta de hoy cumplida! Así se construye una licencia.' : `Vas ${d.hecho} de ${e.meta}. Un empujón más.`)
        : `Tu racha sigue viva hasta medianoche. Estudia hoy para llevarla a ${r.actual + 1}.`;
    return `<a class="racha" href="#/progreso" aria-label="Tu progreso de estudio">
      <span class="flama${r.hoyListo ? ' viva' : ''}">${FLAMA}</span>
      <span class="racha-txt"><b>${r.actual} ${r.actual === 1 ? 'día' : 'días'}</b> de racha<small>${frase}</small></span>
      <span class="anillo" style="--p:${d.pct}"><span>${d.hecho}/${e.meta}</span></span></a>`;
  }

  const progreso = {
    titulo: 'Tu progreso',
    resumen: 'Racha de estudio, meta diaria y tus últimas cuatro semanas.',
    render() {
      const e = leer(), hoy = claveDia(new Date()), r = racha(e.dias, hoy), m = mapa(e.dias, hoy, e.meta);
      // Totales de los últimos 30 días
      let preg = 0, aci = 0, act = 0; const porModulo = {};
      for (let i = 0; i < 30; i++) {
        const d = e.dias[sumarDias(hoy, -i)]; if (!d) continue;
        preg += d.preguntas; aci += d.aciertos; act += d.actividades;
        Object.entries(d.modulos).forEach(([k, v]) => { porModulo[k] = (porModulo[k] || 0) + v; });
      }
      return `<section class="calc guia"><h1>Tu progreso</h1>
        <p class="intro">Estudiar un poco cada día rinde más que una desvelada antes del examen. Aquí ves tu constancia.</p>
        <div class="big">
          <div class="dato"><div class="k">Racha actual</div><div class="v">${r.actual} <small>${r.actual === 1 ? 'día' : 'días'}</small></div></div>
          <div class="dato"><div class="k">Tu mejor racha</div><div class="v">${r.mejor} <small>días</small></div></div>
          <div class="dato"><div class="k">Preguntas (30 días)</div><div class="v">${preg}</div></div>
          <div class="dato"><div class="k">Aciertos (30 días)</div><div class="v">${preg ? Math.round((aci / preg) * 100) : 0} <small>%</small></div></div>
        </div>
        <div class="card" style="margin-top:16px"><h2>Últimas 4 semanas</h2>
          <div class="mapa" role="img" aria-label="Días estudiados en las últimas cuatro semanas">${m.map((c) => `<span class="n${c.nivel}" title="${c.dia}: ${c.hecho}"></span>`).join('')}</div>
          <p class="nota">Cada cuadro es un día (el último es hoy). Más oscuro = más estudio.</p></div>
        <div class="card" style="margin-top:16px"><h2>Meta diaria</h2>
          <p>Cuenta cada pregunta respondida y cada práctica terminada (una checklist, una frecuencia ATC…).</p>
          <div class="seg" id="metaSeg">${[5, 10, 20, 40].map((n) => `<button type="button" data-v="${n}" aria-pressed="${n === e.meta}">${n} al día</button>`).join('')}</div></div>
        ${Object.keys(porModulo).length ? `<div class="card" style="margin-top:16px"><h2>Lo que más practicas (30 días)</h2><ul>${Object.entries(porModulo).sort((a, b) => b[1] - a[1]).map(([k, v]) => `<li>${NOMBRES[k] || k}: ${v} ${v === 1 ? 'sesión' : 'sesiones'}</li>`).join('')}</ul></div>` : ''}
        <p class="nota">Tu progreso se guarda solo en este teléfono.</p></section>`;
    },
    activar() {
      const s = $('#metaSeg'); if (!s) return;
      s.addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        const e = leer(); e.meta = Number(b.dataset.v); guardar(e);
        s.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      });
    },
  };

  raiz.AIrProgreso = { registrar, tarjeta, leer };
  raiz.AIrGuias = raiz.AIrGuias || {};
  raiz.AIrGuias.progreso = progreso;
})(typeof window !== 'undefined' ? window : globalThis);
