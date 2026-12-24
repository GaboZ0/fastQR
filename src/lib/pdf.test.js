import { describe, expect, it } from "vitest";
import { buildPdf } from "./pdf";

describe("buildPdf", () => {
  it("arma un PDF válido: tabla de objetos con posiciones reales e imagen intacta", async () => {
    const jpeg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 250, 0xff, 0xd9]);
    const blob = buildPdf(jpeg, { width: 100, height: 100, widthMm: 210, heightMm: 297, imageWidthMm: 150 });
    expect(blob.type).toBe("application/pdf");
    const buffer = await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.readAsArrayBuffer(blob);
    });
    const text = new TextDecoder("latin1").decode(buffer);
    expect(text.startsWith("%PDF-1.4")).toBe(true);
    expect(text).toContain("/MediaBox [0 0 595.28 841.89]");

    const xref = Number(text.match(/startxref\n(\d+)/)[1]);
    expect(text.slice(xref, xref + 4)).toBe("xref");
    const offsets = [...text.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].map((m) => Number(m[1]));
    expect(offsets).toHaveLength(5);
    offsets.forEach((offset, index) => expect(text.slice(offset, offset + 7)).toBe(`${index + 1} 0 obj`));

    const start = text.indexOf("stream\n", offsets[4]) + 7;
    expect([...new Uint8Array(buffer).slice(start, start + jpeg.length)]).toEqual([...jpeg]);
  });
});
