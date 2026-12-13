/*
 * cartas.js — Motor de las cartas guiadas de AIrborne (sin dibujo).
 *
 * Funciona con cualquier carta de cartas_datos.js:
 *   1. Geometría: dónde queda cada punto, la pista, las esperas, los obstáculos y el relieve,
 *      en millas náuticas al este (x) y al norte (y) del punto de origen de la carta.
 *   2. Trayectoria del vuelo de demostración, punto por punto, con altitud y fase.
 *      Sabe volar finales VOR (gradiente hasta la MDA) e ILS (senda hasta la DA).
 *   3. Cálculos de comprobación (régimen de descenso, tiempos, distancias).
 *   4. Utilidades de la lección (calificar y revolver opciones).
 *
 * La página cartas.html usa este módulo para dibujar y animar.
 * Pruebas: node pruebas_cartas.js
 */
(function (raiz) {
  const PIES_POR_NM = 6076.12;
  const rad = (g) => (g * Math.PI) / 180;
  const norm360 = (a) => ((a % 360) + 360) % 360;
  const tres = (a) => String(Math.round(norm360(a)) || 360).padStart(3, '0'); // rumbo en tres cifras
  const CERO = { x: 0, y: 0 };

  // ---------------------------------------------------------------------------
  // 1. GEOMETRÍA BÁSICA
  // ---------------------------------------------------------------------------

  // Posición de un punto lat/lon respecto a un origen, en NM (x = este, y = norte).
  // En 30 NM el error de esta aproximación plana no se nota en el dibujo.
  function aNM(lat, lon, origen) {
    return { x: (lon - origen.lon) * 60 * Math.cos(rad(origen.lat)), y: (lat - origen.lat) * 60 };
  }
  // Punto sobre un radial magnético del origen: radial + variación este = rumbo verdadero.
  function enRadial(radialMag, dme, varEste) {
    const v = rad(radialMag + varEste);
    return { x: dme * Math.sin(v), y: dme * Math.cos(v) };
  }
  const dir = (rumboV) => ({ x: Math.sin(rad(rumboV)), y: Math.cos(rad(rumboV)) });
  const dist = (a, b) => Math.hypot(b.x - a.x, b.y - a.y);
  const rumboDe = (a, b) => norm360((Math.atan2(b.x - a.x, b.y - a.y) * 180) / Math.PI);
  const unitario = (a, b) => { const d = dist(a, b) || 1; return { x: (b.x - a.x) / d, y: (b.y - a.y) / d }; };

  // Óvalo de una espera. acercamientoV: curso verdadero del tramo de acercamiento.
  // El óvalo empieza en el fijo: viraje (índices 0-24), tramo de alejamiento, viraje (25-49)
  // y vuelve al fijo por el tramo de acercamiento (índice 50).
  function ovaloEspera(fijo, acercamientoV, tramoNM, radioNM, virajes, pasos = 24) {
    const u = dir(acercamientoV);
    const s = virajes === 'izquierda' ? -1 : 1;
    const lado = { x: s * u.y, y: -s * u.x }; // hacia el lado de la espera
    const puntos = [];
    const c1 = { x: fijo.x + lado.x * radioNM, y: fijo.y + lado.y * radioNM };
    const c2 = { x: c1.x - u.x * tramoNM, y: c1.y - u.y * tramoNM };
    const arco = (c, desde) => {
      for (let i = 0; i <= pasos; i++) {
        const a = desde + (s * Math.PI * i) / pasos;
        puntos.push({ x: c.x + radioNM * Math.sin(a), y: c.y + radioNM * Math.cos(a) });
      }
    };
    const a0 = Math.atan2(-lado.x, -lado.y); // ángulo del fijo visto desde el centro del primer viraje
    arco(c1, a0);
    arco(c2, a0 + Math.PI);
    puntos.push({ ...fijo });
    return puntos;
  }

  function bezier(p0, p1, p2, p3, t) {
    const m = 1 - t;
    return {
      x: m * m * m * p0.x + 3 * m * m * t * p1.x + 3 * m * t * t * p2.x + t * t * t * p3.x,
      y: m * m * m * p0.y + 3 * m * m * t * p1.y + 3 * m * t * t * p2.y + t * t * t * p3.y,
    };
  }

  // ---------------------------------------------------------------------------
  // 2. GEOMETRÍA DE UNA CARTA
  // ---------------------------------------------------------------------------

  // Posición de cada punto de la carta.
  // Un punto puede venir con lat/lon, o con radial y DME del VOR de origen, o de otro VOR
  // de la carta (campo `desde`, por ejemplo el NCP de Cancún).
  function posiciones(carta) {
    const o = carta.origen, varE = carta.varMagEste, pos = {};
    const ayuda = (id) => { const r = carta.radioayudas.find((x) => x.id === id); return aNM(r.lat, r.lon, o); };
    for (const [id, p] of Object.entries(carta.puntos)) {
      if (p.lat != null) pos[id] = aNM(p.lat, p.lon, o);
      else if (p.desde) { const b = ayuda(p.desde), q = enRadial(p.radial, p.dme, varE); pos[id] = { x: b.x + q.x, y: b.y + q.y }; }
      else pos[id] = p.radial == null ? { ...CERO } : enRadial(p.radial, p.dme, varE);
    }
    return pos;
  }
  // Posición de una radioayuda por su identificador (o el origen si no se da).
  function posAyuda(carta, id) {
    if (!id || id === carta.origen.id) return { ...CERO };
    const r = carta.radioayudas.find((x) => x.id === id);
    return aNM(r.lat, r.lon, carta.origen);
  }


  // Dimensiones de una espera, calculadas con matemáticas de vuelo (no a ojo):
  //  - Velocidad de referencia: 140 KIAS (avión de categoría B, abajo del máximo OACI).
  //  - TAS ≈ IAS × (1 + 2 % por cada 1000 ft): la velocidad verdadera crece con la altitud.
  //  - Viraje de régimen estándar (3°/s, 360° en 2 min): radio = TAS / (60 π) NM.
  //  - Alejamiento OACI: 1 min hasta 14000 ft; 1.5 min arriba de 14000 ft (sin viento).
  //  - Si la carta limita el alejamiento por DME (por ejemplo D-15/19), el tramo se calcula
  //    para que el fin del alejamiento quede exactamente en ese DME.
  //  - Velocidad máxima OACI en espera: 230 kt hasta 14000 ft (cat. A y B: 170 kt), 240 kt arriba.
  const VEL_ESPERA_KIAS = 140;
  function dimensionesEspera(carta, e, fijo, varE) {
    const alt = e.altPies || 10000;
    const tasKt = (e.velKIAS || VEL_ESPERA_KIAS) * (1 + (0.02 * alt) / 1000);
    const radioNM = tasKt / (60 * Math.PI);
    const minutos = alt > 14000 ? 1.5 : 1;
    let tramoNM = (tasKt / 60) * minutos;
    if (e.limiteDME) {
      // Fin del alejamiento: P(a) = fijo − u·a + lado·2r, con |P(a) − ayuda| = DME límite.
      const u = dir(e.acercamiento + varE), sg = e.virajes === 'izquierda' ? -1 : 1;
      const lado = { x: sg * u.y, y: -sg * u.x }, N = posAyuda(carta, e.limiteDME.ayuda);
      const w = { x: fijo.x + lado.x * 2 * radioNM - N.x, y: fijo.y + lado.y * 2 * radioNM - N.y };
      const wu = w.x * u.x + w.y * u.y, D = e.limiteDME.nm;
      tramoNM = wu + Math.sqrt(wu * wu - (w.x * w.x + w.y * w.y) + D * D);
    }
    return { tasKt, radioNM, tramoNM, minutos, velMaxKt: alt > 14000 ? 240 : 230 };
  }

  // Puntos de un tramo (recta o curva de Bézier) para dibujarlo o volarlo.
  function puntosTramo(carta, pos, tramo) {
    const a = pos[tramo.de], b = pos[tramo.a];
    if (tramo.tipo !== 'curva') return [a, b];
    // Curva: sale con el rumbo del tramo anterior y llega con el rumbo del tramo siguiente.
    const i = carta.ruta.indexOf(tramo);
    const prev = carta.ruta[i - 1], next = carta.ruta[i + 1];
    const salida = prev ? unitario(pos[prev.de], pos[prev.a]) : unitario(a, b);
    const llegada = next ? unitario(pos[next.de], pos[next.a]) : unitario(a, b);
    const k = tramo.k || 2;
    const p1 = { x: a.x + salida.x * k, y: a.y + salida.y * k };
    const p2 = { x: b.x - llegada.x * k, y: b.y - llegada.y * k };
    const out = [];
    for (let j = 0; j <= 40; j++) out.push(bezier(a, p1, p2, b, j / 40));
    return out;
  }

  function geometria(carta) {
    const o = carta.origen, varE = carta.varMagEste;
    const pos = posiciones(carta);
    const thr = aNM(carta.pista.thr.lat, carta.pista.thr.lon, o);
    const fin = aNM(carta.pista.fin.lat, carta.pista.fin.lon, o);
    const F = carta.final;
    // Dirección de la final: del fijo inicial de la final hacia el VOR (VOR) o el umbral (ILS).
    const desde = pos[F.desde];
    const hacia = F.tipo === 'VOR' ? pos[F.hacia] : thr; // ILS y RNP: hacia el umbral
    const dirFinal = unitario(desde, hacia);

    const ruta = carta.ruta.map((t) => ({ tramo: t, pts: puntosTramo(carta, pos, t) }));
    const alterna = (carta.rutaAlterna || []).map((t) => ({ tramo: t, pts: [pos[t.de], pos[t.a]] }));
    // Frustrada para el dibujo: desde el MAPt (VOR) o desde el umbral (ILS).
    const inicioFr = F.mapt === 'THR' ? thr : pos[F.mapt];
    const frustrada = [inicioFr, ...carta.frustradaRuta.puntos.map((id) => pos[id])];

    const esperas = (carta.esperas || []).map((e) => {
      const fijo = pos[e.fijo] || CERO;
      const d = dimensionesEspera(carta, e, fijo, varE);
      return { ...e, punto: fijo, radioNM: d.radioNM, tramoNM: d.tramoNM, tasKt: d.tasKt, minutos: d.minutos, velMaxKt: d.velMaxKt,
        ovalo: ovaloEspera(fijo, e.acercamiento + varE, d.tramoNM, d.radioNM, e.virajes) };
    });
    const conPos = (lista) => (lista || []).map((r) => ({ ...r, ...(r.lat != null ? aNM(r.lat, r.lon, o) : enRadial(r.radial, r.dme, varE)) }));
    const radioayudas = carta.radioayudas.map((r) => ({ ...r, ...aNM(r.lat, r.lon, o) }));
    const dmePos = aNM(carta.dme.lat, carta.dme.lon, o);

    return {
      pos, thr, fin, dirFinal, ruta, alterna, frustrada, esperas, radioayudas, dmePos, varE,
      obstaculos: conPos(carta.obstaculos), relieve: conPos(carta.relieve), cotas: conPos(carta.cotas),
    };
  }

  // Distancia sobre el curso de la final hasta el umbral (positiva antes del umbral).
  function distUmbral(g, p) { return (g.thr.x - p.x) * g.dirFinal.x + (g.thr.y - p.y) * g.dirFinal.y; }

  // Coordenada horizontal del perfil para un punto: lectura del DME de la carta o NM al umbral.
  function xPerfil(carta, g, p) { return carta.perfil.eje === 'dme' ? dist(g.dmePos, p) : distUmbral(g, p); }

  // Lectura del DME de cabina (para el panel del vuelo 3D).
  function lecturaDME(g, p) { return dist(g.dmePos, p); }

  // Límites de todo lo que se vuela o se dibuja (para encuadrar la planta y la escena 3D).
  function limites(carta, g) {
    const pts = [g.thr, g.fin, ...Object.values(g.pos), ...g.radioayudas, ...g.obstaculos, ...g.cotas];
    g.esperas.forEach((e) => pts.push(...e.ovalo));
    g.ruta.forEach((r) => pts.push(...r.pts));
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    for (const p of pts) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
    return { x0, x1, y0, y1 };
  }

  // ---------------------------------------------------------------------------
  // 3. CÁLCULOS DE COMPROBACIÓN
  // ---------------------------------------------------------------------------
  const regimenDescenso = (gsKt, porcentaje) => (gsKt * PIES_POR_NM / 60) * (porcentaje / 100);
  const regimenSenda = (gsKt, grados) => (gsKt * PIES_POR_NM / 60) * Math.tan(rad(grados));
  const segundos = (nm, gsKt) => (nm / gsKt) * 3600;
  const aSeg = (t) => { const [m, s] = t.split(':').map(Number); return m * 60 + s; };
  const piesPorNM = (porcentaje) => PIES_POR_NM * porcentaje / 100;

  // Distancia del origen (VOR) al umbral (NM).
  function dmeUmbral(carta) { return dist(CERO, geometria(carta).thr); }

  // ---------------------------------------------------------------------------
  // 4. TRAYECTORIA DE DEMOSTRACIÓN
  // ---------------------------------------------------------------------------
  // Devuelve { puntos, decisionS }: puntos cada ~0.05 NM con {x, y, alt, fase, rumbo, s}.
  // decisionS: distancia recorrida al llegar a la MDA o la DA (igual en los dos finales).
  // final: 'aterrizaje' (pista a la vista) o 'frustrada' (sin referencias visuales).
  // Las altitudes publicadas se respetan; entre fijos el descenso es ilustrativo.

  function trayectoria(carta, final = 'aterrizaje') {
    const g = geometria(carta);
    const pos = g.pos;
    const F = carta.final;
    const pts = [];
    const paso = 0.05;
    const TEMPRANO = 300; // ft por NM al bajar "temprano" en un tramo
    const empuja = (p, alt, fase) => {
      const prev = pts[pts.length - 1];
      const d = prev ? dist(prev, p) : 0;
      const rumbo = prev && d > 1e-6 ? rumboDe(prev, p) : (prev ? prev.rumbo : 0);
      pts.push({ x: p.x, y: p.y, alt, fase, rumbo, s: prev ? prev.s + d : 0 });
    };
    // Recorre una polilínea calculando la altitud con altDe(distancia recorrida en el tramo, fracción).
    const recorre = (lista, altDe, fase) => {
      let acum = 0;
      const total = lista.reduce((t, p, i) => (i ? t + dist(lista[i - 1], p) : 0), 0);
      for (let i = 1; i < lista.length; i++) {
        const a = lista[i - 1], b = lista[i];
        const n = Math.max(1, Math.round(dist(a, b) / paso));
        for (let j = 1; j <= n; j++) {
          const t = j / n, p = { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t };
          const dd = acum + dist(a, b) * t;
          empuja(p, altDe(dd, total ? dd / total : 1, p), typeof fase === 'function' ? fase(p) : fase);
        }
        acum += dist(a, b);
      }
    };

    // a) Ruta hasta el fijo de la final.
    const primero = carta.ruta[0].de;
    let alt = carta.puntos[primero].altPies;
    empuja(pos[primero], alt, `Sobre ${carta.puntos[primero].etiqueta}`);
    for (const t of carta.ruta) {
      const ini = alt, meta = carta.puntos[t.a].altPies ?? alt;
      const lista = puntosTramo(carta, pos, t);
      const altDe = (dd, fr) => {
        if (t.perfil === 'lineal') return ini + (meta - ini) * fr;
        if (t.perfil === 'temprano') return Math.max(meta, ini - dd * TEMPRANO);
        return ini;
      };
      recorre(lista, altDe, t.fase);
      alt = pts[pts.length - 1].alt;
    }

    // b) Final.
    const dec = F.decision;
    const desde = pos[F.desde];
    const elevThr = carta.pista.elevThrPies;
    let decisionS = null;
    const marcaDecision = () => { if (decisionS == null) decisionS = pts[pts.length - 1].s; };

    if (F.tipo === 'VOR') {
      const ppn = piesPorNM(F.gradiente);
      const altIni = alt;
      const glide = (dd) => altIni - dd * ppn; // dd: NM recorridas desde el fijo de la final
      const faseV = (p) => {
        const a = glide(dist(desde, p));
        if (a > dec.altPies) return `Final: ${F.gradiente}% hacia la MDA`;
        return final === 'frustrada' ? 'En la MDA: sin pista a la vista' : 'Pista a la vista: aterriza';
      };
      if (final === 'aterrizaje') {
        // Hasta unos 1000 ft después del umbral (ilustrativo).
        const toque = { x: g.thr.x + g.dirFinal.x * 0.25, y: g.thr.y + g.dirFinal.y * 0.25 };
        recorre([desde, toque], (dd) => {
          const a = Math.max(elevThr, glide(dd));
          return a;
        }, faseV);
        pts[pts.length - 1].alt = elevThr;
      } else {
        recorre([desde, pos[F.hacia]], (dd) => Math.max(dec.altPies, glide(dd)), faseV);
      }
      // La decisión: primer punto en la MDA o por debajo.
      const i = pts.findIndex((p, k) => k > 0 && /MDA|Pista/.test(p.fase) && !/hacia/.test(p.fase));
      decisionS = pts[i].s;
    } else {
      // ILS: nivelado hasta interceptar la senda y luego la senda hasta la DA.
      const tanGP = Math.tan(rad(F.gpGrados));
      const senda = (p) => elevThr + F.tchPies + distUmbral(g, p) * PIES_POR_NM * tanGP;
      const altFAP = alt;
      const faseI = (p) => {
        const a = Math.min(altFAP, senda(p));
        if (a > dec.altPies) return senda(p) >= altFAP ? 'Final: interceptando la senda' : `Final: en la senda de ${F.gpGrados}°`;
        return final === 'frustrada' ? 'En la DA: sin referencias, frustrada' : 'Pista a la vista: aterriza';
      };
      if (final === 'aterrizaje') {
        const toque = { x: g.thr.x + g.dirFinal.x * 0.25, y: g.thr.y + g.dirFinal.y * 0.25 };
        recorre([desde, toque], (dd, fr, p) => Math.max(elevThr, Math.min(altFAP, senda(p))), faseI);
        pts[pts.length - 1].alt = elevThr;
        const i = pts.findIndex((p) => /Pista/.test(p.fase));
        decisionS = pts[i].s;
      } else {
        // Punto de la DA sobre la final.
        const dU = (dec.altPies - elevThr - F.tchPies) / (PIES_POR_NM * tanGP);
        const pDA = { x: g.thr.x - g.dirFinal.x * dU, y: g.thr.y - g.dirFinal.y * dU };
        recorre([desde, pDA], (dd, fr, p) => Math.max(dec.altPies, Math.min(altFAP, senda(p))), faseI);
        marcaDecision();
        pts[pts.length - 1].fase = 'En la DA: sin referencias, frustrada';
      }
    }
    if (final === 'aterrizaje') return { puntos: pts, decisionS };

    // c) Frustrada: asciende con el gradiente de la carta hasta la altitud máxima.
    const FR = carta.frustradaRuta;
    const sube = piesPorNM(FR.ascenso);
    // topes: altitud máxima en cada tramo (por ejemplo, Cancún: mantener 2000 hasta D-8 CUN).
    FR.puntos.forEach((id, k) => {
      const ini = pts[pts.length - 1];
      const altIni = ini.alt, tope = (FR.topes && FR.topes[k]) || FR.altMaxPies;
      recorre([ini, pos[id]], (dd) => Math.min(tope, altIni + dd * sube), (FR.fases && FR.fases[k]) || 'Aproximación frustrada');
    });
    // Espera al final de la frustrada (si la carta la tiene): la entrada que corresponde
    // según el rumbo de llegada (directa, lágrima o paralela) y una vuelta completa.
    if (FR.espera) {
      const esp = g.esperas.find((e) => e.id === FR.espera);
      const previo = FR.puntos.length > 1 ? pos[FR.puntos[FR.puntos.length - 2]] : pts[0];
      const ent = entradaEspera(carta, g, esp, previo);
      const altEn = () => Math.min(FR.altMaxPies, pts[pts.length - 1].alt + paso * sube);
      ent.tramos.forEach((t) => recorre([pts[pts.length - 1], ...t.puntos.slice(1)], altEn, t.fase));
    }
    return { puntos: pts, decisionS };
  }


  // ---------------------------------------------------------------------------
  // 4b. ENTRADA A LA ESPERA (OACI Doc 8168: sectores de 110°, 70° y 180°)
  // ---------------------------------------------------------------------------
  // Se decide con el rumbo de llegada al fijo comparado con el curso de acercamiento.
  // rb = (rumbo de llegada + 180) − acercamiento: es la marcación desde el fijo hacia
  // donde viene el avión, medida desde el curso de acercamiento.
  //   Espera a la derecha: paralela 0°–110°, lágrima 110°–180°, directa 180°–360°.
  //   Espera a la izquierda: el espejo (paralela 250°–360°, lágrima 180°–250°, directa 0°–180°).
  // En los límites exactos la OACI permite ±5° de margen; aquí el caso «llegas volando
  // justo sobre el curso de alejamiento» (rb = 0) se resuelve con la paralela, que es la
  // forma natural de volarlo.
  function tipoEntrada(rumboLlegada, acercamiento, virajes) {
    let rb = norm360(rumboLlegada + 180 - acercamiento);
    if (rb > 357.5) rb = 0; // redondeos: llegar sobre la recíproca cuenta como 0°
    if (virajes === 'izquierda') rb = rb === 0 ? 0 : 360 - rb; // espejo
    const tipo = rb < 110 ? 'paralela' : rb < 180 ? 'lagrima' : 'directa';
    return { tipo, rb };
  }

  // Curva de Bézier cúbica muestreada (para virajes suaves de la entrada).
  function curvaBezier(p0, p1, p2, p3, n = 24) {
    const out = [];
    for (let i = 0; i <= n; i++) {
      const t = i / n, a = (1 - t) ** 3, b = 3 * (1 - t) ** 2 * t, c = 3 * (1 - t) * t * t, d = t ** 3;
      out.push({ x: a * p0.x + b * p1.x + c * p2.x + d * p3.x, y: a * p0.y + b * p1.y + c * p2.y + d * p3.y });
    }
    return out;
  }
  const suma = (p, v, k) => ({ x: p.x + v.x * k, y: p.y + v.y * k });

  // Devuelve el tipo de entrada, los datos para explicarla y los tramos que vuela el avión.
  function entradaEspera(carta, g, esp, previo) {
    const fijo = esp.punto, ov = esp.ovalo, varE = g.varE;
    const r = esp.radioNM || 0.7, L = esp.tramoNM || 2;
    const u = dir(esp.acercamiento + varE); // sentido del acercamiento (verdadero)
    const s = esp.virajes === 'izquierda' ? -1 : 1;
    const lado = { x: s * u.y, y: -s * u.x }; // hacia el lado de la espera
    const atras = { x: -u.x, y: -u.y }; // sentido del alejamiento
    const llegV = rumboDe(previo, fijo);
    const llegM = esp.llegadaMag != null ? esp.llegadaMag : norm360(llegV - varE);
    const { tipo, rb } = tipoEntrada(llegM, esp.acercamiento, esp.virajes);
    const da = unitario(previo, fijo);
    const alej = norm360(esp.acercamiento + 180);
    const giro = esp.virajes === 'izquierda' ? 'izquierda' : 'derecha';
    const contra = esp.virajes === 'izquierda' ? 'derecha' : 'izquierda';
    const nombre = esp.rotulo || esp.fijo;
    const dme = /D-(\d+)\/(\d+)/.exec(esp.rotulo || '');
    const finAlej = dme ? `hasta DME ${dme[2]}` : '1 minuto';
    const tramos = [];
    if (tipo === 'directa') {
      // Al cruzar el fijo viras al lado de la espera y entras al tramo de alejamiento.
      tramos.push({ fase: `Entrada directa: viraje a la ${giro} al alejamiento ${tres(alej)}°`, puntos: curvaBezier(fijo, suma(fijo, da, r * 1.2), suma(ov[24], u, r * 1.2), ov[24]) });
      tramos.push({ fase: `Alejamiento ${tres(alej)}° · ${finAlej}`, puntos: ov.slice(24, 26) });
      tramos.push({ fase: `Viraje a la ${giro} al acercamiento ${tres(esp.acercamiento)}°`, puntos: ov.slice(25, 50) });
      tramos.push({ fase: `Acercamiento ${tres(esp.acercamiento)}° al fijo ${nombre}`, puntos: ov.slice(49) });
    } else if (tipo === 'lagrima') {
      // Alejamiento a 30° del curso, hacia el lado de la espera; luego viraje para interceptar.
      const o = { x: atras.x * Math.cos(rad(30)) + lado.x * Math.sin(rad(30)), y: atras.y * Math.cos(rad(30)) + lado.y * Math.sin(rad(30)) };
      const A = suma(fijo, o, Math.min(1.2, L * 0.4)), E = suma(fijo, o, L);
      const J = suma(fijo, atras, L * 0.55);
      const rumboLag = norm360(rumboDe(fijo, E) - varE);
      tramos.push({ fase: `Lágrima: viraje a rumbo ${tres(rumboLag)}° (30° hacia el lado de la espera)`, puntos: curvaBezier(fijo, suma(fijo, da, r), suma(A, atras, -r * 0.6), A) });
      tramos.push({ fase: `Lágrima: rumbo ${tres(rumboLag)}° · ${finAlej}`, puntos: [A, E] });
      tramos.push({ fase: `Viraje a la ${giro} para interceptar el acercamiento ${tres(esp.acercamiento)}°`, puntos: curvaBezier(E, suma(E, o, r * 2.2), suma(J, atras, r * 2.2), J) });
      tramos.push({ fase: `Acercamiento ${tres(esp.acercamiento)}° al fijo ${nombre}`, puntos: [J, fijo] });
    } else {
      // Paralela: rumbo de alejamiento por el lado contrario a la espera; luego viraje
      // de más de 180° hacia el lado de la espera para interceptar el acercamiento.
      const A = suma(suma(fijo, atras, Math.min(1.2, L * 0.4)), lado, -0.45);
      const B = suma(suma(fijo, atras, L), lado, -0.45);
      const J = suma(fijo, atras, L * 0.4);
      // Intercepta el acercamiento con unos 45°, viniendo desde el lado de la espera.
      const t45 = { x: (u.x - lado.x) * Math.SQRT1_2, y: (u.y - lado.y) * Math.SQRT1_2 };
      tramos.push({ fase: `Paralela: viraje a rumbo ${tres(alej)}° (lado contrario a la espera)`, puntos: curvaBezier(fijo, suma(fijo, da, r), suma(A, atras, -r * 0.6), A) });
      tramos.push({ fase: `Paralela: rumbo ${tres(alej)}° · ${finAlej}`, puntos: [A, B] });
      tramos.push({ fase: `Viraje a la ${contra} (más de 180°) para interceptar el acercamiento ${tres(esp.acercamiento)}°`, puntos: curvaBezier(B, suma(B, atras, r * 2.6), suma(J, t45, -r * 3.2), J) });
      tramos.push({ fase: `Acercamiento ${tres(esp.acercamiento)}° al fijo ${nombre}`, puntos: [J, fijo] });
    }
    // Ya establecido: una vuelta completa al circuito.
    const fe = `Espera ${nombre}: virajes a la ${giro}, alejamiento ${finAlej}`;
    tramos.push({ fase: fe, puntos: ov.slice(0, 51) });
    return { tipo, rb, rumboLlegadaMag: llegM, alejamiento: alej, giro, contra, finAlej, nombre, tramos };
  }

  // Paso de lección generado para la espera de la frustrada (si la carta la tiene).
  // Se inserta antes del briefing; los datos salen de la geometría de la carta.
  function pasoEspera(carta, g) {
    const FR = carta.frustradaRuta;
    if (!FR || !FR.espera) return null;
    const esp = g.esperas.find((e) => e.id === FR.espera);
    const previo = FR.puntos.length > 1 ? g.pos[FR.puntos[FR.puntos.length - 2]] : g.pos[carta.final.mapt || carta.final.hacia] || g.thr;
    const e = entradaEspera(carta, g, esp, previo);
    const NOM = { directa: 'directa', lagrima: 'en lágrima (teardrop)', paralela: 'paralela' };
    const como = {
      directa: `Al cruzar el fijo viras a la <b>${e.giro}</b> directo al alejamiento <b>${tres(e.alejamiento)}°</b>, vuelas ${e.finAlej} y viras a la ${e.giro} al acercamiento.`,
      lagrima: `Al cruzar el fijo tomas un rumbo <b>30° hacia el lado de la espera</b> respecto al alejamiento, vuelas ${e.finAlej} y viras a la <b>${e.giro}</b> para interceptar el acercamiento <b>${tres(esp.acercamiento)}°</b>.`,
      paralela: `Al cruzar el fijo viras al rumbo de alejamiento <b>${tres(e.alejamiento)}°</b> pero por el <b>lado contrario</b> a la espera, vuelas ${e.finAlej}, y viras a la <b>${e.contra}</b> (más de 180°, hacia el lado de la espera) para interceptar el acercamiento <b>${tres(esp.acercamiento)}°</b> o regresar al fijo.`,
    }[e.tipo];
    const otras = ['directa', 'lagrima', 'paralela'];
    const tiempo = /DME/.test(e.finAlej) ? `El alejamiento no se mide en tiempo: termina en ${e.finAlej.replace('hasta ', '')} (por eso la carta dice ${esp.rotulo}).` : `A ${esp.altPies} ft el alejamiento dura ${esp.minutos === 1 ? '1 minuto' : '1.5 minutos'} (OACI: 1 min hasta 14000 ft, 1.5 min arriba).`;
    // Altitudes: con qué altitud llegas al fijo y dónde terminas el ascenso (sale de la trayectoria).
    const tr = trayectoria(carta, 'frustrada').puntos;
    const iEnt = tr.findIndex((q) => /^(Entrada directa|Lágrima|Paralela)/.test(q.fase));
    const altLlega = Math.round(tr[Math.max(0, iEnt)].alt / 10) * 10;
    const iTope = tr.findIndex((q, k) => k >= iEnt && q.alt >= FR.altMaxPies);
    const dondeTope = altLlega >= FR.altMaxPies ? 'ya nivelado' : iTope < 0 ? 'todavía subiendo' : /^Espera/.test(tr[iTope].fase) ? 'y terminas de subir ya en el circuito' : 'y terminas de subir durante la entrada';
    const altTxt = `Con el ascenso estándar de ${FR.ascenso} % llegas al fijo a unos <b>${altLlega} ft</b> ${altLlega >= FR.altMaxPies ? '' : `y la espera es a <b>${FR.altMaxPies} ft</b>: sigues subiendo `}${dondeTope}. Subir en la espera está permitido: la carta lo indica («${FR.textoAscenso || 'hasta alcanzar la altitud de espera'}»).`;
    const geomTxt = `Así está dibujada: a ${esp.altPies} ft, un avión a ${Math.round(esp.tasKt / (1 + 0.02 * esp.altPies / 1000))} KIAS lleva unos ${Math.round(esp.tasKt)} kt de velocidad verdadera; el viraje estándar (3°/s) tiene un radio de ${esp.radioNM.toFixed(2)} NM${/DME/.test(e.finAlej) ? '' : ` y en 1 minuto recorre ${esp.tramoNM.toFixed(1)} NM`}.`;
    return {
      id: 'espera', titulo: 'Cómo se vuela la espera de la frustrada', zona: 'planta', capas: ['frustrada'], diagramaEspera: true,
      texto: [
        `La frustrada termina en la <b>espera ${e.nombre}</b>: acercamiento <b>${tres(esp.acercamiento)}°</b>, virajes a la <b>${e.giro}</b>, ${FR.altMaxPies} ft.`,
        `Llegas al fijo con rumbo <b>${tres(e.rumboLlegadaMag)}°</b>. Con ese rumbo te toca una entrada <b>${NOM[e.tipo]}</b>. ${como}`,
        'Cómo saberlo en vuelo: imagina una línea por el fijo a 70° del curso de acercamiento, del lado de la espera. Se forman tres sectores: <b>paralela</b> (110°), <b>lágrima</b> (70°) y <b>directa</b> (180°). La OACI da ±5° de margen en los límites.',
        altTxt + (FR.notaAltitud ? ' ' + FR.notaAltitud : ''),
        `${tiempo} Velocidad máxima en espera ${esp.altPies > 14000 ? 'arriba de 14000 ft: 240 kt' : 'hasta 14000 ft: 230 kt (categorías A y B: 170 kt)'}. Ya en el circuito, corriges el viento en el alejamiento para que el acercamiento quede de ${esp.minutos === 1 ? '1 minuto' : '1.5 minutos'}. ${geomTxt}`,
      ],
      preguntas: [
        { p: `Llegas a la espera ${e.nombre} con rumbo ${tres(e.rumboLlegadaMag)}°. ¿Qué entrada haces?`, o: otras.map((t) => 'Entrada ' + NOM[t]), ok: otras.indexOf(e.tipo),
          e: `Con ese rumbo caes en el sector de la entrada ${NOM[e.tipo]}. ${como.replace(/<[^>]+>/g, '')}` },
        { p: `¿Hacia qué lado son los virajes de esta espera?`, o: [`A la ${e.giro}`, `A la ${e.contra}`, 'Siempre a la derecha, sin importar la carta', 'Los decide el piloto'], ok: 0,
          e: `La carta la publica con virajes a la ${e.giro}. Una espera estándar es a la derecha; si es a la izquierda, la carta lo indica.` },
      ],
      entrada: e,
    };
  }
  // Para cartas cuya frustrada termina en «instrucciones del ATC» (no hay espera publicada):
  // tres esperas HIPOTÉTICAS asignadas por el control en el último fijo de la frustrada, una
  // de cada entrada (dos estándar a la derecha y una no estándar a la izquierda). Los cursos se
  // eligen a partir del rumbo real de llegada para que cada una caiga a media cuña de su sector.
  // Se marca claramente que NO están en la carta.
  const r5 = (x) => Math.round(norm360(x) / 5) * 5 || 360;
  function pasoEsperaATC(carta, g) {
    const FR = carta.frustradaRuta, cfg = carta.esperaATC;
    if (!cfg || FR.espera) return null;
    const idF = FR.puntos[FR.puntos.length - 1], idP = FR.puntos[FR.puntos.length - 2];
    const fijo = g.pos[idF], previo = g.pos[idP], nombre = carta.puntos[idF].nombre;
    // Rumbo de llegada: el publicado en la carta si lo hay (último tramo de la frustrada); si no, el calculado.
    const pub = FR.rotulos && FR.rotulos[FR.rotulos.length - 1];
    const H = pub ? Number(pub.replace('°', '')) : norm360(rumboDe(previo, fijo) - g.varE);
    const casos = [
      { acercamiento: r5(H + 35), virajes: 'derecha' },     // rb = 145° → lágrima
      { acercamiento: r5(H - 125), virajes: 'izquierda' },  // espejo de rb 55° → paralela
      { acercamiento: r5(H - 90), virajes: 'derecha' },     // rb = 270° → directa (a media cuña)
    ];
    const NOM = { directa: 'directa', lagrima: 'en lágrima (teardrop)', paralela: 'paralela' };
    const orden = ['directa', 'lagrima', 'paralela'];
    const escenarios = casos.map((c, k) => {
      const e0 = { id: 'ATC' + k, fijo: idF, acercamiento: c.acercamiento, virajes: c.virajes, altPies: cfg.altPies, rotulo: nombre };
      const d = dimensionesEspera(carta, e0, fijo, g.varE);
      const esp = { ...e0, punto: fijo, ...d, llegadaMag: H, ovalo: ovaloEspera(fijo, c.acercamiento + g.varE, d.tramoNM, d.radioNM, c.virajes) };
      return { esp, previo, entrada: entradaEspera(carta, g, esp, previo) };
    });
    const m = escenarios[0].esp;
    const preguntas = escenarios.map(({ esp, entrada }) => ({
      p: `ATC: «Espere en ${nombre}, curso de acercamiento ${tres(esp.acercamiento)}°, virajes a la ${esp.virajes}, ${cfg.altPies} ft». Llegas con rumbo ${tres(entrada.rumboLlegadaMag)}°. ¿Qué entrada haces?`,
      o: orden.map((t) => 'Entrada ' + NOM[t]), ok: orden.indexOf(entrada.tipo),
      e: (() => {
        const bruto = Math.round(norm360(entrada.rumboLlegadaMag + 180 - esp.acercamiento));
        const cuenta = `rb = ${tres(entrada.rumboLlegadaMag)}° + 180° − ${tres(esp.acercamiento)}° = ${bruto}°`;
        const espejo = esp.virajes === 'izquierda' ? `; como la espera es a la izquierda se mide en espejo: 360° − ${bruto}° = ${(360 - bruto) % 360}°` : '';
        return `${cuenta}${espejo}. Cae en el sector de la entrada ${NOM[entrada.tipo]}. Mira el diagrama que aparece abajo.`;
      })(),
    }));
    preguntas.push({
      p: `En esas esperas a ${cfg.altPies} ft, ¿cuánto dura el alejamiento y cuál es la velocidad máxima (OACI)?`,
      o: m.minutos === 1.5 ? ['1.5 minutos y 240 kt', '1 minuto y 230 kt', '1 minuto y 240 kt', '2 minutos y 265 kt'] : ['1 minuto y 230 kt', '1.5 minutos y 240 kt', '1.5 minutos y 230 kt', '2 minutos y 200 kt'], ok: 0,
      e: `${cfg.altPies > 14000 ? 'Arriba' : 'Hasta'} de 14000 ft: ${m.minutos === 1.5 ? '1.5 minutos y 240 kt' : '1 minuto y 230 kt (categorías A y B: 170 kt)'}.`,
    });
    const texto = [
      `Esta frustrada <b>no termina en una espera publicada</b>: llegas a <b>${nombre}</b> y sigues instrucciones del ATC. Muchas veces la instrucción es esperar: el control te da el fijo, el curso de acercamiento, el lado de los virajes (si no lo dice, son a la derecha: espera estándar), la altitud y la hora prevista de autorización (EFC).`,
      `<b>Ejercicio de práctica, no está en la carta:</b> tres esperas hipotéticas en ${nombre} a ${cfg.altPies} ft, todas con tu rumbo real de llegada, <b>${tres(H)}°</b>. Para cada una calcula rb = rumbo de llegada + 180° − curso de acercamiento. Espera a la derecha: paralela de 0° a 110°, lágrima de 110° a 180°, directa de 180° a 360°. A la izquierda, en espejo.`,
      `${cfg.altPies > 14000 ? `Ojo con la altitud: a ${cfg.altPies} ft estás arriba de 14000, así que el alejamiento es de <b>1.5 minutos</b> y la velocidad máxima <b>240 kt</b>.` : `A ${cfg.altPies} ft el alejamiento es de 1 minuto y la velocidad máxima 230 kt (categorías A y B: 170 kt).`} Al contestar cada pregunta aparece el diagrama con la entrada.`,
    ];
    if (carta.fallaCom) texto.push(`<b>Si pierdes comunicaciones</b> la carta sí trae el procedimiento: ${carta.fallaCom.es} ${cfg.notaFallaCom || ''}`);
    return { id: 'espera', titulo: 'La frustrada termina con el ATC: practica la espera', zona: 'planta', capas: ['frustrada'], texto, preguntas, escenarios };
  }
  function pasosConEspera(carta, g) {
    const base = carta.pasos.filter((p) => p.id !== 'espera');
    const pe = pasoEspera(carta, g) || pasoEsperaATC(carta, g);
    if (!pe) return base;
    const i = base.findIndex((p) => p.briefing);
    return i < 0 ? [...base, pe] : [...base.slice(0, i), pe, ...base.slice(i)];
  }

  // ---------------------------------------------------------------------------
  // 5. LECCIÓN
  // ---------------------------------------------------------------------------
  function calificar(pregunta, indice) { return { correcta: indice === pregunta.ok, explicacion: pregunta.e }; }

  // Revuelve las opciones de forma reproducible (misma semilla, mismo orden).
  function revolver(pregunta, semilla) {
    const orden = pregunta.o.map((_, i) => i);
    let s = semilla >>> 0 || 1;
    for (let i = orden.length - 1; i > 0; i--) {
      s = (s * 1664525 + 1013904223) >>> 0;
      const j = s % (i + 1);
      [orden[i], orden[j]] = [orden[j], orden[i]];
    }
    return { opciones: orden.map((i) => pregunta.o[i]), ok: orden.indexOf(pregunta.ok) };
  }

  const api = {
    PIES_POR_NM, aNM, enRadial, dir, dist, rumboDe, unitario, ovaloEspera, dimensionesEspera, tipoEntrada, entradaEspera, pasoEspera, pasoEsperaATC, pasosConEspera, posiciones, posAyuda, puntosTramo, geometria,
    distUmbral, xPerfil, lecturaDME, limites,
    regimenDescenso, regimenSenda, segundos, aSeg, piesPorNM, dmeUmbral,
    trayectoria, calificar, revolver,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.AIrCartas = api;
})(typeof window !== 'undefined' ? window : globalThis);
