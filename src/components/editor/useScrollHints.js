import { useCallback, useEffect, useState } from "react";

const TOLERANCE = 2;
const INITIAL = { hasMoreStart: false, hasMoreEnd: false };

/**
 * Detecta si un contenedor con scroll tiene más contenido antes o después de lo visible,
 * para mostrar un degradé de pista. `axis` es "y" (por defecto) o "x".
 */
export default function useScrollHints(ref, axis = "y") {
  const [hints, setHints] = useState(INITIAL);

  const measure = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    const [size, client, pos] = axis === "x"
      ? [el.scrollWidth, el.clientWidth, el.scrollLeft]
      : [el.scrollHeight, el.clientHeight, el.scrollTop];
    const next = {
      hasMoreStart: size > client + TOLERANCE && pos > TOLERANCE,
      hasMoreEnd: size > client + TOLERANCE && pos + client < size - TOLERANCE,
    };
    setHints((prev) => (prev.hasMoreStart === next.hasMoreStart && prev.hasMoreEnd === next.hasMoreEnd ? prev : next));
  }, [ref, axis]);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    measure();
    el.addEventListener("scroll", measure, { passive: true });
    window.addEventListener("resize", measure);
    const resizeObserver = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : null;
    resizeObserver?.observe(el);
    // El contenido cambia de alto al cambiar de tipo, abrir secciones, etc.
    const mutationObserver = typeof MutationObserver !== "undefined" ? new MutationObserver(measure) : null;
    mutationObserver?.observe(el, { childList: true, subtree: true });
    return () => {
      el.removeEventListener("scroll", measure);
      window.removeEventListener("resize", measure);
      resizeObserver?.disconnect();
      mutationObserver?.disconnect();
    };
  }, [ref, measure]);

  return hints;
}
