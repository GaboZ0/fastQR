Deno.serve(async (req: Request) => {
  const headers = { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" };
  if (req.method === "OPTIONS") return new Response("ok", { status: 200, headers });
  return new Response(JSON.stringify({
    success: false,
    code: "LEGACY_CHECKOUT_DISABLED",
    error: "El checkout anterior de Premium y suscripciones está deshabilitado. FastQR está migrando a paquetes de créditos; los pagos se habilitarán cuando conectemos el nuevo flujo de Mercado Pago."
  }), { status: 410, headers });
});
