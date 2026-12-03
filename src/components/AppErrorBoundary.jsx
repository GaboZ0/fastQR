import { Component } from "react";
import { getInitialLanguage, tx } from "../i18n";
import { captureError } from "../lib/monitoring";

// Atrapa los errores de renderizado y de carga de páginas diferidas, que de otro modo dejan la pantalla en blanco.
export default class AppErrorBoundary extends Component {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  componentDidCatch(error, info) {
    captureError(error, { componentStack: info?.componentStack?.slice(0, 1000) });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    const language = getInitialLanguage();
    return (
      <div role="alert" style={{ maxWidth: 480, margin: "20vh auto", padding: 24, textAlign: "center", fontFamily: "system-ui, sans-serif" }}>
        <h1 style={{ fontSize: 22, margin: "0 0 12px" }}>{tx(language, "Algo salió mal", "Something went wrong")}</h1>
        <p style={{ margin: "0 0 20px", color: "#555" }}>
          {tx(language, "No pudimos cargar esta parte de fastqr. Recargá la página para intentarlo de nuevo.", "We couldn't load this part of fastqr. Reload the page to try again.")}
        </p>
        <button type="button" onClick={() => window.location.reload()} style={{ padding: "10px 20px", fontSize: 15, cursor: "pointer" }}>
          {tx(language, "Recargar", "Reload")}
        </button>
      </div>
    );
  }
}
