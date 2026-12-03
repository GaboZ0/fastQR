import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import AppErrorBoundary from "./AppErrorBoundary";
import { captureError } from "../lib/monitoring";

vi.mock("../lib/monitoring", () => ({ captureError: vi.fn() }));

const Rota = () => { throw new Error("falló el chunk"); };

describe("AppErrorBoundary", () => {
  it("muestra los hijos cuando no hay errores", () => {
    render(<AppErrorBoundary><p>todo bien</p></AppErrorBoundary>);
    expect(screen.getByText("todo bien")).toBeInTheDocument();
  });

  it("si un hijo falla, muestra el aviso con botón de recarga y reporta el error", () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    render(<AppErrorBoundary><Rota /></AppErrorBoundary>);
    expect(screen.getByRole("alert")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Recargar|Reload/ })).toBeInTheDocument();
    expect(captureError).toHaveBeenCalledWith(expect.objectContaining({ message: "falló el chunk" }), expect.any(Object));
  });
});
