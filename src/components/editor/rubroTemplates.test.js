import { describe, expect, it } from "vitest";
import { RUBRO_PRESETS, rubroPresetById, shouldSuggestType } from "./rubroTemplates";
import { contrastRatio, luminance } from "./qrDesign";
import { brandLogoAllowed } from "./brandLogos";

const DOT_STYLES = ["square", "dots", "rounded", "extra-rounded", "classy", "classy-rounded"];
const CORNER_STYLES = ["square", "dot", "extra-rounded"];
const TIPOS_APP = ["url", "wifi", "vcard"];

describe("plantillas por rubro", () => {
  it("incluye menú de restaurante, tarjeta de contacto y Wi-Fi para locales", () => {
    expect(RUBRO_PRESETS.map((p) => p.suggestedType).sort()).toEqual(["url", "vcard", "wifi"]);
    expect(rubroPresetById("menu-restaurante").suggestedType).toBe("url");
    expect(rubroPresetById("tarjeta-contacto").suggestedType).toBe("vcard");
    expect(rubroPresetById("wifi-local").suggestedType).toBe("wifi");
  });

  it("cada plantilla tiene textos es/en, ids únicos y el formato de los presets", () => {
    const ids = RUBRO_PRESETS.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of RUBRO_PRESETS) {
      expect(p.es).toBeTruthy();
      expect(p.en).toBeTruthy();
      expect(p.rubro.es && p.rubro.en).toBeTruthy();
      expect(p.color).toMatch(/^#[0-9a-f]{6}$/i);
      expect(p.background).toMatch(/^#[0-9a-f]{6}$/i);
      expect(DOT_STYLES).toContain(p.dots);
      expect(CORNER_STYLES).toContain(p.corners);
      expect(CORNER_STYLES).toContain(p.cornerDots);
      expect(TIPOS_APP).toContain(p.suggestedType);
    }
  });

  it("los colores se escanean bien: contraste alto y código oscuro sobre fondo claro", () => {
    for (const p of RUBRO_PRESETS) {
      expect(contrastRatio(p.color, p.background)).toBeGreaterThanOrEqual(7);
      expect(luminance(p.color)).toBeLessThan(luminance(p.background));
    }
  });

  it("no traen logos de marca ni habilitan uno oficial", () => {
    for (const p of RUBRO_PRESETS) {
      expect(p.logo).toBeUndefined();
      expect(p.logoId).toBeUndefined();
      expect(brandLogoAllowed("instagram", p.suggestedType, "")).toBe(false);
    }
  });

  it("sugiere el tipo solo si el formulario está vacío y es distinto al actual", () => {
    const vacio = { qrType: "url", content: "", wifiName: "", vcardName: "" };
    expect(shouldSuggestType(rubroPresetById("wifi-local"), vacio)).toBe("wifi");
    expect(shouldSuggestType(rubroPresetById("menu-restaurante"), vacio)).toBeNull();
    expect(shouldSuggestType(rubroPresetById("wifi-local"), { ...vacio, content: "https://mitienda.com" })).toBeNull();
    expect(shouldSuggestType(rubroPresetById("tarjeta-contacto"), { ...vacio, qrType: "wifi", wifiName: "Casa" })).toBeNull();
    // Datos de otros tipos (correo, SMS, evento…, contraseña de Wi-Fi, teléfono de vCard) tampoco se pisan.
    expect(shouldSuggestType(rubroPresetById("wifi-local"), { ...vacio, qrType: "email", extra: { to: "ana@ejemplo.com" } })).toBeNull();
    expect(shouldSuggestType(rubroPresetById("menu-restaurante"), { ...vacio, qrType: "wifi", wifiPassword: "secreta123" })).toBeNull();
    expect(shouldSuggestType(rubroPresetById("wifi-local"), { ...vacio, vcardPhone: "+54911" })).toBeNull();
    expect(shouldSuggestType({ id: "x" }, vacio)).toBeNull();
    expect(shouldSuggestType(null, vacio)).toBeNull();
  });
});
