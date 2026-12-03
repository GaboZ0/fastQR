import { useEffect, useMemo, useRef, useState } from "react";
import { AlertCircle, CheckCircle2, Download, FileSpreadsheet, LoaderCircle, ShieldCheck } from "lucide-react";
import { tx } from "../i18n";
import { EXAMPLE_CSV, MAX_BULK_ROWS, parseBulkCsv } from "../lib/bulkCsv";
import { BULK_ZIP_NAME, downloadBlob, generateBulkZip } from "../lib/bulkQr";

const MAX_FILE_BYTES = 200 * 1024;
const EXAMPLE_FILE = "ejemplo-qr-masivos.csv";

// Generación masiva de QR estáticos de enlaces. Todo ocurre en el navegador: nada se sube ni se guarda.
export default function BulkQrPage({ language = "es", notify }) {
  const tr = (es, en) => tx(language, es, en);
  const [text, setText] = useState("");
  const [color, setColor] = useState("#171717");
  const [background, setBackground] = useState("#ffffff");
  const [progress, setProgress] = useState(null);
  const [failure, setFailure] = useState("");
  const [fileError, setFileError] = useState("");
  const [done, setDone] = useState(false);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const { rows, errors } = useMemo(() => parseBulkCsv(text, { language }), [text, language]);
  const busy = progress !== null;
  const canDownload = rows.length > 0 && errors.length === 0 && !busy;

  const edit = (value) => { setText(value); setDone(false); setFailure(""); };

  const handleFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setFileError("");
    if (file.size > MAX_FILE_BYTES) {
      setFileError(tr("El archivo supera los 200 KB.", "The file is larger than 200 KB."));
      return;
    }
    try {
      edit(await file.text());
    } catch {
      setFileError(tr("No pudimos leer el archivo.", "We could not read the file."));
    }
  };

  const downloadExample = () => {
    downloadBlob(new Blob(["﻿", EXAMPLE_CSV], { type: "text/csv;charset=utf-8" }), EXAMPLE_FILE);
  };

  const handleGenerate = async () => {
    if (!canDownload) return;
    setFailure("");
    setDone(false);
    setProgress({ done: 0, total: rows.length });
    try {
      const blob = await generateBulkZip(rows, {
        color,
        background,
        onProgress: (n, total) => { if (mounted.current) setProgress({ done: n, total }); },
      });
      downloadBlob(blob, BULK_ZIP_NAME);
      if (mounted.current) setDone(true);
      notify?.(tr("ZIP descargado.", "ZIP downloaded."));
    } catch {
      if (mounted.current) setFailure(tr("No pudimos generar los QR. Probá de nuevo con menos filas.", "We could not generate the QR codes. Try again with fewer rows."));
    } finally {
      if (mounted.current) setProgress(null);
    }
  };

  return (
    <>
      <div className="shortener-intro">
        <h1>{tr("Crear varios QR desde un CSV", "Create many QR codes from a CSV")}</h1>
        <p>{tr(
          `Pegá o subí una lista de enlaces (hasta ${MAX_BULK_ROWS}) y descargá todos los códigos QR en un ZIP, en PNG de 1024 x 1024.`,
          `Paste or upload a list of links (up to ${MAX_BULK_ROWS}) and download all the QR codes in a ZIP, as 1024 x 1024 PNG files.`,
        )}</p>
      </div>

      <section className="shortener-panel bulk-panel">
        <p className="bulk-privacy">
          <ShieldCheck size={16} aria-hidden="true" />
          <span>{tr(
            "Son QR estáticos de enlaces (no dinámicos), no cuentan para ningún cupo. Nada se sube a ningún servidor: todo se genera en tu navegador.",
            "These are static link QR codes (not dynamic), and they do not count toward any quota. Nothing is uploaded to any server: everything is generated in your browser.",
          )}</span>
        </p>

        <label className="field-label" htmlFor="bulk-text">{tr("Lista de enlaces (CSV)", "List of links (CSV)")}</label>
        <textarea
          id="bulk-text"
          className="bulk-text"
          rows={8}
          spellCheck={false}
          value={text}
          onChange={(e) => edit(e.target.value)}
          placeholder={"nombre,url\nMi sitio,https://ejemplo.com"}
        />
        <p className="shortener-disclaimer bulk-help">{tr(
          "Una columna (solo la URL) o dos (nombre,url), con coma o punto y coma. El encabezado es opcional.",
          "One column (just the URL) or two (name,url), separated by comma or semicolon. The header is optional.",
        )}</p>

        <div className="bulk-actions">
          <label className="shortener-refresh bulk-file">
            <FileSpreadsheet size={14} aria-hidden="true" /> {tr("Subir archivo .csv", "Upload .csv file")}
            <input type="file" accept=".csv,text/csv" onChange={handleFile} aria-label={tr("Subir archivo .csv (máx. 200 KB)", "Upload .csv file (max. 200 KB)")} hidden />
          </label>
          <button type="button" className="shortener-refresh" onClick={downloadExample}>
            <Download size={14} aria-hidden="true" /> {tr("Descargar ejemplo", "Download example")}
          </button>
          <span className="bulk-limit">{tr("Máx. 200 KB", "Max. 200 KB")}</span>
        </div>
        {fileError && <p className="shortener-feedback error" role="alert">{fileError}</p>}

        <div className="bulk-colors">
          <label htmlFor="bulk-color">{tr("Color del QR", "QR color")}
            <input id="bulk-color" type="color" value={color} onChange={(e) => setColor(e.target.value)} />
          </label>
          <label htmlFor="bulk-bg">{tr("Color de fondo", "Background color")}
            <input id="bulk-bg" type="color" value={background} onChange={(e) => setBackground(e.target.value)} />
          </label>
        </div>
      </section>

      {errors.length > 0 && (
        <section className="shortener-list-section" aria-label={tr("Errores", "Errors")}>
          <h2 className="bulk-subtitle"><AlertCircle size={16} aria-hidden="true" /> {tr(`Errores (${errors.length})`, `Errors (${errors.length})`)}</h2>
          <p className="shortener-disclaimer bulk-help">{tr("Corregí estas líneas para poder descargar el ZIP.", "Fix these lines to be able to download the ZIP.")}</p>
          <ul className="bulk-errors">
            {errors.map((e, i) => (
              <li key={`${e.line}-${i}`}>{e.line > 0 ? <strong>{tr(`Línea ${e.line}: `, `Line ${e.line}: `)}</strong> : null}{e.message}</li>
            ))}
          </ul>
        </section>
      )}

      {rows.length > 0 && (
        <section className="shortener-list-section" aria-label={tr("Vista previa", "Preview")}>
          <h2 className="bulk-subtitle"><CheckCircle2 size={16} aria-hidden="true" /> {tr(`Filas válidas (${rows.length})`, `Valid rows (${rows.length})`)}</h2>
          <div className="bulk-table-wrap">
            <table className="bulk-table">
              <thead><tr><th scope="col">#</th><th scope="col">{tr("Archivo", "File")}</th><th scope="col">URL</th></tr></thead>
              <tbody>
                {rows.map((r, i) => (
                  <tr key={r.name}><td>{i + 1}</td><td>{r.name}.png</td><td>{r.url}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="bulk-footer">
        <button type="button" className="shortener-primary" onClick={handleGenerate} disabled={!canDownload}>
          {busy ? <LoaderCircle className="loading-spinner" size={16} aria-hidden="true" /> : <Download size={16} aria-hidden="true" />}
          {tr("Descargar ZIP", "Download ZIP")}
        </button>
        {busy && (
          <p role="status" aria-live="polite" className="bulk-progress">
            {tr(`Generando ${progress.done} de ${progress.total}`, `Generating ${progress.done} of ${progress.total}`)}
          </p>
        )}
        {done && !busy && <p role="status" className="bulk-progress">{tr("Listo: el ZIP se descargó.", "Done: the ZIP was downloaded.")}</p>}
        {failure && <p className="shortener-feedback error" role="alert">{failure}</p>}
      </div>
    </>
  );
}
