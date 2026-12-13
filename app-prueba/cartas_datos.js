/*
 * cartas_datos.js — Datos de las cartas guiadas de AIrborne.
 *
 * REGLA DE ORO: cada valor marcado como del PIA se copió TAL CUAL del PIA de México (SENEAM).
 * No se redondea ni se "mejora" nada. Si el PIA cambia en un nuevo ciclo AIRAC, se actualiza
 * aquí y se cambia `fuente.airac`.
 *
 * Lo que NO viene del PIA en forma de dato lleva `noPIA` con una nota de dónde salió
 * (por ejemplo, la posición de un edificio que la carta dibuja pero no da en coordenadas).
 *
 * El dibujo, los colores y las explicaciones son de AIrborne: no copiamos el diseño de
 * ninguna carta comercial.
 *
 * ESTRUCTURA DE UNA CARTA (para agregar más aeropuertos):
 *   origen        Punto de referencia del dibujo (normalmente el VOR). Todo se mide en NM desde aquí.
 *   puntos        Fijos y puntos de recorrido. Se dan con lat/lon, o con radial y DME del VOR principal.
 *                 altTipo: 'min' (a o por encima), 'exacta' (obligatoria) o null.
 *   ruta          Tramos que vuela la demostración hasta el fijo de aproximación final.
 *                 perfil del tramo: 'nivel', 'temprano' (baja ~300 ft/NM y nivela) o 'lineal'.
 *   rutaAlterna   Tramos que solo se dibujan (otra transición).
 *   final         Cómo se vuela la final: 'VOR' (gradiente hasta la MDA) o 'ILS' (senda hasta la DA).
 *   frustradaRuta Puntos de la aproximación frustrada, ascenso y espera final si la hay.
 *   perfil        Lo que se dibuja en la vista de perfil.
 *   minimos       Columnas y filas de la tabla de mínimos, tal como la carta.
 *   pasos         La lección: textos, preguntas y a qué parte de la carta se acerca cada paso.
 *
 * SOLO ENTRENAMIENTO: no apto para navegación. Usa siempre la carta vigente del PIA.
 */
(function (raiz) {
  // Grados, minutos y segundos a grados decimales (sur y oeste negativos).
  const gms = (g, m, s, h) => { const v = g + m / 60 + s / 3600; return (h === 'S' || h === 'W') ? -v : v; };

  // =====================================================================================
  // PUEBLA · VOR Z RWY 17
  // =====================================================================================
  const MMPB = {
    id: 'MMPB-VOR-Z-17',
    titulo: 'Puebla · VOR Z RWY 17',
    procedimiento: 'VOR Z RWY 17',
    tipo: 'VOR',
    fuente: {
      carta: 'PIA de México, AD 2 MMPB IAC-1 (VOR Z RWY 17)',
      airac: 'AMDT AIRAC 03/26',
      fechaCarta: '19-MAR-2026',
      datosAeropuerto: 'PIA de México, AD 2-MMPB-2 (AD 2.12 pistas, AD 2.18 comunicaciones, AD 2.19 radioayudas)',
      editor: 'SICT · AFAC · SENEAM',
    },
    aeropuerto: { oaci: 'MMPB', nombre: 'Puebla / Hermanos Serdán Intl', elevPies: 7361 },
    frecuencias: [
      { servicio: 'MMMX APP', mhz: '119.25', nombre: 'México Radar' },
      { servicio: 'APP', mhz: '127.0', nombre: 'Puebla Aproximación' },
      { servicio: 'TWR', mhz: '118.20', nombre: 'Torre' },
    ],
    varMagEste: 4,
    varTexto: '4° E (2020)',
    origen: { id: 'PBC', lat: gms(19, 9, 39.31, 'N'), lon: gms(98, 22, 12.63, 'W') },
    radioayudas: [
      { id: 'PBC', nombre: 'Puebla', tipo: 'VOR/DME', mhz: '115.2', lat: gms(19, 9, 39.31, 'N'), lon: gms(98, 22, 12.63, 'W'), coordTexto: '190939N 0982213W', principal: true, caja: { dx: -250, dy: 12 } },
    ],
    // DME que se lee en la cabina (para el panel del vuelo 3D).
    dme: { id: 'PBC', lat: gms(19, 9, 39.31, 'N'), lon: gms(98, 22, 12.63, 'W') },
    pista: {
      designador: '17', rumboMag: 174, rumboGeo: 178, largoM: 3600, anchoM: 45,
      elevThrPies: 7354,                                              // THR 2241.5 M (AD 2.12)
      thr: { lat: gms(19, 10, 27.97, 'N'), lon: gms(98, 22, 19.58, 'W') },
      fin: { lat: gms(19, 8, 30.87, 'N'), lon: gms(98, 22, 15.26, 'W') },
    },
    refAlturas: { nombre: 'umbral 17', elevPies: 7354 },
    altitudTransicion: 18500,
    msa: { radioNM: 25, centro: 'PBC', sectores: [
      { de: 300, a: 30, altPies: 15500 }, { de: 30, a: 120, altPies: 16700 },
      { de: 120, a: 210, altPies: 13500 }, { de: 210, a: 300, altPies: 19900 } ] },
    notas: [{ es: 'DME requerido.' }, { es: 'No utilizar patrones de espera simultáneamente a la misma altitud.' }],
    frustrada: { es: 'Ascienda en radial 174° hasta alcanzar mínimo 10000 ft en D-15 y continúe en ascenso sobre patrón de espera hasta 11000 ft o de acuerdo a instrucciones del ATC.' },
    fallaCom: null,

    puntos: {
      PBC:  { nombre: 'PBC', etiqueta: 'IAF · PBC', rol: 'IAF y MAPt', simbolo: 'vor', radial: null, dme: 0, altPies: 10000 },
      D10A: { nombre: 'D-10', etiqueta: 'D-10', rol: 'Fin del alejamiento', simbolo: 'dme', radial: 15, dme: 10, altPies: 10000 },
      IF:   { nombre: 'IF D-12', etiqueta: 'IF D-12', rol: 'Fijo de aproximación intermedia', simbolo: 'dme', radial: 354, dme: 12, altPies: null },
      D10B: { nombre: 'D-10', etiqueta: 'D-10', rol: 'Inicia el descenso a 9300', simbolo: 'dme', radial: 354, dme: 10, altPies: 10000 },
      FAF:  { nombre: 'FAF D-6', etiqueta: 'FAF D-6', rol: 'Fijo de aproximación final', simbolo: 'faf', radial: 354, dme: 6, altPies: 9300 },
      D4:   { nombre: 'D-4', etiqueta: 'D-4 · 8500', rol: 'Fijo de escalón de descenso', simbolo: 'escalon', radial: 354, dme: 4, altPies: 8500 },
      D15M: { nombre: 'D-15', etiqueta: 'D-15', rol: 'Frustrada: 10000 ft o más', simbolo: 'dme', radial: 174, dme: 15, altPies: 10000 },
    },
    etiquetas3D: ['PBC', 'D10B', 'FAF', 'D4'],
    ruta: [
      { de: 'PBC', a: 'D10A', tipo: 'recta', perfil: 'nivel', fase: 'Alejamiento R-015', rotulo: '015° · 10000' },
      { de: 'D10A', a: 'D10B', tipo: 'curva', k: 2.0, perfil: 'nivel', fase: 'Viraje a la izquierda' },
      { de: 'D10B', a: 'FAF', tipo: 'recta', perfil: 'temprano', fase: 'Intermedia: baja a 9300', rotulo: '174°', capa: 'final' },
      { de: 'FAF', a: 'D4', tipo: 'recta', perfil: 'lineal', fase: 'Final: de FAF a D-4', capa: 'final' },
    ],
    rutaAlterna: [],
    viraje: { lado: 'izquierda', limiteNM: 12 },
    final: {
      tipo: 'VOR', desde: 'D4', hacia: 'PBC', cursoMag: 174, gradiente: 5.64,
      decision: { tipo: 'MDA', altPies: 8080, alturaPies: 726 },
      mapt: 'PBC',
    },
    frustradaRuta: { puntos: ['D15M'], ascenso: 2.5, altMaxPies: 11000, espera: 'D15', fases: ['Frustrada: asciende por el R-174'],
      textoAscenso: 'continúe en ascenso sobre patrón de espera hasta 11000 ft',
      notaAltitud: 'Además, la carta exige cruzar <b>D-15 a 10000 ft o más</b>: desde la MDA (8080) son 1920 ft en unas 15 NM, un gradiente de 2.1 %, menor al 2.5 % estándar. Si subes al 2.5 % cruzas D-15 a unos 10360 ft y cumples.' },
    esperas: [
      { id: 'PBC', fijo: 'PBC', acercamiento: 2, virajes: 'derecha', altPies: 10000 },
      { id: 'D15', fijo: 'D15M', acercamiento: 354, virajes: 'derecha', altPies: 11000, limiteDME: { ayuda: 'PBC', nm: 19 }, rotulo: 'D-15/19' },
    ],
    obstaculos: [{ nombre: 'Obstáculo junto a D-4', radial: 354, dme: 4, elevPies: 7822 }],
    relieve: [
      { nombre: 'Popocatépetl', elevPies: 17930, lat: 19.0225, lon: -98.6278, radioNM: 6.5, noPIA: 'Elevación de la carta; posición geográfica aproximada de la cumbre.' },
      { nombre: 'Iztaccíhuatl', elevPies: 17159, lat: 19.1786, lon: -98.6425, radioNM: 6.5, noPIA: 'Elevación de la carta; posición geográfica aproximada de la cumbre.' },
      { nombre: 'La Malinche', elevPies: 14500, lat: 19.2311, lon: -98.0319, radioNM: 5, noPIA: 'Elevación de la carta; posición geográfica aproximada de la cumbre.' },
    ],
    cotas: [],
    // Vista en planta: escala y centro a mano para que quepan los volcanes. La espera de la
    // frustrada va en un recuadro "no a escala" y la línea de la frustrada se corta antes.
    vista: { esc: 24, cx: 1.6, cy: 15.2, recuadroEspera: 'D15', frustradaHastaNM: 11.6, limiteViraje: 12, anilloDME: 10 },
    camara3D: { yaw: -0.42, pitch: 0.42, dist: 30, centro: { x: -1, y: 4, z: 0.4 } },

    perfil: {
      eje: 'dme', ejeTexto: 'DME PBC', x0: 12.5, x1: -1.5, alt0: 7000, alt1: 10600,
      umbralX: null, finPistaX: -1.13, // umbralX null: se calcula de las coordenadas
      escalones: [[12.5, 10, 10000], [10, 6, 9300], [6, 4, 8500]],
      etiquetas: [
        { x: 11.25, alt: 10000, texto: '10000 (2646)', arriba: true },
        { x: 6.85, alt: 9300, texto: '9300 (1946)', arriba: true },
        { x: 4.9, alt: 8500, texto: '8500 (1146)', arriba: false },
        { x: 1.4, alt: 8080, texto: 'MDA 8080 (726)', arriba: true, fuerte: true },
        { x: 3.1, alt: 8420, texto: '5.64 %', arriba: true, oro: true },
        { x: 7.6, alt: 8800, texto: '174° →' },
        { x: 12.4, alt: 9600, texto: 'Viraje izq.', izq: true },
        { x: 12.4, alt: 9460, texto: 'dentro de 12 NM', izq: true },
      ],
      verticales: [{ x: 10, texto: 'D-10' }, { x: 6, texto: 'FAF D-6', fuerte: true }, { x: 4, texto: 'D-4' }, { x: 0, texto: 'MAPt PBC', fuerte: true }],
    },
    tablaDescenso: {
      titulo: 'DESCENSO DESDE D-4 · 5.64 %', filaTiempo: 'min:s (al umbral)',
      gradiente: 5.64, distanciaNM: null,
      filas: [
        { gs: 80, ftMin: 457, tiempo: '2:23' }, { gs: 100, ftMin: 571, tiempo: '1:54' }, { gs: 120, ftMin: 685, tiempo: '1:35' },
        { gs: 140, ftMin: 799, tiempo: '1:22' }, { gs: 160, ftMin: 913, tiempo: '1:12' }, { gs: 180, ftMin: 1027, tiempo: '1:04' },
        { gs: 200, ftMin: 1142, tiempo: '0:57' } ],
    },
    altitudSegunDistancia: { titulo: 'ALTITUD SEGÚN DME', filas: [{ nm: 4, altPies: 8500, alturaPies: 1146 }, { nm: 3, altPies: 8160, alturaPies: 806 }], nota: 'Alejamiento máx. 15 NM desde el MAPt' },
    alejamientoMaximo: { nm: 15, tiempos: [
      { gs: 80, tiempo: '11:15' }, { gs: 100, tiempo: '9:00' }, { gs: 120, tiempo: '7:30' }, { gs: 140, tiempo: '6:26' },
      { gs: 160, tiempo: '5:37' }, { gs: 180, tiempo: '5:00' }, { gs: 200, tiempo: '4:30' } ] },
    minimos: {
      columnas: [
        { titulo: 'DIRECTO', valor: 'MDA 8080 (726)', altPies: 8080, alturaPies: 726, ref: 'umbral' },
        { titulo: 'CIRCULANDO', valor: 'MDA 8120 (759)', altPies: 8120, alturaPies: 759, ref: 'aerodromo' },
      ],
      filas: [
        { cat: 'A y B', celdas: ['1 SM (1600 m)', '1 SM (1600 m)'] },
        { cat: 'C', celdas: ['2 SM (3200 m)', '2 1/4 SM (3600 m)'] },
        { cat: 'D', celdas: ['2 1/4 SM (3600 m)', '2 1/2 SM (4000 m)'] },
      ],
    },
    briefing: [
      ['Procedimiento', 'MMPB VOR Z RWY 17, AMDT AIRAC 03/26'],
      ['Radioayuda', 'VOR/DME PBC 115.2, DME requerido'],
      ['Frecuencias', 'México Radar 119.25 · Aproximación 127.0 · Torre 118.20'],
      ['Entrada', 'IAF PBC a 10000 ft, alejamiento R-015 hasta D-10, viraje izquierda dentro de 12 NM'],
      ['Final', 'Curso 174°: 9300 ft desde D-10 · FAF D-6 · 8500 ft hasta D-4 · 5.64 %'],
      ['Mínimos', 'MDA 8080 ft (726) directo · elevación umbral 7354 ft'],
      ['MAPt', 'PBC (DME 0)'],
      ['Frustrada', 'R-174, mínimo 10000 ft en D-15, espera D-15/19 ascendiendo a 11000 ft'],
      ['MSA', '13500 a 19900 ft según sector; 19900 al oeste (volcanes)'],
    ],
    pasos: [
      { id: 'inicio', titulo: 'Qué es esta carta', zona: 'todo', capas: ['todo'],
        texto: [
          'Es una <b>carta de aproximación por instrumentos (IAC)</b>: te dice cómo bajar desde la ruta hasta la pista cuando no ves el terreno.',
          'Esta es la <b>VOR Z RWY 17</b> de Puebla: se vuela con el VOR/DME <b>PBC</b> y termina en la <b>pista 17</b>. La letra Z existe porque hay más de una aproximación VOR a esa pista: la Y empieza en otro punto.',
          'La carta tiene cinco bloques y se lee siempre en el mismo orden: <b>encabezado, notas y frustrada, vista en planta, perfil y mínimos</b>. Vamos uno por uno.' ],
        preguntas: [
          { p: '¿Qué indica la letra Z en «VOR Z RWY 17»?', o: ['Que hay más de un procedimiento VOR a la pista 17 y este es uno de ellos', 'Que es para aviones de categoría Z', 'Que solo se usa de noche', 'Que requiere GPS'], ok: 0,
            e: 'Cuando hay dos o más aproximaciones del mismo tipo a la misma pista, se distinguen con letras empezando por la Z. Por eso existe también la VOR Y RWY 17.' } ] },
      { id: 'encabezado', titulo: 'Encabezado y frecuencias', zona: 'encabezado', capas: ['encabezado'],
        texto: [
          'Arriba lees <b>dónde</b> (Puebla, MMPB) y <b>qué procedimiento</b> (VOR Z RWY 17).',
          'Las frecuencias van en el orden en que las usas al llegar: <b>México Radar 119.25</b>, <b>Puebla Aproximación 127.0</b> y <b>Torre 118.20</b>.',
          'La <b>elevación del aeródromo es 7361 ft</b>. Ojo: el umbral de la 17 está en <b>7354 ft</b>. La elevación del aeródromo es el punto más alto del área de aterrizaje; las alturas de esta aproximación se miden desde el umbral.' ],
        preguntas: [
          { p: 'Vas a reportar con la torre de Puebla. ¿Qué frecuencia sintonizas?', o: ['118.20', '127.0', '119.25', '115.2'], ok: 0,
            e: '118.20 es la torre (TWR). 127.0 es Puebla Aproximación, 119.25 es México Radar y 115.2 es el VOR, que no es de comunicaciones.' },
          { p: '¿Por qué la carta da 7361 ft para el aeródromo y 7354 ft para el umbral 17?', o: ['Porque la elevación del aeródromo es su punto más alto y el umbral 17 está 7 ft más abajo', 'Porque una está en metros y otra en pies', 'Porque una es del ciclo AIRAC anterior', 'Es un error de la carta'], ok: 0,
            e: 'La elevación del aeródromo es la del punto más alto del área de aterrizaje. Cada umbral tiene la suya; esta aproximación usa la del umbral 17 para las alturas.' } ] },
      { id: 'notas', titulo: 'Notas y aproximación frustrada', zona: 'notas', capas: ['notas', 'frustrada'],
        texto: [
          'Antes de volar lee las notas: <b>DME requerido</b>. Sin DME no puedes identificar D-10, D-6 ni D-4, así que no puedes volar esta aproximación.',
          'La <b>frustrada</b> se lee antes de empezar, no cuando ya la necesitas: asciende por el <b>radial 174°</b>, cruza <b>D-15 a 10000 ft o más</b> y sigue subiendo en la espera hasta <b>11000 ft</b>, o lo que te indique el control.' ],
        preguntas: [
          { p: 'Tu avión no tiene DME. ¿Puedes volar esta aproximación?', o: ['No: la carta dice DME requerido', 'Sí, con cronómetro', 'Sí, si el control te da vectores hasta la final', 'Sí, de día'], ok: 0,
            e: 'Todos los puntos de la final (D-10, D-6, D-4) son distancias DME. La nota «DME requerido» lo deja claro.' },
          { p: 'En la frustrada, ¿a qué altitud mínima cruzas D-15?', o: ['10000 ft', '11000 ft', '8080 ft', '9300 ft'], ok: 0,
            e: 'Mínimo 10000 ft en D-15; luego sigues subiendo en la espera hasta 11000 ft.' } ] },
      { id: 'ayuda', titulo: 'Planta: el VOR y la altitud mínima de sector', zona: 'planta', capas: ['ayuda', 'msa', 'relieve'],
        texto: [
          'Todo el procedimiento cuelga de un solo VOR/DME: <b>PBC 115.2</b>, que está en el mismo aeropuerto, junto a la pista.',
          'Los rumbos son <b>magnéticos</b> y la carta usa una <b>variación de 4° E</b>.',
          'La rosa de la <b>MSA</b> te da la altitud segura dentro de 25 NM de PBC. Mira el sector oeste: <b>19900 ft</b>, porque ahí están el Popocatépetl (17930) y el Iztaccíhuatl (17159). Al este está La Malinche (14500): <b>16700 ft</b>.' ],
        preguntas: [
          { p: 'Vienes desde el oeste, del lado de los volcanes, a 20 NM de PBC. ¿Cuál es la altitud mínima de sector?', o: ['19900 ft', '16700 ft', '15500 ft', '13500 ft'], ok: 0,
            e: 'El sector oeste de la rosa marca 19900 ft: es el que cubre el Popocatépetl y el Iztaccíhuatl.' },
          { p: '¿Qué variación magnética usa esta carta?', o: ['4° E', '4° W', '7° E', 'Ninguna: los rumbos son verdaderos'], ok: 0,
            e: 'La carta dice VAR 4° E y que los rumbos (BRG) son magnéticos.' } ] },
      { id: 'entrada', titulo: 'Planta: entrada, alejamiento y viraje', zona: 'planta', capas: ['entrada', 'ayuda'],
        texto: [
          'El <b>IAF es el propio VOR PBC</b>, a <b>10000 ft</b>. Si el control te hace esperar, la espera está sobre PBC: acercamiento <b>002°</b>, virajes a la derecha, 10000 ft.',
          'Desde PBC te alejas por el <b>radial 015</b> hasta <b>D-10</b>, todavía a 10000 ft.',
          'En D-10 viras <b>por la izquierda</b> para regresar al <b>radial 354</b> (curso 174° hacia el VOR), <b>sin alejarte más de 12 NM</b>.' ],
        preguntas: [
          { p: 'Pasas sobre PBC a 10000 ft para empezar. ¿Por dónde te alejas?', o: ['Por el radial 015 hasta D-10', 'Por el radial 354 hasta D-12', 'Por el radial 174 hasta D-15', 'En la espera, acercamiento 002°'], ok: 0,
            e: 'El tramo de alejamiento es el R-015 hasta D-10. El R-354 es el de la final y el R-174 el de la frustrada.' },
          { p: 'En D-10, ¿hacia qué lado viras y cuál es tu límite?', o: ['Izquierda, sin pasar de 12 NM', 'Derecha, sin pasar de 12 NM', 'Izquierda, sin pasar de 15 NM', 'Derecha, sin pasar de 10 NM'], ok: 0,
            e: 'El perfil dice «12 NM IZQ/LEFT»: viraje por la izquierda, dentro de 12 NM.' } ] },
      { id: 'final', titulo: 'Planta: la aproximación final', zona: 'planta', capas: ['final', 'ayuda', 'frustrada', 'obstaculos'],
        texto: [
          'Ya en el <b>curso 174°</b> (radial 354 hacia el VOR), en <b>D-10</b> puedes empezar a bajar a <b>9300 ft</b>.',
          'El <b>FAF es D-6</b>: ahí empieza la final y bajas hacia <b>8500 ft</b>, que es lo mínimo hasta <b>D-4</b>, un fijo de escalón. Junto a D-4 la carta marca un obstáculo de 7822 ft.',
          'Después de D-4 bajas a la <b>MDA</b>. El <b>MAPt es PBC</b>: si al llegar al VOR no ves la pista, inicias la frustrada.' ],
        preguntas: [
          { p: 'Ya vas en el curso 174°. ¿Desde qué punto puedes bajar de 9300 ft?', o: ['Desde el FAF, D-6', 'Desde D-10', 'Desde D-4', 'Desde el IF, D-12'], ok: 0,
            e: 'De D-10 a D-6 lo mínimo es 9300 ft. Solo después del FAF (D-6) bajas hacia 8500.' },
          { p: 'Pasas D-5 a 8700 ft. ¿Vas bien?', o: ['Sí: hasta D-4 no puedes bajar de 8500 ft, y vas arriba', 'No: en D-5 ya deberías ir en la MDA', 'No: debes ir a 9300 hasta D-4', 'Sí, pero debes subir a 9300'], ok: 0,
            e: 'Entre D-6 y D-4 la altitud mínima es 8500 ft. A 8700 estás por encima, en un descenso razonable.' } ] },
      { id: 'perfil', titulo: 'El perfil', zona: 'perfil', capas: ['perfil'],
        texto: [
          'El perfil es el mismo procedimiento visto de lado. El número grande es la <b>altitud</b> (sobre el nivel del mar) y el número entre paréntesis es la <b>altura sobre el umbral 17</b>: 8500 (1146) quiere decir 8500 − 7354 = 1146 ft.',
          'Desde D-4 la carta da un <b>gradiente de 5.64 %</b> y una tabla de régimen: a 100 kt sobre el suelo son <b>571 ft/min</b>. Con la tabla de <b>altitud según distancia</b> compruebas: en DME 4 vas a 8500 y en DME 3 a 8160.',
          'Haz la cuenta y vas a ver algo: los tiempos de la tabla dan unas <b>3.2 NM</b>, que es la distancia de D-4 al <b>umbral</b>. El MAPt (el VOR) está 0.8 NM más adelante, a mitad de pista. Y si sigues el 5.64 % llegas al umbral a unos 55 ft: es un descenso estabilizado hasta la pista.' ],
        preguntas: [
          { p: '¿Qué significa (1146) debajo de 8500?', o: ['La altura sobre el umbral 17', 'La altura sobre el obstáculo de D-4', 'La distancia en metros a la pista', 'La altitud en metros'], ok: 0,
            e: 'La carta dice «alturas referidas al THR RWY 17»: 8500 − 7354 = 1146.' },
          { p: 'Vas a 100 kt de velocidad sobre el suelo. ¿Qué régimen de descenso usas desde D-4?', o: ['571 ft/min', '457 ft/min', '685 ft/min', '500 ft/min'], ok: 0,
            e: 'La tabla de la carta da 571 ft/min a 100 kt. Cuenta rápida: 5.64 % ≈ 343 ft por NM, y a 100 kt recorres 1.67 NM por minuto.' },
          { p: 'Vas en DME 3. ¿Cuál es la altitud mínima?', o: ['8160 ft', '8500 ft', '8080 ft', '9300 ft'], ok: 0,
            e: 'La tabla de altitud según distancia: 3 NM → 8160 (806).' } ] },
      { id: 'minimos', titulo: 'Los mínimos', zona: 'minimos', capas: ['minimos'],
        texto: [
          'Directo a la 17: <b>MDA 8080 ft</b> (726 ft sobre el umbral). Circulando: <b>MDA 8120 ft</b> (759 ft sobre la elevación del aeródromo).',
          'La visibilidad depende de tu <b>categoría</b>, que sale de tu velocidad en el umbral (Vat): A, menos de 91 kt; B, de 91 a 120; C, de 121 a 140; D, de 141 a 165. Una Cessna 172 es categoría A.',
          'En la MDA, si no ves la pista, <b>no bajas más</b>: mantienes la MDA hasta el MAPt (PBC) y ahí inicias la frustrada.' ],
        preguntas: [
          { p: 'Cessna 172 (categoría A), directo a la 17. ¿MDA y visibilidad mínima?', o: ['8080 ft y 1 SM (1600 m)', '8120 ft y 1 SM (1600 m)', '8080 ft y 2 SM (3200 m)', '726 ft y 1 SM (1600 m)'], ok: 0,
            e: 'Directo: MDA 8080 ft. Categorías A y B: 1 SM (1600 m). 726 es la altura, no la altitud que pones en el altímetro.' },
          { p: 'Llegas a la MDA y no ves la pista. ¿Qué haces?', o: ['Mantengo la MDA hasta el MAPt (PBC) y ahí inicio la frustrada', 'Bajo 100 ft más para buscarla', 'Inicio la frustrada en D-4', 'Viro a la izquierda y circulo'], ok: 0,
            e: 'Sin referencias visuales no se baja de la MDA. Mantienes la MDA hasta el MAPt y vuelas la frustrada publicada.' } ] },
      { id: 'briefing', titulo: 'Tu briefing en 60 segundos', zona: 'todo', capas: ['todo'], briefing: true,
        texto: ['Así se resume la carta antes de volarla, en voz alta y siempre en el mismo orden. Léelo y luego intenta decirlo sin mirar.'],
        preguntas: [
          { p: '¿Dónde está el punto de aproximación frustrada (MAPt)?', o: ['Sobre el VOR PBC', 'En D-4', 'En el umbral 17', 'En D-15'], ok: 0,
            e: 'El MAPt es PBC (DME 0). D-15 es donde debes ir a 10000 ft o más ya en la frustrada.' } ] },
    ],
  };

  // =====================================================================================
  // MÉXICO · ILS Z OR LOC Z RWY 05R
  // =====================================================================================
  const P_MMMX = {
    UKTEN: [gms(19, 31, 37.8, 'N'), gms(99, 14, 7.1, 'W')],
    SUTAS: [gms(19, 25, 43.4, 'N'), gms(99, 15, 21.6, 'W')],
    MX901: [gms(19, 21, 25.8, 'N'), gms(99, 12, 37.0, 'W')],
    MX900: [gms(19, 23, 21.8, 'N'), gms(99, 9, 10.6, 'W')],
    MX949: [gms(19, 27, 18.5, 'N'), gms(99, 2, 8.6, 'W')],
    MX950: [gms(19, 26, 46.9, 'N'), gms(98, 54, 1.7, 'W')],
    MX740: [gms(19, 21, 22.3, 'N'), gms(98, 51, 14.1, 'W')],
    MX951: [gms(19, 15, 32.8, 'N'), gms(98, 54, 3.9, 'W')],
    EPRIM: [gms(19, 14, 32.4, 'N'), gms(99, 4, 33.5, 'W')],
    VOLUN: [gms(19, 16, 52.3, 'N'), gms(99, 10, 24.3, 'W')],
  };
  const ll = (id) => ({ lat: P_MMMX[id][0], lon: P_MMMX[id][1] });
  const NO_PIA_DIBUJO = 'La carta dibuja este punto pero no da sus coordenadas: posición medida sobre el dibujo, con error menor a 0.1 NM.';

  const MMMX = {
    id: 'MMMX-ILS-Z-05R',
    titulo: 'México · ILS Z RWY 05R',
    procedimiento: 'ILS Z OR LOC Z RWY 05R',
    tipo: 'ILS',
    fuente: {
      carta: 'PIA de México, AD 2 MMMX IAC-1 (ILS Z OR LOC Z RWY 05R)',
      airac: 'AMDT AIRAC 03/26',
      fechaCarta: '19-MAR-2026',
      datosAeropuerto: 'PIA de México, MMMX-IAC-1-1 (tabla de codificación, AMDT AIRAC 12/24) y AD 2-MMMX-2 (AD 2.12 pistas, AD 2.19 radioayudas)',
      editor: 'SICT · AFAC · SENEAM',
    },
    aeropuerto: { oaci: 'MMMX', nombre: 'México / Benito Juárez Intl', elevPies: 7293 },
    frecuencias: [
      { servicio: 'D-ATIS', mhz: '127.65', nombre: 'ATIS digital' },
      { servicio: 'APP', mhz: '119.10 119.25 119.75 120.50 121.20 121.40 129.10 129.65', nombre: 'Aproximación', ancho: 2 },
      { servicio: 'TWR', mhz: '118.55 118.7', nombre: 'Torre' },
      { servicio: 'EMERG', mhz: '121.5', nombre: 'Emergencia' },
    ],
    varMagEste: 4,
    varTexto: '4° E (2020)',
    origen: { id: 'MEX', lat: gms(19, 26, 17.58, 'N'), lon: gms(99, 4, 7.68, 'W') },
    radioayudas: [
      { id: 'MEX', nombre: 'México', tipo: 'VOR/DME', mhz: '115.9', lat: gms(19, 26, 17.58, 'N'), lon: gms(99, 4, 7.68, 'W'), coordTexto: '192618N 0990408W', principal: true, caja: { dx: -230, dy: -150 } },
      { id: 'IMWX', nombre: 'Localizador 05R', tipo: 'ILS/DME · LOC', mhz: '109.1', lat: gms(19, 26, 48.23, 'N'), lon: gms(99, 3, 2.66, 'W'), coordTexto: '192648N 0990303W' },
    ],
    // Las distancias D-x IMWX cuadran con el DME medido desde la antena de la senda (GP),
    // 0.18 NM después del umbral. Se usa solo para el panel del vuelo 3D.
    dme: { id: 'IMWX', lat: gms(19, 25, 45.66, 'N'), lon: gms(99, 4, 44.01, 'W') },
    pista: {
      designador: '05R', rumboMag: 55, rumboGeo: 59.4, largoM: 4094, anchoM: 45,
      elevThrPies: 7289, elevTdzPies: 7287,                                // AD 2.12
      thr: { lat: gms(19, 25, 44.78, 'N'), lon: gms(99, 4, 55.64, 'W') },
      fin: { lat: gms(19, 26, 41.78, 'N'), lon: gms(99, 3, 14.01, 'W') },  // umbral 23L
      // Umbrales desplazados: de umbral a umbral hay menos que el largo total (LDA 05R 3522 m, AD 2.13).
      umbralesDesplazados: true, ldaM: 3522,
    },
    // El recuadro de la carta dice «TDZ RWY 23R», pero todas las alturas cuadran con la
    // TDZ de la 05R (7287 ft, AD 2.12): 9700 − 7287 = 2413. Usamos 7287.
    refAlturas: { nombre: 'TDZ 05R', elevPies: 7287 },
    altitudTransicion: 18500,
    msa: { radioNM: 25, centro: 'MEX', sectores: [
      { de: 312, a: 42, altPies: 12100 }, { de: 42, a: 222, altPies: 19400 }, { de: 222, a: 312, altPies: 14800 } ] },
    notas: [
      { es: 'GNSS requerido.' },
      { es: 'RNAV 1 requerido para la transición y la aproximación frustrada.' },
      { es: 'Ver zonas prohibidas, restringidas y peligrosas en ENR 5.1.' } ],
    frustrada: { es: 'Ascienda en curso 055° hasta MX949 y prosiga en aproximación frustrada hasta EPRIM y continúe de acuerdo a instrucciones del ATC.' },
    fallaCom: { es: 'Falla de comunicación en la frustrada: continúe hasta EPRIM por arriba de 12500 ft, prosiga hacia VOLUN, luego a MX901 hasta el VOR/DME MEX y mantenga patrón de espera a 14000 ft.' },

    puntos: {
      UKTEN: { ...ll('UKTEN'), nombre: 'UKTEN', etiqueta: 'IAF UKTEN', rol: 'Fijo de aproximación inicial (norte)', simbolo: 'rnav', altPies: 12500, altTipo: 'min', velMax: 210 },
      SUTAS: { ...ll('SUTAS'), nombre: 'SUTAS', etiqueta: 'SUTAS', rol: 'Transición norte', simbolo: 'rnav', altPies: 11000, altTipo: 'min' },
      EPRIM: { ...ll('EPRIM'), nombre: 'EPRIM', etiqueta: 'IAF EPRIM', rol: 'Fijo de aproximación inicial (sur) y fin de la frustrada', simbolo: 'rnav', altPies: 12500, altTipo: 'min', velMax: 210 },
      VOLUN: { ...ll('VOLUN'), nombre: 'VOLUN', etiqueta: 'VOLUN', rol: 'Transición sur', simbolo: 'rnav', altPies: 11000, altTipo: 'min' },
      MX901: { ...ll('MX901'), nombre: 'MX901', etiqueta: 'IF MX901', rol: 'Fijo de aproximación intermedia', simbolo: 'rnav', altPies: 9700, altTipo: 'exacta' },
      MX900: { ...ll('MX900'), nombre: 'MX900', etiqueta: 'FAP MX900', rot: { dx: 14, dy: 30, a: 'start' }, rol: 'Punto de aproximación final: interceptas la senda', simbolo: 'faf', altPies: 8900, altTipo: 'exacta' },
      MX949: { ...ll('MX949'), nombre: 'MX949', etiqueta: 'MX949', rol: 'Frustrada (sobrevuelo)', simbolo: 'rnav-sobre', altPies: null },
      MX950: { ...ll('MX950'), nombre: 'MX950', etiqueta: 'MX950', rol: 'Frustrada, máx. 185 kt', simbolo: 'rnav', altPies: null, velMax: 185 },
      MX740: { ...ll('MX740'), nombre: 'MX740', etiqueta: 'MX740', rol: 'Frustrada', simbolo: 'rnav', altPies: null },
      MX951: { ...ll('MX951'), nombre: 'MX951', etiqueta: 'MX951', rol: 'Frustrada', simbolo: 'rnav', altPies: null },
    },
    etiquetas3D: ['UKTEN', 'SUTAS', 'MX901', 'MX900'],
    ruta: [
      { de: 'UKTEN', a: 'SUTAS', tipo: 'recta', perfil: 'temprano', fase: 'Transición: UKTEN → SUTAS', rotulo: '187° · 6' },
      { de: 'SUTAS', a: 'MX901', tipo: 'recta', perfil: 'temprano', fase: 'Transición: SUTAS → MX901', rotulo: '145° · 5' },
      { de: 'MX901', a: 'MX900', tipo: 'recta', perfil: 'temprano', fase: 'Intermedia: baja a 8900', rotulo: '055° · 3.8', rotuloLado: 'der', capa: 'final' },
    ],
    rutaAlterna: [
      { de: 'EPRIM', a: 'VOLUN', rotulo: '289° · 6' },
      { de: 'VOLUN', a: 'MX901', rotulo: '331° · 5' },
    ],
    final: {
      tipo: 'ILS', desde: 'MX900', cursoMag: 55, gpGrados: 3.1, tchPies: 50, gradiente: 5.4,
      decision: { tipo: 'DA', altPies: 7566, alturaPies: 279 },
      mdaLoc: { altPies: 7900, alturaPies: 613 },
      mapt: 'THR',
    },
    esperaATC: { altPies: 15000, notaFallaCom: 'A 14000 ft justos el alejamiento es de 1 minuto y la velocidad máxima 230 kt. La forma de esa espera (curso de acercamiento y virajes) no viene en esta carta: búscala en la espera publicada del VOR/DME MEX en el PIA.' },
    frustradaRuta: { puntos: ['MX949', 'MX950', 'MX740', 'MX951', 'EPRIM'], ascenso: 2.5, altMaxPies: 12500, espera: null,
      fases: ['Frustrada: curso 055° a MX949', 'Frustrada: 090° a MX950 (máx. 185 kt)', 'Frustrada: 150° a MX740', 'Frustrada: 201° a MX951', 'Frustrada: 260° a EPRIM'] },
    esperas: [
      { id: 'MX949', fijo: 'MX949', acercamiento: 235, virajes: 'izquierda', altPies: 12000, rotuloArriba: true, noPIA: 'Dibujada en la carta (acercamiento 235°, virajes a la izquierda, 12000 ft); el largo del tramo se calcula con 1 minuto de alejamiento.' },
    ],
    obstaculos: [
      { nombre: 'Torre Latinoamericana', corto: 'Torre Latino', elevPies: 7909, lat: 19.4329, lon: -99.1408, noPIA: NO_PIA_DIBUJO },
      { nombre: 'Torre Pemex', lado: 'izq', elevPies: 8044, lat: 19.4374, lon: -99.1745, noPIA: NO_PIA_DIBUJO },
      { nombre: 'Torre Mayor', lado: 'izq', elevPies: 8131, lat: 19.4233, lon: -99.1745, noPIA: NO_PIA_DIBUJO },
      { nombre: 'WTC', lado: 'izq', elevPies: 8091, lat: 19.3929, lon: -99.1737, noPIA: NO_PIA_DIBUJO },
      { nombre: 'Torre Mitikah', lado: 'izq', elevPies: 8282, lat: 19.3595, lon: -99.1690, noPIA: NO_PIA_DIBUJO },
      { nombre: 'Torre Altus', elevPies: 9051, lat: 19.3802, lon: -99.2681, noPIA: NO_PIA_DIBUJO },
      { nombre: 'Obstáculo junto a la pista', elevPies: 7605, lat: 19.4405, lon: -99.0827, noPIA: NO_PIA_DIBUJO },
    ],
    relieve: [],
    cotas: [
      { elevPies: 9154, lat: 19.3882, lon: -99.3160, noPIA: NO_PIA_DIBUJO },
      { elevPies: 9000, lat: 19.3473, lon: -98.9182, noPIA: NO_PIA_DIBUJO },
    ],
    vista: { auto: true, anilloDME: null },
    camara3D: null, // se calcula del tamaño del procedimiento

    perfil: {
      eje: 'umbral', ejeTexto: 'NM al umbral 05R', x0: 9.3, x1: -2.6, alt0: 7000, alt1: 10100,
      umbralX: 0, finPistaX: -2.21,
      escalones: [[9.3, 8.5, 9700], [8.5, 4.66, 8900]],
      etiquetas: [
        { x: 9.0, alt: 9700, texto: '9700 (2413)', arriba: true },
        { x: 6.0, alt: 8900, texto: '8900 (1613)', arriba: true },
        { x: 2.9, alt: 8520, texto: 'GP 3.1° · 055°', oro: true, arriba: true },
        { x: 0.95, alt: 7566, texto: 'DA 7566 (279)', fuerte: true, arriba: false },
        { x: -1.4, alt: 7287, texto: 'TDZ 7287 · TCH 50', arriba: false, abajo: true },
      ],
      verticales: [{ x: 8.5, texto: 'IF MX901' }, { x: 4.66, texto: 'FAP MX900 · D-4.9', fuerte: true }, { x: 0.7, texto: 'DA · D-0.9', a: 'end', dx: -4, fila: 2 }, { x: 0, texto: 'MAPt RW05R', fuerte: true, a: 'start', dx: 4 }],
    },
    tablaDescenso: {
      titulo: 'DESCENSO FAP-THR 4.7 NM · 5.4 % (3.1°)', filaTiempo: 'min:s (FAP-THR)',
      gradiente: 5.4, gpGrados: 3.1, distanciaNM: 4.7,
      filas: [
        { gs: 80, ftMin: 441, tiempo: '3:32' }, { gs: 100, ftMin: 551, tiempo: '2:49' }, { gs: 120, ftMin: 661, tiempo: '2:21' },
        { gs: 140, ftMin: 771, tiempo: '2:01' }, { gs: 160, ftMin: 882, tiempo: '1:46' }, { gs: 180, ftMin: 992, tiempo: '1:34' },
        { gs: 200, ftMin: 1102, tiempo: '1:25' } ],
    },
    altitudSegunDistancia: { titulo: 'ALTITUD SEGÚN DISTANCIA (LOC)', filas: [{ nm: 4, altPies: 8670, alturaPies: 1383 }, { nm: 3, altPies: 8340, alturaPies: 1053 }, { nm: 2, altPies: 8010, alturaPies: 723 }], nota: '' },
    alejamientoMaximo: null,
    minimos: {
      columnas: [
        { titulo: 'CAT I COMPLETO', valor: 'DA 7566 (279)', altPies: 7566, alturaPies: 279, ref: 'tdz' },
        { titulo: 'CAT I SIN SALS', valor: 'DA 7566 (279)', altPies: 7566, alturaPies: 279, ref: 'tdz' },
        { titulo: 'LOC COMPLETO', valor: 'MDA 7900 (613)', altPies: 7900, alturaPies: 613, ref: 'tdz' },
        { titulo: 'LOC SIN SALS', valor: 'MDA 7900 (613)', altPies: 7900, alturaPies: 613, ref: 'tdz' },
        { titulo: 'CIRCULANDO', valor: 'MDA (altura) · VIS', ref: 'aerodromo' },
      ],
      filas: [
        { cat: 'A y B', celdas: ['1/2 SM (800 m)', '3/4 SM (1200 m)', '3/4 SM (1200 m)', '1 SM (1600 m)', '7960 (667) · 1 SM'] },
        { cat: 'C', celdas: ['1/2 SM (800 m)', '3/4 SM (1200 m)', '1 3/8 SM (2200 m)', '1 3/4 SM (2800 m)', '8220 (927) · 2 3/4 SM'] },
        { cat: 'D', celdas: ['1/2 SM (800 m)', '3/4 SM (1200 m)', '1 3/8 SM (2200 m)', '1 3/4 SM (2800 m)', '8380 (1087) · 3 SM'] },
      ],
      circulando: [{ cat: 'A y B', altPies: 7960, alturaPies: 667 }, { cat: 'C', altPies: 8220, alturaPies: 927 }, { cat: 'D', altPies: 8380, alturaPies: 1087 }],
    },
    briefing: [
      ['Procedimiento', 'MMMX ILS Z OR LOC Z RWY 05R, AMDT AIRAC 03/26'],
      ['Requisitos', 'GNSS y RNAV 1 para la transición y la frustrada'],
      ['Radioayudas', 'LOC IMWX 109.1, curso 055° · VOR/DME MEX 115.9'],
      ['Frecuencias', 'D-ATIS 127.65 · Aproximación según asignen · Torre 118.55 o 118.7'],
      ['Entrada', 'IAF UKTEN o EPRIM, 12500 ft o más, máx. 210 kt · ≥11000 en SUTAS o VOLUN · IF MX901 a 9700'],
      ['Final', 'FAP MX900 a 8900 (D-4.9 IMWX), senda 3.1°, TCH 50 ft'],
      ['Mínimos', 'ILS: DA 7566 ft (279) · LOC: MDA 7900 ft (613) · TDZ 7287 ft'],
      ['MAPt', 'Umbral 05R (RW05R); con ILS la frustrada se inicia en la DA'],
      ['Frustrada', 'Curso 055° a MX949, luego MX950 (máx. 185 kt), MX740, MX951 y EPRIM'],
      ['Falla de com.', 'EPRIM por arriba de 12500, VOLUN, MX901, espera en el VOR MEX a 14000 ft'],
      ['MSA', '12100 al norte · 19400 al este y sureste · 14800 al oeste'],
    ],
    pasos: [
      { id: 'inicio', titulo: 'Qué es esta carta', zona: 'todo', capas: ['todo'],
        texto: [
          'Es la <b>ILS Z o LOC Z de la pista 05R</b> del aeropuerto de la Ciudad de México.',
          '«ILS o LOC» quiere decir que una sola carta trae <b>dos aproximaciones</b>: la <b>ILS</b>, con senda de planeo electrónica, que es de precisión y termina en una <b>DA</b>; y la <b>LOC</b>, solo con el localizador, que no tiene senda y termina en una <b>MDA</b>.',
          'Hay cuatro ILS a la 05R (Z, Y, X y W): cambian en cómo llegas a la final. Esta, la Z, llega por puntos RNAV desde el norte (UKTEN) o desde el sur (EPRIM).' ],
        preguntas: [
          { p: '¿Qué diferencia a la ILS de la LOC en esta carta?', o: ['La ILS tiene senda de planeo y termina en una DA; la LOC solo da el curso y termina en una MDA', 'La ILS es de día y la LOC de noche', 'La LOC es para aviones pequeños y la ILS para jets', 'No hay diferencia: son dos nombres de lo mismo'], ok: 0,
            e: 'Con ILS sigues una senda vertical hasta la DA. Con LOC solo tienes guía lateral: bajas por escalones o con la tabla de distancias hasta la MDA.' } ] },
      { id: 'encabezado', titulo: 'Encabezado y frecuencias', zona: 'encabezado', capas: ['encabezado'],
        texto: [
          'Primero escucha el <b>D-ATIS 127.65</b>: te dice pista en uso, viento, QNH y qué aproximación esperar.',
          '<b>Aproximación</b> tiene muchas frecuencias porque está dividida en sectores: usas la que te asigne el control. <b>Torre</b> es 118.55 o 118.7. <b>121.5</b> es la frecuencia de emergencia.',
          'La <b>elevación del aeródromo es 7293 ft</b>, pero las alturas de esta carta se miden desde la <b>zona de toma de contacto (TDZ) de la 05R: 7287 ft</b>.' ],
        preguntas: [
          { p: 'Antes de llamar a aproximación, ¿qué frecuencia escuchas?', o: ['127.65, el D-ATIS', '121.5', '118.55', '115.9'], ok: 0,
            e: 'El D-ATIS te da la información del aeropuerto antes de entrar en contacto. 115.9 es el VOR, no una frecuencia de comunicaciones.' },
          { p: '¿Para qué es 121.5?', o: ['Es la frecuencia de emergencia', 'Es la torre de respaldo', 'Es el localizador de la 05R', 'Es el ATIS en inglés'], ok: 0,
            e: '121.5 MHz es la frecuencia internacional de emergencia.' } ] },
      { id: 'notas', titulo: 'Notas, frustrada y falla de comunicación', zona: 'notas', capas: ['notas', 'frustrada'],
        texto: [
          'Las notas piden <b>GNSS</b> y <b>RNAV 1</b> para la transición y para la frustrada, porque las dos usan puntos RNAV. También te mandan a revisar las zonas prohibidas, restringidas y peligrosas (ENR 5.1): la ciudad tiene varias.',
          'Frustrada: <b>curso 055° hasta MX949</b> y luego por MX950, MX740 y MX951 hasta <b>EPRIM</b>, y lo que diga el control.',
          'Si además <b>pierdes la radio</b> en la frustrada: sigues hasta EPRIM por arriba de 12500 ft, luego a VOLUN, MX901 y al <b>VOR MEX</b>, donde esperas a <b>14000 ft</b>.' ],
        preguntas: [
          { p: 'Tu GPS falla antes de empezar. ¿Puedes volar la transición desde UKTEN?', o: ['No: la transición y la frustrada requieren GNSS y RNAV 1', 'Sí, con el VOR MEX', 'Sí, si es de día', 'Sí, porque el ILS funciona'], ok: 0,
            e: 'UKTEN, SUTAS y MX901 son puntos RNAV. Sin GNSS y RNAV 1 necesitas vectores del control u otra aproximación.' },
          { p: 'Pierdes la comunicación en la frustrada. ¿Dónde y a qué altitud terminas esperando?', o: ['Sobre el VOR MEX a 14000 ft', 'En MX949 a 12000 ft', 'En EPRIM a 12500 ft', 'En MX901 a 9700 ft'], ok: 0,
            e: 'El recuadro de falla de comunicación te lleva por EPRIM, VOLUN y MX901 hasta el VOR MEX, para esperar a 14000 ft.' } ] },
      { id: 'ayuda', titulo: 'Planta: radioayudas y altitud mínima de sector', zona: 'planta', capas: ['ayuda', 'msa', 'obstaculos'],
        texto: [
          'La final se vuela con el <b>localizador IMWX 109.1</b> (curso 055°) y su senda. El <b>VOR/DME MEX 115.9</b> es la referencia de la MSA y de la espera por falla de comunicación.',
          'La <b>MSA</b> a 25 NM del VOR MEX: <b>12100 ft</b> al norte, <b>19400 ft</b> al este y sureste, y <b>14800 ft</b> al oeste.',
          'Bajo la final hay edificios altos: la carta marca, por ejemplo, la <b>Torre Mitikah (8282 ft)</b>, la Torre Mayor (8131) y el WTC (8091). Por eso la senda y los mínimos están donde están.' ],
        preguntas: [
          { p: 'Vienes del norte, a 20 NM del VOR MEX. ¿Cuál es la altitud mínima de sector?', o: ['12100 ft', '14800 ft', '19400 ft', '9700 ft'], ok: 0,
            e: 'El sector norte (de 312° a 042°) marca 12100 ft.' },
          { p: '¿En qué frecuencia sintonizas el localizador de la 05R?', o: ['109.1 (IMWX)', '115.9 (MEX)', '127.65', '118.55'], ok: 0,
            e: 'IMWX 109.1 es el ILS de la 05R. 115.9 es el VOR MEX.' } ] },
      { id: 'entrada', titulo: 'Planta: las transiciones RNAV', zona: 'planta', capas: ['entrada', 'ayuda'],
        texto: [
          'Hay dos IAF: <b>UKTEN</b> al norte y <b>EPRIM</b> al sur. En los dos, <b>12500 ft o más</b> y <b>máximo 210 kt</b>.',
          'Desde UKTEN: <b>187° por 6 NM</b> a SUTAS (11000 o más) y <b>145° por 5 NM</b> a MX901. Desde EPRIM: <b>289°</b> a VOLUN (11000 o más) y <b>331°</b> a MX901.',
          'El <b>IF es MX901</b>, a <b>9700 ft exactos</b>. En la carta, una altitud <b>subrayada</b> es mínima («a o por encima») y una con raya <b>arriba y abajo</b> es obligatoria.' ],
        preguntas: [
          { p: '¿A qué velocidad máxima cruzas UKTEN?', o: ['210 kt', '185 kt', '250 kt', 'No hay límite'], ok: 0,
            e: 'UKTEN y EPRIM llevan máximo 210 kt (210 KIAS en la carta). 185 kt es el límite en MX950, ya en la frustrada.' },
          { p: 'En MX901, ¿qué altitud debes tener?', o: ['Exactamente 9700 ft', '9700 ft o más', '11000 ft o más', '8900 ft'], ok: 0,
            e: 'La tabla de codificación marca @9700: altitud obligatoria en el IF.' } ] },
      { id: 'final', titulo: 'Planta: la aproximación final', zona: 'planta', capas: ['final', 'ayuda', 'frustrada', 'obstaculos'],
        texto: [
          'De MX901 vas a <b>MX900 con curso 055°</b> (3.8 NM) y bajas a <b>8900 ft</b>.',
          '<b>MX900 es el FAP</b> (punto de aproximación final): ahí <b>interceptas la senda a 8900 ft</b>, a <b>D-4.9 IMWX</b>. Desde ahí la senda de 3.1° te lleva a la pista.',
          'Con ILS decides en la <b>DA 7566 ft</b>, a <b>D-0.9 IMWX</b>. Con LOC bajas a la <b>MDA 7900 ft</b> y el MAPt es el <b>umbral 05R</b> (RW05R).' ],
        preguntas: [
          { p: '¿Dónde está el FAP y a qué altitud interceptas la senda?', o: ['En MX900, a 8900 ft (D-4.9 IMWX)', 'En MX901, a 9700 ft', 'En MX949, a 12000 ft', 'En el umbral, a 7287 ft'], ok: 0,
            e: 'El FAP es MX900: ahí la senda pasa a 8900 ft. MX901 es el IF.' },
          { p: 'Volando el ILS, ¿dónde tomas la decisión de aterrizar o irte a la frustrada?', o: ['Al llegar a la DA, 7566 ft (D-0.9 IMWX)', 'Sobre el VOR MEX', 'En MX900', 'Al llegar a 7900 ft'], ok: 0,
            e: 'En una aproximación de precisión decides en la DA. 7900 ft es la MDA de la LOC.' } ] },
      { id: 'perfil', titulo: 'El perfil', zona: 'perfil', capas: ['perfil'],
        texto: [
          'Las alturas entre paréntesis son <b>sobre la TDZ 05R (7287 ft)</b>: DA 7566 (279) quiere decir 7566 − 7287 = 279 ft.',
          'La senda es de <b>3.1°</b>, un poco más empinada que la de 3° de muchos aeropuertos, y cruza el umbral a <b>50 ft (TCH)</b>. La tabla da el régimen: a 120 kt son <b>661 ft/min</b>. Regla rápida para 3.1°: velocidad sobre el suelo × 5.5.',
          'Si vuelas la <b>LOC</b> no tienes senda: compruebas tu altitud con la tabla de <b>altitud según distancia</b>: 4 NM → 8670, 3 NM → 8340, 2 NM → 8010.' ],
        preguntas: [
          { p: '¿Qué significa (279) junto a la DA 7566?', o: ['La altura de decisión sobre la TDZ: 7566 − 7287', 'La distancia en metros al umbral', 'La altura sobre el VOR MEX', 'La visibilidad mínima en metros'], ok: 0,
            e: 'Es la DH: la DA menos la elevación de la TDZ 05R.' },
          { p: 'Vas a 120 kt sobre el suelo en la senda. ¿Qué régimen de descenso esperas?', o: ['661 ft/min', '551 ft/min', '771 ft/min', '500 ft/min'], ok: 0,
            e: 'La tabla da 661 ft/min a 120 kt. Con la regla rápida: 120 × 5.5 = 660.' },
          { p: 'Vuelas la LOC y estás a 3 NM. ¿Cuál es la altitud mínima?', o: ['8340 ft', '8670 ft', '8010 ft', '7900 ft'], ok: 0,
            e: 'Tabla de altitud según distancia: 3 NM → 8340 (1053).' } ] },
      { id: 'minimos', titulo: 'Los mínimos', zona: 'minimos', capas: ['minimos'],
        texto: [
          '<b>ILS (CAT I)</b>: DA 7566 ft (279). Visibilidad <b>1/2 SM (800 m)</b> con las luces de aproximación completas, o 3/4 SM (1200 m) si las luces (SALS) están fuera de servicio.',
          '<b>LOC</b>: MDA 7900 ft (613). La visibilidad cambia por categoría: A y B, 3/4 SM (1200 m); C y D, 1 3/8 SM (2200 m). Sin luces piden más.',
          '<b>Circulando</b>, las alturas son sobre la elevación del aeródromo (7293 ft): A y B, 7960 ft (667) y 1 SM; C, 8220 ft (927) y 2 3/4 SM; D, 8380 ft (1087) y 3 SM.' ],
        preguntas: [
          { p: 'Un A320 (categoría C) vuela el ILS con todas las luces. ¿Mínimos?', o: ['DA 7566 ft y 1/2 SM (800 m)', 'MDA 7900 ft y 1 3/8 SM', 'DA 7566 ft y 3/4 SM', 'MDA 8220 ft y 2 3/4 SM'], ok: 0,
            e: 'ILS CAT I completo: DA 7566 (279) y 1/2 SM (800 m) para todas las categorías.' },
          { p: 'El mismo A320 solo puede volar la LOC y las luces están fuera de servicio. ¿Mínimos?', o: ['MDA 7900 ft y 1 3/4 SM (2800 m)', 'MDA 7900 ft y 1 SM (1600 m)', 'DA 7566 ft y 3/4 SM', 'MDA 7900 ft y 1 3/8 SM (2200 m)'], ok: 0,
            e: 'LOC sin SALS, categoría C: MDA 7900 (613) y 1 3/4 SM (2800 m).' } ] },
      { id: 'briefing', titulo: 'Tu briefing en 60 segundos', zona: 'todo', capas: ['todo'], briefing: true,
        texto: ['Así se resume la carta antes de volarla, en voz alta y siempre en el mismo orden. Léelo y luego intenta decirlo sin mirar.'],
        preguntas: [
          { p: 'Vuelas la LOC. ¿Dónde está el punto de aproximación frustrada (MAPt)?', o: ['En el umbral 05R (RW05R)', 'Sobre el VOR MEX', 'En MX949', 'En MX900'], ok: 0,
            e: 'La carta marca MAPt RW05R: el umbral. Con ILS, la frustrada se inicia antes, en la DA.' } ] },
    ],
  };

  // =====================================================================================
  // GUADALAJARA · ILS Z OR LOC Z RWY 11R
  // =====================================================================================
  const GDL0 = { lat: gms(20, 31, 24.32, 'N'), lon: gms(103, 18, 41.80, 'W') };
  const MMGL = {
    id: 'MMGL-ILS-Z-11R',
    titulo: 'Guadalajara · ILS Z RWY 11R',
    procedimiento: 'ILS Z OR LOC Z RWY 11R',
    tipo: 'ILS',
    fuente: {
      carta: 'PIA de México, AD 2 MMGL IAC-1 (ILS Z OR LOC Z RWY 11R)',
      airac: 'AMDT AIRAC 07/24',
      fechaCarta: '11-JUL-2024',
      datosAeropuerto: 'PIA de México, AD 2-MMGL-2 (AD 2.12 pistas, AD 2.19 radioayudas)',
      editor: 'SICT · AFAC · SENEAM',
    },
    aeropuerto: { oaci: 'MMGL', nombre: 'Guadalajara / Miguel Hidalgo y Costilla Intl', elevPies: 5013 },
    frecuencias: [
      { servicio: 'ATIS', mhz: '127.9', nombre: 'ATIS' },
      { servicio: 'APP', mhz: '119.3 120.8 128.9', nombre: 'Aproximación' },
      { servicio: 'TWR', mhz: '118.1', nombre: 'Torre' },
      { servicio: 'SMC', mhz: '121.9', nombre: 'Superficie' },
      { servicio: 'EMERG', mhz: '121.5', nombre: 'Emergencia' },
    ],
    varMagEste: 6,
    varTexto: '6° E (2017)',
    origen: { id: 'GDL', ...GDL0 },
    radioayudas: [
      { id: 'GDL', nombre: 'Guadalajara', tipo: 'VOR/DME', mhz: '117.3', ...GDL0, coordTexto: '203124N 1031842W', principal: true, caja: { dx: -110, dy: 40 } },
      { id: 'IAIG', nombre: 'Localizador 11R', tipo: 'ILS/DME · LOC', mhz: '110.1', lat: gms(20, 30, 47.22, 'N'), lon: gms(103, 17, 24.05, 'W'), coordTexto: '203047N 1031724W' },
    ],
    // DME IAIG: las lecturas de la carta (D-4.37 en el FAP, D-0.63 en la DA) cuadran con la
    // antena de la senda (GP 11), 0.2 NM después del umbral. Solo para el panel del vuelo 3D.
    dme: { id: 'IAIG', lat: gms(20, 31, 35.47, 'N'), lon: gms(103, 19, 30.31, 'W') },
    pista: {
      designador: '11R', rumboMag: 108.02, rumboGeo: 114.02, largoM: 4000, anchoM: 60,
      elevThrPies: 5010, elevTdzPies: 5010,                               // 1527 M (AD 2.12)
      thr: { lat: gms(20, 31, 43.63, 'N'), lon: gms(103, 19, 39.71, 'W') },
      fin: { lat: gms(20, 30, 50.66, 'N'), lon: gms(103, 17, 33.60, 'W') }, // umbral 29L
    },
    refAlturas: { nombre: 'TDZ 11R', elevPies: 5010 },
    altitudTransicion: 18500,
    msa: { radioNM: 25, centro: 'GDL', sectores: [{ de: 245, a: 155, altPies: 9900 }, { de: 155, a: 245, altPies: 11700 }] },
    notas: [
      { es: 'DME/ILS utilizable con marcación DME únicamente para aeronaves con instrumentos que permitan obtener precisión de 0.2 NM.' },
      { es: 'Velocidad máxima de aproximación 180 KIAS desde D-12.' },
      { es: 'VOR/DME requerido.' } ],
    frustrada: { es: 'Ascienda en radial 108° hasta D-8, efectúe viraje de gota a la izquierda dentro de 10 NM hacia el VOR/DME/GDL, en radial 084° hasta la altitud mínima de espera.' },
    fallaCom: null,
    puntos: {
      GDL:  { nombre: 'GDL', etiqueta: 'IAF · GDL', rol: 'IAF', simbolo: 'vor', rot: { dx: -30, dy: 28, a: 'end' }, radial: null, dme: 0, altPies: 9000 },
      D12S: { nombre: 'D-12 GDL', etiqueta: 'D-12 GDL', rol: 'Fin del alejamiento (R-271)', simbolo: 'dme', radial: 271, dme: 12, altPies: 9000 },
      D12N: { nombre: 'D-12 GDL', etiqueta: 'D-12 GDL', rol: 'Inicio de la intermedia (R-288)', simbolo: 'dme', radial: 288, dme: 12, altPies: 8400, velMax: 180, rot: { dx: -14, dy: -40, a: 'end' } },
      D10:  { nombre: 'D-10 GDL', etiqueta: 'D-10 GDL', rol: 'Escalón', simbolo: 'dme', radial: 288, dme: 10, altPies: 7800 },
      D8:   { nombre: 'D-8 GDL', etiqueta: 'D-8 GDL', rol: 'Escalón', simbolo: 'dme', radial: 288, dme: 8, altPies: 7200 },
      FAP:  { nombre: 'FAP', etiqueta: 'FAP D-5.14 GDL', rol: 'Punto de aproximación final (D-4.37 IAIG)', simbolo: 'faf', radial: 288, dme: 5.14, altPies: 6400, rot: { dx: 14, dy: -20, a: 'start' } },
      D8M:  { nombre: 'D-8 GDL', etiqueta: 'D-8 GDL', rol: 'Frustrada: inicia la gota', simbolo: 'dme', radial: 108, dme: 8, altPies: null },
      GOTA: { nombre: 'R-084', etiqueta: 'R-084', rol: 'Frustrada: regreso por el R-084 (punto ilustrativo de la gota)', simbolo: 'nada', radial: 84, dme: 9, altPies: null, noPIA: 'Punto ilustrativo: la carta solo dice «gota a la izquierda dentro de 10 NM».' },
    },
    etiquetas3D: ['GDL', 'D12N', 'D10', 'D8', 'FAP'],
    ruta: [
      { de: 'GDL', a: 'D12S', tipo: 'recta', perfil: 'nivel', fase: 'Alejamiento R-271', rotulo: '271° · 9000', rotuloT: 0.72, rotuloDy: 20 },
      { de: 'D12S', a: 'D12N', tipo: 'curva', k: 2.2, perfil: 'lineal', fase: 'Viraje a la derecha' },
      { de: 'D12N', a: 'D10', tipo: 'recta', perfil: 'temprano', fase: 'Intermedia: baja a 7800', capa: 'final' },
      { de: 'D10', a: 'D8', tipo: 'recta', perfil: 'temprano', fase: 'Intermedia: baja a 7200', capa: 'final' },
      { de: 'D8', a: 'FAP', tipo: 'recta', perfil: 'temprano', fase: 'Intermedia: baja a 6400', capa: 'final' },
    ],
    rutaAlterna: [],
    final: {
      tipo: 'ILS', desde: 'FAP', cursoMag: 108, gpGrados: 3.0, tchPies: 60, gradiente: 5.24,
      decision: { tipo: 'DA', altPies: 5210, alturaPies: 200 },
      mdaLoc: { altPies: 5480, alturaPies: 470 },
      mapt: 'THR', sinRotuloMapt: true, locCaja: { a: 6, p: -2.4 },
    },
    frustradaRuta: { puntos: ['D8M', 'GOTA', 'GDL'], ascenso: 2.5, altMaxPies: 9000, espera: 'GDL',
      fases: ['Frustrada: radial 108° hasta D-8', 'Frustrada: gota a la izquierda', 'Frustrada: radial 084° hacia el VOR'],
      textoAscenso: 'en radial 084° hasta la altitud mínima de espera' },
    esperas: [{ id: 'GDL', fijo: 'GDL', acercamiento: 288, virajes: 'derecha', altPies: 9000, rotuloArriba: true }],
    obstaculos: [],
    relieve: [],
    cotas: [],
    vista: { auto: true, limiteViraje: 14 },
    camara3D: null,
    perfil: {
      eje: 'umbral', ejeTexto: 'NM al umbral 11R', x0: 12.6, x1: -2.6, alt0: 4800, alt1: 9500,
      umbralX: 0, finPistaX: -2.16,
      escalones: [[12.6, 11.04, 8400], [11.04, 9.04, 7800], [9.04, 7.04, 7200], [7.04, 4.18, 6400]],
      etiquetas: [
        { x: 11.8, alt: 8400, texto: '8400 (3390)', arriba: true },
        { x: 10.0, alt: 7800, texto: '7800 (2790)', arriba: true },
        { x: 8.0, alt: 7200, texto: '7200 (2190)', arriba: true },
        { x: 5.6, alt: 6400, texto: 'GP 6400 (1390)', arriba: true },
        { x: 2.5, alt: 6000, texto: 'GP 3.0° · 108°', oro: true, arriba: true },
        { x: 0.95, alt: 5210, texto: 'DA 5210 (200)', fuerte: true, arriba: false },
        { x: -1.3, alt: 5010, texto: 'TDZ 5010 · TCH 60', abajo: true },
      ],
      verticales: [{ x: 11.04, texto: 'D-12 GDL' }, { x: 9.04, texto: 'D-10' }, { x: 7.04, texto: 'D-8' }, { x: 4.18, texto: 'FAP · D-4.37 IAIG', fuerte: true }, { x: 0.44, texto: 'DA · D-0.63 IAIG', a: 'end', dx: 4, fila: 2 }],
    },
    tablaDescenso: {
      titulo: 'DESCENSO FAP-THR 4.18 NM · 5.24 % (3.0°)', filaTiempo: 'min:s (FAP-THR)',
      gradiente: 5.24, gpGrados: 3.0, distanciaNM: 4.18,
      filas: [
        { gs: 80, ftMin: 425, tiempo: '3:08' }, { gs: 100, ftMin: 531, tiempo: '2:30' }, { gs: 120, ftMin: 637, tiempo: '2:05' },
        { gs: 140, ftMin: 743, tiempo: '1:47' }, { gs: 160, ftMin: 849, tiempo: '1:34' }, { gs: 180, ftMin: 955, tiempo: '1:23' },
        { gs: 200, ftMin: 1061, tiempo: '1:15' } ],
    },
    altitudSegunDistancia: { titulo: 'ALTITUD SEGÚN DME IAIG (LOC)', filas: [
      { nm: 4.37, altPies: 6400, alturaPies: 1390 }, { nm: 4, altPies: 6289, alturaPies: 1279 }, { nm: 3, altPies: 5971, alturaPies: 961 },
      { nm: 2, altPies: 5653, alturaPies: 643 }, { nm: 1, altPies: 5335, alturaPies: 325 }], nota: '' },
    alejamientoMaximo: null,
    minimos: {
      columnas: [
        { titulo: 'CAT I COMPLETO', valor: 'DA 5210 (200)', altPies: 5210, alturaPies: 200, ref: 'tdz' },
        { titulo: 'CAT I SIN SALS', valor: 'DA 5210 (200)', altPies: 5210, alturaPies: 200, ref: 'tdz' },
        { titulo: 'LOC COMPLETO', valor: 'MDA 5480 (470)', altPies: 5480, alturaPies: 470, ref: 'tdz' },
        { titulo: 'LOC SIN SALS', valor: 'MDA 5480 (470)', altPies: 5480, alturaPies: 470, ref: 'tdz' },
        { titulo: 'CIRCULANDO', valor: 'MDA (altura) · VIS', ref: 'aerodromo' },
      ],
      filas: [
        { cat: 'A', celdas: ['1/2 SM (800 m)', '3/4 SM (1200 m)', '1/2 SM (800 m)', '1 SM (1600 m)', '5540 (527) · 1 SM'] },
        { cat: 'B', celdas: ['1/2 SM (800 m)', '3/4 SM (1200 m)', '1/2 SM (800 m)', '1 SM (1600 m)', '5780 (767) · 1 SM'] },
        { cat: 'C', celdas: ['1/2 SM (800 m)', '3/4 SM (1200 m)', '1 SM (1600 m)', '1 3/8 SM (2200 m)', '6490 (1477) · 3 SM'] },
        { cat: 'D', celdas: ['1/2 SM (800 m)', '3/4 SM (1200 m)', '1 SM (1600 m)', '1 1/2 SM (2400 m)', '6510 (1497) · 3 SM'] },
      ],
      circulando: [{ cat: 'A', altPies: 5540, alturaPies: 527 }, { cat: 'B', altPies: 5780, alturaPies: 767 }, { cat: 'C', altPies: 6490, alturaPies: 1477 }, { cat: 'D', altPies: 6510, alturaPies: 1497 }],
    },
    briefing: [
      ['Procedimiento', 'MMGL ILS Z OR LOC Z RWY 11R, AMDT AIRAC 07/24'],
      ['Requisitos', 'VOR/DME requerido · máx. 180 KIAS desde D-12'],
      ['Radioayudas', 'LOC IAIG 110.1, curso 108° · VOR/DME GDL 117.3'],
      ['Frecuencias', 'ATIS 127.9 · Aproximación 119.3, 120.8 o 128.9 · Torre 118.1 · Superficie 121.9'],
      ['Entrada', 'IAF GDL a 9000, alejamiento R-271 hasta D-12, viraje derecha dentro de 14 NM'],
      ['Intermedia', 'R-288 (curso 108°): D-12 a 8400 · D-10 a 7800 · D-8 a 7200'],
      ['Final', 'FAP D-5.14 GDL (D-4.37 IAIG) a 6400, senda 3.0°, TCH 60 ft'],
      ['Mínimos', 'ILS: DA 5210 ft (200) · LOC: MDA 5480 ft (470) · TDZ 5010 ft'],
      ['Frustrada', 'R-108 hasta D-8, gota a la izquierda dentro de 10 NM, R-084 al VOR, espera a 9000'],
      ['MSA', '9900 ft · 11700 ft en el sector sur (155° a 245°)'],
    ],
    pasos: [
      { id: 'inicio', titulo: 'Qué es esta carta', zona: 'todo', capas: ['todo'],
        texto: [
          'Es la <b>ILS Z o LOC Z de la pista 11R</b> de Guadalajara: una carta con dos aproximaciones, la ILS (con senda, termina en DA) y la LOC (sin senda, termina en MDA).',
          'A diferencia de México, aquí no llegas por puntos RNAV: el <b>IAF es el VOR GDL</b>, te alejas, viras y regresas a la final. Es un procedimiento de inversión clásico, muy común en examen.',
          'Lo más interesante de esta carta: hay <b>dos DME</b>, el del VOR (GDL) y el del ILS (IAIG), y en el mismo punto marcan distinto. Lo vas a ver en la final.' ],
        preguntas: [
          { p: '¿Dónde empieza esta aproximación (IAF)?', o: ['Sobre el VOR GDL, a 9000 ft', 'En D-12 GDL', 'En el FAP', 'En un punto RNAV al norte'], ok: 0,
            e: 'El IAF es el VOR/DME GDL a 9000 ft. Desde ahí te alejas por el R-271.' } ] },
      { id: 'encabezado', titulo: 'Encabezado y frecuencias', zona: 'encabezado', capas: ['encabezado'],
        texto: [
          'Primero el <b>ATIS 127.9</b>. Luego <b>Aproximación</b> (119.3, 120.8 o 128.9, la que te asignen) y <b>Torre 118.1</b>. Al aterrizar pasas a <b>Superficie 121.9</b> para rodar. <b>121.5</b> es emergencia.',
          'La <b>elevación del aeródromo es 5013 ft</b> y la <b>TDZ de la 11R, 5010 ft</b>: las alturas de esta carta se miden desde la TDZ.' ],
        preguntas: [
          { p: 'Ya aterrizaste en la 11R. ¿Con quién hablas para rodar a plataforma?', o: ['Superficie, 121.9', 'Torre, 118.1', 'Aproximación, 120.8', 'ATIS, 127.9'], ok: 0,
            e: 'SMC (control de superficie) en 121.9 maneja el rodaje. Torre te entrega a Superficie al salir de la pista.' },
          { p: '¿Desde qué elevación se miden las alturas entre paréntesis?', o: ['Desde la TDZ 11R, 5010 ft', 'Desde la elevación del aeródromo, 5013 ft', 'Desde el nivel del mar', 'Desde el VOR GDL'], ok: 0,
            e: 'La carta dice «alturas referidas al TDZ RWY 11R»: 5010 ft. Los mínimos para circular sí usan la elevación del aeródromo.' } ] },
      { id: 'notas', titulo: 'Notas y aproximación frustrada', zona: 'notas', capas: ['notas', 'frustrada'],
        texto: [
          'Notas: <b>VOR/DME requerido</b>, <b>máximo 180 KIAS desde D-12</b>, y la marcación DME del ILS solo sirve si tu equipo tiene precisión de 0.2 NM.',
          'Frustrada: <b>radial 108° hasta D-8</b>, luego <b>gota a la izquierda dentro de 10 NM</b> para regresar al VOR por el <b>radial 084°</b>, hasta la altitud mínima de espera (9000 ft en la espera de GDL).' ],
        preguntas: [
          { p: '¿Cuál es la velocidad máxima desde D-12?', o: ['180 KIAS', '210 KIAS', '250 KIAS', '160 KIAS'], ok: 0,
            e: 'La nota dice: velocidad máxima de aproximación 180 KIAS desde D-12.' },
          { p: 'En la frustrada, después de D-8, ¿qué haces?', o: ['Viraje de gota a la izquierda dentro de 10 NM y regreso al VOR por el R-084', 'Viraje a la derecha hacia D-12', 'Espera en D-8', 'Sigo en el R-108 hasta 25 NM'], ok: 0,
            e: 'La gota es a la izquierda, dentro de 10 NM, para regresar al VOR por el radial 084.' } ] },
      { id: 'ayuda', titulo: 'Planta: radioayudas y MSA', zona: 'planta', capas: ['ayuda', 'msa'],
        texto: [
          'Dos radioayudas: el <b>VOR/DME GDL 117.3</b>, al este de la pista, y el <b>localizador IAIG 110.1</b>, con curso 108°.',
          'Ojo con la <b>variación: 6° E</b>, mayor que en México y Puebla (4° E).',
          'La <b>MSA</b> a 25 NM de GDL es <b>9900 ft</b>, salvo el sector sur (de 155° a 245°), que es <b>11700 ft</b>.' ],
        preguntas: [
          { p: '¿Qué variación magnética usa esta carta?', o: ['6° E', '4° E', '6° W', '2° W'], ok: 0,
            e: 'VAR 6° E. Cada carta trae la suya: no la supongas.' },
          { p: 'Estás a 15 NM al sur de GDL. ¿Cuál es la MSA?', o: ['11700 ft', '9900 ft', '9000 ft', '8400 ft'], ok: 0,
            e: 'El sur está en el sector de 155° a 245°: 11700 ft.' } ] },
      { id: 'entrada', titulo: 'Planta: alejamiento, viraje e intermedia', zona: 'planta', capas: ['entrada', 'final', 'ayuda'],
        texto: [
          'Desde el VOR a 9000 te alejas por el <b>radial 271</b> hasta <b>D-12</b>.',
          'Viras <b>a la derecha</b>, sin pasar de <b>14 NM</b>, para quedar en el <b>radial 288</b> con curso 108° hacia la pista.',
          'Ya en el curso bajas por escalones: <b>D-12 a 8400</b>, <b>D-10 a 7800</b> y <b>D-8 a 7200</b>. Si te mandan a esperar, la espera es sobre el VOR: acercamiento 288°, virajes a la derecha, 9000 ft.' ],
        preguntas: [
          { p: 'En D-12 del alejamiento, ¿hacia dónde viras y cuál es el límite?', o: ['A la derecha, dentro de 14 NM', 'A la izquierda, dentro de 14 NM', 'A la derecha, dentro de 10 NM', 'A la izquierda, dentro de 12 NM'], ok: 0,
            e: 'El perfil dice «14 NM DER/RIGHT»: viraje a la derecha dentro de 14 NM.' },
          { p: 'Vas en el curso 108° y pasas D-10 GDL. ¿Altitud mínima?', o: ['7800 ft', '8400 ft', '7200 ft', '6400 ft'], ok: 0,
            e: 'D-10 GDL: 7800 (2790). Después puedes bajar hacia 7200 para cruzar D-8.' } ] },
      { id: 'final', titulo: 'Planta: la final y los dos DME', zona: 'planta', capas: ['final', 'ayuda', 'frustrada'],
        texto: [
          'El <b>FAP</b> es donde interceptas la senda a <b>6400 ft</b>. La carta lo da dos veces: <b>D-5.14 GDL</b> y <b>D-4.37 IAIG</b>. Es el mismo punto: cada DME mide desde su propia antena (el VOR está al otro lado de la pista; el DME del ILS, junto a la senda).',
          'Con ILS decides en la <b>DA 5210 ft</b> (D-0.63 IAIG, D-1.40 GDL). Con LOC bajas a la <b>MDA 5480 ft</b>.' ],
        preguntas: [
          { p: '¿Por qué el FAP aparece como D-5.14 GDL y también como D-4.37 IAIG?', o: ['Porque cada DME mide desde su propia antena', 'Porque uno está en millas y otro en kilómetros', 'Porque son dos puntos distintos', 'Por la variación magnética'], ok: 0,
            e: 'Es el mismo punto. El VOR GDL y el DME del ILS están en lugares distintos, así que la distancia a cada uno es distinta.' },
          { p: 'Volando el ILS, ¿dónde decides?', o: ['En la DA, 5210 ft (D-0.63 IAIG)', 'En el FAP, 6400 ft', 'Al llegar a 5480 ft', 'Sobre el VOR'], ok: 0,
            e: 'DA 5210 (200). 5480 es la MDA de la LOC.' } ] },
      { id: 'perfil', titulo: 'El perfil', zona: 'perfil', capas: ['perfil'],
        texto: [
          'Alturas sobre la <b>TDZ 11R (5010 ft)</b>: la DA 5210 es <b>200 ft</b> sobre la zona de toma de contacto.',
          'Senda de <b>3.0°</b> con <b>TCH 60 ft</b>. Del FAP al umbral son <b>4.18 NM</b>. La tabla da el régimen: a 140 kt, <b>743 ft/min</b>. Regla rápida para 3°: velocidad sobre el suelo × 5.3.',
          'Con <b>LOC</b>, compruebas con la tabla de distancia del DME IAIG: 4 NM → 6289, 3 NM → 5971, 2 NM → 5653, 1 NM → 5335.' ],
        preguntas: [
          { p: 'A 140 kt sobre el suelo, ¿qué régimen de descenso usas en la senda?', o: ['743 ft/min', '637 ft/min', '849 ft/min', '700 ft/min'], ok: 0,
            e: 'La tabla da 743 ft/min a 140 kt (140 × 5.3 ≈ 742).' },
          { p: 'Vuelas la LOC y el DME IAIG marca 2. ¿Altitud mínima?', o: ['5653 ft', '5971 ft', '5480 ft', '5335 ft'], ok: 0,
            e: 'Tabla de altitud según distancia: 2 NM → 5653 (643).' } ] },
      { id: 'minimos', titulo: 'Los mínimos', zona: 'minimos', capas: ['minimos'],
        texto: [
          '<b>ILS CAT I</b>: DA 5210 (200), visibilidad <b>1/2 SM (800 m)</b>; sin luces de aproximación (SALS), 3/4 SM (1200 m).',
          '<b>LOC</b>: MDA 5480 (470). Completo: A y B, 1/2 SM; C y D, 1 SM. Sin SALS: A y B, 1 SM; C, 1 3/8; D, 1 1/2.',
          '<b>Circulando</b> cambia por categoría y sobre la elevación del aeródromo (5013): A <b>5540 (527)</b>, B <b>5780 (767)</b>, C 6490 (1477), D 6510 (1497). Fíjate: aquí la B circula más alto que la A.' ],
        preguntas: [
          { p: 'Cessna 172 (categoría A) va a circular. ¿Mínimos?', o: ['5540 ft (527) y 1 SM', '5780 ft (767) y 1 SM', '5480 ft y 1/2 SM', '6490 ft y 3 SM'], ok: 0,
            e: 'Circulando categoría A: 5540 (527), 1 SM (1600 m).' },
          { p: 'Un avión categoría C vuela el ILS con todas las luces. ¿Mínimos?', o: ['DA 5210 ft y 1/2 SM (800 m)', 'MDA 5480 ft y 1 SM', 'DA 5210 ft y 3/4 SM', '6490 ft y 3 SM'], ok: 0,
            e: 'ILS CAT I completo: DA 5210 (200) y 1/2 SM para todas las categorías.' } ] },
      { id: 'briefing', titulo: 'Tu briefing en 60 segundos', zona: 'todo', capas: ['todo'], briefing: true,
        texto: ['Así se resume la carta antes de volarla, en voz alta y siempre en el mismo orden. Léelo y luego intenta decirlo sin mirar.'],
        preguntas: [
          { p: 'Terminaste la frustrada y llegas al VOR. ¿A qué altitud esperas?', o: ['9000 ft, la de la espera de GDL', '11700 ft', '8400 ft', '6400 ft'], ok: 0,
            e: 'La frustrada termina «hasta la altitud mínima de espera»: la espera de GDL está a 9000 ft.' } ] },
    ],
  };

  // =====================================================================================
  // CANCÚN · VOR Z RWY 12L
  // =====================================================================================
  const CUN0 = { lat: gms(21, 1, 30.39, 'N'), lon: gms(86, 51, 31.38, 'W') };
  const NCP0 = { lat: gms(21, 2, 18.40, 'N'), lon: gms(86, 51, 19.29, 'W') };
  const MMUN = {
    id: 'MMUN-VOR-Z-12L',
    titulo: 'Cancún · VOR Z RWY 12L',
    procedimiento: 'VOR Z RWY 12L',
    tipo: 'VOR',
    fuente: {
      carta: 'PIA de México, AD 2 MMUN IAC-4 (VOR Z RWY 12L)',
      airac: 'AMDT AIRAC 03/25',
      fechaCarta: '20-MAR-2025',
      datosAeropuerto: 'PIA de México, AD 2-MMUN-2 (AD 2.12 pistas, AD 2.19 radioayudas)',
      editor: 'SICT · AFAC · SENEAM',
    },
    aeropuerto: { oaci: 'MMUN', nombre: 'Cancún Intl', elevPies: 22 },
    frecuencias: [
      { servicio: 'ATIS', mhz: '127.7', nombre: 'ATIS' },
      { servicio: 'APP', mhz: '123.5 124.2 120.8 123.2 124.7 122.7', nombre: 'Aproximación', ancho: 2 },
      { servicio: 'TWR', mhz: '118.6 118.1', nombre: 'Torre' },
      { servicio: 'AUX TWR', mhz: '118.9', nombre: 'Torre auxiliar' },
    ],
    varMagEste: -2,
    varTexto: '2° W (2017)',
    origen: { id: 'CUN', ...CUN0 },
    radioayudas: [
      { id: 'CUN', nombre: 'Cancún', tipo: 'VOR/DME', mhz: '113.6', ...CUN0, coordTexto: '210130N 0865131W', principal: true, caja: { dx: -240, dy: 10 } },
      { id: 'NCP', nombre: 'Nichupté', tipo: 'VOR/DME', mhz: '114.5', ...NCP0, coordTexto: '210218N 0865119W', caja: { dx: 40, dy: -30 } },
    ],
    dme: { id: 'NCP', ...NCP0 },
    pista: {
      designador: '12L', rumboMag: 125.44, rumboGeo: 123.68, largoM: 2800, anchoM: 45,
      elevThrPies: 22, elevTdzPies: 22,                                    // 6.75 M (22.14 FT), AD 2.12
      thr: { lat: gms(21, 3, 17.04, 'N'), lon: gms(86, 52, 52.99, 'W') },
      fin: { lat: gms(21, 2, 26.52, 'N'), lon: gms(86, 51, 32.26, 'W') },   // umbral 30R
    },
    refAlturas: { nombre: 'umbral 12L', elevPies: 22 },
    altitudTransicion: 18500,
    msa: { radioNM: 25, centro: 'CUN', sectores: [{ de: 0, a: 360, altPies: 2000 }] },
    notas: [{ es: 'DME requerido.' }, { es: 'Restricción de velocidad: ver sección ENR 1.1-16.' }],
    frustrada: { es: 'Efectúe viraje a la izquierda, continúe en radial 043° CUN (mantenga 2000 ft hasta D-8 CUN), prosiga en ascenso hasta el patrón de espera D-13/17 CUN, hasta alcanzar 3000 ft y mantenga de acuerdo a instrucciones del ATC.' },
    fallaCom: null,
    puntos: {
      CUN:  { nombre: 'CUN', etiqueta: 'IAF · CUN', rol: 'IAF', simbolo: 'vor', rot: { dx: -50, dy: -2, a: 'end' }, radial: null, dme: 0, altPies: 3000 },
      D952: { nombre: 'D-9.52 CUN', etiqueta: 'D-9.52 CUN', rol: 'Fin del alejamiento (también D-9 NCP)', simbolo: 'dme', radial: 327, dme: 9.52, altPies: 2000 },
      IF:   { nombre: 'IF D-11 NCP', etiqueta: 'IF D-11 NCP', rol: 'Fijo de aproximación intermedia', simbolo: 'dme', desde: 'NCP', radial: 305, dme: 11, altPies: null },
      D9:   { nombre: 'D-9 NCP', etiqueta: 'D-9 NCP', rol: 'Inicia el descenso a 1400', simbolo: 'dme', desde: 'NCP', radial: 305, dme: 9, altPies: 2000 },
      FAF:  { nombre: 'FAF D-6 NCP', etiqueta: 'FAF D-6 NCP', rol: 'Fijo de aproximación final', simbolo: 'faf', desde: 'NCP', radial: 305, dme: 6, altPies: 1400 },
      MAPT: { nombre: 'MAPt D-2 NCP', etiqueta: 'MAPt D-2 NCP', rot: { dx: 10, dy: -12, a: 'start' }, rol: 'Punto de aproximación frustrada', simbolo: 'dme', desde: 'NCP', radial: 305, dme: 2, altPies: null },
      J043: { nombre: 'R-043', etiqueta: 'R-043 CUN', rol: 'Frustrada: viraje a la izquierda al R-043 (punto ilustrativo)', simbolo: 'nada', radial: 43, dme: 3, altPies: null, noPIA: 'Punto ilustrativo donde la frustrada se incorpora al R-043.' },
      D8C:  { nombre: 'D-8 CUN', etiqueta: 'D-8 CUN', rol: 'Frustrada: hasta aquí 2000 ft', simbolo: 'dme', radial: 43, dme: 8, altPies: 2000 },
      D13C: { nombre: 'D-13 CUN', etiqueta: 'D-13 CUN', rol: 'Fijo de la espera de la frustrada', simbolo: 'dme', radial: 43, dme: 13, altPies: 3000 },
    },
    etiquetas3D: ['CUN', 'D952', 'D9', 'FAF'],
    ruta: [
      { de: 'CUN', a: 'D952', tipo: 'recta', perfil: 'lineal', fase: 'Alejamiento R-327 CUN', rotulo: '327° CUN' },
      { de: 'D952', a: 'D9', tipo: 'curva', k: 2.0, perfil: 'nivel', fase: 'Viraje a la izquierda' },
      { de: 'D9', a: 'FAF', tipo: 'recta', perfil: 'temprano', fase: 'Intermedia: baja a 1400', rotulo: '125°', capa: 'final' },
    ],
    rutaAlterna: [],
    final: {
      tipo: 'VOR', desde: 'FAF', hacia: 'MAPT', cursoMag: 125, gradiente: 5.2,
      decision: { tipo: 'MDA', altPies: 460, alturaPies: 438 },
      mapt: 'MAPT',
    },
    frustradaRuta: { puntos: ['J043', 'D8C', 'D13C'], ascenso: 2.5, altMaxPies: 3000, topes: [2000, 2000, 3000], espera: 'D13',
      fases: ['Frustrada: viraje a la izquierda al R-043', 'Frustrada: R-043, 2000 ft hasta D-8', 'Frustrada: asciende a 3000 hacia D-13'],
      textoAscenso: 'prosiga en ascenso hasta el patrón de espera D-13/17 CUN, hasta alcanzar 3000 ft',
      notaAltitud: 'La carta pide <b>mantener 2000 ft hasta D-8 CUN</b>: solo después de D-8 empiezas a subir a 3000.' },
    esperas: [
      { id: 'CUN', fijo: 'CUN', acercamiento: 305, virajes: 'izquierda', altPies: 3000 },
      { id: 'D13', fijo: 'D13C', acercamiento: 223, virajes: 'izquierda', altPies: 3000, limiteDME: { ayuda: 'CUN', nm: 17 }, rotulo: 'D-13/17', rotuloArriba: true },
    ],
    obstaculos: [],
    relieve: [],
    cotas: [],
    vista: { auto: true, limiteViraje: 11, limiteCentro: 'NCP', anilloDME: 10, msaEsquina: 'abajo' },
    camara3D: null,
    perfil: {
      eje: 'dme', ejeTexto: 'DME NCP', x0: 10.5, x1: -0.6, alt0: 0, alt1: 3300,
      umbralX: null, finPistaX: null,
      escalones: [[10.5, 9, 2000], [9, 6, 1400]],
      etiquetas: [
        { x: 9.7, alt: 2000, texto: '2000 (1978)', arriba: true },
        { x: 7.0, alt: 1400, texto: '1400 (1378)', arriba: true },
        { x: 4.5, alt: 1000, texto: '5.2 %', arriba: true, oro: true },
        { x: 2.55, alt: 460, texto: 'MDA 460 (438)', arriba: true, fuerte: true },
        { x: 7.9, alt: 1750, texto: '125° →' },
        { x: 10.4, alt: 3050, texto: 'Viraje izq.', izq: true },
        { x: 10.4, alt: 2870, texto: 'dentro de 11 NM', izq: true },
        { x: 1.0, alt: 22, texto: 'THR 22', abajo: true },
      ],
      verticales: [{ x: 9, texto: 'D-9 NCP' }, { x: 6, texto: 'FAF D-6 NCP', fuerte: true }, { x: 2, texto: 'MAPt D-2 NCP', fuerte: true }],
    },
    tablaDescenso: {
      titulo: 'DESCENSO FAF-THR 4.24 NM · 5.2 %', filaTiempo: 'min:s',
      gradiente: 5.2, distanciaNM: 4.24,
      filas: [
        { gs: 80, ftMin: 418, tiempo: '3:00' }, { gs: 100, ftMin: 522, tiempo: '2:24' }, { gs: 120, ftMin: 626, tiempo: '2:00' },
        { gs: 140, ftMin: 731, tiempo: '1:43' }, { gs: 160, ftMin: 835, tiempo: '1:30' }, { gs: 180, ftMin: 940, tiempo: '1:20' },
        { gs: 200, ftMin: 1044, tiempo: '1:12' } ],
    },
    altitudSegunDistancia: { titulo: 'ALTITUD SEGÚN DME NCP', filas: [
      { nm: 6, altPies: 1400, alturaPies: 1378 }, { nm: 5, altPies: 1090, alturaPies: 1068 }, { nm: 4, altPies: 770, alturaPies: 748 }, { nm: 3, altPies: 460, alturaPies: 438 }], nota: '' },
    alejamientoMaximo: null,
    minimos: {
      columnas: [
        { titulo: 'DIRECTO', valor: 'MDA 460 (438)', altPies: 460, alturaPies: 438, ref: 'umbral' },
        { titulo: 'CIRCULANDO (sector S cancelado)', valor: 'MDA (altura) · VIS', ref: 'aerodromo' },
      ],
      filas: [
        { cat: 'A y B', celdas: ['1 SM (1600 m)', '480 (458) · 1 SM'] },
        { cat: 'C', celdas: ['1 1/4 SM (2000 m)', '580 (558) · 1 1/2 SM'] },
        { cat: 'D', celdas: ['1 1/2 SM (2400 m)', '580 (558) · 2 SM'] },
      ],
      circulando: [{ cat: 'A y B', altPies: 480, alturaPies: 458 }, { cat: 'C', altPies: 580, alturaPies: 558 }, { cat: 'D', altPies: 580, alturaPies: 558 }],
    },
    briefing: [
      ['Procedimiento', 'MMUN VOR Z RWY 12L, AMDT AIRAC 03/25'],
      ['Radioayudas', 'VOR/DME CUN 113.6 (entrada y frustrada) · VOR/DME NCP 114.5 (final y DME), DME requerido'],
      ['Frecuencias', 'ATIS 127.7 · Aproximación la asignada · Torre 118.6 o 118.1 · auxiliar 118.9'],
      ['Entrada', 'IAF CUN a 3000, alejamiento R-327 CUN hasta D-9.52 CUN bajando a 2000, viraje izquierda dentro de 11 NM'],
      ['Final', 'Curso 125° (R-305 NCP): 1400 desde D-9 NCP · FAF D-6 NCP · 5.2 %'],
      ['Mínimos', 'MDA 460 ft (438) directo · umbral 22 ft'],
      ['MAPt', 'D-2 NCP'],
      ['Frustrada', 'Viraje izquierda, R-043 CUN, 2000 hasta D-8 CUN, espera D-13/17 CUN a 3000'],
      ['MSA', '2000 ft en todo el círculo de 25 NM'],
    ],
    pasos: [
      { id: 'inicio', titulo: 'Qué es esta carta', zona: 'todo', capas: ['todo'],
        texto: [
          'Es la <b>VOR Z RWY 12L</b> de Cancún. Lo especial: usa <b>dos VOR</b>. El <b>CUN</b> para la entrada y la frustrada, y el <b>NCP (Nichupté)</b> para la final, con su DME.',
          'Es un aeropuerto al nivel del mar (22 ft), así que las altitudes y las alturas casi coinciden. Buena carta para aprender a no confundir un VOR con otro.' ],
        preguntas: [
          { p: '¿Con qué VOR vuelas la final de esta aproximación?', o: ['Con el NCP (Nichupté), radial 305', 'Con el CUN, radial 327', 'Con el localizador de la 12L', 'Con GPS'], ok: 0,
            e: 'La final es el R-305 NCP (curso 125°) y todas sus distancias son DME NCP. El CUN se usa para entrar y para la frustrada.' } ] },
      { id: 'encabezado', titulo: 'Encabezado y frecuencias', zona: 'encabezado', capas: ['encabezado'],
        texto: [
          'Primero el <b>ATIS 127.7</b>. Aproximación tiene muchas frecuencias (la que asignen) y una auxiliar 120.4. <b>Torre</b> es 118.6 o 118.1, con auxiliar 118.9. La carta trae también los ATIS de Cozumel (127.8) y Tulum (127.6).',
          'La <b>elevación del aeródromo es 22 ft</b>: por eso 460 (438) y 2000 (1978) casi no cambian.' ],
        preguntas: [
          { p: '¿Cuál es la torre principal de Cancún?', o: ['118.6 o 118.1', '127.7', '113.6', '120.4'], ok: 0,
            e: 'Torre: 118.6 y 118.1 (auxiliar 118.9). 127.7 es el ATIS y 113.6 el VOR CUN.' },
          { p: '¿Por qué 460 (438) son casi iguales?', o: ['Porque el umbral está a solo 22 ft sobre el nivel del mar', 'Porque una es en metros', 'Porque la MDA es aproximada', 'Por la variación magnética'], ok: 0,
            e: 'Altura = altitud − elevación del umbral: 460 − 22 = 438.' } ] },
      { id: 'notas', titulo: 'Notas y aproximación frustrada', zona: 'notas', capas: ['notas', 'frustrada'],
        texto: [
          'Notas: <b>DME requerido</b> y restricción de velocidad según ENR 1.1-16.',
          'Frustrada: viraje <b>a la izquierda</b> al <b>radial 043 CUN</b>, <b>mantén 2000 ft hasta D-8 CUN</b> y luego sube a <b>3000</b> en la espera <b>D-13/17 CUN</b>.' ],
        preguntas: [
          { p: 'En la frustrada, ¿hasta dónde mantienes 2000 ft?', o: ['Hasta D-8 CUN', 'Hasta D-13 CUN', 'Hasta el VOR NCP', 'Hasta 2 NM'], ok: 0,
            e: 'Mantienes 2000 hasta D-8 CUN y después subes a 3000 en la espera.' },
          { p: '¿Hacia qué lado es el viraje de la frustrada?', o: ['A la izquierda', 'A la derecha', 'No hay viraje', 'Depende del viento'], ok: 0,
            e: 'La carta lo pone en negritas: «efectúe viraje a la IZQUIERDA».' } ] },
      { id: 'ayuda', titulo: 'Planta: los dos VOR y la MSA', zona: 'planta', capas: ['ayuda', 'msa'],
        texto: [
          '<b>CUN 113.6</b> y <b>NCP 114.5</b>: los dos son VOR/DME y están cerca uno del otro, al lado de las pistas. Identifica bien cuál sintonizas.',
          'La <b>variación es 2° W</b> (oeste), al revés que en el centro del país.',
          'La <b>MSA es 2000 ft en todo el círculo</b> de 25 NM: el terreno es plano.' ],
        preguntas: [
          { p: '¿Qué variación usa esta carta?', o: ['2° W', '2° E', '4° E', '6° E'], ok: 0,
            e: 'VAR 2° W. En la península de Yucatán la variación es oeste.' },
          { p: '¿Cuál es la MSA?', o: ['2000 ft en todos los sectores', '3000 ft', '1400 ft', 'Depende del sector'], ok: 0,
            e: 'Un solo círculo de 25 NM alrededor de CUN: 2000 ft.' } ] },
      { id: 'entrada', titulo: 'Planta: entrada y viraje', zona: 'planta', capas: ['entrada', 'ayuda'],
        texto: [
          'IAF sobre el <b>VOR CUN a 3000</b>. Te alejas por el <b>radial 327 CUN</b> hasta <b>D-9.52 CUN</b> (que también es D-9 NCP), bajando a <b>2000</b>.',
          'Viras <b>a la izquierda</b>, dentro de <b>11 NM</b>, para quedar en el <b>radial 305 NCP</b> con curso 125°. Si llegas del noroeste, el IF es D-11 NCP.',
          'La espera de entrada está sobre CUN: acercamiento 305°, virajes a la izquierda, 3000 ft.' ],
        preguntas: [
          { p: '¿Por qué radial te alejas del VOR CUN?', o: ['R-327 CUN', 'R-305 NCP', 'R-043 CUN', 'R-125 CUN'], ok: 0,
            e: 'El alejamiento es el R-327 CUN. El R-305 NCP es la final y el R-043 CUN la frustrada.' },
          { p: 'Al terminar el alejamiento, ¿cómo viras?', o: ['A la izquierda, dentro de 11 NM', 'A la derecha, dentro de 11 NM', 'A la izquierda, dentro de 14 NM', 'A la derecha, dentro de 9 NM'], ok: 0,
            e: 'El perfil dice «11 NM IZQ/LEFT».' } ] },
      { id: 'final', titulo: 'Planta: la aproximación final', zona: 'planta', capas: ['final', 'ayuda', 'frustrada'],
        texto: [
          'En <b>D-9 NCP</b> puedes bajar a <b>1400</b>. El <b>FAF es D-6 NCP</b>: desde ahí bajas con <b>5.2 %</b> a la <b>MDA 460</b>.',
          'El <b>MAPt es D-2 NCP</b>, un cuarto de milla antes del umbral. Todas las distancias de la final son del <b>DME NCP</b>, no del CUN.' ],
        preguntas: [
          { p: '¿Dónde está el MAPt?', o: ['En D-2 NCP', 'Sobre el VOR CUN', 'Sobre el VOR NCP', 'En D-6 NCP'], ok: 0,
            e: 'MAPt D-2 NCP. Si ahí no ves la pista, inicias la frustrada.' },
          { p: 'En la final, el DME marca 6.0. ¿De qué VOR debe ser esa lectura para estar en el FAF?', o: ['Del NCP', 'Del CUN', 'De cualquiera', 'Del localizador'], ok: 0,
            e: 'El FAF es D-6 NCP. Si tienes sintonizado el CUN, la distancia es otra.' } ] },
      { id: 'perfil', titulo: 'El perfil', zona: 'perfil', capas: ['perfil'],
        texto: [
          'Alturas sobre el <b>umbral 12L (22 ft)</b>. Del FAF bajas con <b>5.2 %</b>: a 100 kt son <b>522 ft/min</b>.',
          'Compruébalo con la tabla del DME NCP: 6 → 1400, 5 → 1090, 4 → 770, 3 → 460.',
          'Haz la cuenta de los tiempos: a 100 kt, 2:24 son <b>4 NM</b>, justo del FAF (D-6) al MAPt (D-2). El encabezado de la tabla dice FAF-THR 4.24, pero el tiempo te lleva al MAPt.' ],
        preguntas: [
          { p: 'A 100 kt sobre el suelo, ¿qué régimen usas desde el FAF?', o: ['522 ft/min', '418 ft/min', '626 ft/min', '500 ft/min'], ok: 0,
            e: 'La tabla da 522 ft/min a 100 kt.' },
          { p: 'El DME NCP marca 4. ¿Altitud mínima?', o: ['770 ft', '1090 ft', '460 ft', '1400 ft'], ok: 0,
            e: 'Tabla de altitud según distancia: 4 NM → 770 (748).' } ] },
      { id: 'minimos', titulo: 'Los mínimos', zona: 'minimos', capas: ['minimos'],
        texto: [
          'Directo: <b>MDA 460 ft (438)</b>. Visibilidad: A y B, <b>1 SM</b>; C, 1 1/4 SM; D, 1 1/2 SM.',
          'Circulando: A y B, 480 (458) y 1 SM; C, 580 (558) y 1 1/2 SM; D, 580 (558) y 2 SM.',
          'La carta marca <b>«CNL SECTOR S RWY 12L/30R»</b>: CNL quiere decir cancelado, así que <b>no se circula al sur</b> de esas pistas.' ],
        preguntas: [
          { p: 'Categoría A, directo a la 12L. ¿MDA y visibilidad?', o: ['460 ft y 1 SM (1600 m)', '480 ft y 1 SM', '460 ft y 1 1/4 SM', '438 ft y 1 SM'], ok: 0,
            e: 'Directo: MDA 460 (438); A y B, 1 SM (1600 m). 438 es la altura, no la altitud.' },
          { p: '¿Dónde no puedes circular?', o: ['Al sur de las pistas 12L/30R', 'Al norte de las pistas', 'Sobre el mar', 'En ningún lado: está prohibido circular'], ok: 0,
            e: '«CNL SECTOR S»: el sector sur está cancelado para circular.' } ] },
      { id: 'briefing', titulo: 'Tu briefing en 60 segundos', zona: 'todo', capas: ['todo'], briefing: true,
        texto: ['Así se resume la carta antes de volarla, en voz alta y siempre en el mismo orden. Léelo y luego intenta decirlo sin mirar.'],
        preguntas: [
          { p: '¿Qué VOR usas para la frustrada?', o: ['El CUN, radial 043', 'El NCP, radial 305', 'El NCP, radial 125', 'Ninguno: es por GPS'], ok: 0,
            e: 'La frustrada va por el R-043 CUN hasta la espera D-13/17 CUN.' } ] },
    ],
  };

  // =====================================================================================
  // GUADALAJARA · RNP RWY 11R (LNAV/VNAV y LNAV)
  // =====================================================================================
  const P_GLR = {
    DATSO: [gms(20, 33, 16.9, 'N'), gms(103, 36, 28.6, 'W')], DULNO: [gms(20, 42, 26.9, 'N'), gms(103, 32, 8.1, 'W')],
    OLAVA: [gms(20, 39, 54.5, 'N'), gms(103, 39, 10.6, 'W')], GL620: [gms(20, 37, 51.9, 'N'), gms(103, 34, 18.4, 'W')],
    GL621: [gms(20, 35, 53.2, 'N'), gms(103, 29, 34.6, 'W')], GL622: [gms(20, 34, 39.8, 'N'), gms(103, 26, 39.4, 'W')],
    GL623: [gms(20, 33, 26.3, 'N'), gms(103, 23, 44.1, 'W')], RW11R: [gms(20, 31, 43.6, 'N'), gms(103, 19, 39.7, 'W')],
    RW29L: [gms(20, 30, 50.7, 'N'), gms(103, 17, 33.6, 'W')], GL640: [gms(20, 18, 27.6, 'N'), gms(103, 8, 33.3, 'W')],
    GL532: [gms(20, 13, 20.6, 'N'), gms(103, 13, 56.4, 'W')], GL641: [gms(20, 17, 3.9, 'N'), gms(103, 27, 6.1, 'W')],
  };
  const llg = (id) => ({ lat: P_GLR[id][0], lon: P_GLR[id][1] });
  const MMGL_RNP = {
    ...MMGL,
    id: 'MMGL-RNP-11R',
    titulo: 'Guadalajara · RNP RWY 11R',
    procedimiento: 'RNP RWY 11R',
    tipo: 'RNP',
    fuente: {
      carta: 'PIA de México, AD 2 MMGL IAC-5 (RNP RWY 11R)',
      airac: 'AMDT AIRAC 06/25',
      fechaCarta: '12-JUN-2025',
      datosAeropuerto: 'PIA de México, MMGL-IAC-5-1 y 5-2 (tabla de codificación y coordenadas, AMDT AIRAC 07/24) y AD 2-MMGL-2 (AD 2.12)',
      editor: 'SICT · AFAC · SENEAM',
    },
    radioayudas: [{ ...MMGL.radioayudas[0], caja: { dx: -230, dy: 30 } }],
    // Sin DME en esta aproximación: el panel muestra la distancia GNSS al umbral (RW11R).
    dme: { id: 'RW11R', etiqueta: 'Dist. RW11R', ...llg('RW11R') },
    refAlturas: { nombre: 'umbral 11R', elevPies: 5010 },
    notas: [
      { es: 'GNSS requerido. Especificación de navegación: RNP APCH.' },
      { es: 'LNAV/VNAV: operación con temperatura del aeródromo de mínimo 0 °C y máximo 51 °C.' } ],
    frustrada: { es: 'Ascienda en curso 108° hasta RW29L, y prosiga en aproximación frustrada hasta DATSO y continúe de acuerdo a instrucciones del ATC.' },
    puntos: {
      OLAVA: { ...llg('OLAVA'), nombre: 'OLAVA', etiqueta: 'IAF OLAVA', rol: 'IAF (oeste, en línea con la pista)', simbolo: 'rnav', altPies: 11000, altTipo: 'exacta', velMax: 190 },
      DULNO: { ...llg('DULNO'), nombre: 'DULNO', etiqueta: 'IAF DULNO', rol: 'IAF (norte)', simbolo: 'rnav', altPies: 11000, altTipo: 'exacta', velMax: 190 },
      DATSO: { ...llg('DATSO'), nombre: 'DATSO', etiqueta: 'IAF DATSO', rol: 'IAF (sur) y fin de la frustrada', simbolo: 'rnav', altPies: 11000, altTipo: 'exacta', velMax: 190 },
      GL620: { ...llg('GL620'), nombre: 'GL620', etiqueta: 'IF GL620', rol: 'Fijo de aproximación intermedia', simbolo: 'rnav', altPies: 9400, altTipo: 'min' },
      GL621: { ...llg('GL621'), nombre: 'GL621', etiqueta: 'GL621', rol: 'Escalón', simbolo: 'rnav', altPies: 8200, altTipo: 'min', rot: { dx: 4, dy: 26, a: 'start' } },
      GL622: { ...llg('GL622'), nombre: 'GL622', etiqueta: 'GL622', rol: 'Escalón', simbolo: 'rnav', altPies: 7300, altTipo: 'min', rot: { dx: 4, dy: 26, a: 'start' } },
      GL623: { ...llg('GL623'), nombre: 'GL623', etiqueta: 'FAF GL623', rol: 'Fijo de aproximación final', simbolo: 'faf', altPies: 6400, altTipo: 'min', velMax: 160, rot: { dx: 14, dy: -22, a: 'start' } },
      RW11R: { ...llg('RW11R'), nombre: 'RW11R', etiqueta: 'MAPt RW11R', rol: 'Punto de aproximación frustrada (LNAV)', simbolo: 'rnav-sobre', altPies: null, rot: { dx: -14, dy: 30, a: 'end' } },
      RW29L: { ...llg('RW29L'), nombre: 'RW29L', etiqueta: 'RW29L', rol: 'Frustrada', simbolo: 'rnav', altPies: null },
      GL640: { ...llg('GL640'), nombre: 'GL640', etiqueta: 'GL640', rol: 'Frustrada', simbolo: 'rnav', altPies: null },
      GL532: { ...llg('GL532'), nombre: 'GL532', etiqueta: 'GL532', rol: 'Frustrada', simbolo: 'rnav', altPies: null },
      GL641: { ...llg('GL641'), nombre: 'GL641', etiqueta: 'GL641', rol: 'Frustrada', simbolo: 'rnav', altPies: null },
    },
    etiquetas3D: ['OLAVA', 'GL620', 'GL621', 'GL622', 'GL623'],
    ruta: [
      { de: 'OLAVA', a: 'GL620', tipo: 'recta', perfil: 'temprano', fase: 'Inicial: OLAVA → GL620', rotulo: '108° · 5', rotuloDy: 22 },
      { de: 'GL620', a: 'GL621', tipo: 'recta', perfil: 'temprano', fase: 'Intermedia: baja a 8200', capa: 'final' },
      { de: 'GL621', a: 'GL622', tipo: 'recta', perfil: 'temprano', fase: 'Intermedia: baja a 7300', capa: 'final' },
      { de: 'GL622', a: 'GL623', tipo: 'recta', perfil: 'temprano', fase: 'Intermedia: baja a 6400', capa: 'final' },
    ],
    rutaAlterna: [{ de: 'DULNO', a: 'GL620', rotulo: '198° · 5' }, { de: 'DATSO', a: 'GL620', rotulo: '018° · 5' }],
    final: {
      tipo: 'RNP', desde: 'GL623', cursoMag: 108, gpGrados: 3.0, tchPies: 60, gradiente: 5.2,
      decision: { tipo: 'DA', altPies: 5300, alturaPies: 290, nombre: 'LNAV/VNAV' },
      mdaLnav: { altPies: 5460, alturaPies: 450 },
      mapt: 'RW11R',
    },
    esperaATC: { altPies: 11000 },
    frustradaRuta: { puntos: ['RW29L', 'GL640', 'GL532', 'GL641', 'DATSO'], ascenso: 2.5, altMaxPies: 11000, espera: null,
      rotulos: ['108°', '140°', '219°', '281°', '325°'],
      fases: ['Frustrada: curso 108° hasta RW29L', 'Frustrada: 140° a GL640', 'Frustrada: 219° a GL532', 'Frustrada: 281° a GL641', 'Frustrada: 325° a DATSO'] },
    esperas: [],
    vista: { auto: true },
    perfil: {
      eje: 'umbral', ejeTexto: 'NM al umbral 11R', x0: 16.2, x1: -2.6, alt0: 4800, alt1: 10100,
      umbralX: 0, finPistaX: -2.16,
      escalones: [[16.2, 15.1, 9400], [15.1, 10.2, 8200], [10.2, 7.2, 7300], [7.2, 4.2, 6400]],
      etiquetas: [
        { x: 15.4, alt: 9400, texto: '9400 (4390)', arriba: true },
        { x: 11.2, alt: 8200, texto: '8200 (3190)', arriba: true },
        { x: 8.2, alt: 7300, texto: '7300 (2290)', arriba: true },
        { x: 5.3, alt: 6400, texto: '6400 (1390)', arriba: true },
        { x: 2.6, alt: 6050, texto: 'VPA 3.0° · 108°', oro: true, arriba: true },
        { x: 1.3, alt: 5300, texto: 'DA 5300 (290)', fuerte: true, arriba: false },
        { x: -1.3, alt: 5010, texto: 'THR 5010 · TCH 60', abajo: true },
      ],
      verticales: [{ x: 15.1, texto: 'IF GL620' }, { x: 10.2, texto: 'GL621' }, { x: 7.2, texto: 'GL622' }, { x: 4.2, texto: 'FAF GL623', fuerte: true }, { x: 0.72, texto: 'DA LNAV/VNAV', a: 'end', dx: -4, fila: 2 }, { x: 0, texto: 'MAPt RW11R', fuerte: true, a: 'start', dx: 4 }],
    },
    tablaDescenso: {
      titulo: 'DESCENSO FAF-THR 4.2 NM · 5.2 %', filaTiempo: 'min:s (FAF-THR)',
      gradiente: 5.2, gpGrados: 3.0, distanciaNM: 4.2,
      filas: [
        { gs: 80, ftMin: 423, tiempo: '3:09' }, { gs: 100, ftMin: 529, tiempo: '2:31' }, { gs: 120, ftMin: 635, tiempo: '2:06' },
        { gs: 140, ftMin: 741, tiempo: '1:48' }, { gs: 160, ftMin: 847, tiempo: '1:35' }, { gs: 180, ftMin: 953, tiempo: '1:24' },
        { gs: 200, ftMin: 1059, tiempo: '1:16' } ],
    },
    altitudSegunDistancia: { titulo: 'ALTITUD SEGÚN DISTANCIA (LNAV)', filas: [
      { nm: 4, altPies: 6340, alturaPies: 1330 }, { nm: 3, altPies: 6020, alturaPies: 1010 }, { nm: 2, altPies: 5700, alturaPies: 690 }], nota: '' },
    minimos: {
      columnas: [
        { titulo: 'LNAV/VNAV COMPLETO', valor: 'DA 5300 (290)', altPies: 5300, alturaPies: 290, ref: 'umbral' },
        { titulo: 'LNAV/VNAV SIN SALS', valor: 'DA 5300 (290)', altPies: 5300, alturaPies: 290, ref: 'umbral' },
        { titulo: 'LNAV COMPLETO', valor: 'MDA 5460 (450)', altPies: 5460, alturaPies: 450, ref: 'umbral' },
        { titulo: 'LNAV SIN SALS', valor: 'MDA 5460 (450)', altPies: 5460, alturaPies: 450, ref: 'umbral' },
        { titulo: 'CIRCULANDO', valor: 'MDA (altura) · VIS', ref: 'aerodromo' },
      ],
      filas: [
        { cat: 'A', celdas: ['1/2 SM (800 m)', '1 SM (1600 m)', '1/2 SM (800 m)', '1 SM (1600 m)', '5540 (527) · 1 SM'] },
        { cat: 'B', celdas: ['1/2 SM (800 m)', '1 SM (1600 m)', '1/2 SM (800 m)', '1 SM (1600 m)', '5780 (767) · 1 SM'] },
        { cat: 'C', celdas: ['1/2 SM (800 m)', '1 SM (1600 m)', '7/8 SM (1400 m)', '1 3/8 SM (2100 m)', '6490 (1477) · 3 SM'] },
        { cat: 'D', celdas: ['1/2 SM (800 m)', '1 SM (1600 m)', '7/8 SM (1400 m)', '1 3/8 SM (2100 m)', '6510 (1497) · 3 SM'] },
      ],
      circulando: MMGL.minimos.circulando,
    },
    briefing: [
      ['Procedimiento', 'MMGL RNP RWY 11R, AMDT AIRAC 06/25'],
      ['Requisitos', 'GNSS · RNP APCH · LNAV/VNAV solo entre 0 °C y 51 °C'],
      ['Frecuencias', 'ATIS 127.9 · Aproximación 119.3, 120.8 o 128.9 · Torre 118.1 · Superficie 121.9'],
      ['Entrada', 'IAF OLAVA, DULNO o DATSO a 11000, máx. 190 kt · IF GL620 a 9400 o más'],
      ['Intermedia', 'Curso 108°: GL621 a 8200 · GL622 a 7300 · FAF GL623 a 6400 (máx. 160 kt)'],
      ['Final', 'VPA 3.0°, TCH 60 ft, 4.2 NM del FAF al umbral'],
      ['Mínimos', 'LNAV/VNAV: DA 5300 ft (290) · LNAV: MDA 5460 ft (450) · umbral 5010 ft'],
      ['MAPt', 'RW11R (LNAV); con LNAV/VNAV la frustrada se inicia en la DA'],
      ['Frustrada', 'Curso 108° hasta RW29L, GL640, GL532, GL641 y DATSO'],
      ['MSA', '9900 ft · 11700 ft en el sector sur (155° a 245°)'],
    ],
    pasos: [
      { id: 'inicio', titulo: 'Qué es esta carta', zona: 'todo', capas: ['todo'],
        texto: [
          'Es la <b>RNP RWY 11R</b> de Guadalajara: una aproximación <b>por satélite (GNSS)</b>. No usa VOR ni ILS: toda la trayectoria está definida por puntos de recorrido con coordenadas.',
          'La misma carta trae dos formas de volarla: <b>LNAV/VNAV</b>, con guía lateral y vertical (la vertical la calcula el sistema con el altímetro barométrico) y que termina en una <b>DA</b>; y <b>LNAV</b>, solo con guía lateral, que termina en una <b>MDA</b>.',
          'Es la misma pista que la ILS Z 11R: compáralas y verás que la DA de la RNP (5300) es más alta que la del ILS (5210).' ],
        preguntas: [
          { p: '¿Qué necesitas a bordo para volar esta aproximación?', o: ['Un sistema GNSS aprobado para RNP APCH', 'Un receptor de ILS', 'Un ADF', 'Solo el VOR GDL'], ok: 0,
            e: 'La nota dice GNSS requerido y la especificación es RNP APCH. Sin GNSS no hay aproximación.' } ] },
      { id: 'encabezado', titulo: 'Encabezado y frecuencias', zona: 'encabezado', capas: ['encabezado'],
        texto: [
          'Las frecuencias son las mismas de la ILS: <b>ATIS 127.9</b>, Aproximación (119.3, 120.8 o 128.9), <b>Torre 118.1</b>, Superficie 121.9 y emergencia 121.5.',
          'Aquí las alturas entre paréntesis son <b>sobre el umbral 11R (5010 ft)</b>.' ],
        preguntas: [
          { p: '¿Cuál es la primera frecuencia que escuchas al llegar?', o: ['El ATIS, 127.9', 'Torre, 118.1', 'Superficie, 121.9', 'Emergencia, 121.5'], ok: 0,
            e: 'El ATIS te da pista en uso, viento y QNH antes de llamar a aproximación.' } ] },
      { id: 'notas', titulo: 'Notas y aproximación frustrada', zona: 'notas', capas: ['notas', 'frustrada'],
        texto: [
          'Dos notas clave: <b>GNSS requerido</b>, y el <b>LNAV/VNAV solo se puede usar con temperatura de 0 °C a 51 °C</b>.',
          '¿Por qué la temperatura? La senda vertical sale del altímetro barométrico. Con mucho frío, el avión va <b>más bajo</b> de lo que marca el altímetro, y la senda real queda por debajo de la publicada. Por eso hay un límite: fuera de él vuelas la LNAV.',
          'Frustrada: <b>curso 108° hasta RW29L</b> y luego por GL640, GL532 y GL641 hasta <b>DATSO</b>.' ],
        preguntas: [
          { p: 'En el aeródromo hay −3 °C. ¿Qué puedes volar?', o: ['Solo LNAV, con su MDA', 'LNAV/VNAV con su DA', 'Las dos, sin restricción', 'Ninguna: está prohibido aproximar con frío'], ok: 0,
            e: 'El LNAV/VNAV va de 0 °C a 51 °C. Con −3 °C vuelas la LNAV (MDA 5460).' },
          { p: '¿Por qué el frío afecta la senda vertical barométrica?', o: ['Porque con frío el avión va más bajo de lo que marca el altímetro', 'Porque el GPS deja de funcionar', 'Porque el frío acelera el avión', 'No la afecta'], ok: 0,
            e: 'El aire frío es más denso: la altitud verdadera queda por debajo de la indicada, y la senda barométrica también.' } ] },
      { id: 'ayuda', titulo: 'Planta: puntos de recorrido y MSA', zona: 'planta', capas: ['ayuda', 'msa'],
        texto: [
          'No hay radioayuda en la final: los puntos (GL620, GL621, GL622, GL623) son <b>coordenadas</b> que el GNSS conoce. El VOR GDL solo sirve de centro para la MSA.',
          'La <b>MSA</b> es la misma: <b>9900 ft</b>, y <b>11700 ft</b> en el sector sur.' ],
        preguntas: [
          { p: '¿Qué define la posición de GL621?', o: ['Sus coordenadas, que lee el GNSS', 'Un radial del VOR GDL', 'Una marcación del ADF', 'La distancia DME del ILS'], ok: 0,
            e: 'En una RNP los puntos son coordenadas (latitud y longitud) publicadas en la tabla de la carta.' } ] },
      { id: 'entrada', titulo: 'Planta: los tres IAF', zona: 'planta', capas: ['entrada', 'ayuda'],
        texto: [
          'Hay <b>tres IAF</b>: <b>OLAVA</b> (en línea con la pista), <b>DULNO</b> (norte) y <b>DATSO</b> (sur). Los tres a <b>11000 ft exactos</b> y <b>máximo 190 kt</b>.',
          'Los tres llegan al <b>IF GL620</b> (9400 o más). Así, entres por donde entres, no necesitas viraje de inversión. A esta forma se le llama «T» o «Y».' ],
        preguntas: [
          { p: 'Vienes del norte. ¿Por qué IAF entras?', o: ['Por DULNO, rumbo 198° a GL620', 'Por OLAVA, rumbo 108°', 'Por DATSO, rumbo 018°', 'Por el VOR GDL'], ok: 0,
            e: 'DULNO es el IAF norte: 198° por 5 NM hasta GL620.' },
          { p: '¿A qué altitud y velocidad cruzas cualquiera de los IAF?', o: ['11000 ft exactos y máximo 190 kt', '9400 ft o más y 160 kt', '11000 ft o más y 210 kt', '12500 ft y 250 kt'], ok: 0,
            e: 'La tabla de codificación marca @11000 y −190 kt en los tres IAF.' } ] },
      { id: 'final', titulo: 'Planta: intermedia y final', zona: 'planta', capas: ['final', 'ayuda', 'frustrada'],
        texto: [
          'Curso <b>108°</b> todo el tiempo: <b>GL621</b> 8200, <b>GL622</b> 7300 y el <b>FAF GL623</b> a 6400, con <b>máximo 160 kt</b>.',
          'Desde el FAF sigues la senda de <b>3.0°</b>. Con LNAV/VNAV decides en la <b>DA 5300</b>. Con LNAV bajas a la <b>MDA 5460</b> y el MAPt es <b>RW11R</b>, el umbral.' ],
        preguntas: [
          { p: '¿Cuál es la velocidad máxima en el FAF GL623?', o: ['160 kt', '190 kt', '180 kt', '210 kt'], ok: 0,
            e: 'La tabla de codificación marca −160 kt en GL623.' },
          { p: 'Con LNAV (sin guía vertical), ¿dónde está el MAPt?', o: ['En RW11R, el umbral', 'En GL623', 'En la DA', 'Sobre el VOR GDL'], ok: 0,
            e: 'MAPt RW11R. Con LNAV/VNAV la frustrada se inicia antes, en la DA.' } ] },
      { id: 'perfil', titulo: 'El perfil', zona: 'perfil', capas: ['perfil'],
        texto: [
          'Alturas sobre el <b>umbral 11R (5010)</b>. El ángulo de la senda (<b>VPA</b>) es <b>3.0°</b> y cruza el umbral a <b>60 ft</b> (TCH), los dos de la tabla de codificación.',
          'Del FAF al umbral son <b>4.2 NM</b>. A 120 kt bajas <b>635 ft/min</b>. Con LNAV compruebas con la tabla: 4 NM → 6340, 3 NM → 6020, 2 NM → 5700.' ],
        preguntas: [
          { p: '¿Qué es el VPA?', o: ['El ángulo de la senda vertical publicada', 'La velocidad de aproximación', 'La visibilidad mínima', 'El punto de aproximación frustrada'], ok: 0,
            e: 'Vertical Path Angle: aquí 3.0°, con TCH de 60 ft.' },
          { p: 'Vuelas LNAV y estás a 3 NM del umbral. ¿Altitud mínima?', o: ['6020 ft', '6340 ft', '5700 ft', '5460 ft'], ok: 0,
            e: 'Tabla de altitud según distancia: 3 NM → 6020 (1010).' } ] },
      { id: 'minimos', titulo: 'Los mínimos', zona: 'minimos', capas: ['minimos'],
        texto: [
          '<b>LNAV/VNAV</b>: DA 5300 (290). Visibilidad <b>1/2 SM (800 m)</b>; sin luces de aproximación, 1 SM (1600 m).',
          '<b>LNAV</b>: MDA 5460 (450). A y B, 1/2 SM; C y D, 7/8 SM (1400 m). Sin luces: A y B, 1 SM; C y D, 1 3/8 SM (2100 m).',
          'Circular es igual que en la ILS: A 5540, B 5780, C 6490 y D 6510.' ],
        preguntas: [
          { p: 'Categoría A con LNAV/VNAV y todas las luces. ¿Mínimos?', o: ['DA 5300 ft y 1/2 SM (800 m)', 'MDA 5460 ft y 1/2 SM', 'DA 5210 ft y 1/2 SM', 'DA 5300 ft y 1 SM'], ok: 0,
            e: 'LNAV/VNAV completo: DA 5300 (290), 1/2 SM. 5210 es la DA de la ILS.' },
          { p: 'Categoría C con LNAV y luces fuera de servicio. ¿Visibilidad?', o: ['1 3/8 SM (2100 m)', '7/8 SM (1400 m)', '1 SM (1600 m)', '1/2 SM (800 m)'], ok: 0,
            e: 'LNAV sin SALS, C y D: 1 3/8 SM (2100 m).' } ] },
      { id: 'briefing', titulo: 'Tu briefing en 60 segundos', zona: 'todo', capas: ['todo'], briefing: true,
        texto: ['Así se resume la carta antes de volarla, en voz alta y siempre en el mismo orden. Léelo y luego intenta decirlo sin mirar.'],
        preguntas: [
          { p: '¿Dónde termina la frustrada publicada?', o: ['En DATSO', 'En RW29L', 'En el VOR GDL', 'En GL620'], ok: 0,
            e: 'La frustrada va por RW29L, GL640, GL532 y GL641 hasta DATSO, y luego lo que diga el control.' } ] },
    ],
  };

  const CARTAS = [MMPB, MMMX, MMGL, MMGL_RNP, MMUN];
  const api = { CARTAS, gms };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  raiz.AIrCartasDatos = api;
})(typeof window !== 'undefined' ? window : globalThis);
