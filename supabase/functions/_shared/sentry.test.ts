import { describe, expect, it } from "vitest";
import { buildEnvelope, maskEmails, parseDsn } from "./sentry";

describe("sentry (Edge Functions)", () => {
  it("parsea el DSN y arma la URL del envelope", () => {
    expect(parseDsn("https://abc123@o99.ingest.sentry.io/4507")).toEqual({
      key: "abc123",
      endpoint: "https://o99.ingest.sentry.io/api/4507/envelope/?sentry_key=abc123&sentry_version=7"
    });
    expect(parseDsn("")).toBeNull();
    expect(parseDsn("no-es-un-dsn")).toBeNull();
    expect(parseDsn("https://o99.ingest.sentry.io/4507")).toBeNull();
  });

  it("oculta correos en los mensajes", () => {
    expect(maskEmails("fallo para ana@ejemplo.com y luis@x.co")).toBe("fallo para [correo] y [correo]");
  });

  it("el envelope tiene tres líneas JSON, sin datos de usuario y con el error enmascarado", () => {
    const lines = buildEnvelope(new Error("No se pudo cobrar a ana@ejemplo.com"), { function: "mp-webhook" }, "production").split("\n");
    expect(lines).toHaveLength(3);
    const [header, itemHeader, event] = lines.map((line) => JSON.parse(line));
    expect(header.event_id).toMatch(/^[0-9a-f]{32}$/);
    expect(itemHeader).toEqual({ type: "event" });
    expect(event.environment).toBe("production");
    expect(event.tags).toEqual({ function: "mp-webhook" });
    expect(event.user).toBeUndefined();
    expect(event.exception.values[0].value).toBe("No se pudo cobrar a [correo]");
    expect(event.event_id).toBe(header.event_id);
  });

  it("acepta errores que no son Error", () => {
    const event = JSON.parse(buildEnvelope("texto suelto").split("\n")[2]);
    expect(event.exception.values[0].value).toBe("texto suelto");
  });
});
