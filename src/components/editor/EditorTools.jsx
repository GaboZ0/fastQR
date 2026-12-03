import { useCallback, useEffect, useRef, useState } from "react";
import {
  Undo2, Redo2, Shuffle, ArrowLeftRight, BookmarkPlus, Bookmark, Trash2,
  ShieldCheck, AlertTriangle, Info, AlertCircle, Type, Shapes, Palette, ImagePlus, Download, LayoutTemplate,
  ChevronLeft, ChevronRight
} from "lucide-react";
import { tx } from "../../i18n";
import { COLOR_SWATCHES } from "./qrDesign";

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
const mod = isMac ? "⌘" : "Ctrl";

export function DesignToolbar({ language, onUndo, onRedo, canUndo, canRedo, onShuffle, onSwap, onSave }) {
  const l = (es, en) => tx(language, es, en);
  return (
    <div className="design-toolbar" role="toolbar" aria-label={l("Herramientas de diseño", "Design tools")}>
      <div className="design-toolbar-group">
        <button type="button" className="design-tool" onClick={onUndo} disabled={!canUndo}
          title={`${l("Deshacer", "Undo")} (${mod}+Z)`} aria-label={l("Deshacer", "Undo")}>
          <Undo2 size={16} />
        </button>
        <button type="button" className="design-tool" onClick={onRedo} disabled={!canRedo}
          title={`${l("Rehacer", "Redo")} (${mod}+Shift+Z)`} aria-label={l("Rehacer", "Redo")}>
          <Redo2 size={16} />
        </button>
      </div>
      <span className="design-toolbar-divider" aria-hidden="true" />
      <div className="design-toolbar-group">
        <button type="button" className="design-tool labeled" onClick={onShuffle} title={l("Generar un diseño aleatorio legible", "Generate a readable random design")}>
          <Shuffle size={16} /><span>{l("Sorprendeme", "Surprise me")}</span>
        </button>
        <button type="button" className="design-tool labeled" onClick={onSwap} title={l("Intercambiar color del código y del fondo", "Swap code and background colors")}>
          <ArrowLeftRight size={16} /><span>{l("Invertir", "Swap")}</span>
        </button>
        <button type="button" className="design-tool labeled accent" onClick={onSave} title={l("Guardar este estilo para reutilizarlo", "Save this style to reuse it")}>
          <BookmarkPlus size={16} /><span>{l("Guardar estilo", "Save style")}</span>
        </button>
      </div>
    </div>
  );
}

function MiniQr({ design }) {
  const fg = design.qrColorMode === "gradient"
    ? `linear-gradient(135deg, ${design.qrGradientColor1}, ${design.qrGradientColor2})`
    : design.color;
  const radius = design.dotStyle === "dots" || design.dotStyle === "small-dots" ? "50%"
    : design.dotStyle === "square" ? "1px" : "3px";
  const cells = [1, 0, 1, 1, 1, 0, 0, 1, 1];
  return (
    <span className="mini-qr" style={{ background: design.backgroundColor, "--mini-fg": fg, "--mini-radius": radius }} aria-hidden="true">
      {cells.map((on, i) => <i key={i} className={on ? "on" : ""} />)}
    </span>
  );
}

export function SavedStyles({ language, items, onApply, onDelete }) {
  const l = (es, en) => tx(language, es, en);
  if (!items.length) return null;
  return (
    <section className="saved-styles" aria-label={l("Mis estilos guardados", "My saved styles")}>
      <div className="saved-styles-heading">
        <Bookmark size={14} />
        <strong>{l("Mis estilos", "My styles")}</strong>
        <small>{l("Se guardan en este navegador", "Stored in this browser")}</small>
      </div>
      <div className="saved-styles-list">
        {items.map((item) => (
          <div className="saved-style-chip" key={item.id}>
            <button type="button" className="saved-style-apply" onClick={() => onApply(item)} title={l("Aplicar estilo", "Apply style")}>
              <MiniQr design={item.design} />
              <span>{item.name}</span>
            </button>
            <button type="button" className="saved-style-delete" onClick={() => onDelete(item.id)} aria-label={l(`Eliminar ${item.name}`, `Delete ${item.name}`)}>
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </section>
  );
}

const LEVEL_ICON = { critical: AlertCircle, warning: AlertTriangle, info: Info };

export function QrInsights({ language, analysis, visible }) {
  const l = (es, en) => tx(language, es, en);
  const [open, setOpen] = useState(false);
  if (!visible) return null;
  const { score, level, contrast, issues } = analysis;
  const label = level === "great" ? l("Excelente legibilidad", "Excellent readability")
    : level === "ok" ? l("Legibilidad aceptable", "Acceptable readability")
      : l("Difícil de escanear", "Hard to scan");
  return (
    <div className={`qr-insights level-${level}`}>
      <button type="button" className="qr-insights-summary" onClick={() => setOpen((v) => !v)} aria-expanded={open}>
        <span className="qr-insights-meter" style={{ "--score": score }} aria-hidden="true">
          <ShieldCheck size={15} />
        </span>
        <span className="qr-insights-copy">
          <strong>{label}</strong>
          <small>{l("Contraste", "Contrast")} {contrast.toFixed(1)}:1 · {issues.length ? l(`${issues.length} sugerencia${issues.length > 1 ? "s" : ""}`, `${issues.length} tip${issues.length > 1 ? "s" : ""}`) : l("sin observaciones", "no issues")}</small>
        </span>
        <span className="qr-insights-score">{score}</span>
      </button>
      {open && (
        <ul className="qr-insights-list">
          {issues.length ? issues.map((issue, index) => {
            const Icon = LEVEL_ICON[issue.level] || Info;
            return <li key={index} className={`issue-${issue.level}`}><Icon size={14} /><span>{issue.text}</span></li>;
          }) : <li className="issue-ok"><ShieldCheck size={14} /><span>{l("Todo en orden. Igual probalo con tu teléfono antes de imprimir.", "All good. Still test it with your phone before printing.")}</span></li>}
        </ul>
      )}
    </div>
  );
}

export function SwatchRow({ value, onChange, language }) {
  const l = (es, en) => tx(language, es, en);
  return (
    <div className="swatch-row" role="group" aria-label={l("Colores sugeridos", "Suggested colors")}>
      {COLOR_SWATCHES.map((swatch) => (
        <button key={swatch} type="button" className={`swatch ${value?.toLowerCase() === swatch ? "active" : ""}`}
          style={{ "--swatch": swatch }} onClick={() => onChange(swatch)} aria-label={swatch} title={swatch.toUpperCase()} />
      ))}
    </div>
  );
}

const SECTIONS = [
  { id: "editor-content", icon: Type, es: "Contenido", en: "Content" },
  { id: "editor-templates", icon: LayoutTemplate, es: "Plantillas", en: "Templates" },
  { id: "editor-shapes", icon: Shapes, es: "Formas", en: "Shapes" },
  { id: "editor-colors", icon: Palette, es: "Colores", en: "Colors" },
  { id: "editor-logo", icon: ImagePlus, es: "Logo", en: "Logo" },
  { id: "editor-export", icon: Download, es: "Exportar", en: "Export" }
];

export function EditorSectionNav({ language, scrollRootRef }) {
  const [active, setActive] = useState(SECTIONS[0].id);

  useEffect(() => {
    const root = scrollRootRef?.current;
    const scrollRoot = root && root.scrollHeight > root.clientHeight + 4 ? root : null;
    const targets = SECTIONS.map((s) => document.getElementById(s.id)).filter(Boolean);
    if (!targets.length || typeof IntersectionObserver === "undefined") return undefined;
    const observer = new IntersectionObserver((entries) => {
      const visible = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (visible[0]) setActive(visible[0].target.id);
    }, { root: scrollRoot, rootMargin: "-10% 0px -65% 0px", threshold: 0 });
    targets.forEach((t) => observer.observe(t));
    return () => observer.disconnect();
  }, [scrollRootRef]);

  const go = (id) => {
    const el = document.getElementById(id);
    if (!el) return;
    setActive(id);
    const behavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth";
    const root = scrollRootRef?.current;
    if (root && root.scrollHeight > root.clientHeight + 4) {
      // Desplaza solo el panel del editor, sin mover la página.
      const navHeight = root.querySelector(".editor-section-nav")?.offsetHeight || 0;
      const top = el.getBoundingClientRect().top - root.getBoundingClientRect().top + root.scrollTop - navHeight - 8;
      root.scrollTo({ top: Math.max(0, top), behavior });
    } else {
      el.scrollIntoView({ behavior, block: "start" });
    }
  };

  const trackRef = useRef(null);
  const [edges, setEdges] = useState({ overflow: false, atStart: true, atEnd: true });

  // Recalcula si la barra desborda y si está en alguno de sus bordes.
  const measure = useCallback(() => {
    const track = trackRef.current;
    if (!track) return;
    const overflow = track.scrollWidth > track.clientWidth + 1;
    const atStart = track.scrollLeft <= 1;
    const atEnd = track.scrollLeft + track.clientWidth >= track.scrollWidth - 1;
    setEdges((prev) => (prev.overflow === overflow && prev.atStart === atStart && prev.atEnd === atEnd ? prev : { overflow, atStart, atEnd }));
  }, []);

  useEffect(() => {
    const track = trackRef.current;
    if (!track) return undefined;
    measure();
    window.addEventListener("resize", measure);
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    observer?.observe(track);

    // Con mouse de escritorio la rueda solo mueve la página: se la traduce a scroll horizontal
    // mientras haya espacio hacia ese lado, y en el borde se la deja pasar a la página.
    const onWheel = (event) => {
      if (Math.abs(event.deltaX) >= Math.abs(event.deltaY)) return;
      const max = track.scrollWidth - track.clientWidth;
      if (max <= 1) return;
      const goingRight = event.deltaY > 0;
      if ((goingRight && track.scrollLeft >= max - 1) || (!goingRight && track.scrollLeft <= 1)) return;
      event.preventDefault();
      track.scrollLeft += event.deltaY;
      measure();
    };
    track.addEventListener("wheel", onWheel, { passive: false });
    return () => {
      window.removeEventListener("resize", measure);
      observer?.disconnect();
      track.removeEventListener("wheel", onWheel);
    };
  }, [measure]);

  const nudge = (direction) => {
    const track = trackRef.current;
    if (!track) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    track.scrollBy({ left: direction * Math.max(120, track.clientWidth * 0.7), behavior: reduced ? "auto" : "smooth" });
  };

  return (
    <nav className="editor-section-nav" aria-label={tx(language, "Secciones del editor", "Editor sections")}>
      {edges.overflow && (
        <button type="button" className="editor-nav-arrow" onClick={() => nudge(-1)} disabled={edges.atStart}
          aria-label={tx(language, "Desplazar secciones a la izquierda", "Scroll sections left")}>
          <ChevronLeft size={16} aria-hidden="true" />
        </button>
      )}
      <div className={`editor-section-track${edges.overflow && !edges.atStart ? " scroll-fade-start" : ""}${edges.overflow && !edges.atEnd ? " scroll-fade-end" : ""}`} ref={trackRef} onScroll={measure}>
        {SECTIONS.map(({ id, icon: Icon, es, en }) => (
          <button key={id} type="button" className={active === id ? "active" : ""} onClick={() => go(id)} aria-current={active === id ? "true" : undefined}>
            <Icon size={14} /><span>{tx(language, es, en)}</span>
          </button>
        ))}
      </div>
      {edges.overflow && (
        <button type="button" className="editor-nav-arrow" onClick={() => nudge(1)} disabled={edges.atEnd}
          aria-label={tx(language, "Desplazar secciones a la derecha", "Scroll sections right")}>
          <ChevronRight size={16} aria-hidden="true" />
        </button>
      )}
    </nav>
  );
}
