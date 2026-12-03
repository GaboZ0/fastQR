import { afterEach, describe, expect, it, vi } from "vitest";

const init = vi.fn();
const captureException = vi.fn();
vi.mock("@sentry/react", () => ({ init, captureException }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
  init.mockClear();
  captureException.mockClear();
});

describe("monitoring", () => {
  it("sin DSN no carga Sentry ni envía nada", async () => {
    vi.stubEnv("VITE_SENTRY_DSN", "");
    const { initMonitoring, captureError } = await import("./monitoring");
    await initMonitoring();
    captureError(new Error("x"));
    expect(init).not.toHaveBeenCalled();
    expect(captureException).not.toHaveBeenCalled();
  });

  it("con DSN inicia Sentry sin datos personales ni trazas, y reenvía los errores", async () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://clave@o0.ingest.sentry.io/1");
    const { initMonitoring, captureError } = await import("./monitoring");
    await initMonitoring();
    expect(init).toHaveBeenCalledTimes(1);
    const options = init.mock.calls[0][0];
    expect(options.dsn).toBe("https://clave@o0.ingest.sentry.io/1");
    expect(options.sendDefaultPii).toBe(false);
    expect(options.tracesSampleRate).toBe(0);
    const error = new Error("falló el guardado");
    captureError(error, { where: "mis-qr" });
    expect(captureException).toHaveBeenCalledWith(error, { extra: { where: "mis-qr" } });
  });

  it("los errores anteriores a la carga de Sentry se envían al iniciar", async () => {
    vi.stubEnv("VITE_SENTRY_DSN", "https://clave@o0.ingest.sentry.io/1");
    const { initMonitoring, captureError } = await import("./monitoring");
    const early = new Error("temprano");
    captureError(early);
    await initMonitoring();
    expect(captureException).toHaveBeenCalledWith(early, { extra: undefined });
  });

  it("scrubEvent quita usuario, cookies, cabeceras, query strings y correos", async () => {
    const { scrubEvent } = await import("./monitoring");
    const event = scrubEvent({
      user: { id: "1", email: "ana@ejemplo.com", ip_address: "1.2.3.4" },
      request: { url: "https://www.fastqr.com.ar/pagos/ok?token=abc#x", cookies: { a: "b" }, headers: { Authorization: "Bearer zzz" }, query_string: "token=abc" },
      message: "No se pudo enviar a ana@ejemplo.com",
      exception: { values: [{ value: "Falló para ana@ejemplo.com" }] },
      breadcrumbs: [{ category: "navigation", data: { from: "/a?x=1", to: "/b?y=2" } }]
    });
    expect(event.user).toBeUndefined();
    expect(event.request.cookies).toBeUndefined();
    expect(event.request.headers).toBeUndefined();
    expect(event.request.query_string).toBeUndefined();
    expect(event.request.url).toBe("https://www.fastqr.com.ar/pagos/ok");
    expect(event.message).toBe("No se pudo enviar a [correo]");
    expect(event.exception.values[0].value).toBe("Falló para [correo]");
    expect(event.breadcrumbs[0].data).toEqual({ from: "/a", to: "/b" });
  });
});
