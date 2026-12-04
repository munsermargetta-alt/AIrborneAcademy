/*
 * perfil.js — Reglas puras del perfil del alumno y de su lista de dispositivos.
 *
 * Aquí NO se dibuja nada ni se llama al servidor: solo se validan y se preparan datos.
 * Así se pueden probar sin navegador (pruebas_perfil.js) y cuenta.js solo pinta.
 *
 * El perfil vive en la tabla public.perfiles (SQL 010). Sus campos son limpios y portables,
 * pensados para poder mover la base de usuarios a Google Play o App Store el día de mañana:
 *   nombre_publico     alias o nombre (2 a 40 caracteres) que se muestra en el ranking
 *   usar_nombre_real   true si el alumno dice que ese nombre es el real
 *   licencia_objetivo  'PP' | 'PC' | 'OOA' | 'TMA'
 *   origen_registro    'web' (después 'android' o 'ios')
 *   canal              por dónde llegó (tiktok, youtube, instagram, landing…), si se sabe
 *   acepta_*_v / _en   versión y fecha de los términos y del aviso de privacidad aceptados
 *   acepta_ranking     permiso EXPRESO para aparecer en el ranking (nunca viene marcado)
 */
(function (raiz) {
  'use strict';

  // Versiones vigentes de los documentos legales (la fecha de "Última actualización" de cada página).
  // Si cambian los términos o el aviso, se sube la versión aquí y la app vuelve a pedir el consentimiento.
  const VERSIONES = { terminos: '2026-11-07', privacidad: '2026-11-25' };

  const LICENCIAS = {
    PP: 'Piloto privado',
    PC: 'Piloto comercial',
    OOA: 'Oficial de operaciones (despachador)',
    TMA: 'Técnico en mantenimiento',
  };

  // Canales que aceptamos guardar (cualquier otro valor se ignora: no guardamos texto libre de la URL)
  const CANALES = new Set(['tiktok', 'youtube', 'instagram', 'facebook', 'landing', 'whatsapp', 'escuela', 'otro']);

  // Limpia un nombre: quita espacios repetidos y caracteres de control.
  const limpiarNombre = (t) => String(t ?? '').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();

  /**
   * Valida lo que el alumno escribió en el formulario de perfil.
   * Devuelve { ok, errores: {campo: mensaje}, datos } donde datos ya va listo para la base de datos.
   * `ahora` se recibe como parámetro para que las pruebas sean exactas.
   */
  function validarPerfil(entrada, ahora = new Date()) {
    const e = entrada || {};
    const errores = {};
    const nombre = limpiarNombre(e.nombre);
    if (nombre.length < 2 || nombre.length > 40) errores.nombre = 'Escribe un nombre o alias de 2 a 40 caracteres.';
    else if (!/[\p{L}\p{N}]/u.test(nombre)) errores.nombre = 'El nombre debe tener al menos una letra o número.';
    else if (/[<>{}]|https?:|www\./i.test(nombre)) errores.nombre = 'El nombre no puede llevar enlaces ni símbolos < > { }.';

    if (!LICENCIAS[e.licencia]) errores.licencia = 'Elige la licencia que estás preparando.';
    if (e.aceptaTerminos !== true) errores.terminos = 'Para usar tu cuenta necesitas aceptar los términos y el aviso de privacidad.';

    const iso = ahora.toISOString();
    const datos = {
      nombre_publico: nombre,
      usar_nombre_real: e.esNombreReal === true,
      licencia_objetivo: LICENCIAS[e.licencia] ? e.licencia : null,
      origen_registro: 'web',
      canal: CANALES.has(e.canal) ? e.canal : null,
      acepta_terminos_v: VERSIONES.terminos,
      acepta_terminos_en: iso,
      acepta_privacidad_v: VERSIONES.privacidad,
      acepta_privacidad_en: iso,
      acepta_ranking: e.aceptaRanking === true,   // solo si lo marcó él mismo
    };
    return { ok: Object.keys(errores).length === 0, errores, datos };
  }

  // ¿Hay que (volver a) pedir el perfil? Sí si no existe, si le falta lo básico o si aceptó versiones viejas.
  function perfilPendiente(p) {
    if (!p) return true;
    if (!p.nombre_publico || !p.licencia_objetivo) return true;
    return p.acepta_terminos_v !== VERSIONES.terminos || p.acepta_privacidad_v !== VERSIONES.privacidad;
  }

  // Lee el canal de llegada de la dirección (?utm_source=tiktok o ?canal=youtube). Solo valores conocidos.
  function canalDesdeUrl(busqueda) {
    try {
      const p = new URLSearchParams(busqueda || '');
      const v = String(p.get('utm_source') || p.get('canal') || '').toLowerCase().trim();
      return CANALES.has(v) ? v : null;
    } catch (err) { return null; }
  }

  // "Hace 5 minutos", "ayer", "el 3 de diciembre"… para que el alumno reconozca sus dispositivos.
  function haceCuanto(iso, ahora = new Date()) {
    const t = new Date(iso);
    if (isNaN(t)) return '—';
    const min = Math.floor((ahora - t) / 60000);
    if (min < 2) return 'ahora mismo';
    if (min < 60) return `hace ${min} minutos`;
    const h = Math.floor(min / 60);
    if (h < 24) return h === 1 ? 'hace 1 hora' : `hace ${h} horas`;
    const d = Math.floor(h / 24);
    if (d === 1) return 'ayer';
    if (d < 7) return `hace ${d} días`;
    return 'el ' + t.toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: t.getFullYear() === ahora.getFullYear() ? undefined : 'numeric', timeZone: 'America/Mexico_City' });
  }

  /**
   * Ordena los dispositivos activos para mostrarlos: primero ESTE dispositivo, luego el más reciente.
   * Marca cuál es este (por su huella) y si se puede dar de baja (todos se pueden; el actual avisa).
   */
  function prepararDispositivos(lista, huellaActual, maximo) {
    const activos = (lista || []).filter((d) => d && d.activo !== false);
    const filas = activos.map((d) => ({
      id: d.id,
      nombre: d.descripcion || 'Dispositivo',
      esEste: !!huellaActual && d.huella === huellaActual,
      ultimoUso: d.ultimo_uso,
      primerUso: d.primer_uso,
    }));
    filas.sort((a, b) => (b.esEste - a.esEste) || (new Date(b.ultimoUso) - new Date(a.ultimoUso)));
    return { filas, usados: filas.length, maximo: maximo || 2, lleno: filas.length >= (maximo || 2) };
  }

  const motor = { VERSIONES, LICENCIAS, validarPerfil, perfilPendiente, canalDesdeUrl, haceCuanto, prepararDispositivos, limpiarNombre };
  if (typeof module !== 'undefined' && module.exports) module.exports = motor;
  raiz.AIrPerfil = motor;
})(typeof window !== 'undefined' ? window : globalThis);
