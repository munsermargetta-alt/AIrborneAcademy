/*
 * contenido.js — Pide el contenido Pro al servidor, con los candados de AIrborne Academy.
 * ------------------------------------------------------------------------------------
 * Por qué existe:
 *   En la versión web, los Apuntes y el banco de preguntas NO viajan dentro de los archivos de la app.
 *   Se piden a Supabase tema por tema (obtener_tema) y por lotes (obtener_preguntas). El servidor revisa:
 *   sesión, acceso (beta o suscripción), dispositivo registrado (máximo 2) y ritmo humano de estudio.
 *
 * Qué hace este archivo:
 *   1. Huella del dispositivo: un id al azar que se guarda en este navegador (no identifica a la persona).
 *   2. Llamadas a las funciones del servidor con la sesión del alumno (la de cuenta.js).
 *   3. Traduce los códigos del servidor (PAUSA_120, LIMITE_HORA…) a mensajes claros.
 *   4. Marca de agua: cada tema se muestra con el correo del alumno y un código de entrega.
 *   5. Lo recibido vive solo en memoria mientras la pestaña está abierta (no se guarda en el dispositivo).
 *
 * Modo: si los Apuntes ya traen el texto (versión de desarrollo o futura app nativa), no se usa el servidor.
 */
(function (raiz) {
  'use strict';

  /* ---------- Piezas puras (exportadas para pruebas) ---------- */

  // Mensaje para cada código que manda el servidor. Regresa { titulo, texto, accion }.
  function mensajeDeError(codigo) {
    const c = String(codigo || '');
    const pausa = /PAUSA_(\d+)/.exec(c);
    if (pausa) {
      const s = Number(pausa[1]);
      const espera = s >= 60 ? `${Math.ceil(s / 60)} min` : `${s} s`;
      return { titulo: '¿Sigues estudiando?', texto: `Has abierto muchos temas nuevos en pocos minutos. Tómate un respiro de ${espera} y seguimos. Los temas que ya abriste los puedes releer sin límite.`, accion: null, espera: s };
    }
    if (c.includes('SIN_SESION')) return { titulo: 'Inicia sesión', texto: 'Para leer los Apuntes y practicar necesitas tu cuenta de AIrborne Academy. Es gratis durante la beta.', accion: { texto: 'Entrar a mi cuenta', href: '#/cuenta' } };
    if (c.includes('SIN_ACCESO')) return { titulo: 'Contenido de AIrborne Pro', texto: 'Este contenido es parte de la suscripción. Puedes suscribirte desde Mi cuenta.', accion: { texto: 'Ir a Mi cuenta', href: '#/cuenta' } };
    if (c.includes('DISPOSITIVOS_LLENOS')) return { titulo: 'Ya usas tu cuenta en dos dispositivos', texto: 'Para usarla aquí, da de baja uno de tus dispositivos en Mi cuenta.', accion: { texto: 'Administrar dispositivos', href: '#/cuenta' } };
    if (c.includes('LIMITE_HORA')) return { titulo: 'Llegaste al límite de esta hora', texto: 'Para proteger el contenido, cada cuenta puede abrir un número de temas o preguntas nuevas por hora. En un rato puedes seguir; lo que ya abriste lo puedes releer.', accion: null };
    if (c.includes('LIMITE_DIA')) return { titulo: 'Llegaste al límite de hoy', texto: 'Ya abriste muchos temas nuevos hoy. Mañana sigues; lo que ya abriste lo puedes releer.', accion: null };
    if (c.includes('NO_EXISTE')) return { titulo: 'Tema no encontrado', texto: 'Ese tema no existe o cambió de lugar.', accion: { texto: 'Volver al índice', href: '#/apuntes' } };
    return { titulo: 'Sin conexión con AIrborne', texto: 'No pudimos traer el contenido. Revisa tu internet e intenta de nuevo.', accion: null };
  }

  // Describe el dispositivo de forma general, para que el alumno lo reconozca en su lista
  function describirDispositivo(ua) {
    const u = String(ua || '');
    const so = /iPhone/.test(u) ? 'iPhone' : /iPad/.test(u) ? 'iPad' : /Android/.test(u) ? 'Android' : /Windows/.test(u) ? 'Windows' : /Mac OS X/.test(u) ? 'Mac' : /Linux/.test(u) ? 'Linux' : 'Dispositivo';
    const nav = /Edg\//.test(u) ? 'Edge' : /OPR\//.test(u) ? 'Opera' : /Firefox\//.test(u) ? 'Firefox' : /CriOS|Chrome\//.test(u) ? 'Chrome' : /Safari\//.test(u) ? 'Safari' : 'navegador';
    return `${so} · ${nav}`;
  }

  // Escapa texto para meterlo en HTML
  const esc = (t) => String(t ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  // Marca de agua: fondo tenue repetido con el correo y el código, y un pie visible
  function marcaDeAgua(correo, codigo) {
    const texto = `${correo || ''} · ${codigo || ''}`;
    const svg = `<svg xmlns='http://www.w3.org/2000/svg' width='360' height='180'><text x='0' y='100' transform='rotate(-24 180 90)' font-family='sans-serif' font-size='13' fill='rgba(128,128,128,0.11)'>${esc(texto)}</text></svg>`;
    return {
      fondo: `url("data:image/svg+xml;utf8,${encodeURIComponent(svg)}")`,
      pie: `<p class="ap-marca">Copia de estudio personal de ${esc(correo)} · entrega ${esc(codigo)}. Prohibido compartirla o usarla en cursos.</p>`,
    };
  }

  const motor = { mensajeDeError, describirDispositivo, marcaDeAgua };
  if (typeof module !== 'undefined' && module.exports) module.exports = motor;
  raiz.AIrContenido = motor;
  if (typeof document === 'undefined') return;

  /* ---------- Navegador ---------- */
  const CFG = window.AIR_CONFIG || {};
  const memoria = { temas: new Map(), banco: null };   // solo vive mientras la pestaña está abierta

  function huella() {
    try {
      let h = localStorage.getItem('air_dispositivo');
      if (!h || h.length < 16) {
        h = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now()).replace(/-/g, '');
        localStorage.setItem('air_dispositivo', h);
      }
      return h;
    } catch (e) { return 'sin-almacenamiento-' + String(Date.now()); }
  }

  // Llama a una función del servidor (RPC) con la sesión del alumno
  async function rpc(nombre, cuerpo) {
    const s = window.AIrCuenta && window.AIrCuenta.sesion ? await window.AIrCuenta.sesion() : null;
    if (!s) throw new Error('SIN_SESION');
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/${nombre}`, {
      method: 'POST',
      headers: { apikey: CFG.supabasePublicable, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(cuerpo),
    });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.message || d.msg || 'ERROR');
    return d;
  }

  const comun = () => ({ p_huella: huella(), p_descripcion: describirDispositivo(navigator.userAgent) });

  // Un tema completo (con marca de agua). Si ya se pidió en esta pestaña, no se vuelve a pedir.
  async function tema(id) {
    if (memoria.temas.has(id)) return memoria.temas.get(id);
    const d = await rpc('obtener_tema', { p_tema: id, ...comun() });
    memoria.temas.set(id, d);
    return d;
  }

  // Todo el banco de preguntas, por materia (cada materia cabe en un lote de 50)
  async function banco(materias) {
    if (memoria.banco) return memoria.banco;
    const todas = [];
    for (const m of materias) {
      const lote = await rpc('obtener_preguntas', { p_materias: [m], p_cuantas: 50, ...comun() });
      todas.push(...lote);
    }
    memoria.banco = todas;
    return todas;
  }

  // Tarjeta de aviso con el mensaje que corresponde al error
  function tarjetaError(e) {
    const m = mensajeDeError(e && e.message);
    return `<div class="card ap-aviso"><h2>${esc(m.titulo)}</h2><p>${esc(m.texto)}</p>${m.accion ? `<p><a class="boton" href="${m.accion.href}">${esc(m.accion.texto)}</a></p>` : ''}</div>`;
  }

  Object.assign(motor, { huella, tema, banco, tarjetaError, memoria });
})(typeof window !== 'undefined' ? window : globalThis);
