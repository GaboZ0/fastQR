import { describe, expect, it } from "vitest";
import { suggestPoster, wrapText } from "./poster";

describe("poster", () => {
  it("sugiere textos según el tipo de QR y el idioma", () => {
    expect(suggestPoster("wifi", "es", { wifiName: "Café" })).toEqual({ title: "Wi-Fi gratis", subtitle: "Red: Café. Escaneá para conectarte" });
    expect(suggestPoster("instagram", "en").title).toBe("Follow us on Instagram");
    expect(suggestPoster("url", "es").title).toBe("Visitá nuestra web");
  });

  it("parte el texto por palabras sin perder ninguna", () => {
    const lines = wrapText("  uno dos tres  cuatro ", 8, (value) => value.length);
    expect(lines).toEqual(["uno dos", "tres", "cuatro"]);
    expect(wrapText("   ", 8, (value) => value.length)).toEqual([]);
  });
});
