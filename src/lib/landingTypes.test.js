import { describe, expect, it } from "vitest";
import { LANDING_TYPES } from "./landingTypes";
import { EXTRA_TYPE_IDS } from "./qrFormats";

describe("tipos aceptados por ?tipo= (landings SEO)", () => {
  it("conserva los seis tipos originales", () => {
    for (const id of ["url", "whatsapp", "wifi", "instagram", "pdf", "vcard"]) expect(LANDING_TYPES).toContain(id);
  });

  it("suma los tipos nuevos: texto, correo, SMS, evento, ubicación, Telegram y X", () => {
    for (const id of ["text", "email", "sms", "event", "location", "telegram", "x"]) expect(LANDING_TYPES).toContain(id);
  });

  it("todo tipo extra de la lista existe en qrFormats", () => {
    for (const id of ["email", "sms", "event", "location", "telegram", "x"]) expect(EXTRA_TYPE_IDS).toContain(id);
  });

  it("no tiene repetidos", () => {
    expect(new Set(LANDING_TYPES).size).toBe(LANDING_TYPES.length);
  });
});
