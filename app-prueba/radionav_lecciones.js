/*
 * radionav_lecciones.js — Nivel PRINCIPIANTE del Entrenador de radionavegación: lecciones que llevan de la mano.
 *
 * Aquí NO se dibuja nada: solo las lecciones y el "motor" que las corre. La pantalla (radionav_ui.js) le pide
 * el texto del paso, le pasa lo que hace el alumno (girar el OBS, cambiar el rumbo, contestar, tocar el mapa)
 * y le pide que avance el tiempo. Así cada lección se puede probar completa en node con un "alumno simulado"
 * (pruebas_radionav_lecciones.js): si un paso fuera imposible, la prueba lo detecta.
 *
 * CÓMO ES UNA LECCIÓN
 *   { id, titulo, resumen, preparar(ests, rnd) → { avion, obs, viento, ej? }, pasos: [ ... ] }
 * CÓMO ES UN PASO
 *   tipo:    'leer' (botón Entendido) · 'accion' (lo revisa solo) · 'pregunta' (opciones) · 'mapa' (tocar el mapa)
 *   texto:   (s, ctx) → texto del paso. **así** se marca en negritas. Se vuelve a pedir cada segundo (puede cambiar en vivo).
 *   foco:    qué brilla en pantalla: 'mapa', 'rumbo', 'vor', 'rmi', 'dme', 'obs', 'bug'.
 *   quieto:  true = el tiempo se congela mientras el alumno hace este paso (no se le escapa el avión).
 *   vel:     velocidad sugerida de la simulación en este paso (1, 2, 4).
 *   inicio:  (s, ctx) → se corre al empezar el paso (para calcular y guardar valores en ctx; ctx dura toda la lección).
 *   hecho:   (s, ctx) → true cuando el paso ya se cumplió.
 *   pista:   (s, ctx) → ayuda extra si el alumno la pide.
 *   opciones:(s, ctx) → [{ t, ok, porque }] para las preguntas.
 *   lineas:  true = el mapa dibuja las líneas de posición (lección ¿Dónde estoy?).
 * `s` es el estado del momento: instrumentos, OBS, rumbo, distancia, tiempo… (ver estado()).
 */
(function (raiz) {
  'use strict';
  const enNode = typeof module !== 'undefined' && module.exports;
  const mod = enNode ? { R: require('./radionav.js'), X: require('./radionav_explica.js'), U: require('./radionav_ui.js') } : {};
  const R = () => mod.R || raiz.AIrRadionav;
  const X = () => mod.X || raiz.AIrRadionavExplica;
  const U = () => mod.U || raiz.AIrRadionavUI;
  const F = (a) => R().formatoRumbo(a);
  const red = (a) => R().norm360(Math.round(a)) || 360;           // rumbo entero de cabina (1–360)
  const dif = (a, b) => Math.abs(R().norm180(a - b));
  const lado = (p) => (p > 0 ? 'derecha' : 'izquierda');
  const cardinal = (a) => ['norte', 'noreste', 'este', 'sureste', 'sur', 'suroeste', 'oeste', 'noroeste'][Math.round(R().norm360(a) / 45) % 8];

  // Pone el avión en un radial (magnético, de NAV 1) a cierta distancia, con un rumbo magnético
  function colocar(ests, radialMag, distNM, rumboM, alt) {
    const R0 = R(), n1 = ests[0];
    const p = R0.directa(n1.lat, n1.lon, R0.norm360(radialMag + n1.varEstacion), distNM);
    const av = { lat: p.lat, lon: p.lon, altPies: alt || U().altitudEjercicio(ests), rumboV: 0, tas: 110 };
    av.rumboV = R0.norm360(rumboM + R0.variacionLocal(av, ests));
    return av;
  }
  // CDI respecto al curso del ejercicio (aunque el alumno tenga otro OBS puesto)
  const cdiCurso = (s, curso) => (s.n1.senal && !s.n1.cono ? R().cdi(s.n1.radial, curso) : { bandera: 'OFF', grados: 0, puntos: 0 });
  const sugerencia = (s, ej) => {
    const n = { ...s.n1, obs: ej.curso, cdi: cdiCurso(s, ej.curso) };
    return X().sugerirInterceptacion({ n, est: s.ests[0], varAvion: s.ins.varAvion, tas: s.avion.tas, viento: ej.viento });
  };
  // Cuánto corregir hacia la aguja: el doble de la desviación, redondeado a 5°, entre 5° y 30°.
  // (Con 5° fijos, una desviación grande tardaría minutos en cerrarse.)
  const correccion = (grados) => Math.min(30, Math.max(5, 5 * Math.round((2 * Math.abs(grados)) / 5)));
  // ¿El avión ya llegó al rumbo pedido? (el selector puede estar bien, pero el avión tarda en virar)
  const enRumbo = (s, r, tol = 5) => dif(s.rumboM, r) <= tol;

  /* =============================== LAS LECCIONES =============================== */
  const LECCIONES = [

    /* 1. Qué es un radial */
    { id: 'radiales', titulo: 'El VOR y sus radiales', resumen: 'Qué es un radial y cómo cambia al volar.',
      preparar(ests) { return { avion: colocar(ests, 60, 15, 240), obs: 60, viento: { de: 360, kt: 0 } }; },
      pasos: [
        { tipo: 'leer', foco: ['mapa'], quieto: true,
          texto: (s) => `Esta es la estación VOR **${s.ests[0].id}** (el hexágono dorado). Imagina los rayos de una rueda de bicicleta saliendo de ella: cada rayo es un **radial**, numerado como la brújula (360 al norte, 090 al este, 180 al sur, 270 al oeste). Tu avión (el triángulo) está sobre el **radial ${F(s.n1.radial)}**.` },
        { tipo: 'accion', foco: ['bug', 'rumbo'], quieto: true,
          texto: () => 'Vamos a volar. Pon el **rumbo en 330**: **gira el indicador de rumbo** arrastrando en círculo con el dedo o el ratón (como una perilla), o usa los botones **−10 / +10** junto a «Rumbo», hasta que el selector diga 330.',
          hecho: (s) => dif(s.bugM, 330) <= 2,
          pista: (s) => `Ahora dice ${F(s.bugM)}. ${R().norm180(330 - s.bugM) > 0 ? 'Súbele con +10.' : 'Bájale con −10.'}` },
        { tipo: 'accion', foco: ['mapa'], vel: 4,
          inicio: (s, c) => { c.r0 = s.n1.radial; },
          texto: (s, c) => `Mira el letrero **«Radial actual»** sobre el mapa mientras vuelas: empezaste en el ${F(c.r0)} y ahora vas en el **${F(s.n1.radial)}**. Espera a que cambie 20°.`,
          hecho: (s, c) => dif(s.n1.radial, c.r0) >= 20 },
        { tipo: 'leer', foco: ['mapa'], quieto: true,
          texto: () => '¡Eso es! El radial te dice **dónde estás** respecto a la estación, **no hacia dónde vas**. Puedes estar en el radial 030 con la nariz hacia cualquier lado. Esa es la idea más importante del VOR.' },
      ] },

    /* 2. OBS, aguja, TO y FROM */
    { id: 'obs', titulo: 'El OBS, la aguja y TO/FROM', resumen: 'Centrar la aguja y leer tu radial.',
      preparar(ests, rnd) {
        const r = Math.round(rnd() * 35 + 1) * 10 + 4;
        return { avion: colocar(ests, r, 18, Math.floor(rnd() * 360)), obs: red(r + 70), viento: { de: 360, kt: 0 } };
      },
      pasos: [
        { tipo: 'accion', foco: ['obs', 'vor'], quieto: true,
          texto: () => 'El **OBS** es la perilla del VOR. **Gira el VOR** arrastrando en círculo sobre él (o con los botones de OBS de abajo) hasta que la **aguja quede en el centro** y la bandera diga **FROM** (la flecha de la bandera apunta hacia abajo).',
          hecho: (s) => s.n1.cdi.bandera === 'FROM' && Math.abs(s.n1.cdi.grados) < 1.5,
          pista: (s) => s.n1.cdi.bandera === 'OFF' ? 'La bandera roja OFF sale cuando el OBS está atravesado (a 90°). Sigue girando.'
            : s.n1.cdi.bandera === 'TO' ? 'Tienes TO. Gira el OBS unos 180° (varias veces +10) hasta que diga FROM.'
              : `Casi: la aguja está a la ${lado(s.n1.cdi.puntos)}. Gira el OBS con ${s.n1.cdi.puntos > 0 ? '−1' : '+1'} poco a poco.` },
        { tipo: 'leer', foco: ['vor', 'obs'], quieto: true,
          texto: (s) => `Mira el número del OBS: **${F(s.obs)}**. Con la aguja centrada y **FROM**, ese número es **tu radial**: estás en el radial ${F(s.n1.radial)} de ${s.ests[0].id}. Así se sabe dónde estás con un solo VOR.` },
        { tipo: 'accion', foco: ['obs', 'vor'], quieto: true,
          texto: () => 'Ahora gira el OBS **180°** (súmale o réstale 180) hasta centrar la aguja con bandera **TO** (flecha hacia arriba).',
          hecho: (s) => s.n1.cdi.bandera === 'TO' && Math.abs(s.n1.cdi.grados) < 1.5,
          pista: (s) => `Ahora dice ${F(s.obs)}. Busca ${F(s.n1.radial + 180)} (tu radial + 180).` },
        { tipo: 'leer', foco: ['vor'], quieto: true,
          inicio: (s, c) => { c.obsTo = s.obs; },
          texto: (s) => `Con **TO** centrado, el OBS (**${F(s.obs)}**) es el **rumbo para llegar directo a la estación**. TO = «voy hacia ella», FROM = «me alejo de ella».` },
        { tipo: 'accion', foco: ['obs', 'vor'], quieto: true,
          texto: (s, c) => `Ahora mueve el OBS **10° más** (a ${F(c.obsTo + 10)}) y fíjate hacia dónde se va la aguja.`,
          hecho: (s, c) => Math.abs(R().norm180(s.obs - (c.obsTo + 10))) <= 1 },
        { tipo: 'leer', foco: ['vor'], quieto: true,
          texto: (s) => `La aguja se fue a la **${lado(s.n1.cdi.puntos)}**: el curso ${F(s.obs)} quedó a tu ${lado(s.n1.cdi.puntos)}. **Regla de oro: la aguja te dice de qué lado está el curso. Para llegar a él, vira hacia la aguja.** Cada punto de la escala vale 2°.` },
      ] },

    /* 3. Ir directo a la estación */
    { id: 'homing', titulo: 'Ir directo a la estación', resumen: 'Centrar con TO, volar ese rumbo y pasar la estación.',
      preparar(ests, rnd) {
        const r = Math.floor(rnd() * 360);
        return { avion: colocar(ests, r, 12, red(r + 180 + (rnd() < 0.5 ? -40 : 40))), obs: red(r + 100), viento: { de: 360, kt: 0 } };
      },
      pasos: [
        { tipo: 'accion', foco: ['obs', 'vor'], quieto: true,
          texto: () => 'Primero: gira el OBS hasta **centrar la aguja con TO**.',
          hecho: (s) => s.n1.cdi.bandera === 'TO' && Math.abs(s.n1.cdi.grados) < 1.5,
          pista: (s) => `Busca un OBS cerca de ${F(s.n1.qdm)}.` },
        { tipo: 'accion', foco: ['bug', 'rumbo'], vel: 2,
          texto: (s) => `Ahora vira para que tu **rumbo sea igual al OBS: ${F(s.obs)}**. Ajusta el rumbo y espera a que el avión termine de virar (vira 3° por segundo).`,
          hecho: (s) => enRumbo(s, s.obs, 4) && dif(s.bugM, s.obs) <= 3,
          pista: (s) => `El rumbo marca ${F(s.bugM)}; necesitas ${F(s.obs)}.` },
        { tipo: 'accion', foco: ['vor', 'bug'], vel: 2,
          inicio: (s, c) => { c.desde = null; },
          texto: (s, c) => {
            const g = s.n1.cdi;
            const k = correccion(g.grados);
            const corr = Math.abs(g.grados) < 1 ? 'La aguja está centrada: ¡muy bien, no muevas nada!'
              : `La aguja se fue a la **${lado(g.puntos)}**: vira ${k}° hacia ella (rumbo **${F(s.obs + (g.puntos > 0 ? k : -k))}**) hasta que regrese al centro, y luego vuelve a ${F(s.obs)}.`;
            return `Mantén la aguja **centrada 20 segundos**. ${corr}${c.desde != null ? ` (${Math.floor(s.t - c.desde)} de 20 s)` : ''}`;
          },
          hecho: (s, c) => {
            const ok = s.n1.cdi.bandera === 'TO' && Math.abs(s.n1.cdi.grados) < 2;
            if (!ok) { c.desde = null; return false; }
            if (c.desde == null) c.desde = s.t;
            return s.t - c.desde >= 20;
          } },
        { tipo: 'accion', foco: ['vor', 'dme'], vel: 4,
          texto: (s) => `Sigue así hasta **pasar sobre la estación** (faltan ${s.n1.dme != null ? s.n1.dme.toFixed(1) : '—'} NM en el DME). Fíjate en la bandera: al pasar, cambia de **TO a FROM**.`,
          hecho: (s) => s.n1.cdi.bandera === 'FROM' && s.dist < 4 },
        { tipo: 'leer', foco: ['vor'], quieto: true,
          texto: () => '¡Pasaste la estación! La bandera cambió a **FROM**: ahora te alejas por el mismo curso. Justo encima, por unos segundos, la aguja se vuelve loca y sale **OFF**: es el **cono de confusión**. Es normal: mantén tu rumbo y espera.' },
      ] },

    /* 4 y 5. Interceptar un radial (sin viento y con viento) */
    leccionInterceptar(false),
    leccionInterceptar(true),

    /* 6. ¿Dónde estoy? con el RMI */
    { id: 'donde', titulo: '¿Dónde estoy? con el RMI', resumen: 'Leer la cola de las agujas y cruzar dos líneas.',
      preparar(ests, rnd) { return { avion: U().nuevaPosicion(ests, rnd), obs: 360, viento: { de: 360, kt: 0 } }; },
      pasos: [
        { tipo: 'leer', foco: ['rmi'], quieto: true,
          texto: (s) => `El **RMI** tiene dos agujas que **siempre apuntan a la estación**. La **dorada** es ${s.ests[0].id}; la **doble azul** es ${s.ests[1].id}. La **cola** (la parte de atrás) te dice en qué línea estás.` },
        { tipo: 'pregunta', foco: ['rmi'], quieto: true,
          texto: (s) => `La aguja **dorada** apunta a ${s.ests[0].id}. ¿En qué **radial** de ${s.ests[0].id} estás? (lee la **cola**)`,
          opciones: (s) => opcionesRadial(s.n1, s.ests[0]) },
        { tipo: 'pregunta', foco: ['rmi'], quieto: true,
          texto: (s) => s.n2.tipo === 'NDB'
            ? `La aguja **doble azul** apunta al NDB ${s.ests[1].id}. ¿En qué línea (**QDR**) del NDB estás? (otra vez, la **cola**)`
            : `La aguja **doble azul** apunta a ${s.ests[1].id}. ¿En qué **radial** de ${s.ests[1].id} estás?`,
          opciones: (s) => opcionesRadial(s.n2, s.ests[1]) },
        { tipo: 'mapa', foco: ['mapa'], quieto: true, lineas: true,
          texto: () => 'Ya dibujé tus dos líneas en el mapa (dorada y azul). **Toca el punto donde se cruzan**: ahí estás.',
          hecho: (s) => s.marca && R().inversa(s.marca.lat, s.marca.lon, s.avion.lat, s.avion.lon).distNM < 3,
          pista: () => 'Busca donde la línea dorada y la azul se tocan y toca justo ahí. Puedes tocar otra vez para mover tu marca.' },
        { tipo: 'leer', foco: ['mapa'], quieto: true, lineas: true, revelar: true,
          texto: () => '¡Exacto! Dos líneas de posición que se cruzan = **tu posición**. Así se hace en el avión con dos VOR, o un VOR y un NDB. Cuando lo domines, prueba el modo **¿Dónde estoy?** del **nivel Pro**, sin líneas de ayuda.' },
      ] },
  ];

  // Opciones para la pregunta del RMI: la buena (la cola) y los errores típicos (la punta, ±90°)
  function opcionesRadial(n, est) {
    const esNDB = n.tipo === 'NDB';
    const bueno = esNDB ? n.qdr : n.radial;
    const nombre = esNDB ? 'QDR' : 'Radial';
    const vistos = new Set();
    const ops = [
      { a: bueno, ok: true, porque: `¡Correcto! La cola de la aguja marca ${F(bueno)}.` },
      { a: n.qdm, ok: false, porque: `Ese número (${F(n.qdm)}) es la **punta**: el rumbo para ir HACIA ${est.id}. Tu línea es la **cola**.` },
      { a: bueno + 90, ok: false, porque: 'No: estás a 90° de la cola. Busca la parte de atrás de la aguja.' },
      { a: bueno - 90, ok: false, porque: 'No: estás a 90° de la cola. Busca la parte de atrás de la aguja.' },
    ].filter((o) => { const k = F(o.a); if (vistos.has(k)) return false; vistos.add(k); return true; });
    return ops.map((o) => ({ t: `${nombre} ${F(o.a)}`, ok: o.ok, porque: o.porque }));
  }

  // Las dos lecciones de interceptación comparten los pasos; la segunda trae viento cruzado
  function leccionInterceptar(conViento) {
    return {
      id: conViento ? 'interceptar-viento' : 'interceptar', titulo: conViento ? 'Interceptar con viento' : 'Interceptar un radial, paso a paso',
      resumen: conViento ? 'Lo mismo, corrigiendo el viento cruzado.' : 'La técnica completa, sin viento.',
      preparar(ests, rnd) {
        const r0 = Math.floor(rnd() * 360), l = rnd() < 0.5 ? -1 : 1;
        const radial = red(Math.round((r0 + l * 30) / 10) * 10);
        const curso = red(radial + 180);
        // Viento cruzado de 18 kt, de un lado del curso (dirección verdadera, como en el pronóstico)
        const viento = conViento ? { de: red(curso + ests[0].varEstacion + (rnd() < 0.5 ? 90 : -90)), kt: 18 } : { de: 360, kt: 0 };
        return { avion: colocar(ests, r0, 14, red(r0 + 180)), obs: red(r0 + 180 + 40), viento,
          ej: { radial, sentido: 'hacia', curso, bandera: 'TO', viento } };
      },
      pasos: [
        { tipo: 'leer', foco: ['mapa'], quieto: true,
          texto: (s) => `**Misión:** llegar al **radial ${F(s.ej.radial)}** (la línea dorada punteada del mapa) y volar por él **HACIA ${s.ests[0].id}**. Volando hacia la estación por el radial ${F(s.ej.radial)}, tu curso es **${F(s.ej.curso)}** (radial + 180).${conViento ? ` Hoy hay **viento de ${F(s.ej.viento.de)}° a ${s.ej.viento.kt} kt**: te va a empujar de lado.` : ''}` },
        { tipo: 'accion', foco: ['obs', 'vor'], quieto: true,
          texto: (s) => `Paso 1: pon el **OBS en ${F(s.ej.curso)}**, el curso de la misión.`,
          hecho: (s) => dif(s.obs, s.ej.curso) < 0.5,
          pista: (s) => `El OBS dice ${F(s.obs)}. Te faltan ${Math.round(R().norm180(s.ej.curso - s.obs))}°.` },
        { tipo: 'leer', foco: ['vor'], quieto: true,
          texto: (s) => `Paso 2: **mira la aguja**. Está a la **${lado(s.n1.cdi.puntos)}** y la bandera dice **${s.n1.cdi.bandera}**. Significa: el radial ${F(s.ej.radial)} está a tu **${lado(s.n1.cdi.puntos)}**. Hay que ir hacia allá.` },
        { tipo: 'accion', foco: ['bug', 'rumbo'], quieto: true,
          inicio: (s, c) => { const g = sugerencia(s, s.ej); c.rInt = red(g ? g.rumboInterceptarM : s.ej.curso); c.ang = g ? Math.round(g.angulo) : 45; c.lado = lado(s.n1.cdi.puntos); },
          texto: (s, c) => `Paso 3: **vira hacia la aguja**. Pon el **rumbo en ${F(c.rInt)}**: es el curso ${F(s.ej.curso)} ${c.lado === 'derecha' ? 'más' : 'menos'} ${c.ang}°. Este ángulo te lleva a cruzar el radial **antes** de llegar a la estación.`,
          hecho: (s, c) => dif(s.bugM, c.rInt) <= 2,
          pista: (s, c) => `El rumbo marca ${F(s.bugM)}; necesitas ${F(c.rInt)}.` },
        { tipo: 'accion', foco: ['vor', 'mapa'], vel: 2,
          inicio: (s, c) => { const a = X().anticipacion(s.avion.tas, c.ang, 10); c.lead = Math.max(2.5, a.grados * 1.5); },
          texto: (s, c) => `Paso 4: **espera** con rumbo ${F(c.rInt)}. Mira cómo la aguja se acerca al centro (ahora a ${Math.abs(cdiCurso(s, s.ej.curso).grados).toFixed(1)}°). **Te congelo el tiempo** cuando sea momento de girar.`,
          hecho: (s, c) => { const g = cdiCurso(s, s.ej.curso); return g.bandera === 'TO' && Math.abs(g.grados) <= c.lead; } },
        { tipo: 'accion', foco: ['bug', 'rumbo'], quieto: true,
          inicio: (s, c) => { const g = sugerencia(s, s.ej); c.rFin = red(g ? g.rumboFinalM : s.ej.curso); c.wca = g ? Math.round(g.wca) : 0; },
          texto: (s, c) => `**¡AHORA!** Paso 5: la aguja ya casi está centrada. Gira al curso: pon el **rumbo en ${F(c.rFin)}**.`
            + (conViento && Math.abs(c.wca) >= 1 ? ` Ojo: no es ${F(s.ej.curso)} exacto, le sumamos **${Math.abs(c.wca)}° hacia el viento** (viene de tu ${R().norm180(s.ej.viento.de - s.ins.varAvion - s.ej.curso) > 0 ? 'derecha' : 'izquierda'}) para que no te saque del radial.` : ''),
          hecho: (s, c) => dif(s.bugM, c.rFin) <= 2,
          pista: (s, c) => `El rumbo marca ${F(s.bugM)}; necesitas ${F(c.rFin)}.` },
        { tipo: 'accion', foco: ['vor', 'bug'], vel: 2,
          inicio: (s, c) => { c.seg = U().seguimiento(s.ej); },
          texto: (s, c) => {
            const g = cdiCurso(s, s.ej.curso), seg = c.seg ? Math.floor(c.seg.segundosEstable) : 0;
            const k = correccion(g.grados);
            const consejo = Math.abs(g.grados) < 1 ? 'Aguja centrada: **no muevas nada**.'
              : `La aguja está a la **${lado(g.puntos)}**: corrige **${k}° hacia la aguja** (rumbo **${F(c.rFin + (g.puntos > 0 ? k : -k))}**). Cuando vuelva al centro, regresa a ${F(c.rFin)}${conViento ? ' o un poco hacia el viento' : ''}.`;
            return `Paso 6: **mantén la aguja centrada 20 segundos**. ${consejo} (${seg} de 20 s)`;
          },
          hecho: (s, c) => c.seg.agregar(s.t, cdiCurso(s, s.ej.curso), s.rumboM, s.dist) },
        { tipo: 'leer', foco: ['vor', 'mapa'], quieto: true,
          texto: () => `**¡Lo lograste!** Repaso de la técnica: 1) OBS en el curso; 2) mira de qué lado está la aguja; 3) vira hacia ella con buen ángulo; 4) espera a que se mueva; 5) gira al curso${conViento ? ' con corrección de viento' : ''}; 6) corrige hacia la aguja (el doble de lo que se movió) hasta que se quede quieta. Cuando te salga fácil, practica en el **nivel Pro**.` },
      ],
    };
  }

  /* =============================== EL MOTOR =============================== */
  /**
   * Corre una lección. Devuelve un objeto con:
   *   S (el estado), paso(), estado(), texto(), quieto(), avanzar(dt), accion(a)
   * Acciones: { obs: +n } o { obsA: valor }, { bug: +n } o { bugA: valor }, { entendido: true }, { respuesta: i }, { marca: {lat, lon} }
   */
  function crearSesion(lec, ests, rnd = Math.random) {
    const p = lec.preparar(ests, rnd);
    const S = { lec, ests, avion: p.avion, obs: p.obs, bugM: 0, viento: p.viento, ej: p.ej || null, t: 0, tSeg: 0, i: 0,
      ctx: {}, fin: false, marca: null, aviso: null, logros: 0, rastro: [], opciones: null };
    S.bugM = red(estado().rumboM);
    empezarPaso();

    function estado() {
      const R0 = R();
      const ins = R0.instrumentos(S.avion, ests, { obs: [S.obs, 0] });
      const dist = R0.inversa(S.avion.lat, S.avion.lon, ests[0].lat, ests[0].lon).distNM;
      return { ins, n1: ins.nav[0], n2: ins.nav[1], obs: S.obs, bugM: S.bugM, rumboM: ins.rumboM, avion: S.avion, dist, t: S.t, ests, ej: S.ej, marca: S.marca };
    }
    function paso() { return lec.pasos[S.i]; }
    function empezarPaso() {
      S.aviso = null; S.opciones = null;          // ctx se conserva toda la lección (un paso usa lo que calculó otro)
      const pp = paso(); if (!pp) return;
      const s = estado();
      if (pp.inicio) pp.inicio(s, S.ctx);
      if (pp.tipo === 'pregunta') {
        // Las opciones se barajan una vez por paso (siempre en el mismo orden mientras el alumno piensa)
        const ops = pp.opciones(s, S.ctx).slice();
        for (let k = ops.length - 1; k > 0; k--) { const j = Math.floor(rnd() * (k + 1)); [ops[k], ops[j]] = [ops[j], ops[k]]; }
        S.opciones = ops;
      }
    }
    function completar() {
      S.logros++;
      S.i++;
      if (S.i >= lec.pasos.length) { S.fin = true; return; }
      empezarPaso();
    }
    function revisar() {
      const pp = paso();
      if (!pp || S.fin || !pp.hecho) return;
      if (pp.hecho(estado(), S.ctx)) completar();
    }
    function quieto() { return S.fin || !paso() || !!paso().quieto; }

    return {
      S, estado, paso, quieto,
      texto() { const pp = paso(); return pp ? pp.texto(estado(), S.ctx) : ''; },
      pista() { const pp = paso(); return pp && pp.pista ? pp.pista(estado(), S.ctx) : null; },
      // Avanza el tiempo (solo si el paso no está "quieto"). Revisa el paso una vez por segundo de vuelo.
      avanzar(dt) {
        if (quieto()) return;
        const R0 = R();
        let t = dt;
        while (t > 1e-6 && !quieto()) {
          const d = Math.min(0.5, t); t -= d;
          const varAv = R0.variacionLocal(S.avion, ests);
          S.avion = R0.avanzar(S.avion, d, { rumboObjetivoV: R0.norm360(S.bugM + varAv) }, S.viento);
          S.t += d;
          if (S.t - S.tSeg >= 1) {
            S.tSeg = S.t;
            const pr = U().proyector(ests[0].lat, ests[0].lon);
            S.rastro.push([pr.x(S.avion.lat, S.avion.lon), pr.y(S.avion.lat)]);
            if (S.rastro.length > 900) S.rastro.shift();
            revisar();
          }
        }
      },
      accion(a) {
        if (S.fin) return;
        const pp = paso();
        if (a.obs != null) S.obs = red(S.obs + a.obs);
        if (a.obsA != null) S.obs = red(a.obsA);
        if (a.bug != null) S.bugM = red(S.bugM + a.bug);
        if (a.bugA != null) S.bugM = red(a.bugA);
        if (a.marca) S.marca = a.marca;
        if (a.entendido && pp.tipo === 'leer') return completar();
        if (a.respuesta != null && pp.tipo === 'pregunta') {
          const o = S.opciones[a.respuesta]; if (!o) return;
          if (o.ok) { S.aviso = null; return completar(); }
          S.aviso = o.porque; return;
        }
        if (pp.quieto) revisar();           // en los pasos quietos se revisa en cuanto el alumno actúa
      },
    };
  }

  const publico = { LECCIONES, crearSesion, colocar, correccion };
  if (enNode) module.exports = publico;
  else raiz.AIrRadionavLecciones = publico;
})(typeof window !== 'undefined' ? window : globalThis);
