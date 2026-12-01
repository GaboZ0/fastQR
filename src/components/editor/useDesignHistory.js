import { useCallback, useEffect, useRef, useState } from "react";

const LIMIT = 40;

/**
 * Historial de deshacer/rehacer para el diseño del QR.
 * Agrupa los cambios rápidos (por ejemplo, arrastrar un selector de color)
 * en un solo paso para que deshacer se sienta natural.
 */
export default function useDesignHistory(snapshot, applySnapshot, delay = 450) {
  const key = JSON.stringify(snapshot);
  const committedRef = useRef(snapshot);
  const skipNextRef = useRef(false);
  const [past, setPast] = useState([]);
  const [future, setFuture] = useState([]);

  useEffect(() => {
    if (skipNextRef.current) {
      skipNextRef.current = false;
      committedRef.current = JSON.parse(key);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      const previous = committedRef.current;
      if (JSON.stringify(previous) === key) return;
      setPast((items) => [...items.slice(-(LIMIT - 1)), previous]);
      setFuture([]);
      committedRef.current = JSON.parse(key);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [key, delay]);

  const restore = useCallback((target) => {
    if (JSON.stringify(target) !== key) skipNextRef.current = true;
    committedRef.current = target;
    applySnapshot(target);
  }, [applySnapshot, key]);

  const undo = useCallback(() => {
    const pending = JSON.stringify(committedRef.current) !== key;
    if (pending) {
      // Hay un cambio todavía sin consolidar: volvemos al último estado estable.
      setFuture((items) => [JSON.parse(key), ...items].slice(0, LIMIT));
      restore(committedRef.current);
      return;
    }
    if (!past.length) return;
    const previous = past[past.length - 1];
    setPast((items) => items.slice(0, -1));
    setFuture((items) => [committedRef.current, ...items].slice(0, LIMIT));
    restore(previous);
  }, [key, past, restore]);

  const redo = useCallback(() => {
    if (!future.length) return;
    const [next, ...rest] = future;
    setFuture(rest);
    setPast((items) => [...items.slice(-(LIMIT - 1)), committedRef.current]);
    restore(next);
  }, [future, restore]);

  const pending = JSON.stringify(committedRef.current) !== key;
  return { undo, redo, canUndo: past.length > 0 || pending, canRedo: future.length > 0 };
}
