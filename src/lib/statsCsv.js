import { tx } from "../i18n";

const BOM = "﻿";
const EOL = "\r\n";

// Evita que Excel/Sheets interpreten un texto como fórmula.
function guard(value) {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

function cell(value) {
  if (value === null || value === undefined || value === "") return "";
  const text = typeof value === "number" ? String(value) : guard(String(value));
  return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

const row = (values) => values.map(cell).join(",");

function slug(text) {
  const base = String(text || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
  return base.slice(0, 40).replace(/-+$/, "") || "qr";
}

const day = (iso) => String(iso || "").slice(0, 10);

export function csvFileName(qrName, from, to) {
  return `fastqr-estadisticas-${slug(qrName)}-${day(from)}_${day(to)}.csv`;
}

/**
 * Arma el CSV de las estadísticas de un QR dinámico.
 * @param {object|null} analytics respuesta de credits-dynamic-qr-analytics
 * @param {{qrName?: string, from?: string, to?: string, language?: string}} options
 * @returns {string}
 */
export function buildAnalyticsCsv(analytics, { qrName = "", from = "", to = "", language = "es" } = {}) {
  const t = (es, en) => tx(language, es, en);
  const data = analytics || {};
  const lines = [];
  const section = (title, header, rows) => {
    if (lines.length) lines.push("");
    lines.push(row([title]), row(header), ...rows.map(row));
  };
  const pairs = (list) => (Array.isArray(list) ? list : []).map((item) => [item?.name, item?.value]);
  const hourly = Boolean(from && to) && new Date(to) - new Date(from) <= 2 * 86400000;

  section(t("Resumen", "Summary"), [t("Dato", "Field"), t("Valor", "Value")], [
    ["QR", qrName],
    [t("Total", "Total"), data.total ?? 0],
    [t("Personas", "People"), data.human ?? 0],
    ["Bots", data.bots ?? 0],
    [t("Desde", "From"), from],
    [t("Hasta", "To"), to],
  ]);
  section(
    hourly ? t("Visitas por hora", "Visits per hour") : t("Visitas por día", "Visits per day"),
    [hourly ? t("Hora (UTC)", "Hour (UTC)") : t("Fecha (UTC)", "Date (UTC)"), t("Personas", "People"), "Bots"],
    (data.daily || []).map((d) => [d?.at, d?.human ?? 0, d?.bots ?? 0]),
  );
  const nameHeader = [t("Nombre", "Name"), t("Cantidad", "Count")];
  section(t("Dispositivos", "Devices"), nameHeader, pairs(data.devices));
  section(t("Navegadores", "Browsers"), nameHeader, pairs(data.browsers));
  section(t("Sistemas", "Systems"), nameHeader, pairs(data.systems));
  section(t("Países", "Countries"), nameHeader, pairs(data.countries));
  section(t("Orígenes", "Referrers"), nameHeader, pairs(data.referrers));
  section(
    t("Últimos escaneos", "Last scans"),
    [t("Fecha", "Date"), t("Dispositivo", "Device"), t("Navegador", "Browser"), t("Sistema", "System"), t("País", "Country"), t("Origen", "Referrer"), "Bot", t("Método", "Method")],
    (data.recent || []).map((e) => [e?.at, e?.device, e?.browser, e?.os, e?.country, e?.referrer, e?.bot ? t("Sí", "Yes") : "No", e?.method]),
  );
  return BOM + lines.join(EOL) + EOL;
}
