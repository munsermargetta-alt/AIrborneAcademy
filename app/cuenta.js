/*
 * cuenta.js — Mi cuenta y suscripción AIrborne Pro (#/cuenta).
 *
 * Qué hace:
 *   1. SESIÓN: el alumno entra con su correo. Le llega un código de acceso (6 a 10 dígitos, según Supabase) (o un enlace)
 *      de Supabase; sin contraseñas. La sesión se guarda en este dispositivo.
 *   2. SUSCRIBIRSE: elige mensual o anual, marca la casilla de cobro recurrente (nunca viene
 *      marcada) y pasa a la página segura de Mercado Pago (init_point) para autorizar.
 *      Modelo de Mercado Pago: suscripción sin plan, con pago pendiente ("without-plan-pending").
 *   3. MI CUENTA: muestra el estado (pending → pendiente, authorized → activa,
 *      paused → pausada, canceled → cancelada) y permite cancelar (siempre visible),
 *      pausar, aceptar el descuento de permanencia o reactivar (con confirmación expresa).
 *   4. PERFIL: al crear la cuenta pide nombre o alias, licencia que prepara y el consentimiento de
 *      términos y privacidad (con su versión). El ranking es opcional y nunca viene marcado.
 *   5. DISPOSITIVOS: muestra en qué dispositivos está abierta la cuenta (máximo 2) y permite
 *      dar de baja uno para liberar su lugar. Las reglas viven en perfil.js y en el SQL 010.
 *   6. INVITA A TUS COMPAÑEROS: el código de referido del alumno, para compartir por WhatsApp o copiar,
 *      y cuántos invitados lleva. Quien llega con un enlace ?ref=CODIGO lo trae ya escrito al suscribirse.
 *      Cada 2 compañeros que pagan = 1 mes gratis; solo meses, nunca dinero. Las reglas (descuento, meses gratis, tope) las decide el servidor: servicios/pagos-netlify/lib/referidos.mjs.
 *
 * Las decisiones de dinero (precio, montos, estados) las toma el servidor (servicios/pagos-netlify);
 * esta pantalla solo manda "mensual"/"anual" o la acción elegida.
 */
(function () {
  'use strict';
  const CFG = window.AIR_CONFIG || {};
  const $ = (s, el = document) => el.querySelector(s);
  const esc = (t) => String(t ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  // Fechas de cobro: Mercado Pago las fija en su propio horario (UTC−4), y al guardarlas
  // quedan en UTC. Si las mostráramos con la hora de México, un cobro del 1 de febrero
  // aparecería como "31 de enero". Por eso tomamos el día calendario en UTC, que es el
  // mismo día que Mercado Pago muestra en su comprobante.
  const fecha = (iso) => (iso ? new Date(iso).toLocaleDateString('es-MX', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' }) : '—');
  const pesos = (n) => '$' + Number(n).toLocaleString('es-MX', { minimumFractionDigits: Number.isInteger(Number(n)) ? 0 : 2, maximumFractionDigits: 2 }) + ' MXN';
  const PLANES = { mensual: { precio: 129, periodo: 'al mes' }, anual: { precio: 1190, periodo: 'al año' } }; // solo para mostrar; el servidor decide el cobro

  /* ---------- 1. Sesión (Supabase Auth por REST, sin librerías) ---------- */
  const CLAVE = 'air_sesion';
  const leerSesion = () => { try { return JSON.parse(localStorage.getItem(CLAVE) || 'null'); } catch (e) { return null; } };
  const guardarSesion = (s) => { try { s ? localStorage.setItem(CLAVE, JSON.stringify(s)) : localStorage.removeItem(CLAVE); } catch (e) { /* sin almacenamiento */ } };
  const sesionDesde = (d) => ({ access_token: d.access_token, refresh_token: d.refresh_token, expira: Date.now() + (Number(d.expires_in) || 3600) * 1000, email: (d.user && d.user.email) || d.email || null });

  async function auth(ruta, cuerpo) {
    const r = await fetch(`${CFG.supabaseUrl}/auth/v1/${ruta}`, { method: 'POST', headers: { apikey: CFG.supabasePublicable, 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.msg || d.error_description || 'No se pudo completar. Intenta de nuevo.');
    return d;
  }
  // El código solo se pide con un CAPTCHA resuelto: así nadie puede usar la app para bombardear
  // correos ajenos ni gastar nuestro límite de envíos. Supabase verifica el token con hCaptcha.
  const enviarCodigo = (email, captcha) => auth('otp', { email, create_user: true, gotrue_meta_security: { captcha_token: captcha } });

  /* ---------- CAPTCHA (hCaptcha) ----------
   * Se carga solo cuando el alumno abre "Entra a tu cuenta" (no pesa en el resto de la app).
   * Modo casi invisible: la mayoría de las personas solo marca la casilla; los sospechosos ven un reto.
   */
  let captchaListo = null;
  function cargarCaptcha() {
    if (window.hcaptcha) return Promise.resolve(window.hcaptcha);
    if (!captchaListo) captchaListo = new Promise((ok, mal) => {
      window.alCargarCaptcha = () => ok(window.hcaptcha);
      const sc = document.createElement('script');
      sc.src = 'https://js.hcaptcha.com/1/api.js?render=explicit&onload=alCargarCaptcha&hl=es';
      sc.async = true; sc.onerror = () => { captchaListo = null; mal(new Error('No se pudo cargar la verificación. Revisa tu conexión.')); };
      document.head.appendChild(sc);
    });
    return captchaListo;
  }
  async function verificarCodigo(email, token) { const d = await auth('verify', { type: 'email', email, token }); const s = sesionDesde(d); guardarSesion(s); return s; }
  // Devuelve una sesión vigente (la renueva si está por vencer) o null
  async function sesionVigente() {
    const s = leerSesion();
    if (!s) return null;
    if (s.expira - Date.now() > 60000) return s;
    try { const d = await auth('token?grant_type=refresh_token', { refresh_token: s.refresh_token }); const n = sesionDesde({ ...d, email: s.email }); guardarSesion(n); return n; }
    catch (e) { guardarSesion(null); return null; }
  }
  // Si el alumno llegó por el ENLACE del correo, Supabase deja la sesión en la dirección (#access_token=...).
  // Se lee aquí, antes de que el enrutador de la app vea esa dirección, y se manda a #/cuenta.
  (function capturarEnlace() {
    const h = location.hash || '';
    if (!/access_token=/.test(h)) return;
    const p = new URLSearchParams(h.replace(/^#\/?/, ''));
    if (p.get('access_token')) guardarSesion(sesionDesde({ access_token: p.get('access_token'), refresh_token: p.get('refresh_token'), expires_in: p.get('expires_in') }));
    history.replaceState(null, '', location.pathname + '#/cuenta');
  })();

  /* ---------- 2. Llamadas al servidor de pagos y a la base de datos ---------- */
  async function api(ruta, opciones = {}) {
    const s = await sesionVigente();
    if (!s) throw Object.assign(new Error('Inicia sesión otra vez.'), { codigo: 'sin_sesion' });
    const r = await fetch(`${CFG.pagosApi}${ruta}`, { ...opciones, headers: { Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' } });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.mensaje || 'No se pudo completar. Intenta de nuevo.'), { codigo: d.error });
    return d;
  }
  // Llamada directa a la base de datos (REST de Supabase) con la sesión del alumno.
  // Las reglas RLS hacen que solo pueda leer o escribir SUS propias filas.
  async function rest(ruta, opciones = {}) {
    const s = await sesionVigente();
    if (!s) throw Object.assign(new Error('Inicia sesión otra vez.'), { codigo: 'sin_sesion' });
    const r = await fetch(`${CFG.supabaseUrl}/rest/v1/${ruta}`, {
      ...opciones,
      headers: { apikey: CFG.supabasePublicable, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json', ...(opciones.headers || {}) },
    });
    if (!r.ok) throw new Error('No se pudo completar. Revisa tu conexión e intenta de nuevo.');
    const t = await r.text();
    return t ? JSON.parse(t) : null;
  }
  // El id del alumno viene dentro de su sesión (campo "sub" del token). Solo se lee; no se confía para permisos:
  // quien decide es la base de datos (RLS compara con auth.uid()).
  function idUsuario(s) {
    try { return JSON.parse(atob(s.access_token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/'))).sub; } catch (e) { return null; }
  }

  // Canal de llegada: si el alumno entró con ?utm_source=tiktok (o ?canal=…), se recuerda la PRIMERA vez
  (function recordarCanal() {
    const c = window.AIrPerfil && window.AIrPerfil.canalDesdeUrl(location.search);
    try { if (c && !localStorage.getItem('air_canal')) localStorage.setItem('air_canal', c); } catch (e) { /* sin almacenamiento */ }
  })();
  const canalGuardado = () => { try { return localStorage.getItem('air_canal'); } catch (e) { return null; } };

  // Código de invitación: si llegó con ?ref=CODIGO, se recuerda para escribirlo solo al suscribirse.
  // (Aquí solo se limpia el formato; si el código existe o no, lo revisa el servidor.)
  (function recordarInvitacion() {
    const ref = new URLSearchParams(location.search).get('ref');
    const limpio = ref && String(ref).toUpperCase().replace(/[^A-Z0-9-]/g, '').slice(0, 16);
    try { if (limpio && limpio.length >= 6) localStorage.setItem('air_ref', limpio); } catch (e) { /* sin almacenamiento */ }
  })();
  const invitacionGuardada = () => { try { return localStorage.getItem('air_ref') || ''; } catch (e) { return ''; } };

  async function guardarEncuesta(motivo, comentario) {
    const s = await sesionVigente(); if (!s || !motivo) return;
    // RLS: el alumno solo puede escribir SU encuesta (usuario_id lo pone la base de datos)
    await fetch(`${CFG.supabaseUrl}/rest/v1/encuestas_baja`, {
      method: 'POST', headers: { apikey: CFG.supabasePublicable, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ motivo, comentario: comentario ? comentario.slice(0, 1000) : null }),
    }).catch(() => {});
  }

  /* ---------- 3. Pantallas ---------- */
  const caja = () => $('#cuentaVista');
  const pintar = (html) => { caja().innerHTML = html; };
  const cargando = (t = 'Cargando…') => pintar(`<div class="card"><p class="nota" role="status">${esc(t)}</p></div>`);
  const fallo = (e) => `<div class="error" role="alert">${esc(e.message || e)}</div>`;

  function pantallaEntrar(email = '', paso = 'correo', aviso = '') {
    pintar(`<div class="card">
      <h2>Entra a tu cuenta</h2>
      <p class="nota">Sin contraseñas: te mandamos un código de acceso a tu correo.</p>
      ${aviso}
      <form id="fEntrar" onsubmit="return false">
        <div class="campo"><label for="cEmail">Correo</label><input id="cEmail" type="email" autocomplete="email" value="${esc(email)}" ${paso === 'codigo' ? 'readonly' : ''} required></div>
        ${paso === 'codigo' ? `<div class="campo"><label for="cCodigo">Código de acceso</label><input id="cCodigo" inputmode="numeric" autocomplete="one-time-code" maxlength="12" required></div>
          <p><button class="boton oro" id="bEntrar">Entrar</button> <button type="button" class="boton" id="bOtro">Usar otro correo</button></p>
          <p class="nota">¿Te llegó un enlace en lugar de código? Ábrelo desde este dispositivo y entrarás directo.</p>`
        : '<div class="campo" id="cCaptcha" aria-label="Verificación de seguridad"></div><p><button class="boton oro" id="bCodigo">Enviarme el código</button></p>'}
      </form></div>`);
    const correo = () => $('#cEmail').value.trim();
    let widget = null;
    if (paso === 'correo') {
      // Dibuja la casilla del CAPTCHA (cada token sirve una sola vez)
      cargarCaptcha().then((h) => { if ($('#cCaptcha')) widget = h.render('cCaptcha', { sitekey: CFG.hcaptchaSitio, theme: 'dark' }); })
        .catch((e) => { const c = $('#cCaptcha'); if (c) c.innerHTML = fallo(e); });
      $('#bCodigo').addEventListener('click', async (ev) => {
        if (!/^\S+@\S+\.\S+$/.test(correo())) return pantallaEntrar(correo(), 'correo', fallo('Escribe un correo válido.'));
        const token = (window.hcaptcha && widget !== null) ? window.hcaptcha.getResponse(widget) : '';
        if (!token) return $('#cCaptcha').insertAdjacentHTML('afterend', '<p class="error" role="alert">Marca la casilla de verificación para continuar.</p>');
        ev.target.disabled = true; ev.target.textContent = 'Enviando…';
        try { await enviarCodigo(correo(), token); pantallaEntrar(correo(), 'codigo', '<div class="ok">Te enviamos el código. Revisa también la carpeta de spam.</div>'); }
        catch (e) { pantallaEntrar(correo(), 'correo', fallo(e)); }
      });
    }
    if (paso === 'codigo') {
      $('#bOtro').addEventListener('click', () => pantallaEntrar('', 'correo'));
      $('#bEntrar').addEventListener('click', async (ev) => {
        ev.target.disabled = true; ev.target.textContent = 'Entrando…';
        try { await verificarCodigo(correo(), $('#cCodigo').value.replace(/\D/g, '')); cargar(); }   // solo dígitos: quita espacios si el alumno lo copió con espacios
        catch (e) { pantallaEntrar(correo(), 'codigo', fallo('El código no es válido o ya venció. Pide uno nuevo.')); }
      });
    }
  }

  // Elegir plan y continuar a Mercado Pago (el ÚNICO lugar de la app que crea una suscripción)
  function pantallaPlanes(aviso = '') {
    const op = (id, t, extra) => `<label class="plan"><input type="radio" name="plan" value="${id}" ${id === 'mensual' ? 'checked' : ''}>
      <span><b>${t}</b> · ${pesos(PLANES[id].precio)} ${PLANES[id].periodo}${extra ? `<br><span class="nota">${extra}</span>` : ''}</span></label>`;
    pintar(`<div class="card">
      <h2>AIrborne Academy Pro</h2>
      <p>Todas las herramientas Pro, el inglés RTARI, la bitácora, la hoja de carga y lo que vamos sumando. <b>Precio fundador:</b> lo conservas mientras tu suscripción siga activa o en pausa.</p>
      ${aviso}
      <form id="fPlan" onsubmit="return false">
        <fieldset class="campo"><legend>Elige tu plan</legend>${op('mensual', 'Mensual')}${op('anual', 'Anual', 'Equivale a 2.3 meses gratis')}</fieldset>
        <div class="campo"><label for="cCodigo">Código de invitación <span class="nota">(opcional)</span></label>
          <input id="cCodigo" autocomplete="off" autocapitalize="characters" spellcheck="false" maxlength="16" placeholder="Ej. RODRIGO-K7P2" value="${esc(invitacionGuardada())}">
          <p class="nota">Si un compañero te invitó, tu primer cobro lleva medio mes de descuento (en el plan mensual, pagas la mitad).</p></div>
        <label class="consent"><input type="checkbox" id="cConsent"><span>Autorizo el <b>cobro recurrente</b> de mi plan con el medio de pago que elija en Mercado Pago, hasta que lo cancele. Te avisamos 5 días antes de cada renovación y puedes cancelar en cualquier momento desde Mi cuenta, sin penalización.</span></label>
        <p class="nota">Precios en MXN con IVA incluido. Al continuar aceptas los <a href="${esc(CFG.terminos)}" target="_blank" rel="noopener">términos de uso</a>.</p>
        <p><button class="boton oro" id="bSuscribir" data-mp-subscription-cta="without-plan-pending">Continuar a Mercado Pago</button></p>
        <p class="nota">Pagarás en la página segura de Mercado Pago con tarjeta o saldo. AIrborne Academy nunca ve los datos de tu tarjeta.</p>
      </form></div>`);
    $('#bSuscribir').addEventListener('click', async (ev) => {
      if (!$('#cConsent').checked) return pantallaPlanes(fallo('Para continuar, marca la casilla que autoriza el cobro recurrente.'));
      const plan = $('input[name="plan"]:checked').value;
      ev.target.disabled = true; ev.target.textContent = 'Abriendo Mercado Pago…'; // evita doble clic
      const codigo = ($('#cCodigo').value || '').trim();
      try {
        const d = await api('/api/suscripcion/crear', { method: 'POST', body: JSON.stringify({ plan, consentimiento: true, ...(codigo ? { codigo } : {}) }) });
        location.assign(d.init_point);
      } catch (e) {
        // Si el código no sirve, se olvida para no volver a escribirlo solo (el alumno puede corregirlo)
        if (/^codigo_/.test(e.codigo || '')) { try { localStorage.removeItem('air_ref'); } catch (err) { /* nada */ } }
        pantallaPlanes(fallo(e));
        if (codigo && $('#cCodigo')) $('#cCodigo').value = codigo;
      }
    });
  }

  // Estado de la suscripción
  function pantallaEstado(s, initPoint, aviso = '') {
    const plan = `${s.plan === 'anual' ? 'Anual' : 'Mensual'} · ${pesos(s.precio)} ${PLANES[s.plan] ? PLANES[s.plan].periodo : ''}`;
    const cancelar = '<button class="boton" id="bCancelar">Cancelar suscripción</button>';
    let cuerpo = '';
    if (s.estado === 'pendiente') { // pending
      cuerpo = `<div class="aviso">Tu suscripción está <b>pendiente</b>: falta autorizarla en Mercado Pago.</div>
        <p>${initPoint ? `<a class="boton oro" href="${esc(initPoint)}">Terminar en Mercado Pago</a> ` : ''}<button class="boton" id="bRevisar">Ya la autoricé, revisar</button></p>`;
    } else if (s.estado === 'activa') { // authorized
      // Periodo de gracia: si el último cobro no pasó, avisamos con calma y con la fecha límite
      const limiteGracia = s.pago_fallido_desde ? new Date(new Date(s.pago_fallido_desde).getTime() + 3 * 864e5) : null;
      const avisoCobro = limiteGracia ? `<div class="aviso">Tu último cobro no pasó. No te preocupes: conservas tu acceso Pro hasta el <b>${limiteGracia.toLocaleDateString('es-MX', { day: 'numeric', month: 'long' })}</b>. Revisa tu tarjeta o tu saldo en <a href="https://www.mercadopago.com.mx/subscriptions" target="_blank" rel="noopener">tus suscripciones de Mercado Pago</a>; en cuanto el cobro pase, todo sigue normal.</div>` : '';
      cuerpo = `${avisoCobro}<div class="ok">Tu suscripción está <b>activa</b>. ¡Buenos vuelos!</div>
        <p>Plan: <b>${esc(plan)}</b><br>Próximo cobro: <b>${fecha(s.proximo_cobro)}</b>${s.descuento_hasta && new Date(s.descuento_hasta) > new Date() ? `<br>Con tu descuento de permanencia pagas <b>${pesos(Math.round(s.precio * 60) / 100)}</b> en cada cobro hasta el ${fecha(s.descuento_hasta)}; después vuelve tu precio fundador.` : ''}</p><p>${cancelar}</p>`;
    } else if (s.estado === 'pausada') { // paused
      const vigente = s.acceso_hasta && new Date(s.acceso_hasta) > new Date();
      cuerpo = `<div class="aviso">Tu suscripción está <b>en pausa</b>. No se te cobra nada.${vigente ? ` Conservas el acceso Pro hasta el ${fecha(s.acceso_hasta)}.` : ''}</div>
        <p>Plan: <b>${esc(plan)}</b> (conservas tu precio fundador)</p>
        <label class="consent"><input type="checkbox" id="cReanudar"><span>${s.descuento_hasta && new Date(s.descuento_hasta) > new Date() ? `Acepto reanudar el cobro de ${pesos(Math.round(s.precio * 60) / 100)} por cobro con mi descuento de permanencia (hasta el ${fecha(s.descuento_hasta)}) y después ${pesos(s.precio)} ${PLANES[s.plan] ? PLANES[s.plan].periodo : ''}.` : `Acepto reanudar el cobro de ${pesos(s.precio)} ${PLANES[s.plan] ? PLANES[s.plan].periodo : ''}.`}</span></label>
        <p><button class="boton oro" id="bReactivar">Reactivar mi suscripción</button> ${cancelar}</p>`;
    } else { // canceled / vencida
      const vigente = s.acceso_hasta && new Date(s.acceso_hasta) > new Date();
      cuerpo = `<div class="aviso">Tu suscripción está <b>cancelada</b>. No habrá más cobros.${vigente ? ` Conservas el acceso Pro hasta el ${fecha(s.acceso_hasta)}.` : ''}</div>
        <p><button class="boton oro" id="bVolver">Volver a suscribirme</button></p>`;
    }
    pintar(`<div class="card"><h2>Tu suscripción</h2>${aviso}${cuerpo}</div>`);
    if ($('#bRevisar')) $('#bRevisar').addEventListener('click', () => cargar());
    if ($('#bCancelar')) $('#bCancelar').addEventListener('click', () => pantallaCancelar(s));
    if ($('#bVolver')) $('#bVolver').addEventListener('click', () => pantallaPlanes());
    if ($('#bReactivar')) $('#bReactivar').addEventListener('click', async (ev) => {
      if (!$('#cReanudar').checked) return pantallaEstado(s, null, fallo('Marca la casilla para confirmar que aceptas reanudar el cobro.'));
      ev.target.disabled = true;
      try { const d = await accion('reactivar', { confirmo_cobro: true }); pantallaEstado(d.suscripcion, null, '<div class="ok">¡Qué gusto tenerte de vuelta en cabina!</div>'); }
      catch (e) { pantallaEstado(s, null, fallo(e)); }
    });
  }
  const accion = (a, extra = {}) => api('/api/suscripcion/accion', { method: 'POST', body: JSON.stringify({ accion: a, ...extra }) });

  // Una sola pantalla: motivo (opcional), descuento, pausa y el botón de cancelar, todo visible a la vez
  function pantallaCancelar(s, aviso = '') {
    const motivos = [['precio', 'El precio'], ['ya_presente_examen', 'Ya presenté mi examen'], ['no_lo_uso', 'No lo estoy usando por ahora'], ['le_falta_algo', 'Le falta algo que necesito'], ['otro', 'Otro motivo']];
    const conDescuento = Math.round(s.precio * 0.6 * 100) / 100;
    pintar(`<div class="card">
      <h2>Cancelar suscripción</h2>
      ${aviso}
      <fieldset class="campo"><legend>¿Por qué te vas? <span class="nota">(opcional)</span></legend>
        ${motivos.map(([v, t]) => `<label class="plan"><input type="radio" name="motivo" value="${v}"> <span>${t}</span></label>`).join('')}
        <textarea id="cComentario" rows="2" maxlength="1000" placeholder="¿Algo más que quieras contarnos?"></textarea></fieldset>
      <div class="ofertas">
        ${s.estado === 'activa' && !s.descuento_usado ? `<div class="oferta"><h3>Quédate con 40 % de descuento</h3><p>${s.plan === 'mensual' ? `Pagas ${pesos(conDescuento)} al mes durante 3 meses` : `Tu siguiente renovación anual queda en ${pesos(conDescuento)}`}; después vuelve tu precio fundador.</p><button class="boton oro" id="bDescuento">Aceptar el descuento</button></div>` : ''}
        ${s.estado === 'activa' ? `<div class="oferta"><h3>Mejor haz una pausa</h3><p>Sabemos que los trámites también importan y valoramos tus recursos. Pausamos tu suscripción sin cancelarla, y sin cobrarte nada, hasta que vuelvas a usarla.</p><button class="boton" id="bPausar">Pausar mi suscripción</button></div>` : ''}
      </div>
      <p><button class="boton peligro" id="bConfirmarBaja">Cancelar mi suscripción</button> <button type="button" class="boton" id="bRegresar">Regresar</button></p>
    </div>`);
    const motivo = () => { const m = $('input[name="motivo"]:checked'); return m ? m.value : null; };
    $('#bRegresar').addEventListener('click', () => pantallaEstado(s));
    if ($('#bDescuento')) $('#bDescuento').addEventListener('click', async (ev) => {
      ev.target.disabled = true;
      try { await guardarEncuesta(motivo(), $('#cComentario').value); const d = await accion('descuento'); pantallaEstado(d.suscripcion, null, '<div class="ok">Listo: tu descuento quedó aplicado. Gracias por quedarte.</div>'); }
      catch (e) { pantallaCancelar(s, fallo(e)); }
    });
    if ($('#bPausar')) $('#bPausar').addEventListener('click', async (ev) => {
      ev.target.disabled = true;
      try { await guardarEncuesta(motivo(), $('#cComentario').value); const d = await accion('pausar'); pantallaEstado(d.suscripcion, null, '<div class="ok">Tu suscripción quedó en pausa. Aquí estaremos cuando quieras volver.</div>'); }
      catch (e) { pantallaCancelar(s, fallo(e)); }
    });
    $('#bConfirmarBaja').addEventListener('click', async (ev) => {
      ev.target.disabled = true; ev.target.textContent = 'Cancelando…';
      try { await guardarEncuesta(motivo(), $('#cComentario').value); const d = await accion('cancelar'); pantallaDespedida(d.suscripcion); }
      catch (e) { pantallaCancelar(s, fallo(e)); }
    });
  }

  /* ---------- Perfil del alumno (se pide una vez, al crear la cuenta) ---------- */
  const PF = () => window.AIrPerfil;
  function pantallaPerfil(previo, aviso = '', alGuardar = cargar) {
    const p = previo || {};
    const L = PF().LICENCIAS;
    const nuevo = !previo || !previo.nombre_publico;
    pintar(`<div class="card">
      <h2>${nuevo ? 'Bienvenido a bordo' : 'Tu perfil'}</h2>
      <p class="nota">${nuevo ? 'Antes de despegar, cuéntanos dos cosas. Así adaptamos tu estudio.' : 'Actualiza tus datos cuando quieras.'}</p>
      ${aviso}
      <form id="fPerfil" onsubmit="return false" novalidate>
        <div class="campo"><label for="pNombre">¿Cómo quieres que te llamemos?</label>
          <input id="pNombre" maxlength="40" autocomplete="nickname" value="${esc(p.nombre_publico || '')}" placeholder="Tu nombre o un alias" required>
          <span class="nota">Puede ser tu nombre o un alias. Es el que verían otros alumnos solo si aceptas el ranking.</span></div>
        <label class="consent"><input type="checkbox" id="pReal" ${p.usar_nombre_real ? 'checked' : ''}><span>Es mi nombre real</span></label>
        <fieldset class="campo"><legend>¿Qué licencia estás preparando?</legend>
          ${Object.entries(L).map(([k, t]) => `<label class="plan"><input type="radio" name="pLic" value="${k}" ${p.licencia_objetivo === k ? 'checked' : ''}><span>${esc(t)}</span></label>`).join('')}</fieldset>
        <label class="consent"><input type="checkbox" id="pRanking" ${p.acepta_ranking ? 'checked' : ''}><span>Quiero aparecer en el ranking de alumnos con mi nombre o alias. <span class="nota">(Opcional; puedes quitarlo cuando quieras.)</span></span></label>
        <label class="consent"><input type="checkbox" id="pTerminos"><span>Acepto los <a href="${esc(CFG.terminos)}" target="_blank" rel="noopener">términos de uso</a> y el <a href="${esc(CFG.privacidad || 'https://airborneacademy.app/privacidad.html')}" target="_blank" rel="noopener">aviso de privacidad</a>.</span></label>
        <p><button class="boton oro" id="bPerfil">${nuevo ? 'Guardar y continuar' : 'Guardar cambios'}</button>${nuevo ? '' : ' <button type="button" class="boton" id="bPerfilVolver">Regresar</button>'}</p>
      </form></div>`);
    if ($('#bPerfilVolver')) $('#bPerfilVolver').addEventListener('click', () => cargar());
    $('#bPerfil').addEventListener('click', async (ev) => {
      const lic = $('input[name="pLic"]:checked');
      const v = PF().validarPerfil({
        nombre: $('#pNombre').value, esNombreReal: $('#pReal').checked, licencia: lic ? lic.value : null,
        aceptaRanking: $('#pRanking').checked, aceptaTerminos: $('#pTerminos').checked, canal: p.canal || canalGuardado(),
      });
      if (!v.ok) return pantallaPerfil({ ...p, nombre_publico: $('#pNombre').value, licencia_objetivo: lic && lic.value, usar_nombre_real: $('#pReal').checked, acepta_ranking: $('#pRanking').checked },
        `<div class="error" role="alert">${Object.values(v.errores).map(esc).join('<br>')}</div>`, alGuardar);
      ev.target.disabled = true; ev.target.textContent = 'Guardando…';
      try {
        const s = await sesionVigente();
        const fila = { usuario_id: idUsuario(s), ...v.datos, actualizado: new Date().toISOString() };
        if (p.canal) fila.canal = p.canal;              // el canal de llegada original no se pisa
        // Inserta o actualiza la fila del alumno (una sola por cuenta)
        await rest('perfiles?on_conflict=usuario_id', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=minimal' }, body: JSON.stringify(fila) });
        alGuardar();
      } catch (e) { pantallaPerfil(p, fallo(e), alGuardar); }
    });
  }
  const leerPerfil = async () => { const r = await rest('perfiles?select=*'); return r && r[0] ? r[0] : null; };

  /* ---------- Dispositivos: ver dónde está abierta la cuenta y liberar lugar ---------- */
  const MAX_DISPOSITIVOS = 2; // igual que ajustes.dispositivos_max en la base de datos
  async function pintarDispositivos(aviso = '') {
    const caja2 = $('#cuentaDispositivos'); if (!caja2) return;
    caja2.innerHTML = '<div class="card"><p class="nota" role="status">Consultando tus dispositivos…</p></div>';
    try {
      const lista = await rest('dispositivos?select=id,huella,descripcion,activo,primer_uso,ultimo_uso&activo=is.true&order=ultimo_uso.desc');
      const huella = window.AIrContenido ? window.AIrContenido.huella() : null;
      const d = PF().prepararDispositivos(lista, huella, MAX_DISPOSITIVOS);
      caja2.innerHTML = `<div class="card" id="dispositivos">
        <h2>Tus dispositivos</h2>
        <p class="nota">Puedes estudiar con tu cuenta en <b>${d.maximo}</b> dispositivos a la vez. Usas <b>${d.usados}</b> de ${d.maximo}.</p>
        ${aviso}
        ${d.filas.length ? `<ul class="dispositivos">${d.filas.map((f) => `<li data-id="${f.id}">
            <span><b>${esc(f.nombre)}</b>${f.esEste ? ' <span class="etiqueta">Este dispositivo</span>' : ''}<br><span class="nota">Último uso: ${esc(PF().haceCuanto(f.ultimoUso))}</span></span>
            <span class="acciones"><button type="button" class="boton" data-baja="${f.id}" data-este="${f.esEste ? 1 : 0}">Dar de baja</button></span></li>`).join('')}</ul>`
          : '<p class="nota">Todavía no abres los Apuntes ni el simulador en ningún dispositivo.</p>'}
        <p class="nota">Si cambias de celular o computadora, da de baja el anterior para liberar su lugar. Puedes hacer hasta 3 cambios al mes.</p></div>`;
      caja2.querySelectorAll('[data-baja]').forEach((b) => b.addEventListener('click', () => confirmarBaja(b)));
    } catch (e) { caja2.innerHTML = `<div class="card">${fallo(e)}</div>`; }
  }
  // Confirmación en la misma fila (sin ventanas emergentes): "¿Seguro?" → Sí / No
  function confirmarBaja(boton) {
    const id = Number(boton.dataset.baja), esEste = boton.dataset.este === '1';
    const acciones = boton.parentNode;
    acciones.innerHTML = `<span class="nota">${esEste ? 'Es el que usas ahora; se volverá a registrar si abres contenido aquí.' : '¿Seguro?'}</span>
      <button type="button" class="boton peligro" data-si>Sí, dar de baja</button> <button type="button" class="boton" data-no>No</button>`;
    acciones.querySelector('[data-no]').addEventListener('click', () => pintarDispositivos());
    acciones.querySelector('[data-si]').addEventListener('click', async (ev) => {
      ev.target.disabled = true; ev.target.textContent = 'Dando de baja…';
      try { await rest('rpc/baja_dispositivo', { method: 'POST', body: JSON.stringify({ p_id: id }) }); pintarDispositivos('<div class="ok">Listo: ese lugar quedó libre.</div>'); }
      catch (e) { pintarDispositivos(fallo(e)); }
    });
  }

  function pintarResumenPerfil(p) {
    const c = $('#cuentaPerfil'); if (!c || !p) return;
    c.innerHTML = `<div class="card"><h2>Tu perfil</h2>
      <p>Nombre: <b>${esc(p.nombre_publico)}</b>${p.usar_nombre_real ? '' : ' <span class="nota">(alias)</span>'}<br>
      Preparas: <b>${esc(PF().LICENCIAS[p.licencia_objetivo] || '—')}</b><br>
      Ranking: <b>${p.acepta_ranking ? 'sí apareces' : 'no apareces'}</b></p>
      <p><button type="button" class="boton" id="bEditarPerfil">Editar perfil</button></p></div>`;
    $('#bEditarPerfil').addEventListener('click', () => { $('#cuentaPerfil').innerHTML = ''; $('#cuentaDispositivos').innerHTML = ''; pantallaPerfil(p); });
  }

  /* ---------- 6. Invita a tus compañeros ---------- */
  async function pintarReferidos() {
    const caja = $('#cuentaReferidos'); if (!caja) return;
    let d;
    try { d = await api('/api/referidos'); }
    catch (e) { caja.innerHTML = ''; return; } // si falla, no se muestra nada (no estorba al resto de la cuenta)
    const mensaje = `Estoy estudiando para mi licencia con AIrborne Academy: preguntas tipo examen, cada respuesta con su fundamento en la norma. Con mi código ${d.codigo} tienes medio mes de descuento en tu primer cobro: ${d.enlace}`;
    const porMes = d.reglas.referidos_por_mes || 2;
    const siguiente = d.para_siguiente_mes === 1
      ? 'Te falta <b>1</b> compañero para tu siguiente mes gratis.'
      : `Te faltan <b>${d.para_siguiente_mes}</b> compañeros para tu siguiente mes gratis.`;
    const progreso = siguiente + (d.faltan_para_bono > 0
      ? ` Al llegar a ${d.reglas.bono.referidos}, 2 meses extra (te faltan ${d.faltan_para_bono}).`
      : ' ¡Ya ganaste tus 2 meses extra!');
    caja.innerHTML = `<div class="card invita">
      <h2>Invita a tus compañeros</h2>
      <p>Por cada <b>${porMes} compañeros</b> que se suscriban con tu código y paguen su primer cobro, <b>ganas 1 mes gratis</b>, acumulable. Al llegar a ${d.reglas.bono.referidos}, <b>2 meses extra</b>. Tu compañero recibe medio mes de descuento en su primer cobro.</p>
      <div class="codigo-ref"><span class="nota">Tu código</span><b id="refCodigo">${esc(d.codigo)}</b></div>
      <p class="acciones-ref"><button type="button" class="boton oro" id="bCompartirRef">Compartir</button>
        <a class="boton" id="bWhatsRef" href="https://wa.me/?text=${encodeURIComponent(mensaje)}" target="_blank" rel="noopener">Enviar por WhatsApp</a>
        <button type="button" class="boton" id="bCopiarRef">Copiar enlace</button></p>
      <p class="nota" id="refAviso" role="status"></p>
      <ul class="ref-cuentas">
        <li><b>${d.validos}</b><span>compañeros que ya pagaron</span></li>
        <li><b>${d.pendientes}</b><span>suscritos, esperando su primer cobro</span></li>
        <li><b>${d.meses_ganados}</b><span>meses gratis ganados</span></li>
      </ul>
      <p class="nota">${progreso}</p>
      <p class="nota"><b>Importante:</b> AIrborne Academy <b>no paga comisiones ni retribución en efectivo o en especie</b>. El programa solo otorga <b>meses gratis</b> de tu propia suscripción; no tienen valor en dinero ni se transfieren. Máximo ${d.reglas.tope_anual} meses ganados en 365 días. Los meses se aplican solos: si aún no tienes tu primer cobro, se recorre; si ya pagas, tus siguientes cobros bajan a la mitad (2 cobros al 50 % = 1 mes). No participan cuentas de la misma persona (mismo dispositivo o misma cuenta de Mercado Pago). <a href="../referidos.html" target="_blank" rel="noopener">Bases completas</a>.</p>
    </div>`;
    const aviso = (t) => { $('#refAviso').textContent = t; };
    $('#bCompartirRef').addEventListener('click', async () => {
      if (navigator.share) { try { await navigator.share({ title: 'AIrborne Academy', text: mensaje }); } catch (e) { /* lo canceló */ } }
      else $('#bWhatsRef').click();
    });
    $('#bCopiarRef').addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(mensaje); aviso('Listo: mensaje y enlace copiados.'); }
      catch (e) { aviso(`Copia este enlace: ${d.enlace}`); }
    });
  }

  function pantallaDespedida(s) {
    pintar(`<div class="card despedida">
      <h2>Te vamos a extrañar en cabina</h2>
      <p>Tu suscripción quedó cancelada y no se harán más cobros${s && s.acceso_hasta && new Date(s.acceso_hasta) > new Date() ? `; sigues teniendo acceso a todo hasta el <b>${fecha(s.acceso_hasta)}</b>` : ''}.</p>
      <p>Tu bitácora y tus datos siguen siendo tuyos, y puedes exportarlos cuando quieras. Las herramientas gratis te siguen esperando.</p>
      <p>Siéntete libre de volver cuando quieras: la puerta de AIrborne Academy siempre está abierta. <b>¡Buenos vuelos, Capitán, y regresa pronto!</b></p>
      <p><a class="boton" href="#/">Ir al inicio</a></p></div>`);
  }

  async function cargar() {
    const s = await sesionVigente();
    if (!s) return pantallaEntrar();
    $('#cuentaQuien').innerHTML = `Sesión: <b>${esc(s.email || '')}</b> · <button type="button" class="enlace" id="bSalir">Cerrar sesión</button>`;
    $('#bSalir').addEventListener('click', () => { guardarSesion(null); $('#cuentaQuien').textContent = ''; $('#cuentaPerfil').innerHTML = ''; $('#cuentaDispositivos').innerHTML = ''; $('#cuentaReferidos').innerHTML = ''; pantallaEntrar(); });
    // 1.º el perfil: si falta (cuenta nueva) o aceptó versiones viejas de los términos, se pide antes que nada
    cargando('Preparando tu cuenta…');
    let perfil = null, sinRed = false;
    try { perfil = await leerPerfil(); }
    catch (e) { if (e.codigo === 'sin_sesion') { guardarSesion(null); return pantallaEntrar(); } sinRed = true; }
    // Si no se pudo consultar (sin conexión), no se le pide el perfil a ciegas: se sigue y se pedirá la próxima vez
    if (!sinRed && PF() && PF().perfilPendiente(perfil)) {
      $('#cuentaPerfil').innerHTML = ''; $('#cuentaDispositivos').innerHTML = '';
      return pantallaPerfil(perfil);
    }
    pintarResumenPerfil(perfil);
    pintarDispositivos();
    pintarReferidos();
    cargando('Consultando tu suscripción…');
    try {
      const d = await api('/api/suscripcion/estado');
      const sub = d.suscripcion;
      const vencida = sub && sub.estado === 'cancelada' && !(sub.acceso_hasta && new Date(sub.acceso_hasta) > new Date());
      if (!sub || vencida) return pantallaPlanes(sub ? '<div class="nota">Tu suscripción anterior terminó. Puedes volver cuando quieras.</div>' : '');
      pantallaEstado(sub, d.init_point, d.aviso ? `<div class="nota">${esc(d.aviso)}</div>` : '');
    } catch (e) {
      if (e.codigo === 'sin_sesion') { guardarSesion(null); return pantallaEntrar(); }
      pintar(`<div class="card">${fallo(e)}<p><button class="boton" id="bReintentar">Reintentar</button></p></div>`);
      $('#bReintentar').addEventListener('click', cargar);
    }
  }

  window.AIrGuias = window.AIrGuias || {};
  window.AIrGuias.cuenta = {
    titulo: 'Mi cuenta',
    resumen: 'Tu suscripción AIrborne Pro: suscribirte, pausar, reactivar o cancelar.',
    render() {
      return `<section class="calc guia" data-mp-subscriptions-page="without-plan-pending">
        <h1>Mi cuenta</h1><p class="nota" id="cuentaQuien"></p>
        <div id="cuentaVista" aria-live="polite"></div>
        <div id="cuentaReferidos" aria-live="polite"></div>
        <div id="cuentaPerfil"></div>
        <div id="cuentaDispositivos" aria-live="polite"></div></section>`;
    },
    activar() { cargar(); },
  };
  // Para el candado Pro: ¿este alumno tiene acceso? (la base de datos responde con la regla tiene_pro)
  window.AIrCuenta = {
    // Sesión vigente (se renueva sola) para que contenido.js pida los temas con la cuenta del alumno
    sesion: sesionVigente,
    async tienePro() {
      const s = await sesionVigente(); if (!s) return false;
      const r = await fetch(`${CFG.supabaseUrl}/rest/v1/rpc/tiene_pro`, { method: 'POST', headers: { apikey: CFG.supabasePublicable, Authorization: `Bearer ${s.access_token}`, 'Content-Type': 'application/json' }, body: '{}' });
      return r.ok ? (await r.json()) === true : false;
    },
  };
})();
