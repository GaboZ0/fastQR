import { useEffect, useRef, useState } from "react";
import { ChevronDown, ChevronUp } from "lucide-react";
import { translateText, tx } from "../i18n";

import { orderTypes } from "./qrTypeOrder";
import useScrollHints from "./editor/useScrollHints";

/**
 * Selector del tipo de contenido: una sola fila deslizable (scroll-snap) y un botón
 * «Ver todos» / «Ver menos» que despliega la grilla completa.
 */
export default function QrTypePicker({ types, qrType, onChange, language }) {
  const [expanded, setExpanded] = useState(false);
  const groupRef = useRef(null);
  const ordered = orderTypes(types);
  const hints = useScrollHints(groupRef, "x");
  const fadeClasses = expanded ? "" : `${hints.hasMoreStart ? " fade-start" : ""}${hints.hasMoreEnd ? " fade-end" : ""}`;

  // En la fila, el tipo elegido siempre queda a la vista.
  useEffect(() => {
    if (expanded) return;
    const selected = groupRef.current?.querySelector('[aria-pressed="true"]');
    if (!selected?.scrollIntoView) return;
    const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    selected.scrollIntoView({ behavior: reduced ? "auto" : "smooth", block: "nearest", inline: "center" });
  }, [qrType, expanded]);

  return (
    <div className="type-picker">
      <div ref={groupRef} className={`type-selector${expanded ? " is-expanded" : ""}${fadeClasses}`} role="group" aria-label={translateText(language, "Elegí qué querés compartir")}>
        {ordered.map((type) => {
          const Icon = type.icon;
          return (
            <button key={type.id}
              className={`type-option ${qrType === type.id ? "selected" : ""}`}
              onClick={() => onChange(type.id)} type="button"
              aria-pressed={qrType === type.id}>
              <Icon size={18} />
              <span>{translateText(language, type.name)}</span>
            </button>
          );
        })}
      </div>
      <button type="button" className="type-picker-toggle" aria-expanded={expanded} onClick={() => setExpanded((value) => !value)}>
        <span>{expanded ? tx(language, "Ver menos", "Show less") : tx(language, "Ver todos", "Show all")}</span>
        {expanded ? <ChevronUp size={16} aria-hidden="true" /> : <ChevronDown size={16} aria-hidden="true" />}
      </button>
    </div>
  );
}
