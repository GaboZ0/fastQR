const friendlyError = (error, fallback = "No pudimos completar la operación. Intentá nuevamente.") => {
  const raw = typeof error === "string" ? error : error?.message || error?.error || "";
  const message = String(raw).toLowerCase();
  if (/insufficient[_ ]credits|no[_ ]credits|not enough credits|insufficient balance|sin créditos|sin creditos/.test(message)) return "No tenés créditos disponibles para esta acción. Consultá tu saldo en «Mis créditos».";
  if (/payer is associated with a different site|different site/.test(message)) return "La cuenta Buyer de prueba pertenece a un sitio distinto del vendedor. Usá el correo de la cuenta Buyer de prueba creada para Argentina (MLA).";
  if (/ya tenés una suscripción activa|ya tenes una suscripcion activa|subscription_already_active/.test(message)) return "Ya tenés una suscripción activa. Cancelá la renovación actual antes de crear otra.";
  if (/payer_email_required/.test(message)) return "Falta el correo del pagador para crear la suscripción.";
  if (/unauthorized|jwt|token.*expired|session.*expired|not authenticated/.test(message)) return "Tu sesión venció. Volvé a iniciar sesión para continuar.";
  if (/forbidden|permission denied|not allowed|row-level security|rls/.test(message)) return "No tenés permisos para realizar esta acción.";
  if (/invalid.*url|url.*invalid|http.*https/.test(message)) return "La dirección ingresada no es válida. Revisá que comience con https:// o http://.";
  if (/duplicate|already exists|unique constraint/.test(message)) return "Ya existe un elemento con esos datos. Probá con otro nombre o dirección.";
  if (/rate limit|too many requests/.test(message)) return "Estás realizando demasiadas solicitudes. Esperá unos segundos e intentá nuevamente.";
  if (/network|fetch failed|failed to fetch|timeout|timed out/.test(message)) return "No pudimos conectar con fastqr. Revisá tu conexión e intentá nuevamente.";
  if (/quote.*expired|stale.*quote|cotización.*vencida/.test(message)) return "La cotización venció. Actualizá el precio e intentá nuevamente.";
  if (/credit.*expired|expired.*credit/.test(message)) return "Los créditos disponibles vencieron. Revisá tu saldo para conocer el estado.";
  if (/not found|no rows|does not exist/.test(message)) return "No encontramos ese elemento. Actualizá la página e intentá nuevamente.";
  return fallback;
};
export default friendlyError;
