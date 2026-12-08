import { tx } from "../i18n";

// Esqueleto mientras se descarga el código de una página cargada bajo demanda.
export default function PageLoading({ language = "es" }) {
  return (
    <div className="fq-skeleton" role="status" aria-live="polite">
      <span className="fq-skeleton-bar fq-skeleton-title" aria-hidden="true" />
      <span className="fq-skeleton-bar" aria-hidden="true" />
      <span className="fq-skeleton-bar fq-skeleton-short" aria-hidden="true" />
      <span className="fq-visually-hidden">{tx(language, "Cargando...", "Loading...")}</span>
    </div>
  );
}
