// Monitoreo de errores con Sentry. Es opcional: sin VITE_SENTRY_DSN no se carga el SDK ni se envía nada.
// No se recogen datos personales: sin usuario, IP, cookies, cabeceras ni query strings, y los correos se ocultan.

let sentry = null;
let starting = null;
const pending = [];

const getDsn = () => String(import.meta.env.VITE_SENTRY_DSN || "").trim();
const EMAIL = /[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+/g;
const maskEmails = (text) => (typeof text === "string" ? text.replace(EMAIL, "[correo]") : text);
const stripQuery = (url) => (typeof url === "string" ? url.split(/[?#]/)[0] : url);

export function scrubEvent(event) {
  const clean = { ...event };
  delete clean.user;
  if (clean.request) {
    const { cookies, headers, query_string: queryString, data, ...rest } = clean.request;
    void cookies; void headers; void queryString; void data;
    clean.request = { ...rest, url: stripQuery(rest.url) };
  }
  if (clean.message) clean.message = maskEmails(clean.message);
  if (clean.exception?.values) {
    clean.exception = { ...clean.exception, values: clean.exception.values.map((item) => ({ ...item, value: maskEmails(item.value) })) };
  }
  if (clean.breadcrumbs) {
    clean.breadcrumbs = clean.breadcrumbs.map((crumb) => {
      if (!crumb.data) return crumb;
      return { ...crumb, data: Object.fromEntries(Object.entries(crumb.data).map(([key, value]) => [key, typeof value === "string" ? stripQuery(maskEmails(value)) : value])) };
    });
  }
  return clean;
}

export function initMonitoring() {
  const dsn = getDsn();
  if (!dsn) return Promise.resolve();
  if (starting) return starting;
  starting = import("@sentry/react").then((Sentry) => {
    Sentry.init({
      dsn,
      environment: import.meta.env.MODE,
      sendDefaultPii: false,
      tracesSampleRate: 0,
      ignoreErrors: ["ResizeObserver loop limit exceeded", "ResizeObserver loop completed with undelivered notifications."],
      beforeSend: scrubEvent
    });
    sentry = Sentry;
    pending.splice(0).forEach(([error, extra]) => sentry.captureException(error, { extra }));
  }).catch(() => { starting = null; });
  return starting;
}

export function captureError(error, extra) {
  if (!getDsn()) return;
  if (sentry) sentry.captureException(error, { extra });
  else pending.push([error, extra]);
}
