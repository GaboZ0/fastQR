import { describe, expect, it } from "vitest";
import { contrasteWcag, validarContentType, validarLote, validarQr, MAX_ITEMS_LOTE, MAX_ITEMS_LOTE_PNG } from "./validar";

const OK = { contenido: "https://fastqr.com.ar/ejemplo", formato: "svg", estatico: true };

function error(cuerpo: unknown) {
  const r = validarQr(cuerpo);
  if (r.ok) throw new Error("se esperaba un error");
  return r.error;
}

describe("validarContentType", () => {
  it("acepta application/json con o sin charset y sin distinguir mayúsculas", () => {
    expect(validarContentType("application/json")).toBeNull();
    expect(validarContentType("Application/JSON; charset=utf-8")).toBeNull();
  });
  it("rechaza lo demás", () => {
    for (const v of [null, "", "text/plain", "application/x-www-form-urlencoded", "application/jsonx", "multipart/form-data; boundary=a"]) {
      expect(validarContentType(v)?.codigo).toBe("TIPO_CONTENIDO_INVALIDO");
    }
  });
});

describe("validarQr: valores por defecto y forma del cuerpo", () => {
  it("aplica los valores por defecto", () => {
    const r = validarQr(OK);
    expect(r).toEqual({
      ok: true,
      valor: {
        contenido: OK.contenido, formato: "svg", correccion: "M", margen_modulos: 0,
        tamano_px: 512, color: "#000000", fondo: "#FFFFFF",
      },
    });
  });
  it("acepta todos los campos válidos", () => {
    const r = validarQr({ ...OK, formato: "png", correccion: "H", margen_modulos: 4, tamano_px: 1024, color: "#112233", fondo: "#ffffff" });
    expect(r.ok).toBe(true);
  });
  it("rechaza cuerpos que no son un objeto", () => {
    for (const v of [null, undefined, [], "texto", 5, true]) expect(error(v).codigo).toBe("CUERPO_INVALIDO");
  });
  it("rechaza claves desconocidas sin nombrarlas", () => {
    const e = error({ ...OK, "https://secreto.gob.ar/x": 1 });
    expect(e.codigo).toBe("PARAMETRO_INVALIDO");
    expect(JSON.stringify(e)).not.toContain("secreto");
  });
  it("exige estatico === true", () => {
    for (const v of [undefined, false, "true", 1, null]) {
      const e = error({ ...OK, estatico: v });
      expect(e.codigo).toBe("PARAMETRO_INVALIDO");
      expect(e.campo).toBe("estatico");
    }
  });
});

describe("validarQr: contenido", () => {
  const casosValidos = [
    "http://a.com",
    "https://a.com",
    "HTTPS://A.COM/Ruta?x=1#y",
    "https://a.com/%20con%20espacios",
    "https://a.com:8443/p?q=ñandú",
    "https://" + "a".repeat(2048 - 8),
  ];
  for (const c of casosValidos) {
    it(`acepta ${c.slice(0, 40)}`, () => expect(validarQr({ ...OK, contenido: c }).ok).toBe(true));
  }

  it("no normaliza el contenido", () => {
    const c = "HTTPS://Ejemplo.COM:443/a/../b?x=%2f";
    const r = validarQr({ ...OK, contenido: c });
    expect(r.ok && r.valor.contenido).toBe(c);
  });

  const casosInvalidos: Array<[string, unknown]> = [
    ["ausente", undefined],
    ["null", null],
    ["número", 5],
    ["objeto", {}],
    ["vacío", ""],
    ["sin esquema", "fastqr.com.ar"],
    ["ftp", "ftp://a.com/x"],
    ["javascript", "javascript:alert(1)"],
    ["data", "data:text/html,hola"],
    ["mailto", "mailto:a@b.com"],
    ["sin barras", "http:a.com"],
    ["sin host", "https://"],
    ["credenciales", "https://usuario:clave@a.com/"],
    ["usuario solo", "https://usuario@a.com/"],
    ["arroba vacía", "https://@a.com/"],
    ["espacio", "https://a.com/con espacio"],
    ["espacio inicial", " https://a.com"],
    ["salto de línea", "https://a.com/\n"],
    ["tabulación", "https://a.com/\t"],
    ["nulo", "https://a.com/\u0000"],
    ["control C1", "https://a.com/\u0085"],
    ["espacio unicode", "https://a.com/ x"],
    ["ancho cero", "https://a.com/​x"],
    ["bidi", "https://a.com/‮x"],
  ];
  for (const [nombre, c] of casosInvalidos) {
    it(`rechaza ${nombre} con CONTENIDO_INVALIDO`, () => {
      const e = error({ ...OK, contenido: c });
      expect(e.codigo).toBe("CONTENIDO_INVALIDO");
      expect(e.campo).toBe("contenido");
    });
  }

  it("rechaza más de 2048 caracteres", () => {
    expect(error({ ...OK, contenido: "https://" + "a".repeat(2048 - 7) }).codigo).toBe("CONTENIDO_INVALIDO");
  });

  it("la validación es barata: no genera la matriz, así que CONTENIDO_DEMASIADO_LARGO se detecta recién al renderizar (tras consumir cupo)", () => {
    const largo = "https://a.com/" + "x".repeat(1500);
    expect(validarQr({ ...OK, contenido: largo, correccion: "H" }).ok).toBe(true);
    expect(validarQr({ ...OK, contenido: largo, correccion: "L" }).ok).toBe(true);
  });
});

describe("validarQr: formato, corrección, margen y tamaño", () => {
  it("formato", () => {
    for (const f of ["svg", "png", "pdf"]) expect(validarQr({ ...OK, formato: f }).ok).toBe(true);
    for (const f of [undefined, "", "jpg", "SVG", 1, null]) expect(error({ ...OK, formato: f }).campo).toBe("formato");
  });
  it("correccion", () => {
    for (const c of ["L", "M", "Q", "H"]) expect(validarQr({ ...OK, correccion: c }).ok).toBe(true);
    for (const c of ["l", "X", "", 1, null]) expect(error({ ...OK, correccion: c }).campo).toBe("correccion");
  });
  it("margen_modulos de 0 a 16, entero", () => {
    for (const v of [0, 1, 16]) expect(validarQr({ ...OK, margen_modulos: v }).ok).toBe(true);
    for (const v of [-1, 17, 1.5, "4", null, NaN, Infinity]) expect(error({ ...OK, margen_modulos: v }).campo).toBe("margen_modulos");
  });
  it("tamano_px de 128 a 2048, entero", () => {
    for (const v of [128, 512, 2048]) expect(validarQr({ ...OK, tamano_px: v }).ok).toBe(true);
    for (const v of [127, 2049, 0, 300.5, "512", null, NaN]) expect(error({ ...OK, tamano_px: v }).campo).toBe("tamano_px");
  });
});

describe("validarQr: colores", () => {
  it("formato #RRGGBB estricto", () => {
    for (const v of ["#fff", "000000", "#00000g", "#0000000", "red", "rgb(0,0,0)", "#000000 ", 0, null]) {
      expect(error({ ...OK, color: v }).campo).toBe("color");
      expect(error({ ...OK, fondo: v }).campo).toBe("fondo");
    }
  });
  it("contraste WCAG: 7:1 pasa, menos falla", () => {
    expect(contrasteWcag("#000000", "#FFFFFF")).toBeCloseTo(21, 5);
    expect(contrasteWcag("#767676", "#FFFFFF")).toBeLessThan(7); // 4,54:1
    expect(validarQr({ ...OK, color: "#595959", fondo: "#FFFFFF" }).ok).toBe(true); // 7,0:1
    expect(error({ ...OK, color: "#767676", fondo: "#FFFFFF" }).codigo).toBe("COLOR_SIN_CONTRASTE");
    expect(error({ ...OK, color: "#777777", fondo: "#888888" }).codigo).toBe("COLOR_SIN_CONTRASTE");
  });
  it("el color debe ser más oscuro que el fondo (sin QR invertido)", () => {
    expect(validarQr({ ...OK, color: "#000000", fondo: "#FFFFFF" }).ok).toBe(true);
    expect(error({ ...OK, color: "#FFFFFF", fondo: "#000000" }).codigo).toBe("COLOR_SIN_CONTRASTE");
  });
  it("acepta mayúsculas y minúsculas", () => {
    expect(validarQr({ ...OK, color: "#0a0a0a", fondo: "#F0F0F0" }).ok).toBe(true);
  });
});

describe("los errores nunca contienen el contenido enviado", () => {
  const secreto = "https://ministerio.gob.ar/expediente/SECRETO-12345";
  const cuerpos: unknown[] = [
    { ...OK, contenido: secreto, formato: "zip" },
    { ...OK, contenido: secreto, correccion: "Z" },
    { ...OK, contenido: secreto, color: "#767676" },
    { ...OK, contenido: secreto, estatico: false },
    { ...OK, contenido: secreto + " con espacio" },
    { ...OK, contenido: "https://u:p@ministerio.gob.ar/SECRETO-12345" },
    { ...OK, contenido: secreto, SECRETO: 1 },
  ];
  for (const [i, c] of cuerpos.entries()) {
    it(`caso ${i + 1}`, () => {
      const r = validarQr(c);
      expect(r.ok).toBe(false);
      expect(JSON.stringify(r)).not.toMatch(/SECRETO|ministerio/i);
    });
  }
});

describe("validarLote", () => {
  const item = (id: string, extra: object = {}) => ({ id, ...OK, ...extra });

  it("acepta un lote válido y conserva el id", () => {
    const r = validarLote({ items: [item("a"), item("b-2", { formato: "png" }), item("C_3")] });
    expect(r.ok && r.valor.map((v) => v.id)).toEqual(["a", "b-2", "C_3"]);
    expect(r.ok && r.valor[1].formato).toBe("png");
  });
  it("acepta exactamente 50 ítems y rechaza 51", () => {
    const hacer = (n: number) => ({ items: Array.from({ length: n }, (_, i) => item(`id${i}`)) });
    expect(MAX_ITEMS_LOTE).toBe(50);
    expect(validarLote(hacer(50)).ok).toBe(true);
    const r = validarLote(hacer(51));
    expect(!r.ok && r.error.codigo).toBe("LOTE_DEMASIADO_GRANDE");
  });
  it("con PNG el lote admite hasta 20 ítems (el PNG es lo más caro de generar)", () => {
    const hacer = (n: number, formato = "png") => ({ items: Array.from({ length: n }, (_, i) => item(`id${i}`, { formato })) });
    expect(MAX_ITEMS_LOTE_PNG).toBe(20);
    expect(validarLote(hacer(20)).ok).toBe(true);
    const r = validarLote(hacer(21));
    expect(!r.ok && r.error.codigo).toBe("LOTE_DEMASIADO_GRANDE");
    expect(!r.ok && r.error.mensaje).toContain("20");
    // Un solo PNG en un lote grande alcanza para aplicar el tope; sin PNG siguen siendo 50.
    const mixto = { items: [...hacer(20, "svg").items, ...hacer(20, "svg").items.map((i) => ({ ...i, id: `b${i.id}` })), item("p", { formato: "png" })] };
    expect(validarLote(mixto).ok).toBe(false);
    expect(validarLote(hacer(50, "svg")).ok).toBe(true);
    expect(validarLote(hacer(50, "pdf")).ok).toBe(true);
  });
  it("rechaza lotes vacíos, sin items o con claves de más", () => {
    for (const v of [{ items: [] }, {}, { items: "x" }, { items: [item("a")], otro: 1 }, null, []]) {
      const r = validarLote(v);
      expect(r.ok).toBe(false);
    }
  });
  it("rechaza ids inválidos, ausentes o repetidos", () => {
    for (const id of ["", "con espacio", "a/b", "ñ", "x".repeat(65), 5, null, undefined]) {
      const r = validarLote({ items: [{ ...OK, id }] });
      expect(!r.ok && r.error.campo).toBe("id");
    }
    expect(validarLote({ items: [item("x".repeat(64))] }).ok).toBe(true);
    const dup = validarLote({ items: [item("a"), item("b"), item("a")] });
    expect(!dup.ok && dup.error.codigo).toBe("ID_DUPLICADO");
    expect(!dup.ok && dup.error.indice).toBe(2);
  });
  it("informa el índice del ítem inválido y no incluye su contenido", () => {
    const r = validarLote({ items: [item("a"), item("b", { contenido: "https://x.com/SECRETO con espacio" })] });
    expect(!r.ok && r.error.codigo).toBe("CONTENIDO_INVALIDO");
    expect(!r.ok && r.error.indice).toBe(1);
    expect(JSON.stringify(r)).not.toContain("SECRETO");
  });
  it("un ítem que no es objeto es inválido", () => {
    const r = validarLote({ items: ["https://a.com"] });
    expect(!r.ok && r.error.codigo).toBe("CUERPO_INVALIDO");
  });
});
