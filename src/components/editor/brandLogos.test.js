import { describe, expect, it } from "vitest";
import { OFFICIAL_BRAND_IDS, brandLogoAllowed, isOfficialBrandId } from "./brandLogos";

// Las marcas autorizan su logo para promocionar la propia presencia en la plataforma,
// no para sugerir afiliación con otros destinos: solo se habilita si el QR apunta a esa marca.
describe("brandLogoAllowed", () => {
  it("reconoce los ids con logo oficial", () => {
    for (const id of ["instagram", "whatsapp", "facebook", "youtube", "linkedin", "telegram"]) {
      expect(OFFICIAL_BRAND_IDS).toContain(id);
      expect(isOfficialBrandId(id)).toBe(true);
    }
    expect(isOfficialBrandId("website")).toBe(false);
    expect(isOfficialBrandId("tiktok")).toBe(false);
  });

  it("habilita Instagram y WhatsApp por tipo de QR", () => {
    expect(brandLogoAllowed("instagram", "instagram", "midominio")).toBe(true);
    expect(brandLogoAllowed("whatsapp", "whatsapp", "5491122334455")).toBe(true);
    expect(brandLogoAllowed("instagram", "whatsapp", "5491122334455")).toBe(false);
  });

  it("habilita las redes por su tipo de QR", () => {
    for (const id of ["facebook", "youtube", "linkedin", "telegram"]) expect(brandLogoAllowed(id, id, "usuario")).toBe(true);
    expect(brandLogoAllowed("facebook", "youtube", "usuario")).toBe(false);
  });

  it("habilita por dominio en QR de enlace, con o sin protocolo y con subdominios", () => {
    expect(brandLogoAllowed("facebook", "url", "https://www.facebook.com/mipagina")).toBe(true);
    expect(brandLogoAllowed("facebook", "url", "m.facebook.com/mipagina")).toBe(true);
    expect(brandLogoAllowed("facebook", "url", "https://fb.me/abc")).toBe(true);
    expect(brandLogoAllowed("youtube", "url", "https://youtu.be/xyz")).toBe(true);
    expect(brandLogoAllowed("youtube", "url", "https://www.youtube.com/@canal")).toBe(true);
    expect(brandLogoAllowed("linkedin", "url", "https://www.linkedin.com/in/yo")).toBe(true);
    expect(brandLogoAllowed("telegram", "url", "https://t.me/micanal")).toBe(true);
    expect(brandLogoAllowed("whatsapp", "url", "https://wa.me/5491122334455")).toBe(true);
    expect(brandLogoAllowed("instagram", "url", "https://www.instagram.com/yo")).toBe(true);
  });

  it("rechaza destinos que no son de la marca, incluidos dominios que solo lo parecen", () => {
    expect(brandLogoAllowed("facebook", "url", "https://mitienda.com")).toBe(false);
    expect(brandLogoAllowed("facebook", "url", "https://facebook.com.evil.com/x")).toBe(false);
    expect(brandLogoAllowed("facebook", "url", "https://notfacebook.com")).toBe(false);
    expect(brandLogoAllowed("youtube", "url", "https://mitienda.com/?u=youtube.com")).toBe(false);
    expect(brandLogoAllowed("linkedin", "wifi", "")).toBe(false);
    expect(brandLogoAllowed("telegram", "url", "")).toBe(false);
  });

  it("deja libres los símbolos genéricos y los ids desconocidos", () => {
    expect(brandLogoAllowed("website", "url", "https://mitienda.com")).toBe(true);
    expect(brandLogoAllowed("tiktok", "url", "https://mitienda.com")).toBe(true);
  });
});
