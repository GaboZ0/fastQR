// Reporte de errores de las Edge Functions a Sentry, sin SDK: se arma el «envelope» y se envía con fetch.
// Es opcional: sin el secreto SENTRY_DSN no hace nada. No se envían datos de usuarios, solo el error.

const EMAIL = /[^\s@<>"']+@[^\s@<>"']+\.[^\s@<>"']+/g;
export const maskEmails = (text: string): string => text.replace(EMAIL, "[correo]");

export interface ParsedDsn { key: string; endpoint: string }

export function parseDsn(dsn: string): ParsedDsn | null {
  try {
    const url = new URL(dsn);
    const projectId = url.pathname.split("/").filter(Boolean).pop();
    if (!url.username || !projectId) return null;
    return { key: url.username, endpoint: `${url.protocol}//${url.host}/api/${projectId}/envelope/?sentry_key=${url.username}&sentry_version=7` };
  } catch {
    return null;
  }
}

export function buildEnvelope(error: unknown, context: Record<string, string> = {}, environment = "production"): string {
  const eventId = crypto.randomUUID().replaceAll("-", "");
  const err = error instanceof Error ? error : new Error(String(error));
  const event = {
    event_id: eventId,
    timestamp: Date.now() / 1000,
    platform: "javascript",
    level: "error",
    environment,
    server_name: "supabase-edge-function",
    tags: context,
    exception: { values: [{ type: err.name || "Error", value: maskEmails(err.message), stacktrace: undefined }] }
  };
  const header = JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString() });
  return `${header}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}`;
}

export function reportError(error: unknown, context: Record<string, string> = {}): void {
  const dsn = parseDsn(Deno.env.get("SENTRY_DSN") ?? "");
  if (!dsn) return;
  const body = buildEnvelope(error, context, Deno.env.get("SENTRY_ENVIRONMENT") ?? "production");
  const sending = fetch(dsn.endpoint, { method: "POST", headers: { "Content-Type": "application/x-sentry-envelope" }, body }).catch(() => {});
  // En Supabase Edge Functions, waitUntil mantiene viva la tarea después de responder.
  (globalThis as { EdgeRuntime?: { waitUntil?: (p: Promise<unknown>) => void } }).EdgeRuntime?.waitUntil?.(sending);
}
