/*
 * banco_preguntas.js — Banco de preguntas del simulador de examen (#/examen).
 *
 * IMPORTANTE: son preguntas ORIGINALES de AIrborne Academy, escritas para practicar los temas de los
 * exámenes teóricos. NO son reactivos oficiales de la AFAC ni están copiadas de ningún manual o app.
 * Cada una trae su explicación y la referencia donde el alumno puede estudiar el tema.
 *
 * Formato de cada pregunta (para agregar más, copia una y cambia los datos):
 *   id:   identificador único: materia-número ('met-001'). NUNCA reutilices un id: el repaso del alumno se guarda por id.
 *   mat:  materia (ver MATERIAS abajo).
 *   lic:  licencias para las que aplica: 'PP' piloto privado, 'PC' piloto comercial, 'OOA' oficial de operaciones.
 *   p:    la pregunta.
 *   o:    opciones (3 o 4). La app las revuelve al mostrarlas.
 *   c:    índice de la opción correcta dentro de `o` (0 = la primera).
 *   e:    explicación: por qué es la correcta (y, si ayuda, por qué las otras no).
 *   ref:  dónde estudiarlo.
 */
(function (raiz) {
  'use strict';

  const MATERIAS = {
    reg: 'Reglamentación y derecho aéreo',
    meteo: 'Meteorología',
    nav: 'Navegación',
    aero: 'Aerodinámica y principios de vuelo',
    sist: 'Motores y sistemas',
    inst: 'Instrumentos de vuelo',
    perf: 'Performance, peso y balance',
    fh: 'Factores humanos',
    com: 'Comunicaciones y servicios de tránsito aéreo',
    desp: 'Despacho de vuelo',
  };
  const TODAS = ['PP', 'PC', 'OOA'];
  const PILOTO = ['PP', 'PC'];

  // VERSIÓN WEB: las preguntas llegan del servidor (contenido.js).
  const PREGUNTAS = [];

  const datos = { MATERIAS, PREGUNTAS };
  if (typeof module !== 'undefined') module.exports = datos;
  raiz.AIrBanco = datos;
})(typeof window !== 'undefined' ? window : globalThis);
