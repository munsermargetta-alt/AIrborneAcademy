/*
 * radionav_explica.js — El "porqué" del Entrenador de radionavegación, en español claro.
 *
 * Convierte lo que marcan los instrumentos (de radionav.js) en explicaciones de instructor:
 *   - qué significa lo que ves (radial, TO/FROM, lado de la aguja, sensibilidad inversa, QDM/QDR),
 *   - qué rumbo tomar para interceptar y cuánta corrección de viento llevar,
 *   - y, al terminar un ejercicio, una revisión con números (tiempo, sobrepaso, anticipación del viraje).
 * Solo texto y números: no dibuja nada. Se prueba en pruebas_radionav_explica.js.
 */
(function (raiz) {
  'use strict';
  const R = (typeof module !== 'undefined' && module.exports) ? require('./radionav.js') : raiz.AIrRadionav;
  const F = (a) => R.formatoRumbo(a);
  const uno = (x) => (Math.round(x * 10) / 10).toLocaleString('es-MX', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  const RAD = Math.PI / 180;

  // Lado y tamaño de la desviación, como lo diría un instructor
  function ladoAguja(cdi) {
    const g = Math.abs(cdi.grados), p = Math.abs(cdi.puntos);
    if (g < 0.5) return 'La aguja está centrada: vas sobre el curso.';
    const lado = cdi.puntos > 0 ? 'derecha' : 'izquierda';
    if (cdi.aFondo) return `La aguja está a fondo a la ${lado}: el curso está a tu ${lado}, a ${Math.round(g)}° o más.`;
    return `La aguja está ${uno(p)} puntos a la ${lado}: el curso está a tu ${lado}, a unos ${uno(g)}° (cada punto vale 2°).`;
  }

  // ¿Vuelas en sentido contrario al curso del OBS? Entonces la aguja "engaña" (sensibilidad inversa)
  const sensibilidadInversa = (rumboM, obs) => Math.abs(R.norm180(rumboM - obs)) > 90;

  /** Explicación de un VOR (NAV) en este instante. n = un elemento de instrumentos().nav */
  function explicarVOR(n, rumboM, nombre) {
    if (!n.senal) return [`Sin señal de ${n.id}: estás fuera de su alcance en línea de vista. Sube o acércate.`];
    if (n.cono) return [`Estás sobre ${n.id}, dentro del cono de confusión: la bandera se va a OFF y la aguja se mueve sin sentido. Mantén el rumbo; en segundos sales del cono y la indicación vuelve.`];
    const t = [];
    t.push(`Estás en el radial ${F(n.radial)} de ${nombre || n.id}${n.dme != null ? `, a ${uno(n.dme)} NM DME` : ''}.`);
    if (n.cdi.bandera === 'OFF') {
      t.push(`Con el OBS en ${F(n.obs)} estás casi en el través del curso (a 90°): ahí el receptor no sabe si vas hacia la estación o te alejas, por eso la bandera marca OFF. Gira el OBS para ver tu radial.`);
      return t;
    }
    t.push(n.cdi.bandera === 'TO'
      ? `Con el OBS en ${F(n.obs)} la bandera marca TO: volando rumbo ${F(n.obs)} por ese curso llegarías a la estación.`
      : `Con el OBS en ${F(n.obs)} la bandera marca FROM: volando rumbo ${F(n.obs)} por ese curso te alejarías de la estación.`);
    t.push(ladoAguja(n.cdi));
    if (sensibilidadInversa(rumboM, n.obs)) {
      t.push(`Ojo: tu rumbo (${F(rumboM)}) va en sentido contrario al OBS (${F(n.obs)}). Así la aguja trabaja al revés: si viras hacia ella, te alejas del curso. Pon el OBS en ${F(n.obs + 180)} o vuela hacia el curso seleccionado.`);
    }
    // Para centrar con bandera TO, el OBS va en el rumbo a la estación; con FROM, en el radial
    t.push(`Para centrar la aguja: OBS ${F(n.qdm)} con TO (rumbo directo a la estación) u OBS ${F(n.radial)} con FROM (tu radial).`);
    return t;
  }

  /** Explicación de un NDB (ADF/RMI). */
  function explicarNDB(n, rumboM, nombre) {
    if (!n.senal) return [`Sin señal de ${n.id}: fuera del alcance típico del NDB. La aguja del ADF no es confiable.`];
    const rel = n.relativa;
    const donde = rel < 2 || rel > 358 ? 'justo al frente'
      : Math.abs(rel - 180) < 2 ? 'justo atrás'
      : rel < 180 ? `${Math.round(rel)}° a la derecha de la nariz` : `${Math.round(360 - rel)}° a la izquierda de la nariz`;
    return [
      `${nombre || n.id} está ${donde} (marcación relativa ${F(rel)}).`,
      `Rumbo magnético a la estación (QDM) = rumbo + marcación relativa = ${F(rumboM)} + ${F(rel)} = ${F(n.qdm)}.`,
      `Desde la estación estás en el QDR ${F(n.qdr)} (el QDM más 180°).`,
    ];
  }

  /**
   * Qué rumbo tomar para interceptar el curso del OBS y cuál llevar ya establecido (con viento).
   *   ctx: { n (VOR de instrumentos()), est (estación), varAvion, tas, viento:{de,kt} }
   * Técnica estándar: ángulo de interceptación = el doble de la desviación, mínimo 20°.
   *   - ALEJÁNDOTE (FROM): máximo 45°. Siempre se llega al curso, porque la distancia a la estación crece.
   *   - HACIA la estación (TO): máximo 90°, y siempre MAYOR que la desviación. Geometría: a una distancia D y
   *     con desviación δ, te faltan D·sen δ de lado y D·cos δ hasta la estación; con ángulo θ llegas al curso
   *     tras recorrer (D·sen δ)/tan θ hacia la estación, y eso solo cabe antes de la estación si θ > δ.
   *     Con 45° fijos y 50° de desviación, el avión pasaría por la estación sin cruzar nunca el radial.
   */
  function sugerirInterceptacion(ctx) {
    const { n, est, varAvion, tas, viento } = ctx;
    if (!n || !n.senal || n.cono || n.cdi.bandera === 'OFF') return null;
    const cursoV = R.norm360(n.obs + est.varEstacion);                     // el curso en verdadero (referido al VOR)
    const corr = R.rumboParaDerrota(cursoV, tas, viento.de, viento.kt);
    const rumboFinalM = corr ? R.norm360(corr.rumbo - varAvion) : R.norm360(cursoV - varAvion);
    const g = Math.abs(n.cdi.grados);
    if (g < 1) return { establecido: true, rumboFinalM, wca: corr ? corr.wca : 0,
      texto: `Ya estás establecido. Mantén rumbo ${F(rumboFinalM)}${corr && Math.abs(corr.wca) >= 1 ? `: llevas ${Math.round(Math.abs(corr.wca))}° de corrección hacia el viento` : ''}.` };
    const hacia = n.cdi.bandera === 'TO';
    const tope = hacia ? 90 : 45;
    const angulo = Math.min(tope, Math.max(20, 2 * g, hacia ? g + 15 : 0));
    const rumboInterceptarM = R.norm360(n.obs + Math.sign(n.cdi.puntos) * angulo);
    return {
      establecido: false, angulo, rumboInterceptarM, rumboFinalM, wca: corr ? corr.wca : 0,
      texto: `Para interceptar: vira a ${F(rumboInterceptarM)} (curso ${F(n.obs)} ${n.cdi.puntos > 0 ? 'más' : 'menos'} ${Math.round(angulo)}°, el doble de tu desviación${hacia ? ', con un máximo de 90° porque vas hacia la estación y el ángulo debe ser mayor que tu desviación para cruzar el radial antes de llegar a ella' : ', con un máximo de 45° al alejarte'}). `
        + `Cuando la aguja empiece a centrarse, gira al curso y lleva rumbo ${F(rumboFinalM)}`
        + (corr && Math.abs(corr.wca) >= 1 ? ` (${Math.round(Math.abs(corr.wca))}° de corrección por el viento de ${F(viento.de)}/${Math.round(viento.kt)}).` : '.'),
    };
  }

  /**
   * Cuántos grados ANTES de llegar al curso conviene empezar el viraje (anticipación).
   * El avión necesita R·(1 − cos θ) de distancia lateral para virar θ grados a régimen 1;
   * a una distancia D de la estación eso equivale a un ángulo ≈ (R·(1 − cos θ) / D) radianes.
   */
  function anticipacion(tas, anguloIntercepcion, distNM) {
    const { gradosPorSeg } = R.regimenViraje(tas);
    const radio = R.radioViraje(tas, gradosPorSeg);
    const lateral = radio * (1 - Math.cos(anguloIntercepcion * RAD));
    return { radio, lateral, grados: distNM > 0 ? (lateral / distNM) / RAD : 0 };
  }

  /**
   * Revisión de un ejercicio de interceptación.
   *   muestras: [{ t (s), grados (desviación con signo), rumboM }]
   *   meta: { tas, angulo (de interceptación usado), distNM (al cruzar), rumboFinalIdealM, vientoKt (0 = calma; opcional) }
   * Establecido = 20 s seguidos con menos de 2° (un punto de la escala) de desviación.
   */
  function revisarInterceptacion(muestras, meta) {
    if (!muestras || muestras.length < 2) return null;
    const signoInicial = Math.sign(muestras[0].grados) || 1;
    let cruzo = false, sobrepaso = 0, tEstable = null, desde = null;
    for (const m of muestras) {
      if (!cruzo && Math.sign(m.grados) === -signoInicial && Math.abs(m.grados) > 0.05) cruzo = true;
      if (cruzo && Math.sign(m.grados) === -signoInicial) sobrepaso = Math.max(sobrepaso, Math.abs(m.grados));
      if (Math.abs(m.grados) < 2) { if (desde == null) desde = m.t; if (m.t - desde >= 20 && tEstable == null) tEstable = desde - muestras[0].t; }
      else desde = null;
    }
    const finales = muestras.slice(-10);
    const rumboMedio = R.norm360(finales[0].rumboM + finales.reduce((s, m) => s + R.norm180(m.rumboM - finales[0].rumboM), 0) / finales.length);
    const ant = anticipacion(meta.tas, meta.angulo || 45, meta.distNM || 10);
    const notas = [];
    if (tEstable != null) notas.push(`Te estableciste en ${Math.round(tEstable)} s.`); else notas.push('Todavía no te estableces (20 s seguidos con menos de 2°, un punto, de desviación).');
    if (sobrepaso > 2) notas.push(`Te pasaste del curso ${uno(sobrepaso)}°. A ${Math.round(meta.tas)} kt tu radio de viraje es ${uno(ant.radio)} NM: con ${Math.round(meta.angulo || 45)}° de interceptación conviene empezar a virar unos ${uno(ant.grados)}° antes de centrar la aguja (${uno(ant.grados / 2)} puntos), a ${uno(meta.distNM || 10)} NM de la estación.`);
    else if (cruzo) notas.push(`Sobrepaso mínimo (${uno(sobrepaso)}°): buena anticipación del viraje.`);
    else notas.push('Llegaste al curso sin cruzarlo: excelente anticipación.');
    if (meta.rumboFinalIdealM != null) {
      const dif = R.norm180(rumboMedio - meta.rumboFinalIdealM);
      // Sin viento no hay nada que corregir: el rumbo ideal es el mismo curso, y así se dice (no "corrige el viento")
      const calma = meta.vientoKt === 0;
      notas.push(Math.abs(dif) <= 2
        ? (calma ? `Tu rumbo final (${F(rumboMedio)}) es el correcto: sin viento, el rumbo es igual al curso.` : `Tu rumbo final (${F(rumboMedio)}) corrige bien el viento.`)
        : calma ? `Tu rumbo final fue ${F(rumboMedio)}; sin viento el ideal es ${F(meta.rumboFinalIdealM)}, el mismo curso (${Math.abs(Math.round(dif))}° de diferencia).`
          : `Tu rumbo final fue ${F(rumboMedio)}; con este viento el ideal es ${F(meta.rumboFinalIdealM)} (${Math.abs(Math.round(dif))}° de diferencia: ${dif > 0 ? 'te sobra' : 'te falta'} corrección hacia ${dif > 0 ? 'la derecha' : 'la izquierda'}).`);
    }
    return { tEstable, sobrepaso, cruzo, rumboMedio, anticipacion: ant, notas };
  }

  /**
   * Modo "¿Dónde estoy?": cómo se saca la posición con dos estaciones, y qué tan lejos quedó el alumno.
   *   nav: instrumentos().nav (dos estaciones), real: {lat, lon}, marcada: {lat, lon} o null
   */
  function explicarPosicion(nav, nombres, real, marcada) {
    const lineas = nav.map((n, i) => n.tipo === 'NDB'
      ? `Del NDB ${nombres[i] || n.id}: el RMI marca QDM ${F(n.qdm)}, así que estás en su QDR ${F(n.qdr)} (QDM + 180°).`
      : `Del VOR ${nombres[i] || n.id}: la aguja del RMI marca ${F(n.qdm)} hacia la estación, así que estás en su radial ${F(n.radial)} (la cola de la aguja)${n.dme != null ? ` y el DME marca ${uno(n.dme)} NM` : ''}.`);
    lineas.push('Tu posición es donde se cruzan esas dos líneas. Truco: lee siempre la COLA de la aguja del RMI; esa es la línea en la que estás.');
    let errorNM = null;
    if (marcada) {
      errorNM = R.inversa(real.lat, real.lon, marcada.lat, marcada.lon).distNM;
      lineas.push(errorNM < 2 ? `¡Muy bien! Quedaste a ${uno(errorNM)} NM de la posición real.` : errorNM < 5 ? `Cerca: quedaste a ${uno(errorNM)} NM. Revisa que tomaste la cola de cada aguja.` : `Quedaste a ${uno(errorNM)} NM. El error típico es usar la punta (QDM) en lugar de la cola (radial o QDR).`);
    }
    return { lineas, errorNM };
  }

  const motor = { ladoAguja, sensibilidadInversa, explicarVOR, explicarNDB, sugerirInterceptacion, anticipacion, revisarInterceptacion, explicarPosicion };
  if (typeof module !== 'undefined' && module.exports) module.exports = motor;
  raiz.AIrRadionavExplica = motor;
})(typeof window !== 'undefined' ? window : globalThis);
