/*
 * navlog.js — Planeador de ruta VFR (#/navlog). PRO.
 * La pantalla: mapa para trazar la ruta, datos del avión y la bitácora de navegación (navlog) completa,
 * lista para imprimir o pasar al plan de vuelo OACI. Las cuentas las hace navlog_calc.js (window.AIrNavlog).
 *
 * Partes:
 *   1. DATOS: carga perezosa de navlog_datos.js (aeródromos, VOR/NDB, contornos y WMM) e índice de búsqueda.
 *   2. ESTADO: la ruta y los datos del avión, guardados en este dispositivo (localStorage 'air_navlog').
 *   3. MAPA: SVG propio, sin servicios externos (funciona sin internet). Arrastrar = mover; rueda o pellizco = zoom;
 *            tocar = agregar el aeródromo o radioayuda más cercano, o un punto libre (coordenada).
 *   4. RESULTADO: resumen, perfil vertical, tabla del navlog, regla semicircular y avisos.
 *   5. ACCIONES: imprimir, pasar al plan de vuelo, borrar.
 */
(function (raiz) {
  'use strict';
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const N = () => raiz.AIrNavlog;
  const GUARDA = 'air_navlog';

  /* ---------- 1. DATOS ---------- */
  let datos = null, carga = null;
  function cargarDatos() {
    if (datos) return Promise.resolve(datos);
    if (carga) return carga;
    carga = new Promise((ok, mal) => {
      const listo = () => { datos = prepararIndice(raiz.AIrNavlogDatos); ok(datos); };
      if (raiz.AIrNavlogDatos) return listo();
      const s = document.createElement('script');
      s.src = 'navlog_datos.js';
      s.onload = () => (raiz.AIrNavlogDatos ? listo() : mal(new Error('sin datos')));
      s.onerror = () => { carga = null; mal(new Error('sin conexión')); };
      document.head.appendChild(s);
    });
    return carga;
  }
  // Terreno (navlog_terreno.js): rejilla de elevación MÁXIMA por celda de 1′. Es opcional: si no está (o no hay
  // conexión), el navlog funciona igual y solo dice que no pudo revisar el relieve.
  let terreno = null, cargaTerreno = null;
  function cargarTerreno() {
    if (terreno) return Promise.resolve(terreno);
    if (cargaTerreno) return cargaTerreno;
    cargaTerreno = new Promise((ok) => {
      const listo = () => descomprimir(raiz.AIrNavlogTerreno).then((t) => { terreno = t; ok(t); }).catch(() => ok(null));
      if (raiz.AIrNavlogTerreno) return listo();
      const s = document.createElement('script');
      s.src = 'navlog_terreno.js';
      s.onload = () => (raiz.AIrNavlogTerreno ? listo() : ok(null));
      s.onerror = () => { cargaTerreno = null; ok(null); };
      document.head.appendChild(s);
    });
    return cargaTerreno;
  }
  // La rejilla viene comprimida con gzip (base64): el navegador la abre con DecompressionStream
  async function descomprimir(M) {
    if (M.formato !== 'u8-cientos-gzip') return N().decodificarRejilla(M);
    const bin = atob(M.b64), bytes = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) bytes[k] = bin.charCodeAt(k);
    const flujo = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
    const u8 = new Uint8Array(await new Response(flujo).arrayBuffer());
    return N().rejillaDesdeCientos(M, u8);
  }
  // Convierte los renglones compactos del archivo de datos en objetos y arma índices por código
  function prepararIndice(D) {
    const aer = D.aeropuertos.map(([id, nombre, ciudad, lat, lon, elev, rango]) => ({ id, nombre, ciudad, lat, lon, elev, rango, tipo: 'aeródromo' }));
    const nav = D.radioayudas.map(([id, nombre, tipo, frec, lat, lon]) => ({ id, nombre, tipo, frec, lat, lon, elev: null, rango: 2 }));
    const porId = {};
    for (const a of aer) porId[a.id] = porId[a.id] || a;
    const navPorId = {};
    for (const v of nav) (navPorId[v.id] = navPorId[v.id] || []).push(v);
    return { D, aer, nav, porId, navPorId };
  }
  // Busca un texto de la ruta: código de aeródromo, identificador de VOR/NDB o coordenada.
  // `cerca` sirve para elegir entre dos radioayudas con el mismo identificador (se toma la más cercana al punto anterior).
  function resolver(txt, cerca) {
    const t = String(txt).trim().toUpperCase();
    if (!t || t === 'DCT') return null;
    if (datos.porId[t]) return { ...datos.porId[t] };
    const vs = datos.navPorId[t];
    if (vs) {
      const v = cerca ? vs.slice().sort((a, b) => N().distancia(a, cerca) - N().distancia(b, cerca))[0] : vs[0];
      return { ...v };
    }
    const c = N().leerCoord(t);
    if (c) return { id: N().coordOACI(c.lat, c.lon), nombre: 'Punto por coordenadas', lat: c.lat, lon: c.lon, elev: null, tipo: 'punto' };
    return { error: t };
  }

  /* ---------- 2. ESTADO ---------- */
  // Valores de EJEMPLO para estudiar. Cada avión real cambia con peso, altitud y temperatura: manda el POH.
  const AVIONES = {
    c152: { nombre: 'Cessna 152', tasAscenso: 70, roc: 400, consumoAscenso: 7, tasCrucero: 95, consumoCrucero: 5.5, tasDescenso: 100, rod: 500, consumoDescenso: 4.5 },
    c172: { nombre: 'Cessna 172', tasAscenso: 75, roc: 450, consumoAscenso: 11, tasCrucero: 112, consumoCrucero: 8.5, tasDescenso: 115, rod: 500, consumoDescenso: 6 },
    pa28: { nombre: 'Piper PA-28-161', tasAscenso: 78, roc: 400, consumoAscenso: 10, tasCrucero: 108, consumoCrucero: 8, tasDescenso: 112, rod: 500, consumoDescenso: 6 },
  };
  const CAMPOS_AVION = [
    ['tasAscenso', 'TAS de ascenso', 'kt'], ['roc', 'Régimen de ascenso', 'ft/min'], ['consumoAscenso', 'Consumo en ascenso', '/h'],
    ['tasCrucero', 'TAS de crucero', 'kt'], ['consumoCrucero', 'Consumo en crucero', '/h'],
    ['tasDescenso', 'TAS de descenso', 'kt'], ['rod', 'Régimen de descenso', 'ft/min'], ['consumoDescenso', 'Consumo en descenso', '/h'],
  ];
  const hoy = () => new Date().toISOString().slice(0, 10);
  const inicial = () => ({ puntos: [], modelo: 'c172', avion: { ...AVIONES.c172 }, crucero: 10500, vDir: 250, vVel: 15, rodaje: 1.5, reservaMin: 45, unidad: 'gal', fecha: hoy(), vista: null });
  let S = inicial();
  const leer = () => { try { return JSON.parse(localStorage.getItem(GUARDA) || 'null'); } catch (e) { return null; } };
  const guardar = () => { try { localStorage.setItem(GUARDA, JSON.stringify(S)); } catch (e) { /* sin almacenamiento */ } };

  /* ---------- 3. MAPA ---------- */
  const LAT0 = 23;                                   // latitud de referencia de la proyección (centro de México)
  const KX = Math.cos((LAT0 * Math.PI) / 180);
  const px = (lon) => lon * KX, py = (lat) => -lat;  // proyección equirectangular: x = lon·cos(23°), y = −lat
  const lonDe = (x) => x / KX, latDe = (y) => -y;
  let vb = null;                                     // caja visible {x, y, w, h} en unidades del mapa

  function vistaInicial() {
    const P = S.puntos;
    if (P.length >= 2) {
      const xs = P.map((p) => px(p.lon)), ys = P.map((p) => py(p.lat));
      const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
      const m = Math.max(x1 - x0, y1 - y0) * 0.25 + 0.3;
      return { x: x0 - m, y: y0 - m, w: x1 - x0 + 2 * m, h: y1 - y0 + 2 * m };
    }
    const [l0, l1, a0, a1] = datos.D.recuadro;
    return { x: px(l0), y: py(a1), w: px(l1) - px(l0), h: a1 - a0 };
  }
  const camino = (lineas) => lineas.map((l) => 'M' + l.map(([lo, la]) => `${px(lo).toFixed(3)} ${py(la).toFixed(3)}`).join('L')).join('');
  let capaFija = '';   // contornos: se arman una vez
  function dibujarMapa() {
    const svg = $('#nvMapa'); if (!svg || !datos) return;
    const caja = svg.getBoundingClientRect();
    // Ajusta la caja para que respete la proporción de la pantalla (sin deformar)
    const asp = caja.width / Math.max(1, caja.height);
    if (vb.w / vb.h > asp) { const h = vb.w / asp; vb.y -= (h - vb.h) / 2; vb.h = h; } else { const w = vb.h * asp; vb.x -= (w - vb.w) / 2; vb.w = w; }
    svg.setAttribute('viewBox', `${vb.x} ${vb.y} ${vb.w} ${vb.h}`);
    const u = vb.w / Math.max(1, caja.width);         // 1 píxel de pantalla en unidades del mapa
    if (!capaFija) capaFija = `<path class="nv-est" d="${camino(datos.D.estados)}"/><path class="nv-pais" d="${camino(datos.D.paises)}"/>`;
    const enVista = (p) => px(p.lon) > vb.x - 0.2 && px(p.lon) < vb.x + vb.w + 0.2 && py(p.lat) > vb.y - 0.2 && py(p.lat) < vb.y + vb.h + 0.2;
    const zoomCerca = vb.w < 7, zoomMuy = vb.w < 1.2;   // de cerca se ven los aeródromos chicos; sus nombres, solo muy de cerca
    let marcas = '';
    const enRuta = new Set(S.puntos.map((p) => p.id));
    for (const a of datos.aer) {
      if (!enVista(a) || (a.rango === 1 && !zoomCerca)) continue;
      const r = (a.rango === 3 ? 5 : a.rango === 2 ? 4 : 2.6) * u;
      marcas += `<circle class="nv-aer r${a.rango}" cx="${px(a.lon)}" cy="${py(a.lat)}" r="${r}"/>`;
      if ((a.rango >= 2 || zoomMuy) && !enRuta.has(a.id)) marcas += `<text class="nv-et" x="${px(a.lon) + 7 * u}" y="${py(a.lat) + 4 * u}" font-size="${11 * u}">${esc(a.id)}</text>`;
    }
    for (const v of datos.nav) {
      if (!enVista(v)) continue;
      const s = 6 * u, x = px(v.lon), y = py(v.lat);
      marcas += v.tipo === 'NDB'
        ? `<circle class="nv-ndb" cx="${x}" cy="${y}" r="${s * 0.7}"/>`
        : `<path class="nv-vor" d="M${x - s} ${y}L${x - s / 2} ${y - s * 0.87}L${x + s / 2} ${y - s * 0.87}L${x + s} ${y}L${x + s / 2} ${y + s * 0.87}L${x - s / 2} ${y + s * 0.87}Z"/>`;
      if (zoomCerca && !enRuta.has(v.id)) marcas += `<text class="nv-et nv-etv" x="${x + 8 * u}" y="${y - 6 * u}" font-size="${10.5 * u}">${esc(v.id)} ${esc(v.frec)}</text>`;
    }
    // La ruta, con TOC y TOD si ya hay cálculo
    let ruta = '';
    const P = S.puntos;
    if (P.length) {
      ruta += `<polyline class="nv-ruta" stroke-width="${3.5 * u}" points="${P.map((p) => `${px(p.lon)},${py(p.lat)}`).join(' ')}"/>`;
      P.forEach((p, i) => {
        ruta += `<circle class="nv-pt" cx="${px(p.lon)}" cy="${py(p.lat)}" r="${6 * u}" stroke-width="${2 * u}"/>`;
        ruta += `<text class="nv-etr" x="${px(p.lon) + 9 * u}" y="${py(p.lat) - 8 * u}" font-size="${13 * u}" stroke-width="${3 * u}">${i + 1}. ${esc(p.id)}</text>`;
      });
      if (ultimo && !ultimo.error) {
        for (const r of ultimo.renglones) {
          if (r.hasta !== 'TOC' && r.hasta !== 'TOD') continue;
          const x = px(r.posFin.lon), y = py(r.posFin.lat);
          ruta += `<rect class="nv-tx" x="${x - 5 * u}" y="${y - 5 * u}" width="${10 * u}" height="${10 * u}" transform="rotate(45 ${x} ${y})"/><text class="nv-etr" x="${x + 9 * u}" y="${y + 14 * u}" font-size="${11.5 * u}" stroke-width="${3 * u}">${r.hasta}</text>`;
        }
      }
    }
    svg.innerHTML = `<rect class="nv-fondo" x="${vb.x - vb.w}" y="${vb.y - vb.h}" width="${vb.w * 3}" height="${vb.h * 3}"/><g stroke-width="${u}">${capaFija}</g>${marcas}${ruta}`;
  }

  // Interacción: arrastrar, rueda, pellizco y toque
  function activarMapa() {
    const svg = $('#nvMapa');
    const punteros = new Map();
    let inicio = null, movido = 0, pellizco = null;
    const aMapa = (cx, cy) => { const c = svg.getBoundingClientRect(); return { x: vb.x + ((cx - c.left) / c.width) * vb.w, y: vb.y + ((cy - c.top) / c.height) * vb.h }; };
    const zoom = (f, cx, cy) => {
      const p = aMapa(cx, cy);
      const w = Math.min(60, Math.max(0.15, vb.w * f)), k = w / vb.w;
      vb = { x: p.x - (p.x - vb.x) * k, y: p.y - (p.y - vb.y) * k, w, h: vb.h * k };
      dibujarMapa();
    };
    svg.addEventListener('wheel', (e) => { e.preventDefault(); zoom(e.deltaY > 0 ? 1.25 : 0.8, e.clientX, e.clientY); }, { passive: false });
    svg.addEventListener('pointerdown', (e) => {
      svg.setPointerCapture(e.pointerId);
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (punteros.size === 1) { inicio = { x: e.clientX, y: e.clientY, vb: { ...vb } }; movido = 0; }
      if (punteros.size === 2) { const [a, b] = [...punteros.values()]; pellizco = { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; movido = 99; }
    });
    svg.addEventListener('pointermove', (e) => {
      if (!punteros.has(e.pointerId)) return;
      punteros.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (punteros.size === 2 && pellizco) {
        const [a, b] = [...punteros.values()]; const d = Math.hypot(a.x - b.x, a.y - b.y);
        if (d > 0) { zoom(pellizco.d / d, pellizco.cx, pellizco.cy); pellizco.d = d; }
        return;
      }
      if (inicio) {
        const c = svg.getBoundingClientRect();
        const dx = e.clientX - inicio.x, dy = e.clientY - inicio.y; movido = Math.max(movido, Math.hypot(dx, dy));
        vb.x = inicio.vb.x - (dx / c.width) * vb.w; vb.y = inicio.vb.y - (dy / c.height) * vb.h;
        dibujarMapa();
      }
    });
    const soltar = (e) => {
      if (!punteros.has(e.pointerId)) return;
      punteros.delete(e.pointerId);
      if (punteros.size < 2) pellizco = null;
      if (punteros.size === 0) {
        if (movido < 6 && e.type === 'pointerup') tocar(e.clientX, e.clientY);
        inicio = null; S.vista = { ...vb }; guardar();
      }
    };
    svg.addEventListener('pointerup', soltar);
    svg.addEventListener('pointercancel', soltar);
    function tocar(cx, cy) {
      const p = aMapa(cx, cy), c = svg.getBoundingClientRect(), u = vb.w / c.width;
      // El más cercano dentro de 16 píxeles (radioayudas primero, luego aeródromos visibles)
      let mejor = null, dm = 16 * u;
      const visibles = datos.aer.filter((a) => a.rango > 1 || vb.w < 7).concat(datos.nav);
      for (const f of visibles) { const d = Math.hypot(px(f.lon) - p.x, py(f.lat) - p.y); if (d < dm) { dm = d; mejor = f; } }
      const nuevo = mejor ? { ...mejor } : { id: N().coordOACI(latDe(p.y), lonDe(p.x)), nombre: 'Punto libre (toca su nombre para cambiarlo)', lat: latDe(p.y), lon: lonDe(p.x), elev: null, tipo: 'punto' };
      // Si ya hay salida y destino, el punto nuevo entra ANTES del destino (es un punto intermedio)
      if (S.puntos.length >= 2) S.puntos.splice(S.puntos.length - 1, 0, nuevo); else S.puntos.push(nuevo);
      guardar(); pintarPuntos(); recalcular();
      aviso(`Agregado: ${nuevo.id}${mejor ? ' · ' + (mejor.nombre || '') : ''}${S.puntos.length > 2 ? ' (antes del destino)' : ''}`);
    }
    $('#nvMas').onclick = () => { const c = svg.getBoundingClientRect(); zoom(0.66, c.left + c.width / 2, c.top + c.height / 2); };
    $('#nvMenos').onclick = () => { const c = svg.getBoundingClientRect(); zoom(1.5, c.left + c.width / 2, c.top + c.height / 2); };
    $('#nvCentrar').onclick = () => { vb = vistaInicial(); dibujarMapa(); };
    raiz.addEventListener('resize', dibujarMapa);
  }
  let tAviso;
  function aviso(txt) { const a = $('#nvAviso'); if (!a) return; a.textContent = txt; a.hidden = false; clearTimeout(tAviso); tAviso = setTimeout(() => (a.hidden = true), 2600); }

  /* ---------- 4. PUNTOS DE LA RUTA ---------- */
  function pintarPuntos() {
    const P = S.puntos;
    $('#nvRutaTxt').value = P.map((p) => p.id).join(' ');
    $('#nvPuntos').innerHTML = P.length ? P.map((p, i) => `
      <li class="nv-li">
        <span class="nv-num">${i === 0 ? 'Salida' : i === P.length - 1 ? 'Destino' : i}</span>
        <span class="nv-id"><input aria-label="Nombre del punto ${i + 1}" data-nombre="${i}" value="${esc(p.id)}" maxlength="11"><small>${esc(p.nombre || '')}${p.frec ? ' · ' + esc(p.frec) : ''}</small></span>
        ${i === 0 || i === P.length - 1 ? `<span class="nv-elev"><input aria-label="Elevación de ${esc(p.id)}" type="number" inputmode="numeric" data-elev="${i}" value="${p.elev ?? ''}" placeholder="elev"><small>ft</small></span>` : '<span></span>'}
        <span class="nv-acc"><button type="button" data-sube="${i}" aria-label="Subir" ${i ? '' : 'disabled'}>↑</button><button type="button" data-baja="${i}" aria-label="Bajar" ${i < P.length - 1 ? '' : 'disabled'}>↓</button><button type="button" data-quita="${i}" aria-label="Quitar">✕</button></span>
      </li>`).join('') : '<li class="nota">Escribe la ruta arriba o toca el mapa para agregar puntos.</li>';
  }
  function activarPuntos() {
    $('#nvPuntos').addEventListener('click', (e) => {
      const b = e.target.closest('button'); if (!b) return;
      const P = S.puntos, i = +(b.dataset.sube ?? b.dataset.baja ?? b.dataset.quita);
      if (b.dataset.sube !== undefined && i > 0) [P[i - 1], P[i]] = [P[i], P[i - 1]];
      if (b.dataset.baja !== undefined && i < P.length - 1) [P[i + 1], P[i]] = [P[i], P[i + 1]];
      if (b.dataset.quita !== undefined) P.splice(i, 1);
      guardar(); pintarPuntos(); recalcular();
    });
    $('#nvPuntos').addEventListener('change', (e) => {
      const t = e.target;
      if (t.dataset.elev !== undefined) S.puntos[+t.dataset.elev].elev = t.value === '' ? null : +t.value;
      if (t.dataset.nombre !== undefined) S.puntos[+t.dataset.nombre].id = t.value.trim().toUpperCase().slice(0, 11) || S.puntos[+t.dataset.nombre].id;
      guardar(); recalcular();
    });
    $('#nvTrazar').onclick = () => {
      const fichas = $('#nvRutaTxt').value.trim().split(/\s+/).filter(Boolean);
      const nuevos = [], malos = [];
      for (const f of fichas) {
        const r = resolver(f, nuevos[nuevos.length - 1]);
        if (!r) continue;
        if (r.error) malos.push(r.error); else nuevos.push(r);
      }
      if (malos.length) { $('#nvRutaErr').innerHTML = `<div class="error">No encontré: <b>${malos.map(esc).join(', ')}</b>. Usa el código OACI del aeródromo (MMTO), el identificador del VOR (TLC) o una coordenada (1920N09930W).</div>`; return; }
      $('#nvRutaErr').innerHTML = '';
      S.puntos = nuevos; guardar(); pintarPuntos(); vb = vistaInicial(); recalcular();
    };
    $('#nvRutaTxt').addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); $('#nvTrazar').click(); } });
  }

  /* ---------- 5. AVIÓN Y VUELO ---------- */
  function pintarAvion() {
    $('#nvAvion').innerHTML = CAMPOS_AVION.map(([k, l, u]) => `<div class="campo"><label for="nv_${k}">${l}</label><div class="fila"><input id="nv_${k}" data-av="${k}" type="number" inputmode="decimal" step="any" value="${S.avion[k] ?? ''}"><span class="u">${u === '/h' ? S.unidad + '/h' : u}</span></div></div>`).join('');
  }
  function activarVuelo() {
    $('#nvModelo').value = S.modelo;
    $('#nvModelo').onchange = (e) => { S.modelo = e.target.value; if (AVIONES[S.modelo]) S.avion = { ...AVIONES[S.modelo] }; guardar(); pintarAvion(); recalcular(); };
    $('#nvAvion').addEventListener('input', (e) => { const k = e.target.dataset.av; if (!k) return; S.avion[k] = e.target.value === '' ? null : +e.target.value; S.modelo = 'propio'; $('#nvModelo').value = 'propio'; guardar(); recalcular(); });
    for (const [id, k] of [['nvCrucero', 'crucero'], ['nvVDir', 'vDir'], ['nvVVel', 'vVel'], ['nvRodaje', 'rodaje'], ['nvReserva', 'reservaMin'], ['nvFecha', 'fecha'], ['nvUnidad', 'unidad']]) {
      const el = $('#' + id); el.value = S[k];
      el.addEventListener('input', () => { S[k] = el.type === 'number' ? (el.value === '' ? null : +el.value) : el.value; guardar(); if (k === 'unidad') pintarAvion(); recalcular(); });
    }
  }

  /* ---------- 6. CÁLCULO Y RESULTADO ---------- */
  let ultimo = null;
  function recalcular() {
    const P = S.puntos;
    const salida = $('#nvSalida');
    if (P.length < 2) { ultimo = null; salida.innerHTML = '<p class="nota">Agrega al menos la salida y el destino para ver tu navlog.</p>'; dibujarMapa(); return; }
    const faltaElev = [P[0], P[P.length - 1]].filter((p) => p.elev === null || p.elev === undefined || p.elev === '');
    if (faltaElev.length) { ultimo = null; salida.innerHTML = `<div class="error">Escribe la elevación de ${faltaElev.map((p) => esc(p.id)).join(' y ')} (la necesitas para el ascenso y el descenso).</div>`; dibujarMapa(); return; }
    ultimo = N().calcular({
      puntos: P, avion: S.avion, crucero: S.crucero, vientoGeneral: { dir: +S.vDir || 0, vel: +S.vVel || 0 },
      rodaje: S.rodaje, reservaMin: S.reservaMin, fecha: S.fecha || hoy(), modelo: datos.D.wmm, patron: 1000,
    });
    dibujarMapa();
    if (ultimo.error) { salida.innerHTML = `<div class="error">${esc(ultimo.error)}</div>`; return; }
    ultimo.terreno = terreno ? N().revisarTerreno(ultimo, terreno) : null;
    salida.innerHTML = resultado(ultimo);
  }

  function resultado(r) {
    const n = N(), U = esc(S.unidad), f1 = (x) => x.toFixed(1);
    const sem = r.semicircular.filter((s) => !s.correcta);
    const avisos = [];
    if (sem.length) {
      // Agrupa por sentido para no repetir el mismo consejo en cada tramo
      const grupos = {};
      for (const x of sem) (grupos[x.sentido] = grupos[x.sentido] || { tramos: [], sug: x.sugerida }).tramos.push(`${esc(x.tramo)} (MC ${n.tres(x.mc)}°)`);
      avisos.push(`<b>Regla semicircular VFR:</b> ${Object.entries(grupos).map(([sent, g]) => `rumbo ${sent.split(':')[0]} → ${sent.split(': ')[1]} (por ejemplo ${g.sug.toLocaleString('es-MX')} ft). Tramos: ${g.tramos.join(', ')}`).join('. ')}. Con tramos hacia el Este y el Oeste, cambia de altitud en el punto de viraje. Aplica por encima de 3,000 ft sobre el terreno; verifica en el PIA de México.`);
    }
    const T = r.terreno, ft = (x) => `${Math.round(x).toLocaleString('es-MX')} ft`;
    const errores = [];
    if (!T) {
      const maxElev = Math.max(r.elevO, r.elevD);
      if (r.crucero - maxElev < 2000) avisos.push('Tu crucero queda a menos de 2,000 ft sobre la salida o el destino y no pude cargar el relieve: revisa el terreno de toda la ruta en tu carta.');
    } else {
      // ROJO: debajo del terreno. ÁMBAR: menos de 500 ft de margen (OACI Anexo 2, 4.6 b)
      for (const c of T.conflictos) {
        const tr = T.tramos.find((x) => x.tramo === c.tramo);
        const donde = `tramo <b>${esc(c.tramo)}</b>, de ${c.desdeSalidaTramo.toFixed(1)} a ${(c.desdeSalidaTramo + (c.d1 - c.d0)).toFixed(1)} NM después de ${esc(c.tramo.split('–')[0])}`;
        const sube = '';                       // la sugerencia va una sola vez por tramo, abajo
        if (c.nivel === 'rojo') errores.push(`⛰️ <b>Peligro: vas DEBAJO del terreno.</b> En el ${donde}, el terreno debajo de tu ruta llega a <b>${ft(c.terr)}</b> y tu altitud planeada ahí es <b>${ft(c.alt)}</b>.${sube}`);
        else avisos.push(`⛰️ <b>Margen muy pequeño sobre el terreno.</b> En el ${donde} pasas a ${ft(c.alt - c.terr)} del terreno (${ft(c.terr)}). En VFR, OACI pide al menos 500 ft sobre el terreno (Anexo 2, 4.6 b) y 1,000 ft sobre el obstáculo más alto en 600 m si es zona poblada.${sube}`);
      }
      // Referencia estilo MORA: el terreno más alto a ±5 NM + 1,000 ft (+2,000 ft si pasa de 5,000 ft)
      for (const t of T.debajoRef) {
        const p = t.pto;
        avisos.push(`📐 <b>Referencia de seguridad del tramo ${esc(t.tramo)}: ${ft(t.ref)}.</b> El terreno más alto a 5 NM de tu ruta es de ${ft(t.max)}, a ${p.lateral.toFixed(1)} NM a tu ${p.lado} (a ${p.pos.toFixed(1)} NM de ${esc(t.tramo.split('–')[0])}). Tu crucero de ${ft(r.crucero)} queda debajo: si te desvías, te metes en nubes o tienes que regresar, no tendrías margen. Se calcula como el Grid MORA: terreno + 1,000 ft, o + 2,000 ft donde el terreno pasa de 5,000 ft.`);
      }
      // Qué hacer: una sola sugerencia por tramo con problema (subir, o rodear si la altitud no es razonable)
      const conProblema = T.tramos.filter((t) => t.sugerida && (T.conflictos.some((c) => c.tramo === t.tramo) || T.debajoRef.includes(t)));
      for (const t of conProblema) {
        const alta = t.sugerida > 12500;
        const peligro = T.conflictos.some((c) => c.tramo === t.tramo && c.nivel === 'rojo');
        if (peligro) {
          errores.push(`✈️ <b>Qué hacer en ${esc(t.tramo)}:</b> ${alta
            ? `librar ese terreno pide <b>${ft(t.sugerida)}</b> (con la regla semicircular): a esa altitud necesitas oxígeno y un avión que suba hasta ahí. Lo normal en VFR es <b>rodear las montañas</b>: agrega un punto de viraje por el valle y vuelve a calcular.`
            : `sube tu crucero a <b>${ft(t.sugerida)}</b> o más (libra el terreno a 5 NM y cumple la regla semicircular), o cambia la ruta.`}`);
        } else {
          avisos.push(`✈️ <b>Sugerencia para ${esc(t.tramo)}:</b> ${alta
            ? `la referencia pide <b>${ft(t.sugerida)}</b>; si tu avión no llega o no llevas oxígeno, rodea el terreno con un punto de viraje.`
            : `crucero de <b>${ft(t.sugerida)}</b> o más.`}`);
        }
      }
      if (!T.cobertura) avisos.push('Parte de tu ruta queda fuera del mapa de relieve: ahí no pude revisar el terreno.');
    }
    return `
      <div class="big">
        <div class="dato"><div class="k">Distancia</div><div class="v">${f1(r.total)} <small>NM</small></div></div>
        <div class="dato"><div class="k">Tiempo en ruta</div><div class="v">${n.hhmm(r.tiempoMin)} <small>h:min</small></div></div>
        <div class="dato"><div class="k">Combustible de viaje</div><div class="v">${f1(r.combViaje)} <small>${U}</small></div></div>
        <div class="dato"><div class="k">Total con rodaje y reserva</div><div class="v">${f1(r.combTotal)} <small>${U}</small></div></div>
      </div>
      <div class="nv-perfil-caja">${perfil(r)}</div>
      ${r.terreno ? '<p class="nota nv-leyenda"><span class="nv-l1"></span> terreno debajo de tu ruta (±1 NM) · <span class="nv-l5"></span> lo más alto a 5 NM · <span class="nv-lr"></span> conflicto</p>' : ''}
      <div class="tabla nv-tabla"><table>
        <thead><tr><th>Tramo</th><th>Fase</th><th>TC</th><th>Var</th><th>MC</th><th>Viento</th><th>WCA</th><th>MH</th><th>TAS</th><th>GS</th><th>Dist</th><th>ETE</th><th>Comb</th><th>Acum. NM · tiempo · comb</th><th class="nv-real">ETA</th><th class="nv-real">ATA</th></tr></thead>
        <tbody>${r.renglones.map((x) => `<tr>
          <td><b>${esc(x.desde)}</b> → <b>${esc(x.hasta)}</b></td><td>${x.fase}${x.fase === 'Crucero' ? ' ' + r.crucero.toLocaleString('es-MX') : ''}</td>
          <td>${n.tres(x.tc)}</td><td>${n.decl(x.varM)}</td><td><b>${n.tres(x.mc)}</b></td>
          <td>${n.tres(x.viento.dir)}/${Math.round(x.viento.vel)}</td><td>${x.wca >= 0 ? '+' : '−'}${Math.abs(x.wca).toFixed(0)}°</td><td><b>${n.tres(x.mh)}</b></td>
          <td>${Math.round(x.tas)}</td><td>${Math.round(x.gs)}</td><td>${f1(x.dist)}</td><td>${n.hhmm(x.min)}</td><td>${f1(x.comb)}</td>
          <td>${f1(x.distAcum)} · ${n.hhmm(x.minAcum)} · ${f1(x.combAcum)}</td><td class="nv-real"></td><td class="nv-real"></td></tr>`).join('')}</tbody>
        <tfoot><tr><td colspan="10">Rodaje ${f1(r.rodaje)} + viaje ${f1(r.combViaje)} + reserva ${f1(r.reserva)} (${esc(S.reservaMin)} min) = <b>${f1(r.combTotal)} ${U}</b></td><td>${f1(r.total)}</td><td>${n.hhmm(r.tiempoMin)}</td><td>${f1(r.combViaje)}</td><td colspan="3"></td></tr></tfoot>
      </table></div>
      <p class="nota">TC = curso verdadero medido a la mitad del tramo · Var = declinación (WMM 2025, ${esc(S.fecha || hoy())}): MC = TC − E / + W · MH = rumbo magnético a volar (agrega tú el desvío de tu tarjeta de compás) · ETE = tiempo del tramo. TOC a ${f1(r.toc.dist)} NM de la salida (${n.hhmm(r.toc.min)} de ascenso) y TOD a ${f1(r.total - r.tod.dist)} NM del destino, para llegar a ${r.tod.alt.toLocaleString('es-MX')} ft (circuito).</p>
      ${errores.map((a) => `<div class="error nv-terr">${a}</div>`).join('')}
      ${avisos.map((a) => `<div class="aviso">${a}</div>`).join('')}
      ${T ? `<p class="nota">Relieve: ${esc(T.fuente)}, elevación máxima por celda de 1′ (≈1.8 km), en un corredor de 5 NM a cada lado de la ruta; no se revisan los primeros y últimos 3 NM (circuito del aeródromo). <b>No incluye antenas, torres ni edificios</b>, y el modelo tiene error de decenas de metros: es una ayuda de estudio, verifica siempre con tus cartas.</p>` : ''}
      <div class="nv-botones">
        <button type="button" class="boton oro" id="nvImprimir">Imprimir o guardar PDF</button>
        <button type="button" class="boton" id="nvAlPlan">Pasar al plan de vuelo OACI</button>
      </div>`;
  }

  // Perfil vertical: altitud contra distancia, con TOC, TOD y los puntos de la ruta
  function perfil(r) {
    const W = 640, H = 180, mx = 46, my = 30, T = r.terreno;
    const terrMax = T ? Math.max(...T.perfil.map((p) => p.terr)) : -1e9;
    const alt0 = Math.min(r.elevO, r.elevD) - 500, alt1 = Math.max(r.crucero, terrMax) + 1000;
    const X = (d) => mx + (d / r.total) * (W - 2 * mx), Y = (a) => H - my - ((a - alt0) / (alt1 - alt0)) * (H - 2 * my);
    const pts = [[0, r.elevO], [r.toc.dist, r.crucero], [r.tod.dist, r.crucero], [r.total, r.tod.alt]];
    let ac = 0, xAnt = -99, fila = 0;
    const marcasPuntos = S.puntos.map((p, i) => {
      if (i) ac += r.tramos[i - 1].dist;
      const x = X(ac); fila = x - xAnt < 46 ? (fila + 1) % 2 : 0; xAnt = x;
      return `<line x1="${x}" x2="${x}" y1="${my - 6}" y2="${H - my}" class="nv-pl"/><text x="${x}" y="${my - 9 + fila * 12}" text-anchor="middle" class="nv-pt2">${esc(p.id)}</text>`;
    }).join('');
    // Relieve: gris claro = lo más alto a ±5 NM; café = lo que está debajo de tu ruta (±1 NM); rojo = conflicto
    let relieve = '';
    if (T) {
      const sd = N().SIN_DATO, piso = Y(alt0);
      const poli = (campo) => {
        const pts = [];
        for (const p of T.perfil) { const v = p[campo] === sd ? alt0 : Math.max(alt0, p[campo]); pts.push(`${X(p.d0)},${Y(v)}`, `${X(p.d1)},${Y(v)}`); }
        return `${X(0)},${piso} ${pts.join(' ')} ${X(r.total)},${piso}`;
      };
      relieve = `<polygon points="${poli('terr')}" class="nv-relieve5"/><polygon points="${poli('cerca')}" class="nv-relieve1"/>`
        + T.conflictos.map((c) => `<rect x="${X(c.d0)}" y="${my}" width="${Math.max(2, X(c.d1) - X(c.d0))}" height="${H - 2 * my}" class="nv-conf-${c.nivel}"/>`).join('');
      // Etiqueta del punto más alto del corredor
      const pico = T.perfil.reduce((m, p) => (p.terr > m.terr ? p : m), T.perfil[0]);
      if (pico.terr > alt0) relieve += `<text x="${X((pico.d0 + pico.d1) / 2)}" y="${Y(pico.terr) - 4}" text-anchor="middle" class="nv-pt2">⛰ ${Math.round(pico.terr).toLocaleString('es-MX')}</text>`;
    }
    return `<svg class="nv-perfil" viewBox="0 0 ${W} ${H}" role="img" aria-label="Perfil vertical del vuelo${T ? ' con el relieve de la ruta' : ''}">
      ${relieve}${marcasPuntos}
      <line x1="${mx}" x2="${W - mx}" y1="${H - my}" y2="${H - my}" class="nv-pl"/>
      <polyline points="${pts.map(([d, a]) => `${X(d)},${Y(a)}`).join(' ')}" class="nv-pv"/>
      <text x="${X(r.toc.dist)}" y="${Y(r.crucero) - 7}" text-anchor="middle" class="nv-pt3">TOC</text>
      <text x="${X(r.tod.dist)}" y="${Y(r.crucero) - 7}" text-anchor="middle" class="nv-pt3">TOD</text>
      <text x="${(X(r.toc.dist) + X(r.tod.dist)) / 2}" y="${Y(r.crucero) + 16}" text-anchor="middle" class="nv-pt2">${r.crucero.toLocaleString('es-MX')} ft</text>
      <text x="${mx - 4}" y="${Y(r.elevO) + 4}" text-anchor="end" class="nv-pt2">${r.elevO.toLocaleString('es-MX')}</text>
      <text x="${W - mx + 4}" y="${Y(r.tod.alt) + 4}" class="nv-pt2">${r.tod.alt.toLocaleString('es-MX')}</text>
    </svg>`;
  }

  /* ---------- 7. ACCIONES ---------- */
  function activarAcciones() {
    $('#nvSalida').addEventListener('click', (e) => {
      if (e.target.id === 'nvImprimir') {
        $('#nvHojaTitulo').textContent = `Navlog ${S.puntos[0].id} → ${S.puntos[S.puntos.length - 1].id} · ${AVIONES[S.modelo]?.nombre || 'Avión propio'} · crucero ${Number(S.crucero).toLocaleString('es-MX')} ft · viento ${N().tres(S.vDir)}/${S.vVel} · ${S.fecha}`;
        document.body.classList.add('nv-imprimiendo');
        raiz.print();
        setTimeout(() => document.body.classList.remove('nv-imprimiendo'), 500);
      }
      if (e.target.id === 'nvAlPlan') alPlan();
    });
    $('#nvBorrar').onclick = () => { S.puntos = []; guardar(); pintarPuntos(); recalcular(); };
  }
  // Llena salida, destino, ruta, velocidad, nivel y EET del plan de vuelo (#/plan) sin borrar lo demás
  function alPlan() {
    if (!ultimo || ultimo.error) return;
    const P = S.puntos, n = N();
    const intermedios = P.slice(1, -1).map((p) => (p.tipo === 'punto' ? n.coordOACI(p.lat, p.lon) : p.id));
    const ruta = intermedios.length ? 'DCT ' + intermedios.join(' DCT ') + ' DCT' : 'DCT';
    const eet = Math.round(ultimo.tiempoMin);
    let fpl = {};
    try { fpl = JSON.parse(localStorage.getItem('air_fpl') || '{}') || {}; } catch (e) { fpl = {}; }
    Object.assign(fpl, {
      salida: P[0].id, destino: P[P.length - 1].id, ruta,
      velocidad: 'N' + String(Math.round(S.avion.tasCrucero)).padStart(4, '0'),
      nivel: 'A' + String(Math.round(S.crucero / 100)).padStart(3, '0'),
      eet: String(Math.floor(eet / 60)).padStart(2, '0') + String(eet % 60).padStart(2, '0'),
    });
    try { localStorage.setItem('air_fpl', JSON.stringify(fpl)); } catch (e) { /* nada */ }
    location.hash = '#/plan';
  }

  /* ---------- 8. LA PANTALLA ---------- */
  const navlog = {
    titulo: 'Planeador de ruta (navlog)',
    resumen: 'Traza tu ruta en el mapa: distancias, rumbos, TOC, TOD, tiempos y combustible.',
    render() {
      return `<section class="calc guia nv">
        <h1>Planeador de ruta VFR</h1>
        <p class="intro">Traza tu ruta y la app te arma la bitácora de navegación completa, como la haces a mano: distancia y curso de cada tramo, declinación, viento, ascenso hasta el TOC, crucero, descenso desde el TOD, tiempos y combustible.</p>
        <div class="aviso nv-legal"><b>Herramienta de estudio.</b> No es apta para navegación real ni sustituye las cartas, el PIA (AIP) de México, los NOTAM ni tu POH. No conoce el terreno ni el espacio aéreo. Verifica todo con la información oficial vigente.</div>
        <h2 id="nvHojaTitulo" class="nv-solo-impresion"></h2>
        <div class="nv-cols">
          <div class="card nv-rutacard">
            <div class="campo"><label for="nvRutaTxt">Ruta</label>
              <div class="fila"><input id="nvRutaTxt" autocomplete="off" spellcheck="false" placeholder="MMTO TLC MMCB"><button type="button" class="boton" id="nvTrazar">Trazar</button></div>
              <div class="ayuda">Códigos OACI de aeródromo (MMTO), VOR o NDB (TLC) o coordenadas (1920N09930W), separados por espacio. También puedes tocar el mapa: el punto entra antes del destino.</div>
              <div id="nvRutaErr"></div></div>
            <ol class="nv-lista" id="nvPuntos"></ol>
            <button type="button" class="boton peligro" id="nvBorrar">Borrar ruta</button>
          </div>
          <div class="nv-mapa-caja">
            <svg id="nvMapa" class="nv-mapa" role="application" aria-label="Mapa: arrastra para mover, pellizca o usa la rueda para acercar, toca para agregar un punto"></svg>
            <div class="nv-zoom"><button type="button" id="nvMas" aria-label="Acercar">+</button><button type="button" id="nvMenos" aria-label="Alejar">−</button><button type="button" id="nvCentrar" aria-label="Centrar en la ruta">◎</button></div>
            <div class="nv-ley"><span class="lv"></span>VOR <span class="ln"></span>NDB <span class="la"></span>Aeródromo</div>
            <div class="nv-aviso-mapa" id="nvAviso" hidden></div>
          </div>
        </div>
        <div class="card nv-avioncard">
          <div class="nv-grid">
            <div class="campo nv-ancho"><label for="nvModelo">Avión</label>
              <select id="nvModelo">${Object.entries(AVIONES).map(([k, a]) => `<option value="${k}">${a.nombre} (ejemplo)</option>`).join('')}<option value="propio">Mis datos (de mi POH)</option></select>
              <div class="ayuda">Los modelos traen valores de <b>ejemplo</b> para estudiar. Cambian con el peso, la altitud y la temperatura: usa siempre los de tu POH.</div></div>
            <div class="campo"><label for="nvCrucero">Altitud de crucero</label><div class="fila"><input id="nvCrucero" type="number" inputmode="numeric" step="500"><span class="u">ft</span></div></div>
            <div class="campo"><label for="nvVDir">Viento (de dónde viene)</label><div class="fila"><input id="nvVDir" type="number" inputmode="numeric" min="0" max="360"><span class="u">° V</span></div></div>
            <div class="campo"><label for="nvVVel">Velocidad del viento</label><div class="fila"><input id="nvVVel" type="number" inputmode="numeric" min="0"><span class="u">kt</span></div></div>
          </div>
          <div class="nv-grid" id="nvAvion"></div>
          <div class="nv-grid">
            <div class="campo"><label for="nvUnidad">Combustible en</label><select id="nvUnidad"><option value="gal">galones</option><option value="L">litros</option></select></div>
            <div class="campo"><label for="nvRodaje">Combustible de rodaje</label><div class="fila"><input id="nvRodaje" type="number" inputmode="decimal" step="any"><span class="u">cant.</span></div></div>
            <div class="campo"><label for="nvReserva">Reserva</label><div class="fila"><input id="nvReserva" type="number" inputmode="numeric"><span class="u">min</span></div><div class="ayuda">A consumo de crucero. Verifica la que exige tu normativa.</div></div>
            <div class="campo"><label for="nvFecha">Fecha del vuelo</label><input id="nvFecha" type="date"><div class="ayuda">Para la declinación del día.</div></div>
          </div>
        </div>
        <div id="nvSalida" class="nv-res"></div>
        <p class="nota nv-fuentes">Datos: aeródromos y radioayudas de OurAirports y mapa de Natural Earth (dominio público, sin garantía de exactitud); declinación con el modelo WMM 2025 de NOAA/NGA. Si encuentras un dato equivocado, avísanos.</p>
      </section>`;
    },
    activar() {
      const g = leer(); S = Object.assign(inicial(), g || {});
      $('#nvSalida').innerHTML = '<p class="nota">Cargando mapa y datos…</p>';
      cargarDatos().then(() => {
        vb = S.vista && S.puntos.length ? { ...S.vista } : vistaInicial();
        pintarPuntos(); activarPuntos(); pintarAvion(); activarVuelo(); activarMapa(); activarAcciones();
        recalcular();
        cargarTerreno().then((t) => { if (t && $('#nvSalida')) recalcular(); });   // el relieve llega después, sin hacer esperar
      }).catch(() => { $('#nvSalida').innerHTML = '<div class="error">No pude cargar los datos del mapa. Conéctate a internet una vez para guardarlos en tu dispositivo.</div>'; });
    },
  };
  raiz.AIrGuias = raiz.AIrGuias || {};
  raiz.AIrGuias.navlog = navlog;
})(typeof window !== 'undefined' ? window : globalThis);
