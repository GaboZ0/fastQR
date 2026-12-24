import { describe, expect, it } from "vitest";
import { EXTRA_TYPE_IDS, TYPE_FIELDS, buildQrData, hasRequiredInput, historyLabel, normalizeWebUrl, splitWhatsappLink, whatsappLink } from "./qrFormats";

const t = (es) => es;
const build = (type, values) => buildQrData(type, values, t);

describe("qrFormats", () => {
  it("define campos para cada tipo extra", () => {
    for (const id of EXTRA_TYPE_IDS) expect(TYPE_FIELDS[id].length).toBeGreaterThan(0);
  });

  it("correo: arma mailto con asunto y mensaje codificados", () => {
    expect(build("email", { to: "ana@ejemplo.com" })).toBe("mailto:ana@ejemplo.com");
    expect(build("email", { to: "ana@ejemplo.com", subject: "Hola & chau", body: "Línea 1\nLínea 2" }))
      .toBe("mailto:ana@ejemplo.com?subject=Hola%20%26%20chau&body=L%C3%ADnea%201%0AL%C3%ADnea%202");
    expect(() => build("email", { to: "no-es-correo" })).toThrow();
  });

  it("SMS: usa SMSTO con número y mensaje", () => {
    expect(build("sms", { phone: "+54 9 264 123-4567", message: "Hola: ¿qué tal?" })).toBe("SMSTO:+5492641234567:Hola: ¿qué tal?");
    expect(build("sms", { phone: "+5492641234567" })).toBe("SMSTO:+5492641234567:");
    expect(() => build("sms", { phone: "12" })).toThrow();
  });

  it("teléfono: tel con el signo + solo al inicio", () => {
    expect(build("phone", { phone: "+54 (264) 123-4567" })).toBe("tel:+542641234567");
    expect(build("phone", { phone: "0264 123 4567" })).toBe("tel:02641234567");
    expect(() => build("phone", { phone: "abc" })).toThrow();
  });

  it("ubicación: enlace de Google Maps con dirección o coordenadas", () => {
    expect(build("location", { place: "-31.5375, -68.5364" })).toBe("https://www.google.com/maps/search/?api=1&query=-31.5375%2C%20-68.5364");
    expect(build("location", { place: "Av. Libertador 123, San Juan" })).toContain("query=Av.%20Libertador%20123%2C%20San%20Juan");
    expect(() => build("location", { place: "  " })).toThrow();
  });

  it("evento: arma VEVENT con fechas en formato iCalendar y escapa el texto", () => {
    const data = build("event", { title: "Cumple; de Ana, 30", start: "2026-12-24T21:00", end: "2026-12-25T01:30", place: "Mi casa", description: "Traer\nbebidas" });
    expect(data).toBe([
      "BEGIN:VCALENDAR", "VERSION:2.0", "BEGIN:VEVENT",
      "SUMMARY:Cumple\\; de Ana\\, 30", "DTSTART:20261224T210000", "DTEND:20261225T013000",
      "LOCATION:Mi casa", "DESCRIPTION:Traer\\nbebidas", "END:VEVENT", "END:VCALENDAR"
    ].join("\r\n"));
    expect(build("event", { title: "Reunión", start: "2026-12-24T21:00" })).not.toContain("DTEND");
    expect(() => build("event", { title: "", start: "2026-12-24T21:00" })).toThrow();
    expect(() => build("event", { title: "X", start: "" })).toThrow();
    expect(() => build("event", { title: "X", start: "2026-12-24T21:00", end: "2026-12-24T20:00" })).toThrow();
  });

  it("redes: acepta usuario o enlace del dominio correcto y rechaza otros", () => {
    expect(build("facebook", { handle: "mipagina" })).toBe("https://www.facebook.com/mipagina");
    expect(build("facebook", { handle: "https://m.facebook.com/mipagina" })).toBe("https://m.facebook.com/mipagina");
    expect(build("youtube", { handle: "@micanal" })).toBe("https://www.youtube.com/@micanal");
    expect(build("tiktok", { handle: "@usuario" })).toBe("https://www.tiktok.com/@usuario");
    expect(build("linkedin", { handle: "ana-perez" })).toBe("https://www.linkedin.com/in/ana-perez");
    expect(build("telegram", { handle: "@micanal" })).toBe("https://t.me/micanal");
    expect(build("x", { handle: "@usuario" })).toBe("https://x.com/usuario");
    expect(() => build("facebook", { handle: "https://mitienda.com/x" })).toThrow();
    expect(() => build("facebook", { handle: "https://facebook.com.evil.com/x" })).toThrow();
    expect(() => build("telegram", { handle: "abc" })).toThrow();
    expect(() => build("x", { handle: "esto no es un usuario" })).toThrow();
  });

  it("hasRequiredInput exige solo los campos obligatorios", () => {
    expect(hasRequiredInput("email", { to: "" })).toBe(false);
    expect(hasRequiredInput("email", { to: "a@b.co" })).toBe(true);
    expect(hasRequiredInput("event", { title: "X" })).toBe(false);
    expect(hasRequiredInput("event", { title: "X", start: "2026-12-24T21:00" })).toBe(true);
    expect(hasRequiredInput("sms", { phone: "123456", message: "" })).toBe(true);
  });

  it("historyLabel da un nombre corto y legible", () => {
    expect(historyLabel("email", { to: "ana@ejemplo.com" })).toBe("Correo ana@ejemplo.com");
    expect(historyLabel("event", { title: "Cumple" })).toBe("Evento Cumple");
    expect(historyLabel("facebook", { handle: "mipagina" })).toBe("Facebook mipagina");
  });
});

describe("normalizeWebUrl", () => {
  it("agrega https:// y respeta los enlaces completos", () => {
    expect(normalizeWebUrl(" tienda.com/menu ")).toBe("https://tienda.com/menu");
    expect(normalizeWebUrl("http://tienda.com")).toBe("http://tienda.com");
  });

  it("rechaza lo que no es un sitio web", () => {
    for (const value of ["", "tienda", "hola mundo.com", "ana@correo.com", "mailto:ana@correo.com", "javascript:alert(1)", "ftp://tienda.com"]) {
      expect(() => normalizeWebUrl(value), value).toThrow();
    }
  });
});

describe("whatsappLink", () => {
  it("arma el chat con mensaje opcional y conserva un enlace guardado", () => {
    expect(whatsappLink("+54 9 264 123 4567")).toBe("https://wa.me/5492641234567");
    const link = whatsappLink("5492641234567", "¡Hola! Quiero 2");
    expect(link).toBe("https://wa.me/5492641234567?text=%C2%A1Hola!%20Quiero%202");
    expect(whatsappLink(link)).toBe(link);
    expect(whatsappLink("123")).toBe("");
  });
});

describe('splitWhatsappLink', () => {
  it('recupera número y mensaje de lo que arma whatsappLink', () => {
    expect(splitWhatsappLink(whatsappLink('+54 9 264 123 4567', 'Hola, ¿precio de 2 & 3?'))).toEqual({ phone: '5492641234567', message: 'Hola, ¿precio de 2 & 3?' })
    expect(splitWhatsappLink('+54 9 264 123 4567')).toBeNull()
  })

  it('rechaza enlaces web con usuario o contraseña', () => {
    for (const url of ['https://a@sitio.com', 'https://:b@sitio.com']) expect(() => normalizeWebUrl(url)).toThrow()
  })
})
