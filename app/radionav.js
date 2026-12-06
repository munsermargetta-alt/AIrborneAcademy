/*
 * radionav.js — Núcleo de física del Entrenador de radionavegación (VOR, NDB, DME).
 *
 * Aquí solo hay CÁLCULOS: no se dibuja nada. Así cada número se prueba solo (pruebas_radionav.js).
 *
 * CONVENCIONES (todas en grados, nudos, pies y millas náuticas):
 *   - Rumbos y radiales de 0 a 360 (el 0 se muestra como 360, como en cabina).
 *   - Variación magnética: ESTE positiva, OESTE negativa. Magnético = Verdadero − Variación.
 *     En México la variación es Este (≈ +5° a +11°).
 *   - Viento: dirección DE DONDE SOPLA (verdadera) y velocidad en nudos, como en el METAR.
 *   - 1 NM = 1 852 m exactos (definición internacional); 1 pie = 0.3048 m exactos.
 *
 * GEODESIA: la Tierra NO es plana ni una esfera perfecta. Distancias y rumbos se calculan sobre el
 * elipsoide WGS-84 con GeographicLib (Karney, 2013), la referencia mundial en precisión (error del
 * orden de nanómetros). La biblioteca vive en vendor/geographiclib.js (licencia MIT).
 *
 * LO QUE CADA INSTRUMENTO "SABE" (y por qué importa):
 *   - VOR: el radial se mide EN LA ESTACIÓN, respecto al norte magnético con el que se alineó la
 *     estación (su variación publicada, que puede ser vieja). Por eso el RMI de un VOR marca
 *     radial + 180, y no exactamente el rumbo geodésico desde el avión: la diferencia es la
 *     convergencia de meridianos (≈ 0.5° a 100 NM en México). Lo modelamos tal cual.
 *   - NDB/ADF: el ADF mide en el AVIÓN el ángulo entre la nariz y la estación (marcación relativa).
 *     El rumbo magnético a la estación (QDM) usa la variación LOCAL donde está el avión.
 *   - DME: mide distancia INCLINADA (en diagonal) desde la antena, no distancia sobre el suelo.
 */
(function (raiz) {
  'use strict';
  const geo = (typeof module !== 'undefined' && module.exports) ? require('./vendor/geographiclib.js') : raiz.geodesic;
  const WGS84 = geo.Geodesic.WGS84;

  /* ---------- Constantes exactas ---------- */
  const M_POR_NM = 1852;              // metros por milla náutica (exacto)
  const M_POR_PIE = 0.3048;           // metros por pie (exacto)
  const PIES_POR_NM = M_POR_NM / M_POR_PIE; // 6 076.115 48…
  const G0 = 9.80665;                 // gravedad estándar, m/s² (exacta por definición)
  const RAD = Math.PI / 180;

  /* ---------- Ángulos ---------- */
  // Lleva cualquier ángulo a [0, 360)
  const norm360 = (a) => { const r = a % 360; return r < 0 ? r + 360 : r; };
  // Lleva cualquier ángulo a (−180, 180]: sirve para "cuánto y hacia qué lado"
  const norm180 = (a) => { const r = norm360(a); return r > 180 ? r - 360 : r; };
  // Formato de cabina: 3 dígitos y 360 en vez de 000 (redondeado al grado)
  const formatoRumbo = (a) => { let r = Math.round(norm360(a)); if (r === 0) r = 360; return String(r).padStart(3, '0'); };

  /* ---------- Geodesia (WGS-84) ---------- */
  // Distancia y rumbos verdaderos entre dos puntos.
  //   rumboSalida: rumbo verdadero al salir del punto 1 hacia el 2
  //   rumboLlegada: rumbo verdadero con el que se llega al punto 2 (sigue la misma geodésica)
  function inversa(lat1, lon1, lat2, lon2) {
    const r = WGS84.Inverse(lat1, lon1, lat2, lon2);
    return { distNM: r.s12 / M_POR_NM, rumboSalida: norm360(r.azi1), rumboLlegada: norm360(r.azi2) };
  }
  // Punto al que se llega saliendo de (lat, lon) con un rumbo verdadero y recorriendo distNM.
  function directa(lat, lon, rumbo, distNM) {
    const r = WGS84.Direct(lat, lon, rumbo, distNM * M_POR_NM);
    return { lat: r.lat2, lon: norm180(r.lon2), rumboLlegada: norm360(r.azi2) };
  }

  /* ---------- Variación magnética ---------- */
  // Variación en el avión: promedio ponderado por la inversa de la distancia a las estaciones
  // del escenario (usa la variación LOCAL de cada una, no la de alineación del VOR).
  // Entre estaciones a menos de ~200 NM en México, la variación cambia menos de 2°, así que
  // esta interpolación queda dentro de ±0.3° del modelo magnético mundial.
  function variacionLocal(avion, estaciones) {
    let suma = 0, pesos = 0;
    for (const e of estaciones) {
      const d = Math.max(inversa(avion.lat, avion.lon, e.lat, e.lon).distNM, 0.01);
      const w = 1 / d; suma += w * e.varLocal; pesos += w;
    }
    return pesos ? suma / pesos : 0;
  }

  /* ---------- VOR ---------- */
  // Radial en el que está el avión: rumbo verdadero DESDE la estación hacia el avión, menos la
  // variación con la que se alineó la estación.
  function radial(estacion, avion) {
    const r = inversa(estacion.lat, estacion.lon, avion.lat, avion.lon);
    return norm360(r.rumboSalida - estacion.varEstacion);
  }

  /**
   * Indicador de desviación (CDI) de un VOR, igual que el instrumento:
   *   - Bandera TO si el curso seleccionado (OBS) te lleva HACIA la estación; FROM si te aleja.
   *   - Bandera OFF cerca del través (zona de ambigüedad) o sobre la estación (cono de confusión).
   *   - La aguja marca dónde está el curso: positivo = curso a la DERECHA (vira a la derecha).
   *   - Escala VOR: 10° a fondo = 5 puntos (2° por punto).
   * Ojo: el CDI NO sabe hacia dónde apunta la nariz; solo compara el radial con el OBS.
   * Por eso, si vuelas al revés del curso seleccionado, la aguja "engaña" (sensibilidad inversa).
   */
  function cdi(radialActual, obs, opciones = {}) {
    const ambig = opciones.ambiguedad ?? 2;         // ± grados alrededor de 90° con bandera OFF (típico; varía por receptor)
    const aFondo = opciones.gradosAFondo ?? 10;     // VOR: 10° a fondo de escala
    const dif = norm180(radialActual - obs);        // >0: el avión está a favor de las manecillas del curso
    if (Math.abs(Math.abs(dif) - 90) <= ambig) return { bandera: 'OFF', grados: 0, puntos: 0, aFondo: false };
    const desde = Math.abs(dif) < 90;               // FROM: el OBS coincide (±90°) con el radial en que estás
    // Desviación angular respecto al curso (en grados, sin limitar)
    const d = desde ? -dif : norm180(radialActual - (obs + 180));
    const limitado = Math.max(-aFondo, Math.min(aFondo, d));
    return { bandera: desde ? 'FROM' : 'TO', grados: d, puntos: (limitado / aFondo) * 5, aFondo: Math.abs(d) >= aFondo };
  }

  // Cono de confusión: sobre la estación la señal no es confiable (bandera OFF, aguja errática).
  // Se modela como un cono invertido con medio ángulo desde la vertical (típico ≈ 50°).
  function enConoDeConfusion(estacion, avion, medioAngulo = 50) {
    const dNM = inversa(estacion.lat, estacion.lon, avion.lat, avion.lon).distNM;
    const altNM = Math.max(0, (avion.altPies - (estacion.elevPies || 0))) / PIES_POR_NM;
    if (altNM <= 0) return dNM < 0.05;
    return Math.atan2(dNM, altNM) / RAD < medioAngulo;
  }

  /* ---------- DME ---------- */
  // Distancia inclinada: hipotenusa entre la distancia sobre el elipsoide y la altura sobre la antena.
  function dme(estacion, avion) {
    const suelo = inversa(estacion.lat, estacion.lon, avion.lat, avion.lon).distNM;
    const h = (avion.altPies - (estacion.elevPies || 0)) / PIES_POR_NM;
    return Math.sqrt(suelo * suelo + h * h);
  }

  /* ---------- NDB / ADF / RMI ---------- */
  // Rumbo VERDADERO desde el avión hacia la estación (lo que "ve" el ADF)
  const rumboVerdaderoAEstacion = (avion, estacion) => inversa(avion.lat, avion.lon, estacion.lat, estacion.lon).rumboSalida;
  // ADF de carátula fija: marcación relativa = rumbo verdadero a la estación − rumbo verdadero de la nariz
  const marcacionRelativa = (avion, estacion) => norm360(rumboVerdaderoAEstacion(avion, estacion) - avion.rumboV);
  // QDM de un NDB (rumbo magnético a la estación) con la variación local del avión
  const qdmNDB = (avion, estacion, varLocal) => norm360(rumboVerdaderoAEstacion(avion, estacion) - varLocal);
  // Aguja del RMI para un VOR: radial + 180 (se calcula con la señal del VOR, no con el ADF)
  const qdmVOR = (avion, estacion) => norm360(radial(estacion, avion) + 180);

  /* ---------- Viento: triángulo de velocidades (exacto, vectorial) ---------- */
  // Con rumbo verdadero de la nariz y TAS, más el viento (de dónde sopla), da la derrota y la GS.
  function trianguloViento(rumboV, tas, vientoDe, vientoKt) {
    const hacia = (vientoDe + 180) * RAD;           // el viento EMPUJA hacia el lado contrario de donde viene
    const x = tas * Math.sin(rumboV * RAD) + vientoKt * Math.sin(hacia);
    const y = tas * Math.cos(rumboV * RAD) + vientoKt * Math.cos(hacia);
    const gs = Math.hypot(x, y);
    const derrota = gs > 1e-9 ? norm360(Math.atan2(x, y) / RAD) : norm360(rumboV);
    return { derrota, gs, deriva: norm180(derrota - rumboV) };   // deriva >0: el viento te lleva a la derecha
  }
  // Al revés: qué rumbo llevar para mantener una derrota deseada (corrección de viento exacta)
  function rumboParaDerrota(derrotaV, tas, vientoDe, vientoKt) {
    const ang = (vientoDe - derrotaV) * RAD;                    // ángulo del viento respecto a la derrota
    const seno = (vientoKt / tas) * Math.sin(ang);
    if (Math.abs(seno) > 1) return null;                        // viento más fuerte que la TAS de costado: imposible
    const wca = Math.asin(seno) / RAD;                          // ángulo de corrección (hacia el viento)
    const rumbo = norm360(derrotaV + wca);
    return { rumbo, wca, gs: trianguloViento(rumbo, tas, vientoDe, vientoKt).gs };
  }

  /* ---------- Virajes ---------- */
  // Régimen 1 (estándar) = 3 °/s, salvo que pida más de 25° de alabeo (a velocidades altas se limita).
  // Fórmula del viraje coordinado: tan(alabeo) = V·ω / g  (V en m/s, ω en rad/s).
  function regimenViraje(tas, alabeoMax = 25) {
    const v = tas * M_POR_NM / 3600;
    const omegaEstandar = 3 * RAD;
    const alabeoEstandar = Math.atan(v * omegaEstandar / G0) / RAD;
    if (v <= 0) return { gradosPorSeg: 3, alabeo: 0 };
    if (alabeoEstandar <= alabeoMax) return { gradosPorSeg: 3, alabeo: alabeoEstandar };
    return { gradosPorSeg: (G0 * Math.tan(alabeoMax * RAD) / v) / RAD, alabeo: alabeoMax };
  }
  // Radio de viraje en NM: R = V / ω
  const radioViraje = (tas, gradosPorSeg) => (tas / 3600) / (gradosPorSeg * RAD);

  /* ---------- Simulación: un paso de tiempo ---------- */
  /**
   * Avanza el avión dt segundos.
   *   avion: { lat, lon, altPies, rumboV, tas }
   *   mando: { rumboObjetivoV?, sentido? ('der'|'izq'|'corto') }  — si hay objetivo, vira hacia él a régimen 1
   *   viento: { de, kt }
   * La posición se mueve por la DERROTA (rumbo + viento) sobre el elipsoide.
   * Con pasos de ≤ 1 s el error de integración es menor a 1 metro por minuto de vuelo.
   */
  function avanzar(avion, dt, mando = {}, viento = { de: 0, kt: 0 }) {
    let rumbo = avion.rumboV;
    const { gradosPorSeg, alabeo } = regimenViraje(avion.tas);
    let virando = 0;
    if (mando.rumboObjetivoV != null) {
      let falta = norm180(mando.rumboObjetivoV - rumbo);
      if (mando.sentido === 'der' && falta < 0) falta += 360;
      if (mando.sentido === 'izq' && falta > 0) falta -= 360;
      const paso = gradosPorSeg * dt;
      if (Math.abs(falta) <= paso) rumbo = mando.rumboObjetivoV; else { rumbo += Math.sign(falta) * paso; virando = Math.sign(falta); }
      rumbo = norm360(rumbo);
    }
    // Rumbo medio del paso (mejor exactitud durante el viraje)
    const rumboMedio = norm360(avion.rumboV + norm180(rumbo - avion.rumboV) / 2);
    const tv = trianguloViento(rumboMedio, avion.tas, viento.de, viento.kt);
    const p = directa(avion.lat, avion.lon, tv.derrota, tv.gs * dt / 3600);
    return { ...avion, lat: p.lat, lon: p.lon, rumboV: rumbo, derrotaV: tv.derrota, gs: tv.gs, alabeo: virando ? alabeo * virando : 0 };
  }

  /* ---------- Alcance de recepción ---------- */
  // VOR (VHF): llega en línea de vista. Horizonte de radio ≈ 1.23·√(altura en pies) NM
  // (incluye la refracción estándar de 4/3 del radio terrestre). Se usa la altura sobre la estación.
  const alcanceVOR = (altPies, elevEstacionPies = 0) => 1.23 * Math.sqrt(Math.max(0, altPies - elevEstacionPies));
  // NDB (LF/MF): onda de superficie; su alcance depende de la potencia. Valor típico de entrenamiento.
  const ALCANCE_NDB = 50;

  /* ---------- Lo que muestran todos los instrumentos en un instante ---------- */
  function instrumentos(avion, estaciones, opciones = {}) {
    const varAvion = variacionLocal(avion, estaciones);
    const rumboM = norm360(avion.rumboV - varAvion);
    const salida = { varAvion, rumboM, nav: [] };
    estaciones.forEach((e, i) => {
      const obs = (opciones.obs || [])[i] ?? 0;
      const n = { id: e.id, tipo: e.tipo, obs };
      const suelo = inversa(avion.lat, avion.lon, e.lat, e.lon).distNM;
      if (e.tipo === 'NDB') {
        n.senal = suelo <= (e.alcance || ALCANCE_NDB);
        n.relativa = marcacionRelativa(avion, e);
        n.qdm = qdmNDB(avion, e, varAvion);
        n.qdr = norm360(n.qdm + 180);
      } else {
        n.senal = suelo <= alcanceVOR(avion.altPies, e.elevPies || 0);
        n.radial = radial(e, avion);
        n.qdm = qdmVOR(avion, e);
        n.cono = enConoDeConfusion(e, avion);
        n.cdi = (n.cono || !n.senal) ? { bandera: 'OFF', grados: 0, puntos: 0, aFondo: false } : cdi(n.radial, obs);
        n.relativa = norm360(n.qdm - rumboM);           // aguja del RMI respecto a la nariz
        if (e.dme && n.senal) n.dme = dme(e, avion);
      }
      salida.nav.push(n);
    });
    return salida;
  }

  const motor = {
    M_POR_NM, M_POR_PIE, PIES_POR_NM, G0,
    norm360, norm180, formatoRumbo,
    inversa, directa, variacionLocal,
    radial, cdi, enConoDeConfusion, dme,
    rumboVerdaderoAEstacion, marcacionRelativa, qdmNDB, qdmVOR,
    trianguloViento, rumboParaDerrota, regimenViraje, radioViraje,
    alcanceVOR, ALCANCE_NDB, avanzar, instrumentos,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = motor;
  raiz.AIrRadionav = motor;
})(typeof window !== 'undefined' ? window : globalThis);
