import { LoaderCircle } from "lucide-react";
import { tx } from "../i18n";

// Indicador mientras se descarga el código de una página cargada bajo demanda.
export default function PageLoading({ language = "es" }) {
  return (
    <div className="shortener-empty" role="status" aria-live="polite">
      <LoaderCircle className="loading-spinner" size={26} aria-hidden="true" />
      <p>{tx(language, "Cargando...", "Loading...")}</p>
    </div>
  );
}
