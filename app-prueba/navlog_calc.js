/*
 * navlog_calc.js — Motor de cálculo del planeador de ruta (navlog VFR) de AIrborne Academy.
 * No dibuja nada: solo hace las cuentas. Así se puede probar en Node (pruebas_navlog.js)
 * y usar en el navegador (navlog.js lo llama como window.AIrNavlog).
 *
 * Qué calcula, en el mismo orden en que lo hace un alumno a mano:
 *   1. Distancia de cada tramo (círculo máximo, en NM) y curso verdadero (TC).
 *   2. Declinación magnética en la mitad del tramo con el modelo oficial WMM 2025 (NOAA/NGA)
 *      y el curso magnético: MC = TC − declinación Este (+) / + declinación Oeste.
 *   3. Triángulo de viento por tramo: WCA, rumbo verdadero (TH), rumbo magnético (MH) y GS.
 *   4. Perfil vertical: dónde termina el ascenso (TOC) y dónde empezar a bajar (TOD),
 *      partiendo los tramos en esos puntos, cada uno con su TAS y su consumo.
 *   5. Tiempos y combustible por tramo y acumulados, más rodaje y reserva.
 *   6. Revisión de la regla semicircular VFR (OACI, Anexo 2, Apéndice 3).
 *
 * Unidades: distancias en NM, altitudes en ft (MSL), velocidades en kt, regímenes en ft/min,
 * consumo en "unidades por hora" (galones o litros: la que use el alumno, siempre la misma).
 */
(function (raiz) {
  'use strict';
  const R_NM = 3440.065;                     // radio medio de la Tierra en millas náuticas
  const rad = (g) => (g * Math.PI) / 180;
  const deg = (r) => (r * 180) / Math.PI;
  const norm360 = (a) => ((a % 360) + 360) % 360;

  /* ---------- 1. GEOMETRÍA SOBRE LA ESFERA ---------- */

  // Distancia de círculo máximo (fórmula del haversine). a y b: {lat, lon} en grados.
  function distancia(a, b) {
    const dLat = rad(b.lat - a.lat), dLon = rad(b.lon - a.lon);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLon / 2) ** 2;
    return 2 * R_NM * Math.asin(Math.min(1, Math.sqrt(h)));
  }

  // Rumbo inicial verdadero de a hacia b (0–360).
  function rumbo(a, b) {
    const f1 = rad(a.lat), f2 = rad(b.lat), dl = rad(b.lon - a.lon);
    const y = Math.sin(dl) * Math.cos(f2);
    const x = Math.cos(f1) * Math.sin(f2) - Math.sin(f1) * Math.cos(f2) * Math.cos(dl);
    return norm360(deg(Math.atan2(y, x)));
  }

  // Punto a una fracción f (0 a 1) del camino de a hacia b, sobre el círculo máximo.
  function intermedio(a, b, f) {
    const d = distancia(a, b) / R_NM;
    if (d < 1e-9) return { lat: a.lat, lon: a.lon };
    const A = Math.sin((1 - f) * d) / Math.sin(d), B = Math.sin(f * d) / Math.sin(d);
    const f1 = rad(a.lat), l1 = rad(a.lon), f2 = rad(b.lat), l2 = rad(b.lon);
    const x = A * Math.cos(f1) * Math.cos(l1) + B * Math.cos(f2) * Math.cos(l2);
    const y = A * Math.cos(f1) * Math.sin(l1) + B * Math.cos(f2) * Math.sin(l2);
    const z = A * Math.sin(f1) + B * Math.sin(f2);
    return { lat: deg(Math.atan2(z, Math.hypot(x, y))), lon: deg(Math.atan2(y, x)) };
  }

  // Curso verdadero "de carta": el que se mide con transportador a la mitad del tramo
  // (en tramos VFR cortos casi no cambia, pero así queda igual que en la carta).
  function cursoVerdadero(a, b) {
    const m = intermedio(a, b, 0.5);
    return rumbo(m, b);
  }

  /* ---------- 2. DECLINACIÓN MAGNÉTICA: MODELO WMM ---------- */
  // Implementación directa de las ecuaciones del reporte técnico del WMM (NOAA/NGA).
  // modelo = { epoca: 2025.0, coef: [[n, m, g, h, dg, dh], ...] } (viene en navlog_datos.js)
  // Devuelve la declinación en grados: positiva = Este, negativa = Oeste.
  function declinacion(lat, lon, anioDecimal, modelo, altKm = 0) {
    const a = 6378.137, f = 1 / 298.257223563, e2 = f * (2 - f), re = 6371.2;
    const N = 12;
    // Coordenadas geodésicas → esféricas geocéntricas
    const fi = rad(lat), la = rad(lon);
    const Rc = a / Math.sqrt(1 - e2 * Math.sin(fi) ** 2);
    const p = (Rc + altKm) * Math.cos(fi), z = (Rc * (1 - e2) + altKm) * Math.sin(fi);
    const r = Math.hypot(p, z), fiP = Math.asin(z / r);
    // Coeficientes de Gauss llevados a la fecha pedida
    const dt = anioDecimal - modelo.epoca;
    const g = [], h = [];
    for (let n = 0; n <= N; n++) { g.push(new Array(N + 1).fill(0)); h.push(new Array(N + 1).fill(0)); }
    for (const [n, m, gg, hh, dg, dh] of modelo.coef) { g[n][m] = gg + dt * dg; h[n][m] = hh + dt * dh; }
    // Funciones de Legendre asociadas, semi-normalizadas de Schmidt, y su derivada respecto a la latitud
    const t = Math.sin(fiP), u = Math.cos(fiP);
    const P = [], dP = [];
    for (let n = 0; n <= N; n++) { P.push(new Array(N + 1).fill(0)); dP.push(new Array(N + 1).fill(0)); }
    P[0][0] = 1; P[1][0] = t; P[1][1] = u;
    for (let n = 2; n <= N; n++) {
      P[n][n] = u * P[n - 1][n - 1] * Math.sqrt((2 * n - 1) / (2 * n));
      for (let m = 0; m < n; m++) {
        const ant2 = m <= n - 2 ? P[n - 2][m] : 0;
        P[n][m] = ((2 * n - 1) * t * P[n - 1][m] - Math.sqrt((n - 1) ** 2 - m * m) * ant2) / Math.sqrt(n * n - m * m);
      }
    }
    for (let n = 1; n <= N; n++) {
      for (let m = 0; m <= n; m++) {
        const ant = m <= n - 1 ? P[n - 1][m] : 0;
        dP[n][m] = -(n * t * P[n][m] - Math.sqrt(n * n - m * m) * ant) / u;   // dP/dφ'
      }
    }
    // Componentes del campo en el sistema esférico (X' norte, Y' este, Z' abajo)
    let X = 0, Y = 0, Z = 0;
    for (let n = 1; n <= N; n++) {
      const k = (re / r) ** (n + 2);
      for (let m = 0; m <= n; m++) {
        const cm = Math.cos(m * la), sm = Math.sin(m * la);
        const gh = g[n][m] * cm + h[n][m] * sm;
        X -= k * gh * dP[n][m];
        Y += k * m * (g[n][m] * sm - h[n][m] * cm) * P[n][m] / u;
        Z -= k * (n + 1) * gh * P[n][m];
      }
    }
    // Rotación de vuelta al sistema geodésico (solo cambia X; la declinación no necesita Z más)
    const psi = fiP - fi;
    const Xg = X * Math.cos(psi) - Z * Math.sin(psi);
    return deg(Math.atan2(Y, Xg));
  }

  // Fecha → año decimal (ej. 6 de diciembre de 2026 ≈ 2026.93)
  function anioDecimal(fecha) {
    const d = new Date(fecha);
    const ini = Date.UTC(d.getUTCFullYear(), 0, 1), fin = Date.UTC(d.getUTCFullYear() + 1, 0, 1);
    return d.getUTCFullYear() + (d.getTime() - ini) / (fin - ini);
  }

  /* ---------- 3. TRIÁNGULO DE VIENTO ---------- */
  // tc: curso verdadero; viento: de dónde viene (verdadero) y su velocidad. WCA + = corrige a la derecha.
  function viento(tc, tas, dir, vel) {
    if (!(tas > 0)) return { error: 'TAS en cero' };
    const ang = rad(dir - tc);
    const s = (vel * Math.sin(ang)) / tas;
    if (Math.abs(s) >= 1) return { error: 'El viento cruzado es igual o mayor que la TAS.' };
    const wca = deg(Math.asin(s));
    const gs = tas * Math.cos(rad(wca)) - vel * Math.cos(ang);
    if (gs <= 0) return { error: 'Con ese viento la velocidad sobre el terreno es cero o negativa.' };
    return { wca, th: norm360(tc + wca), gs };
  }

  /* ---------- 4. REGLA SEMICIRCULAR VFR ---------- */
  // OACI Anexo 2, Apéndice 3 (tabla de niveles de crucero), VFR por encima de 3,000 ft sobre el terreno:
  //   derrota magnética 000°–179° → miles impares + 500 ft (3,500, 5,500, 7,500…)
  //   derrota magnética 180°–359° → miles pares + 500 ft (4,500, 6,500, 8,500…)
  // OJO: cada Estado puede publicar diferencias; en México se verifica en el PIA (ENR 1).
  function reglaSemicircular(mc, altitud) {
    const este = norm360(mc) < 180;
    const miles = Math.round((altitud - 500) / 1000);
    const correcta = (altitud - 500) % 1000 === 0 && (este ? miles % 2 === 1 : miles % 2 === 0);
    // Sugerencia: la altitud correcta más cercana por arriba
    let sug = Math.ceil((altitud - 500) / 1000);
    if (este ? sug % 2 === 0 : sug % 2 !== 0) sug++;
    return { correcta, sentido: este ? 'Este (000°–179°): miles impares + 500' : 'Oeste (180°–359°): miles pares + 500', sugerida: sug * 1000 + 500 };
  }

  /* ---------- 5. EL NAVLOG COMPLETO ---------- */
  /*
   * entrada = {
   *   puntos: [{ id, nombre, lat, lon, elev }],     ← el primero es la salida y el último el destino
   *   avion:  { tasAscenso, roc, consumoAscenso, tasCrucero, consumoCrucero, tasDescenso, rod, consumoDescenso },
   *   crucero: 6500,                                ← altitud de crucero (ft MSL)
   *   vientoGeneral: { dir, vel },                  ← viento en altitud (verdadero); cada tramo puede traer el suyo
   *   vientos: [ {dir, vel} | null, ... ],          ← opcional, uno por tramo
   *   patron: 1000,                                 ← ft sobre el destino donde termina el descenso (circuito)
   *   rodaje: 1.5, reservaMin: 45,                  ← combustible de rodaje y minutos de reserva (a consumo de crucero)
   *   fecha: '2026-12-06', modelo: WMM
   * }
   */
  function calcular(e) {
    const P = e.puntos || [];
    if (P.length < 2) return { error: 'Agrega al menos la salida y el destino.' };
    const A = e.avion, crucero = +e.crucero;
    for (const [k, nombre] of [['tasAscenso', 'TAS de ascenso'], ['roc', 'régimen de ascenso'], ['tasCrucero', 'TAS de crucero'], ['tasDescenso', 'TAS de descenso'], ['rod', 'régimen de descenso'], ['consumoCrucero', 'consumo de crucero']]) {
      if (!(A[k] > 0)) return { error: `Falta el dato del avión: ${nombre}.` };
    }
    const elevO = +P[0].elev || 0, elevD = +P[P.length - 1].elev || 0;
    const finDescenso = elevD + (e.patron ?? 1000);
    if (!(crucero > elevO)) return { error: 'La altitud de crucero debe ser mayor que la elevación de salida.' };
    if (!(crucero > finDescenso)) return { error: `La altitud de crucero debe ser mayor que ${Math.round(finDescenso)} ft (destino + circuito).` };
    const anio = anioDecimal(e.fecha || Date.now());

    // a) Tramos geográficos
    const tramos = [];
    for (let i = 0; i < P.length - 1; i++) {
      const a = P[i], b = P[i + 1];
      const dist = distancia(a, b);
      if (dist < 0.05) return { error: `Los puntos ${a.id} y ${b.id} están en el mismo lugar.` };
      const tc = cursoVerdadero(a, b);
      const m = intermedio(a, b, 0.5);
      const varM = e.modelo ? declinacion(m.lat, m.lon, anio, e.modelo) : 0;
      const w = (e.vientos && e.vientos[i]) || e.vientoGeneral || { dir: 0, vel: 0 };
      tramos.push({ i, a, b, dist, tc, varM, mc: norm360(tc - varM), w });
    }
    const total = tramos.reduce((s, t) => s + t.dist, 0);

    // b) Ascenso: se "camina" hacia adelante con la GS de ascenso de cada tramo hasta completar el tiempo
    const tAsc = (crucero - elevO) / A.roc;                 // minutos de ascenso
    let resta = tAsc, distTOC = null, acum = 0;
    for (const t of tramos) {
      const v = viento(t.tc, A.tasAscenso, t.w.dir, t.w.vel); if (v.error) return { error: `Tramo ${t.a.id}–${t.b.id}: ${v.error}` };
      const tTramo = (t.dist / v.gs) * 60;
      if (tTramo >= resta) { distTOC = acum + (v.gs * resta) / 60; resta = 0; break; }
      resta -= tTramo; acum += t.dist;
    }
    // c) Descenso: igual, pero hacia atrás desde el destino
    const tDes = (crucero - finDescenso) / A.rod;
    let restaD = tDes, distTOD = null; acum = 0;
    for (let k = tramos.length - 1; k >= 0; k--) {
      const t = tramos[k];
      const v = viento(t.tc, A.tasDescenso, t.w.dir, t.w.vel); if (v.error) return { error: `Tramo ${t.a.id}–${t.b.id}: ${v.error}` };
      const tTramo = (t.dist / v.gs) * 60;
      if (tTramo >= restaD) { distTOD = total - (acum + (v.gs * restaD) / 60); restaD = 0; break; }
      restaD -= tTramo; acum += t.dist;
    }
    if (distTOC === null || distTOD === null || distTOC > distTOD) {
      return { error: 'La ruta es demasiado corta para subir a esa altitud y volver a bajar. Baja la altitud de crucero.', muyCorta: true };
    }

    // d) Renglones: cada tramo se parte en TOC/TOD si caen dentro; cada pedazo con su fase
    const renglones = [];
    let inicio = 0;
    const fases = [
      { fase: 'Ascenso', desde: 0, hasta: distTOC, tas: A.tasAscenso, consumo: A.consumoAscenso || A.consumoCrucero },
      { fase: 'Crucero', desde: distTOC, hasta: distTOD, tas: A.tasCrucero, consumo: A.consumoCrucero },
      { fase: 'Descenso', desde: distTOD, hasta: total, tas: A.tasDescenso, consumo: A.consumoDescenso || A.consumoCrucero },
    ];
    for (const t of tramos) {
      const fin = inicio + t.dist;
      for (const f of fases) {
        const d0 = Math.max(inicio, f.desde), d1 = Math.min(fin, f.hasta);
        if (d1 - d0 < 0.05) continue;
        const v = viento(t.tc, f.tas, t.w.dir, t.w.vel); if (v.error) return { error: `Tramo ${t.a.id}–${t.b.id}: ${v.error}` };
        const min = ((d1 - d0) / v.gs) * 60;
        // Nombre del punto donde empieza y termina este pedazo
        const nombre = (d) => (Math.abs(d - inicio) < 0.05 ? t.a.id : Math.abs(d - fin) < 0.05 ? t.b.id : Math.abs(d - distTOC) < 0.05 ? 'TOC' : 'TOD');
        renglones.push({
          tramo: t.i, desde: nombre(d0), hasta: nombre(d1), fase: f.fase,
          tc: t.tc, varM: t.varM, mc: t.mc, viento: t.w, wca: v.wca, th: v.th, mh: norm360(v.th - t.varM),
          tas: f.tas, gs: v.gs, dist: d1 - d0, min, comb: (min / 60) * f.consumo,
          posFin: intermedio(t.a, t.b, (d1 - inicio) / t.dist),
        });
      }
      inicio = fin;
    }
    // e) Acumulados
    let dAc = 0, mAc = 0, cAc = 0;
    for (const r of renglones) { dAc += r.dist; mAc += r.min; cAc += r.comb; Object.assign(r, { distAcum: dAc, minAcum: mAc, combAcum: cAc, distResta: total - dAc }); }
    const rodaje = +e.rodaje || 0, reserva = ((+e.reservaMin || 0) / 60) * A.consumoCrucero;
    // f) Regla semicircular sobre los tramos de crucero
    const semicircular = tramos
      .filter((t) => renglones.some((r) => r.tramo === t.i && r.fase === 'Crucero'))
      .map((t) => ({ tramo: `${t.a.id}–${t.b.id}`, mc: t.mc, ...reglaSemicircular(t.mc, crucero) }));

    return {
      tramos, renglones, total, crucero, semicircular,
      toc: { dist: distTOC, min: tAsc }, tod: { dist: distTOD, min: tDes, alt: finDescenso },
      tiempoMin: mAc, combViaje: cAc, rodaje, reserva, combTotal: cAc + rodaje + reserva,
      elevO, elevD,
    };
  }

  /* ---------- 6. UTILIDADES DE FORMATO ---------- */
  const tres = (g) => String(Math.round(norm360(g)) % 360).padStart(3, '0');      // 5 → "005"
  const hhmm = (min) => { const m = Math.round(min); return `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`; };
  const decl = (v) => `${Math.abs(v).toFixed(1)}° ${v >= 0 ? 'E' : 'W'}`;
  // Coordenada en formato OACI del plan de vuelo: 1920N09930W (grados y minutos)
  function coordOACI(lat, lon) {
    const f = (v, g) => { const a = Math.abs(v); let gr = Math.floor(a), mi = Math.round((a - gr) * 60); if (mi === 60) { gr++; mi = 0; } return String(gr).padStart(g, '0') + String(mi).padStart(2, '0'); };
    return f(lat, 2) + (lat >= 0 ? 'N' : 'S') + f(lon, 3) + (lon >= 0 ? 'E' : 'W');
  }
  // Lee una coordenada escrita por el alumno: "1920N09930W", "19.33,-99.5" o "19.33 -99.5"
  function leerCoord(txt) {
    const s = String(txt).trim().toUpperCase();
    let m = s.match(/^(\d{2})(\d{2})([NS])(\d{3})(\d{2})([EW])$/);
    if (m) return { lat: (+m[1] + m[2] / 60) * (m[3] === 'S' ? -1 : 1), lon: (+m[4] + m[5] / 60) * (m[6] === 'W' ? -1 : 1) };
    m = s.match(/^(-?\d+(?:\.\d+)?)\s*[, ]\s*(-?\d+(?:\.\d+)?)$/);
    if (m && Math.abs(+m[1]) <= 90 && Math.abs(+m[2]) <= 180) return { lat: +m[1], lon: +m[2] };
    return null;
  }

  /* ---------- 7. TERRENO: ¿la altitud del plan libra el relieve de la ruta? ----------
   * Entrada: el resultado de calcular() y una REJILLA de elevación máxima por celda:
   *   { lat0, lon0 (esquina suroeste, grados), paso (grados por celda, p. ej. 1/60 = 1′), filas, cols,
   *     elev: Int16Array con la elevación MÁXIMA de cada celda en pies (fila 0 = la más al sur), fuente }
   *   Una celda sin dato vale -32768 y se ignora.
   * Qué revisa (todo se explica al alumno en el aviso):
   *   1. CORREDOR de ±5 NM a cada lado de cada tramo → el terreno más alto que podrías encontrar si te desvías.
   *      Con él se calcula una REFERENCIA estilo MORA: terreno + 1,000 ft (si el terreno es de 5,000 ft o menos)
   *      o + 2,000 ft (si pasa de 5,000 ft), redondeada a la centena de arriba (criterio Grid MORA de Jeppesen).
   *   2. Debajo de la ruta (±1 NM, "cerca"):
   *      ROJO  = tu altitud planeada queda AL NIVEL o DEBAJO del terreno: chocarías.
   *      ÁMBAR = libras el terreno por menos de 500 ft (OACI Anexo 2, 4.6 b: VFR no menos de 150 m / 500 ft
   *              sobre el terreno o el agua, fuera de zonas pobladas; sobre zonas pobladas son 1,000 ft sobre el
   *              obstáculo más alto en 600 m).
   *   3. Los primeros y últimos 3 NM (salida y llegada) NO se revisan: ahí mandan el circuito y los procedimientos
   *      del aeródromo, y el perfil simplificado (subida en línea recta) no los representa bien.
   * La celda guarda el punto más alto (nunca el promedio) y se le suma media diagonal de celda al corredor, para que
   * el error de la rejilla juegue siempre del lado seguro.
   */
  const SIN_DATO = -32768;
  // Altitud planeada a una distancia d (NM desde la salida), según el perfil de calcular()
  function altitudEn(r, d) {
    if (d <= r.toc.dist) return r.elevO + (r.crucero - r.elevO) * (r.toc.dist > 0 ? d / r.toc.dist : 1);
    if (d >= r.tod.dist) return r.crucero - (r.crucero - r.tod.alt) * ((d - r.tod.dist) / Math.max(1e-9, r.total - r.tod.dist));
    return r.crucero;
  }
  const centena = (x) => Math.ceil(x / 100) * 100;
  // Referencia estilo Grid MORA: +1,000 ft hasta 5,000 ft de terreno; +2,000 ft arriba de 5,000 ft
  const referenciaMORA = (terreno) => centena(terreno + (terreno > 5000 ? 2000 : 1000));

  function revisarTerreno(r, T, op = {}) {
    const corredor = op.corredor ?? 5, cerca = op.cerca ?? 1, terminal = op.terminal ?? 3, paso = op.bin ?? 0.5;
    const medioCelda = T.paso * 60 * 0.71;                       // media diagonal de una celda, en NM (aprox.)
    const nb = Math.max(1, Math.ceil(r.total / paso));
    const perfil = Array.from({ length: nb }, (_, k) => ({ d0: k * paso, d1: Math.min(r.total, (k + 1) * paso), terr: SIN_DATO, cerca: SIN_DATO }));
    const tramos = [];
    let inicio = 0;
    for (const t of r.tramos) {
      const { a, b } = t;
      const th12 = rad(rumbo(a, b));
      const mLat = Math.max(Math.abs(a.lat), Math.abs(b.lat));
      const dLat = corredor / 60 + T.paso, dLon = corredor / (60 * Math.cos(rad(mLat))) + T.paso;
      const i0 = Math.max(0, Math.floor((Math.min(a.lat, b.lat) - dLat - T.lat0) / T.paso)), i1 = Math.min(T.filas - 1, Math.ceil((Math.max(a.lat, b.lat) + dLat - T.lat0) / T.paso));
      const j0 = Math.max(0, Math.floor((Math.min(a.lon, b.lon) - dLon - T.lon0) / T.paso)), j1 = Math.min(T.cols - 1, Math.ceil((Math.max(a.lon, b.lon) + dLon - T.lon0) / T.paso));
      const reg = { tramo: `${a.id}–${b.id}`, i: t.i, max: SIN_DATO, cercaMax: SIN_DATO, pto: null, cubierto: i1 >= i0 && j1 >= j0 };
      for (let i = i0; i <= i1; i++) {
        const lat = T.lat0 + (i + 0.5) * T.paso;
        for (let j = j0; j <= j1; j++) {
          const e = T.elev[i * T.cols + j];
          if (e === SIN_DATO) continue;
          const c = { lat, lon: T.lon0 + (j + 0.5) * T.paso };
          // Distancia de la celda a la ruta: transversal (cross-track) y a lo largo (along-track) del tramo
          const d13 = distancia(a, c) / R_NM, th13 = rad(rumbo(a, c));
          const xt = Math.asin(Math.max(-1, Math.min(1, Math.sin(d13) * Math.sin(th13 - th12))));
          let at = Math.acos(Math.max(-1, Math.min(1, Math.cos(d13) / Math.cos(xt)))) * R_NM;
          if (Math.cos(th13 - th12) < 0) at = -at;
          let lateral, pos;
          if (at < 0) { lateral = distancia(a, c); pos = 0; } else if (at > t.dist) { lateral = distancia(b, c); pos = t.dist; } else { lateral = Math.abs(xt) * R_NM; pos = at; }
          const ef = lateral - medioCelda;
          if (ef > corredor) continue;
          // La celda ocupa ±media diagonal a lo largo de la ruta: se anota en todos los pedazos que toca
          // (si solo se anotara en el de su centro, quedarían huecos entre celdas)
          const k0 = Math.max(0, Math.floor(Math.max(inicio, inicio + pos - medioCelda) / paso));
          const k1 = Math.min(nb - 1, Math.floor(Math.min(inicio + t.dist - 1e-9, inicio + pos + medioCelda) / paso));
          for (let k = k0; k <= k1; k++) {
            if (e > perfil[k].terr) perfil[k].terr = e;
            if (ef <= cerca && e > perfil[k].cerca) perfil[k].cerca = e;
          }
          if (e > reg.max) { reg.max = e; reg.pto = { lat: c.lat, lon: c.lon, lateral, pos, lado: xt >= 0 ? 'derecha' : 'izquierda' }; }
          if (ef <= cerca && e > reg.cercaMax) reg.cercaMax = e;
        }
      }
      reg.ref = reg.max === SIN_DATO ? null : referenciaMORA(reg.max);
      tramos.push(reg);
      reg.d0 = inicio; inicio += t.dist; reg.d1 = inicio;
    }

    // Conflictos debajo de la ruta (±1 NM), fuera de los 3 NM de salida y llegada; se juntan los seguidos
    const conflictos = [];
    for (const p of perfil) {
      if (p.cerca === SIN_DATO || p.d1 <= terminal || p.d0 >= r.total - terminal) continue;
      const alt = Math.min(altitudEn(r, p.d0), altitudEn(r, p.d1));
      const nivel = alt <= p.cerca ? 'rojo' : alt < p.cerca + 500 ? 'ambar' : null;
      if (!nivel) continue;
      const ult = conflictos[conflictos.length - 1];
      if (ult && ult.nivel === nivel && Math.abs(ult.d1 - p.d0) < 1e-6) { ult.d1 = p.d1; if (p.cerca > ult.terr) { ult.terr = p.cerca; ult.alt = alt; } else ult.alt = Math.min(ult.alt, alt); }
      else conflictos.push({ nivel, d0: p.d0, d1: p.d1, terr: p.cerca, alt });
    }
    // A qué tramo pertenece cada conflicto, para nombrarlo
    for (const c of conflictos) { const t = tramos.find((x) => c.d0 >= x.d0 - 1e-6 && c.d0 < x.d1) || tramos[tramos.length - 1]; c.tramo = t.tramo; c.desdeSalidaTramo = c.d0 - t.d0; }
    // Referencia MORA más alta de los tramos con crucero, y la altitud sugerida que también cumple la semicircular
    const conDato = tramos.filter((t) => t.ref != null);
    const refMax = conDato.length ? Math.max(...conDato.map((t) => t.ref)) : null;
    const debajoRef = conDato.filter((t) => r.renglones.some((x) => x.tramo === t.i && x.fase === 'Crucero') && r.crucero < t.ref);
    const sugerida = (mc, minimo) => { let s = reglaSemicircular(mc, minimo).sugerida; while (s < minimo) s += 2000; return s; };
    for (const t of tramos) {
      const mc = r.tramos[t.i].mc;
      t.sugerida = t.ref == null ? null : sugerida(mc, Math.max(t.ref, 3500));
    }
    return { perfil, tramos, conflictos, refMax, debajoRef, fuente: T.fuente || '', cobertura: conDato.length === tramos.length };
  }
  // Convierte base64 (Int16 little-endian) a Int16Array: así viaja la rejilla dentro de navlog_terreno.js
  function decodificarRejilla(T) {
    if (T.elev) return T;
    const bin = typeof atob === 'function' ? atob(T.b64) : Buffer.from(T.b64, 'base64').toString('binary');
    const u8 = new Uint8Array(bin.length);
    for (let k = 0; k < bin.length; k++) u8[k] = bin.charCodeAt(k);
    return { ...T, elev: new Int16Array(u8.buffer) };
  }

  // Formato de navlog_terreno.js: un byte por celda = cientos de pies (redondeado hacia arriba); 255 = sin dato
  function rejillaDesdeCientos(meta, u8) {
    const elev = new Int16Array(u8.length);
    for (let k = 0; k < u8.length; k++) elev[k] = u8[k] === 255 ? SIN_DATO : u8[k] * 100;
    const { b64, ...resto } = meta;
    return { ...resto, elev };
  }

  const AIrNavlog = { rejillaDesdeCientos, distancia, rumbo, intermedio, cursoVerdadero, declinacion, anioDecimal, viento, reglaSemicircular, calcular, tres, hhmm, decl, coordOACI, leerCoord, norm360,
    altitudEn, referenciaMORA, revisarTerreno, decodificarRejilla, SIN_DATO };
  if (typeof module !== 'undefined' && module.exports) module.exports = AIrNavlog;   // Node (pruebas)
  if (raiz) raiz.AIrNavlog = AIrNavlog;                                               // navegador
})(typeof window !== 'undefined' ? window : null);
