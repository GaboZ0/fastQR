// Lectura y validación del CSV de la generación masiva de QR estáticos de enlaces.
// Módulo puro: no toca el DOM ni la red. Todo ocurre en el navegador.
import { tx } from "../i18n";

export const MAX_BULK_ROWS = 200;
const MAX_NAME_LENGTH = 60;
const MAX_URL_LENGTH = 2000;
const NAME_HEADERS = ["nombre", "name"];
const URL_HEADERS = ["url", "enlace", "link"];

export const EXAMPLE_CSV = [
  "nombre,url",
  "Sitio de fastqr,https://fastqr.com.ar",
  "Instagram,https://www.instagram.com/fastqr",
  "Menú del local,https://ejemplo.com/menu",
].join("\n");

// Divide el texto en registros respetando comillas (con saltos de línea adentro).
// Devuelve [{ line, cells }] con el número de línea (desde 1) donde empieza cada registro.
function tokenize(text, delimiter) {
  const records = [];
  let cells = [];
  let cell = "";
  let inQuotes = false;
  let line = 1;
  let startLine = 1;
  let hasContent = false;

  const endCell = () => { cells.push(cell); cell = ""; };
  const endRecord = () => {
    endCell();
    if (cells.some((c) => c.trim() !== "")) records.push({ line: startLine, cells });
    cells = [];
    hasContent = false;
  };

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') { cell += '"'; i += 1; } else { inQuotes = false; }
      } else {
        if (ch === "\n") line += 1;
        cell += ch;
      }
      continue;
    }
    if (ch === '"' && cell.trim() === "") {
      if (!hasContent) startLine = line;
      inQuotes = true; cell = ""; hasContent = true;
      continue;
    }
    if (ch === delimiter) {
      if (!hasContent) startLine = line;
      endCell(); hasContent = true;
      continue;
    }
    if (ch === "\r" || ch === "\n") {
      if (ch === "\r" && text[i + 1] === "\n") i += 1;
      endRecord();
      line += 1;
      startLine = line;
      continue;
    }
    if (!hasContent) { startLine = line; hasContent = true; }
    cell += ch;
  }
  if (hasContent || cell !== "" || cells.length) endRecord();
  return records;
}

// Elige coma o punto y coma según cuál aparece más fuera de comillas en la primera línea con datos.
function detectDelimiter(text) {
  let commas = 0;
  let semis = 0;
  let inQuotes = false;
  for (const ch of text) {
    if (ch === '"') inQuotes = !inQuotes;
    else if (!inQuotes && (ch === "\n" || ch === "\r")) { if (commas || semis) break; }
    else if (!inQuotes && ch === ",") commas += 1;
    else if (!inQuotes && ch === ";") semis += 1;
  }
  return semis > commas ? ";" : ",";
}

function normalizeUrl(raw, language) {
  const value = String(raw ?? "").trim();
  if (!value) return { error: tx(language, "Falta la URL.", "The URL is missing.") };
  if (value.length > MAX_URL_LENGTH) {
    return { error: tx(language, `La URL supera los ${MAX_URL_LENGTH} caracteres.`, `The URL is longer than ${MAX_URL_LENGTH} characters.`) };
  }
  const onlyHttp = { error: tx(language, "Solo se aceptan enlaces http o https.", "Only http or https links are accepted.") };
  if (/^(javascript|data|vbscript|file|blob):/i.test(value)) return onlyHttp;
  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(value) ? value : `https://${value}`;
  let url;
  try { url = new URL(withProtocol); } catch {
    return { error: tx(language, "No es una URL válida.", "That is not a valid URL.") };
  }
  if (url.protocol !== "http:" && url.protocol !== "https:") return onlyHttp;
  if (!url.hostname.includes(".")) {
    return { error: tx(language, "La URL no es válida: el dominio debe tener un punto (ej.: ejemplo.com).", "The URL is not valid: the domain needs a dot (e.g. example.com).") };
  }
  if (url.username || url.password) {
    return { error: tx(language, "La URL no puede incluir usuario ni contraseña.", "The URL cannot include a username or password.") };
  }
  return { url: url.href, host: url.hostname.replace(/^www\./, "") };
}

function sanitizeName(raw) {
  return String(raw ?? "")
    .replace(/\s+/g, " ")
    // eslint-disable-next-line no-control-regex
    .replace(/[/\\:*?"<>|\u0000-\u001f]/g, "")
    .trim()
    .replace(/^\.+|\.+$/g, "")
    .trim()
    .slice(0, MAX_NAME_LENGTH)
    .trim();
}

function uniqueName(base, used) {
  let name = base;
  let n = 1;
  while (used.has(name.toLowerCase())) {
    n += 1;
    const suffix = `-${n}`;
    name = `${base.slice(0, MAX_NAME_LENGTH - suffix.length)}${suffix}`;
  }
  used.add(name.toLowerCase());
  return name;
}

function isHeader(cells) {
  const first = cells[0].trim().toLowerCase();
  const second = (cells[1] ?? "").trim().toLowerCase();
  if (cells.length === 1) return URL_HEADERS.includes(first);
  return URL_HEADERS.includes(second) && (NAME_HEADERS.includes(first) || !first.includes("."));
}

export function parseBulkCsv(text, { language = "es" } = {}) {
  const clean = String(text ?? "").replace(/^﻿/, "");
  if (!clean.trim()) return { rows: [], errors: [] };

  const records = tokenize(clean, detectDelimiter(clean));
  if (records.length && isHeader(records[0].cells)) records.shift();

  const rows = [];
  const errors = [];
  const used = new Set();

  records.forEach(({ line, cells }) => {
    const single = cells.length === 1;
    const rawName = single ? "" : cells[0];
    const rawUrl = single ? cells[0] : cells[1];
    const parsed = normalizeUrl(rawUrl, language);
    if (parsed.error) { errors.push({ line, message: parsed.error }); return; }
    const base = sanitizeName(rawName) || sanitizeName(`${parsed.host}-${rows.length + 1}`);
    rows.push({ name: uniqueName(base, used), url: parsed.url });
  });

  if (rows.length > MAX_BULK_ROWS) {
    return {
      rows: [],
      errors: [{
        line: 0,
        message: tx(language,
          `El archivo tiene ${rows.length} filas válidas y el máximo es ${MAX_BULK_ROWS}. Dividilo en partes más chicas.`,
          `The file has ${rows.length} valid rows and the maximum is ${MAX_BULK_ROWS}. Split it into smaller parts.`),
      }],
    };
  }
  return { rows, errors };
}

const csvCell = (value) => (/[",\r\n]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value);

// indice.csv del ZIP: nombre de archivo y URL de cada QR.
export function buildIndexCsv(entries) {
  return ["archivo,url", ...entries.map((e) => `${csvCell(e.file)},${csvCell(e.url)}`)].join("\n");
}
