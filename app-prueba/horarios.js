/*
 * horarios.js — Horarios UTC ⇄ local por aeropuerto y calculadora de tiempo de vuelo (#/horarios). PRO.
 *
 * Para qué: en un briefing o al coordinar un vuelo necesitas saber, al mismo tiempo,
 *   - a qué hora sale en UTC y en hora local del origen,
 *   - a qué hora llega en UTC, en hora local del destino y qué hora es en ese momento en el origen.
 * Y debajo, una calculadora del tiempo de vuelo con nudos o número Mach, nivel de vuelo y viento.
 *
 * Cómo se evitan errores:
 *   - ZONAS HORARIAS: cada aeropuerto trae su zona IANA (p. ej. America/Mexico_City), verificada al generar
 *     aeropuertos.js. La conversión la hace el propio teléfono con su base de zonas (Intl), que incluye los
 *     cambios de horario de verano de cada país. Al abrir la herramienta se revisa que esa base del teléfono
 *     esté al día (México quitó el horario de verano en 2022); si no, se avisa en pantalla.
 *   - HORAS QUE NO EXISTEN O SE REPITEN: el día del cambio de horario hay una hora que no existe (al adelantar)
 *     y otra que pasa dos veces (al atrasar). La app lo detecta y lo dice; nunca adivina en silencio.
 *   - DISTANCIA: geodésica sobre el elipsoide WGS-84 (fórmula de Vincenty, error de milímetros), la misma
 *     referencia de las cartas. Para antípodas, donde Vincenty no converge, usa el gran círculo y lo avisa.
 *   - MACH → TAS: con la temperatura de la atmósfera estándar OACI al nivel de vuelo más la desviación ISA.
 *   - SOL: salida, puesta y crepúsculo civil del origen (fecha de salida) y del destino (fecha de llegada), y si
 *     la salida o la llegada son de noche según la OACI. Algoritmo solar de la NOAA, comparado contra tablas publicadas
 *     (±1 min en México; 3–5 min en latitudes altas como Alaska).
 *   - VIENTO: la ruta se divide en 200 tramos; en cada uno se calcula el triángulo de viento con el rumbo
 *     de ese tramo (en vuelos largos el rumbo del gran círculo cambia mucho). Así el viento se aplica bien
 *     de principio a fin.
 *
 * AVISO: herramienta de estudio y de apoyo para el briefing. No sustituye al plan de vuelo operacional,
 * a los datos del operador ni a los pronósticos oficiales.
 *
 * Partes:
 *   1. ZONAS HORARIAS: desfase(), aLocal(), aUTC(), revisarDispositivo()
 *   2. GEODESIA: geodesica() (Vincenty WGS-84), puntoIntermedio(), rumboEsferico()
 *   3. VELOCIDADES Y TIEMPO: tempISA(), velSonidoKt(), machATas(), tasAMach(), tiempoRuta()
 *   4. ENTRADAS: leerHora(), leerDuracion(), leerFecha()
 *   5. AEROPUERTOS: cargarAeropuertos(), buscar()
 *   6. PANTALLA
 * La lógica (partes 1 a 5) se exporta para Node: pruebas_horarios.js.
 */
(function (raiz) {
  'use strict';

  /* ======================= 1. ZONAS HORARIAS ======================= */

  // Un formateador por zona (crearlos es lento; se guardan)
  const formateadores = {};
  function formateador(zona) {
    if (!formateadores[zona]) {
      formateadores[zona] = new Intl.DateTimeFormat('en-US', {
        timeZone: zona, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit',
      });
    }
    return formateadores[zona];
  }

  // Partes de la fecha y hora local de un instante (ms desde 1970 en UTC) en una zona
  function partes(ms, zona) {
    const p = {};
    for (const x of formateador(zona).formatToParts(new Date(ms))) if (x.type !== 'literal') p[x.type] = +x.value;
    return { y: p.year, m: p.month, d: p.day, h: p.hour % 24, mi: p.minute, s: p.second };
  }

  // Desfase de la zona respecto a UTC en ese instante, en minutos (México centro = −360)
  function desfase(zona, ms) {
    const p = partes(ms, zona);
    const comoUTC = Date.UTC(p.y, p.m - 1, p.d, p.h, p.mi, p.s);
    return Math.round((comoUTC - Math.floor(ms / 1000) * 1000) / 60000);
  }

  // ¿Está en horario de verano? Se compara con el desfase menor del año (el de invierno)
  function enVerano(zona, ms) {
    const y = new Date(ms).getUTCFullYear();
    const ene = desfase(zona, Date.UTC(y, 0, 15)), jul = desfase(zona, Date.UTC(y, 6, 15));
    if (ene === jul) return false;
    return desfase(zona, ms) === Math.max(ene, jul);
  }

  // Instante UTC → hora local en la zona: fecha, hora, desfase y si es horario de verano
  function aLocal(ms, zona) {
    const p = partes(ms, zona);
    return { ...p, desfase: desfase(zona, ms), verano: enVerano(zona, ms) };
  }

  /* Hora local (fecha + hora en la zona) → instante UTC.
   * Devuelve { ms, estado } con estado:
   *   'ok'          — una sola respuesta.
   *   'repetida'    — esa hora local pasa dos veces (se atrasa el reloj): ms = la primera vez, ms2 = la segunda.
   *   'inexistente' — esa hora no existe (se adelanta el reloj): ms = la hora a la que equivale
   *                   (la misma hora "corrida" con el desfase de antes del cambio).
   */
  function aUTC({ y, m, d, h, mi }, zona) {
    const comoUTC = Date.UTC(y, m - 1, d, h, mi);
    // Los desfases posibles alrededor de esa fecha: el de un día antes y el de un día después
    const posibles = [...new Set([desfase(zona, comoUTC - 864e5), desfase(zona, comoUTC), desfase(zona, comoUTC + 864e5)])];
    const validas = posibles.map((o) => comoUTC - o * 60000).filter((t) => desfase(zona, t) === Math.round((comoUTC - t) / 60000)).sort((a, b) => a - b);
    const unicas = [...new Set(validas)];
    if (unicas.length === 1) return { ms: unicas[0], estado: 'ok' };
    if (unicas.length > 1) return { ms: unicas[0], ms2: unicas[unicas.length - 1], estado: 'repetida' };
    // Hora inexistente: se usa el desfase de antes del cambio (el del día anterior)
    return { ms: comoUTC - desfase(zona, comoUTC - 864e5) * 60000, estado: 'inexistente' };
  }

  /* Revisa que la base de zonas horarias del teléfono esté al día. Casos de control conocidos:
   *  - México centro en julio de 2026: UTC−6 (sin horario de verano desde 2022).
   *  - Ciudad Juárez: zona creada en 2022 (UTC−6 en julio, con el horario de verano de EUA).
   *  - Madrid en enero: UTC+1; en julio: UTC+2.
   * Devuelve una lista de problemas (vacía si todo está bien). */
  function revisarDispositivo() {
    const problemas = [];
    const caso = (zona, ms, esperado, texto) => {
      try { if (desfase(zona, ms) !== esperado) problemas.push(texto); }
      catch (e) { problemas.push(texto); }
    };
    caso('America/Mexico_City', Date.UTC(2026, 6, 1, 12), -360, 'México centro');
    caso('America/Ciudad_Juarez', Date.UTC(2026, 6, 1, 12), -360, 'Ciudad Juárez');
    caso('Europe/Madrid', Date.UTC(2026, 0, 15, 12), 60, 'Madrid en invierno');
    caso('Europe/Madrid', Date.UTC(2026, 6, 15, 12), 120, 'Madrid en verano');
    return problemas;
  }

  /* ======================= 2. GEODESIA (WGS-84) ======================= */
  const A_WGS = 6378137.0, F_WGS = 1 / 298.257223563, B_WGS = A_WGS * (1 - F_WGS);   // semiejes en metros
  const M_POR_NM = 1852;
  const RAD = Math.PI / 180;
  const norm360 = (x) => ((x % 360) + 360) % 360;

  /* Distancia y rumbos verdaderos entre dos puntos sobre el elipsoide WGS-84 (fórmula inversa de Vincenty, 1975).
   * Devuelve { nm, rumboInicial, rumboFinal, metodo }. Si no converge (puntos casi antípodas), usa el gran círculo. */
  function geodesica(lat1, lon1, lat2, lon2) {
    if (lat1 === lat2 && lon1 === lon2) return { nm: 0, rumboInicial: 0, rumboFinal: 0, metodo: 'vincenty' };
    const L = (lon2 - lon1) * RAD;
    const U1 = Math.atan((1 - F_WGS) * Math.tan(lat1 * RAD)), U2 = Math.atan((1 - F_WGS) * Math.tan(lat2 * RAD));
    const sinU1 = Math.sin(U1), cosU1 = Math.cos(U1), sinU2 = Math.sin(U2), cosU2 = Math.cos(U2);
    let lambda = L, lambdaP, iter = 0, sinSigma, cosSigma, sigma, sinAlpha, cos2Alpha, cos2SigmaM, sinLambda, cosLambda;
    do {
      sinLambda = Math.sin(lambda); cosLambda = Math.cos(lambda);
      sinSigma = Math.sqrt((cosU2 * sinLambda) ** 2 + (cosU1 * sinU2 - sinU1 * cosU2 * cosLambda) ** 2);
      if (sinSigma === 0) return { nm: 0, rumboInicial: 0, rumboFinal: 0, metodo: 'vincenty' };
      cosSigma = sinU1 * sinU2 + cosU1 * cosU2 * cosLambda;
      sigma = Math.atan2(sinSigma, cosSigma);
      sinAlpha = (cosU1 * cosU2 * sinLambda) / sinSigma;
      cos2Alpha = 1 - sinAlpha * sinAlpha;
      cos2SigmaM = cos2Alpha !== 0 ? cosSigma - (2 * sinU1 * sinU2) / cos2Alpha : 0;   // sobre el ecuador
      const C = (F_WGS / 16) * cos2Alpha * (4 + F_WGS * (4 - 3 * cos2Alpha));
      lambdaP = lambda;
      lambda = L + (1 - C) * F_WGS * sinAlpha * (sigma + C * sinSigma * (cos2SigmaM + C * cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM)));
    } while (Math.abs(lambda - lambdaP) > 1e-12 && ++iter < 200);
    if (iter >= 200 || !isFinite(lambda)) {
      // Puntos casi antípodas: gran círculo sobre una esfera de radio medio (error < 0.5 %)
      const nm = distanciaEsferica(lat1, lon1, lat2, lon2);
      return { nm, rumboInicial: rumboEsferico(lat1, lon1, lat2, lon2), rumboFinal: norm360(rumboEsferico(lat2, lon2, lat1, lon1) + 180), metodo: 'esfera' };
    }
    const u2 = (cos2Alpha * (A_WGS * A_WGS - B_WGS * B_WGS)) / (B_WGS * B_WGS);
    const Ak = 1 + (u2 / 16384) * (4096 + u2 * (-768 + u2 * (320 - 175 * u2)));
    const Bk = (u2 / 1024) * (256 + u2 * (-128 + u2 * (74 - 47 * u2)));
    const dSigma = Bk * sinSigma * (cos2SigmaM + (Bk / 4) * (cosSigma * (-1 + 2 * cos2SigmaM * cos2SigmaM) - (Bk / 6) * cos2SigmaM * (-3 + 4 * sinSigma * sinSigma) * (-3 + 4 * cos2SigmaM * cos2SigmaM)));
    const s = B_WGS * Ak * (sigma - dSigma);
    const a1 = Math.atan2(cosU2 * sinLambda, cosU1 * sinU2 - sinU1 * cosU2 * cosLambda);
    const a2 = Math.atan2(cosU1 * sinLambda, -sinU1 * cosU2 + cosU1 * sinU2 * cosLambda);
    return { nm: s / M_POR_NM, rumboInicial: norm360(a1 / RAD), rumboFinal: norm360(a2 / RAD), metodo: 'vincenty' };
  }

  // Gran círculo sobre una esfera de radio medio terrestre (6,371,008.8 m), en NM
  function distanciaEsferica(lat1, lon1, lat2, lon2) {
    const p1 = lat1 * RAD, p2 = lat2 * RAD, dp = p2 - p1, dl = (lon2 - lon1) * RAD;
    const h = Math.sin(dp / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin(dl / 2) ** 2;
    return (2 * 6371008.8 * Math.asin(Math.min(1, Math.sqrt(h)))) / M_POR_NM;
  }
  // Rumbo verdadero inicial del gran círculo
  function rumboEsferico(lat1, lon1, lat2, lon2) {
    const p1 = lat1 * RAD, p2 = lat2 * RAD, dl = (lon2 - lon1) * RAD;
    return norm360(Math.atan2(Math.sin(dl) * Math.cos(p2), Math.cos(p1) * Math.sin(p2) - Math.sin(p1) * Math.cos(p2) * Math.cos(dl)) / RAD);
  }
  // Punto a la fracción f (0 a 1) del gran círculo entre dos puntos
  function puntoIntermedio(lat1, lon1, lat2, lon2, f) {
    const p1 = lat1 * RAD, l1 = lon1 * RAD, p2 = lat2 * RAD, l2 = lon2 * RAD;
    const d = 2 * Math.asin(Math.sqrt(Math.sin((p2 - p1) / 2) ** 2 + Math.cos(p1) * Math.cos(p2) * Math.sin((l2 - l1) / 2) ** 2));
    if (d === 0) return [lat1, lon1];
    const a = Math.sin((1 - f) * d) / Math.sin(d), b = Math.sin(f * d) / Math.sin(d);
    const x = a * Math.cos(p1) * Math.cos(l1) + b * Math.cos(p2) * Math.cos(l2);
    const y = a * Math.cos(p1) * Math.sin(l1) + b * Math.cos(p2) * Math.sin(l2);
    const z = a * Math.sin(p1) + b * Math.sin(p2);
    return [Math.atan2(z, Math.sqrt(x * x + y * y)) / RAD, Math.atan2(y, x) / RAD];
  }

  /* ======================= 3. VELOCIDADES Y TIEMPO ======================= */

  /* Temperatura ISA (°C) a una altitud de presión en pies (atmósfera estándar OACI, Doc 7488):
   * 15 °C al nivel del mar, baja 1.98 °C por cada 1,000 ft hasta la tropopausa (36,089 ft) y ahí se queda en −56.5 °C. */
  function tempISA(ftPresion) {
    return ftPresion <= 36089.24 ? 15 - 0.0019812 * ftPresion : -56.5;
  }
  // Velocidad del sonido en nudos: a = 38.967854 · √T (T en kelvin). Al nivel del mar ISA: 661.5 kt
  const velSonidoKt = (tempC) => 38.967854 * Math.sqrt(tempC + 273.15);
  // Mach → TAS y TAS → Mach a un nivel de vuelo (cientos de pies) con desviación ISA (°C)
  const machATas = (mach, fl, desvISA = 0) => mach * velSonidoKt(tempISA(fl * 100) + desvISA);
  const tasAMach = (tas, fl, desvISA = 0) => tas / velSonidoKt(tempISA(fl * 100) + desvISA);

  /* Tiempo de vuelo por la ruta (gran círculo entre origen y destino, o una distancia que escribas tú).
   * Entradas:
   *   ori, des: { lat, lon } (opcionales si das la distancia y el viento es "componente")
   *   distancia: NM de la ruta (opcional; si es mayor que la geodésica, se reparte a lo largo del gran círculo)
   *   tas: velocidad verdadera en kt
   *   viento: { tipo: 'ninguno' } | { tipo: 'componente', kt } (+ de cola, − de frente)
   *           | { tipo: 'vector', dir, kt } (de dónde viene, en grados verdaderos, como los vientos en altura)
   *   extraMin: minutos adicionales (rodaje, salida y llegada por instrumentos), opcional
   * Salida: { minutos, enRutaMin, distancia, gsMedia, rumboInicial, avisos[] } o { error } */
  function tiempoRuta({ ori, des, distancia, tas, viento = { tipo: 'ninguno' }, extraMin = 0, tramos = 200 }) {
    const avisos = [];
    if (!(tas > 0)) return { error: 'Escribe una velocidad mayor que cero.' };
    let geo = null;
    if (ori && des) geo = geodesica(ori.lat, ori.lon, des.lat, des.lon);
    let dist = distancia > 0 ? distancia : geo ? geo.nm : null;
    if (!(dist > 0)) return { error: 'Falta la distancia: elige origen y destino o escríbela.' };
    if (geo && geo.metodo === 'esfera') avisos.push('Origen y destino casi antípodas: distancia por gran círculo esférico (error menor al 0.5 %).');
    if (geo && distancia > 0 && distancia < geo.nm - 0.5) return { error: `La distancia que escribiste (${distancia.toFixed(0)} NM) es menor que la distancia más corta posible entre los dos aeropuertos (${geo.nm.toFixed(0)} NM). Revísala.` };

    let enRutaH = 0;
    if (viento.tipo === 'vector') {
      if (!geo) return { error: 'Para usar dirección y velocidad del viento elige origen y destino (la app necesita el rumbo de cada tramo).' };
      if (!(viento.kt >= 0) || !(viento.dir >= 0 && viento.dir <= 360)) return { error: 'Revisa el viento: dirección de 0 a 360° y velocidad en kt.' };
      // Se recorre el gran círculo en tramos iguales; cada tramo con su propio rumbo verdadero
      const escala = dist / Math.max(geo.nm, 1e-9);
      for (let i = 0; i < tramos; i++) {
        const [la1, lo1] = puntoIntermedio(ori.lat, ori.lon, des.lat, des.lon, i / tramos);
        const [la2, lo2] = puntoIntermedio(ori.lat, ori.lon, des.lat, des.lon, (i + 1) / tramos);
        // Rumbo del tramo = promedio del rumbo al entrar y al salir (regla del punto medio: error de segundo orden)
        const r1 = rumboEsferico(la1, lo1, la2, lo2) * RAD, r2 = (rumboEsferico(la2, lo2, la1, lo1) + 180) * RAD;
        const tc = norm360(Math.atan2(Math.sin(r1) + Math.sin(r2), Math.cos(r1) + Math.cos(r2)) / RAD);
        const ang = (viento.dir - tc) * RAD;
        const s = (viento.kt * Math.sin(ang)) / tas;                 // seno del ángulo de corrección
        if (Math.abs(s) > 1) return { error: 'El viento cruzado es mayor que la TAS en parte de la ruta: no hay solución.' };
        const gs = tas * Math.cos(Math.asin(s)) - viento.kt * Math.cos(ang);
        if (!(gs > 0)) return { error: 'Con ese viento la velocidad sobre el terreno queda en cero o negativa en parte de la ruta.' };
        enRutaH += (dist / tramos) / gs;
      }
      if (escala > 1.001) avisos.push('La distancia de ruta es mayor que la geodésica: el viento se aplicó sobre el trazo del gran círculo.');
    } else {
      const comp = viento.tipo === 'componente' ? Number(viento.kt) || 0 : 0;
      const gs = tas + comp;
      if (!(gs > 0)) return { error: 'Con ese viento de frente la velocidad sobre el terreno queda en cero o negativa.' };
      enRutaH = dist / gs;
    }
    const enRutaMin = enRutaH * 60;
    const extra = extraMin > 0 ? extraMin : 0;
    return { minutos: enRutaMin + extra, enRutaMin, extraMin: extra, distancia: dist, gsMedia: dist / enRutaH, rumboInicial: geo ? geo.rumboInicial : null, geodesicaNM: geo ? geo.nm : null, avisos };
  }

  /* ======================= 3b. SOL: SALIDA, PUESTA Y CREPÚSCULO CIVIL =======================
   * Algoritmo de posición solar de la NOAA (Meeus simplificado; error típico menor a 1 minuto entre las
   * latitudes 72° N y 72° S). Altura del Sol para cada evento:
   *   salida y puesta: −0.833° (el borde superior del disco toca el horizonte, con refracción estándar)
   *   crepúsculo civil: −6° (inicio del matutino y fin del vespertino)
   * Definición OACI de noche (Anexo 2): entre el fin del crepúsculo civil vespertino y el inicio del matutino,
   * "u otro período que prescriba la autoridad". Por eso la app lo dice así y no afirma nada más.
   */
  // Declinación del Sol (grados) y ecuación del tiempo (minutos) para un instante
  function sol(ms) {
    const jc = (ms / 864e5 + 2440587.5 - 2451545) / 36525;           // siglos julianos desde J2000.0
    const L0 = norm360(280.46646 + jc * (36000.76983 + jc * 0.0003032));
    const M = 357.52911 + jc * (35999.05029 - 0.0001537 * jc);
    const e = 0.016708634 - jc * (0.000042037 + 0.0000001267 * jc);
    const C = Math.sin(M * RAD) * (1.914602 - jc * (0.004817 + 0.000014 * jc)) + Math.sin(2 * M * RAD) * (0.019993 - 0.000101 * jc) + Math.sin(3 * M * RAD) * 0.000289;
    const omega = 125.04 - 1934.136 * jc;
    const lambda = L0 + C - 0.00569 - 0.00478 * Math.sin(omega * RAD);
    const eps0 = 23 + (26 + (21.448 - jc * (46.815 + jc * (0.00059 - jc * 0.001813))) / 60) / 60;
    const eps = eps0 + 0.00256 * Math.cos(omega * RAD);
    const decl = Math.asin(Math.sin(eps * RAD) * Math.sin(lambda * RAD)) / RAD;
    const y = Math.tan((eps / 2) * RAD) ** 2;
    const eot = 4 * (y * Math.sin(2 * L0 * RAD) - 2 * e * Math.sin(M * RAD) + 4 * e * y * Math.sin(M * RAD) * Math.cos(2 * L0 * RAD)
      - 0.5 * y * y * Math.sin(4 * L0 * RAD) - 1.25 * e * e * Math.sin(2 * M * RAD)) / RAD;
    return { decl, eot };
  }
  /* Eventos del Sol en la FECHA LOCAL {y, m, d} de un lugar (lat, lon, zona IANA).
   * Devuelve instantes UTC (ms) o null si ese día el Sol no cruza esa altura (día o noche polar). */
  function solDelDia(lat, lon, { y, m, d }, zona) {
    // Mediodía solar aproximado en UTC; se corrige si por la longitud cae en otra fecha local
    let base = Date.UTC(y, m - 1, d);
    let mediodia = base + (720 - 4 * lon - sol(base + 432e5).eot) * 60000;
    for (let k = 0; k < 2; k++) {
      const p = aLocal(mediodia, zona), dif = Math.round((Date.UTC(y, m - 1, d) - Date.UTC(p.y, p.m - 1, p.d)) / 864e5);
      if (!dif) break;
      base += dif * 864e5; mediodia += dif * 864e5;
    }
    mediodia = base + (720 - 4 * lon - sol(mediodia).eot) * 60000;
    const evento = (altura, signo) => {
      let t = mediodia;
      for (let i = 0; i < 3; i++) {                              // se recalcula con la posición del Sol en ese momento
        const { decl, eot } = sol(t);
        const c = (Math.sin(altura * RAD) - Math.sin(lat * RAD) * Math.sin(decl * RAD)) / (Math.cos(lat * RAD) * Math.cos(decl * RAD));
        if (c < -1 || c > 1) return null;
        const H = Math.acos(c) / RAD;                              // ángulo horario en grados
        const noon = base + (720 - 4 * lon - eot) * 60000;
        t = noon + signo * H * 4 * 60000;
      }
      return Math.round(t / 60000) * 60000;
    };
    return { amanecerCivil: evento(-6, -1), salida: evento(-0.833, -1), mediodia: Math.round(mediodia / 60000) * 60000, puesta: evento(-0.833, 1), anochecerCivil: evento(-6, 1) };
  }
  // ¿Ese instante es de noche según la definición OACI (Sol más de 6° debajo del horizonte)?
  function esNoche(lat, lon, ms) {
    const { decl, eot } = sol(ms);
    const minUTC = ((ms / 60000) % 1440 + 1440) % 1440;
    const H = ((minUTC + eot + 4 * lon) / 4) - 180;                 // ángulo horario del Sol
    const alt = Math.asin(Math.sin(lat * RAD) * Math.sin(decl * RAD) + Math.cos(lat * RAD) * Math.cos(decl * RAD) * Math.cos(H * RAD)) / RAD;
    return alt < -6;
  }

  /* ======================= 4. ENTRADAS ======================= */
  // "2300", "23:00", "23.00" o "2300Z" → { h, mi }; si no es una hora válida, null
  function leerHora(txt) {
    const t = String(txt || '').trim().toUpperCase().replace(/Z$/, '').replace(/\s+/g, '');
    const m = /^(\d{1,2})[:.]?(\d{2})$/.exec(t);
    if (!m) return null;
    const h = +m[1], mi = +m[2];
    return h <= 23 && mi <= 59 ? { h, mi } : null;
  }
  // Duración "10:00", "1000" (HHMM), "0:45", "10h30" o "10h" → minutos; si no es válida, null.
  // Un número solo de 1 o 2 cifras se toma como HORAS ("10" = 10 h), como se dice en cabina.
  function leerDuracion(txt) {
    const t = String(txt || '').trim().toLowerCase().replace(/\s+/g, '');
    let m;
    if ((m = /^(\d{1,2})[:h.](\d{2})$/.exec(t))) return +m[2] <= 59 ? +m[1] * 60 + +m[2] : null;
    if ((m = /^(\d{1,2})(\d{2})$/.exec(t))) return +m[2] <= 59 ? +m[1] * 60 + +m[2] : null;
    if ((m = /^(\d{1,2})h?$/.exec(t))) return +m[1] * 60;
    return null;
  }
  // "2026-11-27" → { y, m, d }; valida que la fecha exista (sin 31 de febrero)
  function leerFecha(txt) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(txt || '').trim());
    if (!m) return null;
    const y = +m[1], mo = +m[2], d = +m[3], f = new Date(Date.UTC(y, mo - 1, d));
    return f.getUTCFullYear() === y && f.getUTCMonth() === mo - 1 && f.getUTCDate() === d ? { y, m: mo, d } : null;
  }

  /* ======================= 5. AEROPUERTOS ======================= */
  // aeropuertos.js pesa ~750 KB: se carga solo al abrir esta herramienta (y queda guardado para usarse sin internet)
  let indice = null;   // { OACI: aeropuerto }, más IATA → OACI
  function prepararAeropuertos(datos) {
    const porOACI = {}, porIATA = {};
    for (const linea of datos.datos.split('\n')) {
      const [c, iata, n, ciudad, pais, lat, lon, iz, elev, nota] = linea.split('|');
      const a = { oaci: c, iata, nombre: n, ciudad, pais, lat: +lat, lon: +lon, zona: datos.zonas[+iz], elev: elev === '' ? null : +elev, nota };
      porOACI[c] = a;
      if (iata && !porIATA[iata]) porIATA[iata] = c;
    }
    indice = { porOACI, porIATA, fecha: datos.fecha, total: Object.keys(porOACI).length };
    return indice;
  }
  function cargarAeropuertos() {
    if (indice) return Promise.resolve(indice);
    if (raiz.AIrAeropuertos) return Promise.resolve(prepararAeropuertos(raiz.AIrAeropuertos));
    return new Promise((ok, mal) => {
      const s = document.createElement('script');
      s.src = 'aeropuertos.js';
      s.onload = () => (raiz.AIrAeropuertos ? ok(prepararAeropuertos(raiz.AIrAeropuertos)) : mal(new Error('sin datos')));
      s.onerror = () => mal(new Error('sin conexión'));
      document.head.appendChild(s);
    });
  }
  // Busca por código OACI (4 letras) o IATA (3 letras)
  function buscar(codigo) {
    if (!indice) return null;
    const c = String(codigo || '').trim().toUpperCase();
    if (c.length === 4) return indice.porOACI[c] || null;
    if (c.length === 3 && indice.porIATA[c]) return indice.porOACI[indice.porIATA[c]];
    return null;
  }
  // Sugerencias mientras escribes: códigos que empiezan igual y aeropuertos o ciudades que contienen el texto
  function sugerir(texto, max = 6) {
    if (!indice) return [];
    const sinAc = (t) => String(t).toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
    const q = sinAc(texto.trim());
    if (q.length < 2) return [];
    const res = [];
    for (const a of Object.values(indice.porOACI)) {
      const codigo = a.oaci.toLowerCase().startsWith(q) || (a.iata && a.iata.toLowerCase().startsWith(q));
      if (codigo || (q.length >= 3 && (sinAc(a.nombre).includes(q) || sinAc(a.ciudad).includes(q)))) {
        res.push([codigo ? 0 : 1, a]);
        if (res.length > 300) break;
      }
    }
    return res.sort((x, y) => x[0] - y[0] || x[1].oaci.localeCompare(y[1].oaci)).slice(0, max).map((r) => r[1]);
  }

  const motor = { desfase, enVerano, aLocal, aUTC, revisarDispositivo, cargarAeropuertos, sol, solDelDia, esNoche, geodesica, distanciaEsferica, rumboEsferico, puntoIntermedio,
    tempISA, velSonidoKt, machATas, tasAMach, tiempoRuta, leerHora, leerDuracion, leerFecha, prepararAeropuertos, buscar, sugerir };
  if (typeof module !== 'undefined' && module.exports) module.exports = motor;
  raiz.AIrHorarios = motor;
  if (typeof document === 'undefined') return;   // en Node solo se exporta la lógica

  /* ======================= 6. PANTALLA ======================= */
  const $ = (s) => document.querySelector(s);
  const esc = (t) => String(t == null ? '' : t).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const dd = (n) => String(n).padStart(2, '0');
  const CLAVE = 'airborne-horarios';
  const leerEstado = () => { try { return JSON.parse(localStorage.getItem(CLAVE)) || {}; } catch (e) { return {}; } };
  const guardarEstado = (e) => { try { localStorage.setItem(CLAVE, JSON.stringify(e)); } catch (x) { /* modo privado: no pasa nada */ } };
  const DIAS = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'], MESES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

  // "UTC−6", "UTC+5:30"
  function textoDesfase(min) {
    const s = min < 0 ? '−' : '+', a = Math.abs(min);
    return `UTC${s}${Math.floor(a / 60)}${a % 60 ? ':' + dd(a % 60) : ''}`;
  }
  // "vie 27 nov · 17:00" con "+1 día" si cae otro día que la fecha de referencia
  function textoLocal(p, ref) {
    const dia = new Date(Date.UTC(p.y, p.m - 1, p.d));
    let salto = '';
    if (ref) {
      const dif = Math.round((Date.UTC(p.y, p.m - 1, p.d) - Date.UTC(ref.y, ref.m - 1, ref.d)) / 864e5);
      if (dif) salto = ` <span class="hz-salto">${dif > 0 ? '+' : '−'}${Math.abs(dif)} día${Math.abs(dif) > 1 ? 's' : ''}</span>`;
    }
    return `<b>${dd(p.h)}:${dd(p.mi)}</b> <small>${DIAS[dia.getUTCDay()]} ${p.d} ${MESES[p.m - 1]}</small>${salto}`;
  }
  const hm = (min) => { const t = Math.round(min), h = Math.floor(t / 60), m = t % 60; return `${h}:${dd(m)}`; };

  function render() {
    return `<section class="calc guia horarios"><h1>Horarios y tiempo de vuelo</h1>
      <p class="intro">Escribe origen y destino (OACI o IATA) y la salida en UTC o en hora local. Ves la salida y la llegada en UTC y en la hora local de los dos aeropuertos, con el cambio de horario de cada país ya aplicado.</p>
      <div id="hzAvisoDisp"></div>
      <div class="card">
        <div class="hz-aer">
          <div class="campo"><label for="hzOri">Origen</label><input id="hzOri" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="MMMX o MEX"><div class="hz-sug" id="hzOriSug"></div><div class="hz-info" id="hzOriInfo"></div></div>
          <div class="campo"><label for="hzDes">Destino</label><input id="hzDes" type="text" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="40" placeholder="LEMD o MAD"><div class="hz-sug" id="hzDesSug"></div><div class="hz-info" id="hzDesInfo"></div></div>
        </div>
        <div class="hz-aer">
          <div class="campo"><label for="hzFecha" id="hzFechaLbl">Fecha de salida <small>(UTC)</small></label><input id="hzFecha" type="date"></div>
          <div class="campo"><label for="hzEet">Tiempo de vuelo <small>(HH:MM)</small></label><input id="hzEet" type="text" inputmode="numeric" autocomplete="off" placeholder="10:00"><div class="ayuda">Escríbelo o calcúlalo abajo.</div></div>
        </div>
        <div class="hz-aer">
          <div class="campo"><label for="hzUtc">Salida en UTC</label><input id="hzUtc" type="text" inputmode="numeric" autocomplete="off" placeholder="23:00"></div>
          <div class="campo"><label for="hzLoc">Salida en hora local del origen</label><input id="hzLoc" type="text" inputmode="numeric" autocomplete="off" placeholder="17:00"><div class="ayuda" id="hzLocAyuda">Escribe en cualquiera de las dos: la otra se calcula sola.</div></div>
        </div>
      </div>
      <div class="card res" aria-live="polite"><h2>Resultado</h2><div id="hzSalida"><p class="nota">Elige origen y destino para empezar.</p></div></div>

      <h2 class="hz-sub">Calculadora de tiempo de vuelo</h2>
      <div class="cols"><div class="card">
        <div class="campo"><label>Velocidad</label><div class="seg" id="hzModo"><button type="button" data-v="kt">Nudos (TAS)</button><button type="button" data-v="mach">Número Mach</button></div></div>
        <div class="campo" id="hzCampoTas"><label for="hzTas">Velocidad verdadera (TAS)</label><div class="fila"><input id="hzTas" type="text" inputmode="decimal" autocomplete="off" placeholder="450"><span class="u">kt</span></div></div>
        <div id="hzCamposMach">
          <div class="campo"><label for="hzMach">Número Mach</label><div class="fila"><input id="hzMach" type="text" inputmode="decimal" autocomplete="off" placeholder="0.78"><span class="u">M</span></div></div>
          <div class="campo"><label for="hzFl">Nivel de vuelo</label><div class="fila"><input id="hzFl" type="text" inputmode="numeric" autocomplete="off" placeholder="370"><span class="u">FL</span></div></div>
          <div class="campo"><label for="hzIsa">Desviación ISA <small>(opcional)</small></label><div class="fila"><input id="hzIsa" type="text" inputmode="decimal" autocomplete="off" placeholder="0"><span class="u">°C</span></div><div class="ayuda">Del pronóstico de temperatura en altura: ISA+10 = 10.</div></div>
        </div>
        <div class="campo"><label>Viento</label><div class="seg" id="hzViento"><button type="button" data-v="ninguno">Sin viento</button><button type="button" data-v="componente">Componente</button><button type="button" data-v="vector">Dirección y velocidad</button></div></div>
        <div class="campo" id="hzCampoComp"><label for="hzComp">Componente promedio</label><div class="fila"><input id="hzComp" type="text" inputmode="decimal" autocomplete="off" placeholder="-35"><span class="u">kt</span></div><div class="ayuda">Positivo = de cola, negativo = de frente. Ejemplo: −35 es 35 kt de frente.</div></div>
        <div id="hzCamposVec">
          <div class="campo"><label for="hzVdir">Viento: de dónde viene <small>(verdadero)</small></label><div class="fila"><input id="hzVdir" type="text" inputmode="numeric" autocomplete="off" placeholder="270"><span class="u">°</span></div></div>
          <div class="campo"><label for="hzVvel">Viento: velocidad</label><div class="fila"><input id="hzVvel" type="text" inputmode="numeric" autocomplete="off" placeholder="60"><span class="u">kt</span></div><div class="ayuda">Un viento promedio para todo el nivel, como en el pronóstico de vientos en altura. Se aplica tramo por tramo con el rumbo real de la ruta.</div></div>
        </div>
        <div class="campo"><label for="hzDist">Distancia de ruta <small>(opcional)</small></label><div class="fila"><input id="hzDist" type="text" inputmode="numeric" autocomplete="off" placeholder="la más corta"><span class="u">NM</span></div><div class="ayuda">Vacío = distancia más corta (geodésica). Si tu ruta por aerovías es más larga, escríbela aquí.</div></div>
        <div class="campo"><label for="hzExtra">Minutos adicionales <small>(opcional)</small></label><div class="fila"><input id="hzExtra" type="text" inputmode="numeric" autocomplete="off" placeholder="0"><span class="u">min</span></div><div class="ayuda">Rodaje, salida y llegada por instrumentos, espera esperada.</div></div>
      </div>
      <div class="card res" aria-live="polite"><h2>Tiempo de vuelo</h2><div id="hzCalc"><p class="nota">Elige origen y destino arriba (o escribe la distancia) y la velocidad.</p></div></div></div>
      <p class="nota">Noche, según la OACI (Anexo 2): del fin del crepúsculo civil vespertino al inicio del matutino, u otro período que prescriba la autoridad. Revisa la definición vigente de la AFAC para tus horas de vuelo nocturno.</p>
      <p class="fuente">Sol: algoritmo de posición solar de la NOAA, comparado contra tablas publicadas: ±1 minuto en latitudes de México; en latitudes altas (por ejemplo Alaska) puede diferir 3 a 5 minutos de otras tablas por la forma de contar la refracción. Para registrar horas nocturnas oficiales usa las tablas de la autoridad. Aeropuertos: OurAirports (dominio público) con zona horaria de mwgg/Airports (licencia MIT), verificada contra la base de zonas horarias IANA; los de México, por la regla oficial de cada estado y municipio fronterizo. La hora la calcula tu teléfono con su base de zonas horarias. Distancia geodésica WGS-84 (Vincenty). Temperatura ISA según la atmósfera estándar OACI. Herramienta de estudio y apoyo para el briefing: no sustituye al plan de vuelo operacional ni a los datos de tu operador.</p>
    </section>`;
  }

  let estado = {};
  const num = (id) => { const t = ($(id).value || '').trim().replace(',', '.').replace('−', '-'); return t === '' ? undefined : Number(t); };

  function pintarAeropuerto(cual) {
    const a = buscar($(`#hz${cual}`).value), caja = $(`#hz${cual}Info`), txt = $(`#hz${cual}`).value.trim();
    if (a) {
      const ahora = Date.now(), d = desfase(a.zona, ahora);
      caja.innerHTML = `<b>${esc(a.oaci)}${a.iata ? ' · ' + esc(a.iata) : ''}</b> ${esc(a.nombre)}${a.ciudad ? ', ' + esc(a.ciudad) : ''} (${esc(a.pais)})<br><small>${esc(a.zona.replace(/_/g, ' '))} · hoy ${textoDesfase(d)}${enVerano(a.zona, ahora) ? ' (horario de verano)' : ''}</small>${a.nota ? `<div class="aviso">${esc(a.nota)}</div>` : ''}`;
    } else if (txt.length >= 3 && indice) {
      caja.innerHTML = '<span class="hz-mal">No encontré ese código. Escribe el OACI (4 letras) o el IATA (3) o elige de la lista.</span>';
    } else caja.innerHTML = '';
    return a;
  }

  function sugerencias(cual) {
    const caja = $(`#hz${cual}Sug`), txt = $(`#hz${cual}`).value;
    if (buscar(txt)) { caja.innerHTML = ''; return; }
    const lista = sugerir(txt);
    caja.innerHTML = lista.map((a) => `<button type="button" data-oaci="${esc(a.oaci)}"><b>${esc(a.oaci)}</b>${a.iata ? ' · ' + esc(a.iata) : ''} ${esc(a.nombre)}${a.ciudad ? ', ' + esc(a.ciudad) : ''}</button>`).join('');
  }

  // Salida y puesta del Sol y crepúsculo civil del aeropuerto en la fecha local del evento, y si es de noche (OACI)
  function bloqueSol(a, local, ms, que) {
    const ev = solDelDia(a.lat, a.lon, local, a.zona);
    const h = (t) => { if (t == null) return '—'; const p = aLocal(t, a.zona); return `${dd(p.h)}:${dd(p.mi)}`; };
    const noche = esNoche(a.lat, a.lon, ms);
    const polar = ev.salida == null ? '<p class="nota">Ese día el Sol no sale o no se pone en este lugar (día o noche polar).</p>' : '';
    return `<div class="hz-sol${noche ? ' noche' : ''}"><div class="hz-sol-t">${que} ${noche ? 'de <b>noche</b>' : 'de <b>día</b>'} en ${esc(a.oaci)} · ${DIAS[new Date(Date.UTC(local.y, local.m - 1, local.d)).getUTCDay()]} ${local.d} ${MESES[local.m - 1]}, hora local</div>
      <div class="hz-sol-f"><span><small>Inicio crepúsculo civil</small>${h(ev.amanecerCivil)}</span><span><small>Salida del sol</small>${h(ev.salida)}</span><span><small>Puesta del sol</small>${h(ev.puesta)}</span><span><small>Fin crepúsculo civil</small>${h(ev.anochecerCivil)}</span></div>${polar}</div>`;
  }

  // Lo que el alumno escribió por última vez manda: 'utc' o 'local'. La FECHA se lee en ese mismo marco:
  // si escribes la hora local, la fecha es la fecha local del origen ("salgo el 27 a las 20:00 hora de México").
  let ultimoMs = null;
  function recalcularHorarios(origen) {
    const ori = pintarAeropuerto('Ori'), des = pintarAeropuerto('Des');
    const salida = $('#hzSalida');
    const e = estado;
    const antes = e.ultimo || 'utc';
    if (origen) e.ultimo = origen;
    const modo = e.ultimo || 'utc';
    // Al cambiar de marco, la fecha se convierte para que siga siendo el mismo instante
    if (origen && origen !== antes && ultimoMs != null && ori) {
      const p = aLocal(ultimoMs, modo === 'local' ? ori.zona : 'UTC');
      $('#hzFecha').value = `${p.y}-${dd(p.m)}-${dd(p.d)}`;
    }
    $('#hzFechaLbl').innerHTML = modo === 'local' ? 'Fecha de salida <small>(local del origen)</small>' : 'Fecha de salida <small>(UTC)</small>';
    const fecha = leerFecha($('#hzFecha').value);
    e.ori = $('#hzOri').value; e.des = $('#hzDes').value; e.fecha = $('#hzFecha').value; e.eet = $('#hzEet').value;
    e.utc = $('#hzUtc').value; e.loc = $('#hzLoc').value;
    guardarEstado(e);
    if (!ori) { salida.innerHTML = '<p class="nota">Elige el aeropuerto de origen.</p>'; ultimoMs = null; return; }
    if (!fecha) { salida.innerHTML = '<div class="error">Elige la fecha de salida.</div>'; ultimoMs = null; return; }

    // Salida: desde la hora local del origen o desde UTC
    let msSalida = null, avisoSalida = '';
    if (modo === 'local' && $('#hzLoc').value.trim()) {
      const h = leerHora($('#hzLoc').value);
      if (!h) { salida.innerHTML = '<div class="error">Revisa la hora local: escríbela como 17:00 o 1700.</div>'; ultimoMs = null; return; }
      const r = aUTC({ ...fecha, h: h.h, mi: h.mi }, ori.zona);
      msSalida = r.ms;
      if (r.estado === 'inexistente') avisoSalida = `<div class="aviso">Esa hora local no existe en ${esc(ori.oaci)}: ese día el reloj se adelanta por el horario de verano. Se tomó la hora equivalente.</div>`;
      if (r.estado === 'repetida') avisoSalida = `<div class="aviso">Esa hora local pasa dos veces en ${esc(ori.oaci)} (ese día se atrasa el reloj). Se tomó la primera; la segunda es una hora después en UTC. Para no equivocarte, escribe la salida en UTC.</div>`;
      const u = new Date(msSalida);
      $('#hzUtc').value = `${dd(u.getUTCHours())}:${dd(u.getUTCMinutes())}`;
    } else if ($('#hzUtc').value.trim()) {
      const h = leerHora($('#hzUtc').value);
      if (!h) { salida.innerHTML = '<div class="error">Revisa la hora UTC: escríbela como 23:00 o 2300.</div>'; ultimoMs = null; return; }
      if (modo === 'local') { e.ultimo = 'utc'; }   // el campo local está vacío: manda la UTC
      msSalida = Date.UTC(fecha.y, fecha.m - 1, fecha.d, h.h, h.mi);
      const l = aLocal(msSalida, ori.zona);
      $('#hzLoc').value = `${dd(l.h)}:${dd(l.mi)}`;
    } else { salida.innerHTML = '<p class="nota">Escribe la hora de salida en UTC o en hora local.</p>'; ultimoMs = null; return; }
    ultimoMs = msSalida;
    e.utc = $('#hzUtc').value; e.loc = $('#hzLoc').value; guardarEstado(e);

    // "+1 día" se marca contra la fecha de salida en el mismo marco (como en los itinerarios)
    const uS = aLocal(msSalida, 'UTC'), lS = aLocal(msSalida, ori.zona);
    const fila = (titulo, p, desf, ref, verano) => `<tr><th>${titulo}</th><td>${textoLocal(p, ref)}</td><td class="hz-off">${desf == null ? '' : textoDesfase(desf)}${verano ? ' · verano' : ''}</td></tr>`;
    let html = `${avisoSalida}<table class="hz-tabla"><thead><tr><th colspan="3">Salida de ${esc(ori.oaci)}</th></tr></thead><tbody>
      ${fila('UTC', uS, null)}${fila(`Local ${esc(ori.oaci)}`, lS, lS.desfase, null, lS.verano)}`;
    if (des) { const lSd = aLocal(msSalida, des.zona); html += fila(`En ${esc(des.oaci)}`, lSd, lSd.desfase, lS, lSd.verano); }
    html += '</tbody></table><!--sol-salida-->';

    const eet = $('#hzEet').value.trim() ? leerDuracion($('#hzEet').value) : null;
    if ($('#hzEet').value.trim() && eet == null) html += '<div class="error">Revisa el tiempo de vuelo: escríbelo como 10:00 o 1000.</div>';
    else if (eet != null && des) {
      const msLlegada = msSalida + eet * 60000;
      const uL = aLocal(msLlegada, 'UTC'), lL = aLocal(msLlegada, des.zona), oL = aLocal(msLlegada, ori.zona);
      html += `<table class="hz-tabla llegada"><thead><tr><th colspan="3">Llegada a ${esc(des.oaci)} · ${hm(eet)} de vuelo</th></tr></thead><tbody>
        ${fila('UTC', uL, null, uS)}${fila(`Local ${esc(des.oaci)}`, lL, lL.desfase, lS, lL.verano)}${fila(`En ${esc(ori.oaci)}`, oL, oL.desfase, lS, oL.verano)}</tbody></table>`;
      const difZonas = (lL.desfase - lS.desfase);
      if (difZonas) html += `<p class="explica">${esc(des.oaci)} va ${hm(Math.abs(difZonas))} h ${difZonas > 0 ? 'adelante' : 'atrás'} de ${esc(ori.oaci)} a la hora de llegada.</p>`;
      if (lS.desfase !== aLocal(msLlegada, ori.zona).desfase || aLocal(msSalida, des.zona).desfase !== lL.desfase) html += '<div class="aviso">Durante este vuelo cambia el horario de verano en uno de los dos aeropuertos; ya está aplicado.</div>';
      html += bloqueSol(des, lL, msLlegada, 'Llegada');
    } else if (!des) html += '<p class="nota">Elige el destino para ver la llegada.</p>';
    else html += '<p class="nota">Escribe el tiempo de vuelo para ver la llegada.</p>';
    html = html.replace('<!--sol-salida-->', bloqueSol(ori, lS, msSalida, 'Salida'));
    salida.innerHTML = html;
  }

  function recalcularTiempo() {
    const caja = $('#hzCalc'), ori = buscar($('#hzOri').value), des = buscar($('#hzDes').value);
    const e = estado;
    e.modo = $('#hzModo [aria-pressed="true"]').dataset.v; e.viento = $('#hzViento [aria-pressed="true"]').dataset.v;
    ['hzTas', 'hzMach', 'hzFl', 'hzIsa', 'hzComp', 'hzVdir', 'hzVvel', 'hzDist', 'hzExtra'].forEach((k) => { e[k] = $('#' + k).value; });
    guardarEstado(e);
    $('#hzCampoTas').hidden = e.modo !== 'kt'; $('#hzCamposMach').hidden = e.modo !== 'mach';
    $('#hzCampoComp').hidden = e.viento !== 'componente'; $('#hzCamposVec').hidden = e.viento !== 'vector';

    const malNum = ['hzTas', 'hzMach', 'hzFl', 'hzIsa', 'hzComp', 'hzVdir', 'hzVvel', 'hzDist', 'hzExtra'].find((k) => { const v = num('#' + k); return v !== undefined && !isFinite(v); });
    if (malNum) { caja.innerHTML = '<div class="error">Escribe solo números en la calculadora.</div>'; return; }
    let tas, lineaVel = '';
    if (e.modo === 'mach') {
      const M = num('#hzMach'), fl = num('#hzFl'), isa = num('#hzIsa') || 0;
      if (M === undefined || fl === undefined) { caja.innerHTML = '<p class="nota">Escribe el número Mach y el nivel de vuelo.</p>'; return; }
      if (!(M >= 0.1 && M < 1)) { caja.innerHTML = '<div class="error">El número Mach debe estar entre 0.10 y 0.99.</div>'; return; }
      if (!(fl >= 0 && fl <= 600)) { caja.innerHTML = '<div class="error">El nivel de vuelo debe estar entre 0 y 600 (FL370 = 370).</div>'; return; }
      if (!(isa >= -40 && isa <= 40)) { caja.innerHTML = '<div class="error">La desviación ISA debe estar entre −40 y +40 °C.</div>'; return; }
      tas = machATas(M, fl, isa);
      const t = tempISA(fl * 100) + isa;
      lineaVel = `M ${M.toFixed(2)} a FL${dd(Math.round(fl)).padStart(3, '0')} con ${t.toFixed(1)} °C (ISA${isa >= 0 ? '+' : ''}${isa}) = <b>${Math.round(tas)} kt de TAS</b>.`;
    } else {
      tas = num('#hzTas');
      if (tas === undefined) { caja.innerHTML = '<p class="nota">Escribe la velocidad verdadera.</p>'; return; }
      if (!(tas >= 30 && tas <= 700)) { caja.innerHTML = '<div class="error">La TAS debe estar entre 30 y 700 kt.</div>'; return; }
    }
    let viento = { tipo: 'ninguno' };
    if (e.viento === 'componente') {
      const c = num('#hzComp'); if (c === undefined) { caja.innerHTML = '<p class="nota">Escribe el componente de viento (o elige "Sin viento").</p>'; return; }
      if (Math.abs(c) > 300) { caja.innerHTML = '<div class="error">Revisa el componente: más de 300 kt no es realista.</div>'; return; }
      viento = { tipo: 'componente', kt: c };
    } else if (e.viento === 'vector') {
      const dir = num('#hzVdir'), vel = num('#hzVvel');
      if (dir === undefined || vel === undefined) { caja.innerHTML = '<p class="nota">Escribe la dirección y la velocidad del viento.</p>'; return; }
      if (!(dir >= 0 && dir <= 360) || !(vel >= 0 && vel <= 300)) { caja.innerHTML = '<div class="error">Viento: dirección de 0 a 360° y velocidad de 0 a 300 kt.</div>'; return; }
      viento = { tipo: 'vector', dir: dir % 360, kt: vel };
    }
    const dist = num('#hzDist'), extra = num('#hzExtra');
    if (dist !== undefined && !(dist > 0 && dist <= 12500)) { caja.innerHTML = '<div class="error">La distancia debe estar entre 1 y 12,500 NM.</div>'; return; }
    if (extra !== undefined && !(extra >= 0 && extra <= 600)) { caja.innerHTML = '<div class="error">Los minutos adicionales deben estar entre 0 y 600.</div>'; return; }
    const r = tiempoRuta({ ori, des, distancia: dist, tas, viento, extraMin: extra || 0 });
    if (r.error) { caja.innerHTML = `<div class="error">${esc(r.error)}</div>`; return; }
    const dato = (k, v, u = '') => `<div class="dato"><div class="k">${k}</div><div class="v">${v}${u ? ` <small>${u}</small>` : ''}</div></div>`;
    caja.innerHTML = `<div class="big">${dato('Tiempo de vuelo', hm(r.minutos))}${dato('Distancia', Math.round(r.distancia).toLocaleString('es-MX'), 'NM')}${dato('GS media', Math.round(r.gsMedia), 'kt')}${e.modo === 'mach' ? dato('TAS', Math.round(tas), 'kt') : ''}</div>
      ${lineaVel ? `<p class="explica">${lineaVel}</p>` : ''}
      ${r.extraMin ? `<p class="nota">En ruta ${hm(r.enRutaMin)} + ${Math.round(r.extraMin)} min adicionales.</p>` : ''}
      ${r.rumboInicial != null ? `<p class="nota">Distancia más corta (geodésica): ${Math.round(r.geodesicaNM).toLocaleString('es-MX')} NM · rumbo verdadero inicial ${String(Math.round(r.rumboInicial) % 360).padStart(3, '0')}°.</p>` : ''}
      ${r.avisos.map((a) => `<div class="aviso">${esc(a)}</div>`).join('')}
      <div class="ejemplos"><button type="button" class="boton oro" id="hzUsar">Usar ${hm(r.minutos)} en los horarios de arriba</button></div>
      <p class="formula">TAS = M × 38.968 × √(T en K), con T = ISA al nivel + desviación. En cada tramo: GS = TAS·cos(WCA) − V·cos(Dv − rumbo). Tiempo = suma de distancia ÷ GS de los 200 tramos.</p>`;
    $('#hzUsar').addEventListener('click', () => { $('#hzEet').value = hm(r.minutos); recalcularHorarios(); $('#hzEet').scrollIntoView({ behavior: 'smooth', block: 'center' }); });
  }

  function seleccionar(seg, valor) {
    seg.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === valor)));
  }

  function activar() {
    estado = leerEstado();
    const hoy = new Date();
    $('#hzFecha').value = estado.fecha || `${hoy.getUTCFullYear()}-${dd(hoy.getUTCMonth() + 1)}-${dd(hoy.getUTCDate())}`;
    ['ori', 'des', 'eet', 'utc', 'loc'].forEach((k) => { if (estado[k] != null) $('#hz' + k[0].toUpperCase() + k.slice(1)).value = estado[k]; });
    ['hzTas', 'hzMach', 'hzFl', 'hzIsa', 'hzComp', 'hzVdir', 'hzVvel', 'hzDist', 'hzExtra'].forEach((k) => { if (estado[k] != null) $('#' + k).value = estado[k]; });
    seleccionar($('#hzModo'), estado.modo || 'kt'); seleccionar($('#hzViento'), estado.viento || 'ninguno');

    const problemas = revisarDispositivo();
    if (problemas.length) $('#hzAvisoDisp').innerHTML = `<div class="error">La base de zonas horarias de tu teléfono parece desactualizada (falló la revisión de: ${esc(problemas.join(', '))}). Las horas locales podrían salir mal. Actualiza el sistema operativo y el navegador antes de usar esta herramienta.</div>`;

    const salida = $('#hzSalida');
    salida.innerHTML = '<p class="nota">Cargando la base de aeropuertos…</p>';
    cargarAeropuertos().then((ix) => {
      salida.innerHTML = '';
      recalcularHorarios(); recalcularTiempo();
      $('.horarios .fuente').insertAdjacentHTML('beforeend', ` Base: ${ix.total.toLocaleString('es-MX')} aeropuertos, generada el ${esc(ix.fecha)}.`);
    }).catch(() => {
      salida.innerHTML = '<div class="error">No se pudo cargar la base de aeropuertos. Conéctate a internet una vez para descargarla; después funciona sin conexión.</div>';
    });

    // Aeropuertos: sugerencias y selección
    ['Ori', 'Des'].forEach((cual) => {
      const input = $(`#hz${cual}`);
      input.addEventListener('input', () => { sugerencias(cual); recalcularHorarios(); recalcularTiempo(); });
      $(`#hz${cual}Sug`).addEventListener('click', (ev) => {
        const b = ev.target.closest('button'); if (!b) return;
        input.value = b.dataset.oaci; $(`#hz${cual}Sug`).innerHTML = '';
        recalcularHorarios(); recalcularTiempo();
      });
    });
    $('#hzFecha').addEventListener('change', () => recalcularHorarios());
    $('#hzFecha').addEventListener('input', () => recalcularHorarios());
    $('#hzEet').addEventListener('input', () => recalcularHorarios());
    $('#hzUtc').addEventListener('input', () => recalcularHorarios('utc'));
    $('#hzLoc').addEventListener('input', () => recalcularHorarios('local'));
    ['#hzModo', '#hzViento'].forEach((s) => $(s).addEventListener('click', (ev) => { const b = ev.target.closest('button'); if (!b) return; seleccionar($(s), b.dataset.v); recalcularTiempo(); }));
    ['hzTas', 'hzMach', 'hzFl', 'hzIsa', 'hzComp', 'hzVdir', 'hzVvel', 'hzDist', 'hzExtra'].forEach((k) => $('#' + k).addEventListener('input', recalcularTiempo));
  }

  raiz.AIrGuias = raiz.AIrGuias || {};
  raiz.AIrGuias.horarios = {
    titulo: 'Horarios y tiempo de vuelo',
    resumen: 'UTC y hora local de origen y destino, con llegada y tiempo de vuelo en kt o Mach y viento.',
    render, activar,
  };
})(typeof window !== 'undefined' ? window : globalThis);
