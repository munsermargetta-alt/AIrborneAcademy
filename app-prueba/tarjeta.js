/*
 * tarjeta.js — Tarjeta para compartir el resultado de un simulacro (historia de WhatsApp o Instagram).
 *
 * Qué hace: dibuja en un <canvas> una imagen vertical de 1080×1920 (formato de historia/estado) con el
 * estilo de la marca: calificación grande, aciertos, licencia, la mejor materia y la dirección
 * airborneacademy.app. Después la comparte con el menú nativo del teléfono (Web Share con archivo)
 * o, si el navegador no puede, la descarga para que el alumno la suba él mismo.
 *
 * Por qué así: cada tarjeta compartida llega justo a otros estudiantes de aviación; es la publicidad
 * más creíble que tenemos y no cuesta nada. No incluye nombre ni correo del alumno (privacidad):
 * él decide si la comparte y con quién.
 *
 * Uso: window.AIrTarjeta.compartir({ pct, aciertos, total, licNombre, aprobado, mejor })
 *      → 'compartida' | 'descargada' | 'cancelada'
 */
(function (raiz) {
  'use strict';
  const W = 1080, H = 1920;
  const ORO = '#f2c35a', TINTA = '#eef2fa', SUAVE = '#aebbd3';
  const FUENTE = 'Poppins, system-ui, -apple-system, "Segoe UI", sans-serif';

  // Estrellas fijas (misma semilla siempre: la tarjeta se ve igual cada vez)
  function estrellas(ctx) {
    let s = 7;
    const rnd = () => ((s = (s * 16807) % 2147483647) / 2147483647);
    for (let i = 0; i < 140; i++) {
      ctx.globalAlpha = 0.25 + rnd() * 0.6;
      ctx.fillStyle = '#ffffff';
      ctx.beginPath(); ctx.arc(rnd() * W, rnd() * H, 0.8 + rnd() * 1.6, 0, Math.PI * 2); ctx.fill();
    }
    ctx.globalAlpha = 1;
  }
  // Rectángulo con esquinas redondeadas (trazo o relleno)
  function redondo(ctx, x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
  }
  // Texto centrado que se achica si no cabe en el ancho
  function texto(ctx, t, y, tam, peso, color, maxW = W - 200) {
    ctx.fillStyle = color; ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic';
    let n = tam;
    do { ctx.font = `${peso} ${n}px ${FUENTE}`; n -= 2; } while (ctx.measureText(t).width > maxW && n > 20);
    ctx.fillText(t, W / 2, y);
  }
  const cargarImagen = (src) => new Promise((ok) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => ok(null); im.src = src; });

  async function dibujar(d) {
    const c = document.createElement('canvas'); c.width = W; c.height = H;
    const ctx = c.getContext('2d');
    // Fondo: cielo nocturno de la marca
    const g = ctx.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0d1b3d'); g.addColorStop(1, '#040915');
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    estrellas(ctx);
    // Franjas doradas arriba y abajo + marco fino
    const f = ctx.createLinearGradient(0, 0, W, 0); f.addColorStop(0, 'rgba(242,195,90,0)'); f.addColorStop(.5, ORO); f.addColorStop(1, 'rgba(242,195,90,0)');
    ctx.fillStyle = f; ctx.fillRect(0, 0, W, 8); ctx.fillRect(0, H - 8, W, 8);
    ctx.strokeStyle = 'rgba(242,195,90,.45)'; ctx.lineWidth = 3; redondo(ctx, 60, 90, W - 120, H - 210, 36); ctx.stroke();

    if (document.fonts && document.fonts.ready) { try { await document.fonts.ready; } catch (e) { /* sin fuentes web */ } }
    const logo = await cargarImagen('../img/logo.png');
    if (logo) { const lw = 420, lh = lw * logo.height / logo.width; ctx.drawImage(logo, (W - lw) / 2, 190, lw, lh); }

    // Sello con la licencia
    const sello = `SIMULACRO · ${String(d.licNombre || '').toUpperCase()}`;
    ctx.font = `700 34px ${FUENTE}`;
    const sw = Math.min(W - 240, ctx.measureText(sello).width + 80);
    ctx.fillStyle = '#7a1f2b'; redondo(ctx, (W - sw) / 2, 430, sw, 70, 35); ctx.fill();
    ctx.strokeStyle = 'rgba(242,195,90,.8)'; ctx.lineWidth = 2; ctx.stroke();
    texto(ctx, sello, 477, 34, 700, TINTA, sw - 40);

    texto(ctx, d.aprobado ? '¡Aprobé mi simulacro!' : 'Sigo practicando para mi examen', 640, 66, 700, TINTA);

    // Calificación grande en un círculo dorado
    ctx.beginPath(); ctx.arc(W / 2, 900, 230, 0, Math.PI * 2); ctx.fillStyle = 'rgba(242,195,90,.08)'; ctx.fill();
    ctx.lineWidth = 10; ctx.strokeStyle = 'rgba(242,195,90,.25)'; ctx.stroke();
    ctx.beginPath(); ctx.arc(W / 2, 900, 230, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, d.pct / 100)));
    ctx.strokeStyle = ORO; ctx.lineCap = 'round'; ctx.stroke(); ctx.lineCap = 'butt';
    texto(ctx, `${d.pct} %`, 950, 150, 700, ORO);
    texto(ctx, `${d.aciertos} de ${d.total} correctas`, 1230, 50, 600, TINTA);
    if (d.mejor) texto(ctx, `Mi mejor materia: ${d.mejor.nombre} (${d.mejor.pct} %)`, 1310, 40, 500, SUAVE);

    texto(ctx, 'Preguntas tipo examen, cada respuesta', 1480, 42, 500, TINTA);
    texto(ctx, 'con su fundamento en la norma.', 1536, 42, 500, TINTA);

    // Dirección en una píldora dorada
    ctx.font = `700 54px ${FUENTE}`;
    const url = 'airborneacademy.app', uw = ctx.measureText(url).width + 100;
    ctx.fillStyle = ORO; redondo(ctx, (W - uw) / 2, 1610, uw, 100, 50); ctx.fill();
    texto(ctx, url, 1678, 54, 700, '#0b1630');
    texto(ctx, 'Material de estudio · No sustituye a tu instructor', 1770, 28, 500, SUAVE);

    return new Promise((ok) => c.toBlob(ok, 'image/png'));
  }

  async function compartir(d) {
    const blob = await dibujar(d);
    const archivo = new File([blob], `AIrborne-resultado-${d.pct}.png`, { type: 'image/png' });
    // 1) Menú nativo del teléfono (WhatsApp, Instagram, etc.)
    if (navigator.canShare && navigator.canShare({ files: [archivo] })) {
      try { await navigator.share({ files: [archivo], text: 'Practica en airborneacademy.app' }); return 'compartida'; }
      catch (e) { if (e && e.name === 'AbortError') return 'cancelada'; /* si falla, se descarga */ }
    }
    // 2) Descarga (computadora o navegadores sin compartir archivos)
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = archivo.name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    return 'descargada';
  }

  raiz.AIrTarjeta = { dibujar, compartir };
})(typeof window !== 'undefined' ? window : globalThis);
