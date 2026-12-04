/*
 * config.js — Configuración PÚBLICA de la app (nada de aquí es secreto).
 *   - supabaseUrl y supabasePublicable: para iniciar sesión y leer la suscripción del alumno
 *     (la base de datos solo le deja ver SUS datos, por las reglas RLS).
 *   - pagosApi: el servidor de suscripciones en Netlify (proyecto airborne-pagos).
 *   - hcaptchaSitio: la clave PÚBLICA del CAPTCHA (site key). Solo funciona en airborneacademy.app.
 *     La clave secreta de hCaptcha vive únicamente en Supabase (Attack Protection).
 * Las llaves secretas (Mercado Pago, llave secreta de Supabase) viven SOLO en Netlify.
 */
window.AIR_CONFIG = {
  supabaseUrl: 'https://vzoefdbpspnclkkahqtr.supabase.co',
  supabasePublicable: 'sb_publishable_ECB-52L0y_ayRc64EWUKtw_tbMsOJJi',
  pagosApi: 'https://airborne-pagos.netlify.app',
  hcaptchaSitio: 'e7a6c974-4264-4484-af3e-617039cc1408',
  terminos: 'https://airborneacademy.app/terminos.html',
  privacidad: 'https://airborneacademy.app/privacidad.html',
};
