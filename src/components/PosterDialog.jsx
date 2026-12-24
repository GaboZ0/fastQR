import { useEffect, useRef, useState } from "react";
import { Download, X } from "lucide-react";
import { tx } from "../i18n";
import { captureError } from "../lib/monitoring";
import { downloadBlob } from "../lib/downloadBlob";
import { canvasToPdf } from "../lib/pdf";
import { PAPER_SIZES, drawPoster, suggestPoster } from "../lib/poster";

// Cartel listo para imprimir con el QR que la persona ya diseñó.
export default function PosterDialog({ language, qrType, wifiName, color, qrBlob, notify, onDownloaded, onClose }) {
  const l = (es, en) => tx(language, es, en);
  const dialogRef = useRef(null);
  const canvasRef = useRef(null);
  const [text, setText] = useState(() => suggestPoster(qrType, language, { wifiName }));
  const [paper, setPaper] = useState("a4");
  const [withColor, setWithColor] = useState(false);
  const [qrImage, setQrImage] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => { dialogRef.current?.showModal(); }, []);

  useEffect(() => {
    let active = true;
    Promise.all([qrBlob.then((blob) => createImageBitmap(blob)), document.fonts?.load("800 100px Inter"), document.fonts?.load("500 100px Inter")])
      .then(([image]) => { if (active) setQrImage(image); })
      .catch((error) => {
        captureError(error, { where: "cartel" });
        notify(l("No se pudo preparar el cartel. Volvé a intentarlo.", "We couldn't prepare the poster. Try again."), "error");
        if (active) onClose();
      });
    return () => { active = false; };
    // El QR no cambia mientras el cartel está abierto.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (qrImage) drawPoster(canvasRef.current, qrImage, { ...text, accent: withColor ? color : "" });
  }, [qrImage, text, withColor, color]);

  const download = async (format) => {
    setBusy(true);
    setError("");
    try {
      const canvas = canvasRef.current;
      const blob = format === "pdf"
        ? await canvasToPdf(canvas, PAPER_SIZES[paper])
        : await new Promise((resolve) => canvas.toBlob(resolve, "image/png"));
      if (!blob) throw new Error("blob");
      downloadBlob(blob, `fastqr-${l("cartel", "poster")}.${format}`);
      // Se cierra para que se vea el aviso de descarga, que queda detrás de un diálogo modal.
      onClose();
      await onDownloaded();
    } catch (failure) {
      captureError(failure, { where: "cartel", format });
      setError(l("No se pudo descargar el cartel. Volvé a intentarlo.", "We couldn't download the poster. Try again."));
      setBusy(false);
    }
  };

  const update = (name) => (event) => setText((prev) => ({ ...prev, [name]: event.target.value }));

  return (
    <dialog ref={dialogRef} className="poster-dialog" aria-labelledby="poster-title" onClose={onClose}
      onClick={(event) => { if (event.target === dialogRef.current) dialogRef.current.close(); }}>
      <div className="poster-body">
        <div className="poster-preview">
          <canvas ref={canvasRef} role="img" aria-label={l("Vista previa del cartel", "Poster preview")} />
        </div>
        <div className="poster-controls">
          <header>
            <h2 id="poster-title">{l("Cartel para imprimir", "Printable poster")}</h2>
            <button type="button" className="poster-close" onClick={() => dialogRef.current.close()} aria-label={l("Cerrar", "Close")}><X size={18} /></button>
          </header>
          <label>
            <span>{l("Título", "Title")}</span>
            <input type="text" maxLength={60} value={text.title} onChange={update("title")} />
          </label>
          <label>
            <span>{l("Texto debajo del QR", "Text below the QR")}</span>
            <input type="text" maxLength={110} value={text.subtitle} onChange={update("subtitle")} />
          </label>
          <label>
            <span>{l("Tamaño", "Size")}</span>
            <select value={paper} onChange={(event) => setPaper(event.target.value)}>
              <option value="a4">{l("A4 · pared o vidriera", "A4 · wall or window")}</option>
              <option value="a5">{l("A5 · mostrador", "A5 · counter")}</option>
              <option value="a6">{l("A6 · mesa", "A6 · table")}</option>
            </select>
          </label>
          <label className="poster-check">
            <input type="checkbox" checked={withColor} onChange={(event) => setWithColor(event.target.checked)} />
            <span>{l("Usar el color del QR de fondo", "Use the QR color as background")}</span>
          </label>
          {error && <p className="poster-error" role="alert">{error}</p>}
          <div className="poster-actions">
            <button type="button" className="poster-primary" onClick={() => download("pdf")} disabled={!qrImage || busy}><Download size={17} /> {l("Descargar PDF", "Download PDF")}</button>
            <button type="button" onClick={() => download("png")} disabled={!qrImage || busy}>PNG</button>
          </div>
        </div>
      </div>
    </dialog>
  );
}
