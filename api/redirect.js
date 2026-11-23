
export default async function handler(req, res) {
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.setHeader("Allow", "GET, HEAD");
    return res.status(405).send("Method not allowed");
  }

  const slug = String(req.query?.slug || "");
  if (!/^[A-Za-z0-9_-]{5,16}$/.test(slug)) {
    return res.status(404).send("Enlace no encontrado");
  }

  const supabaseUrl =
    process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL;

  const anonKey =
    process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || process.env.SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !anonKey) {
    console.error(
      "Faltan SUPABASE_URL o SUPABASE_ANON_KEY en el entorno de Vercel."
    );
    return res.status(500).send("Servicio temporalmente no disponible");
  }

  try {
    const response = await fetch(
      `${supabaseUrl.replace(/\/$/, "")}/rest/v1/rpc/resolve_short_link`,
      {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          apikey: anonKey,
          Authorization: `Bearer ${anonKey}`,
        },
        body: JSON.stringify({ p_slug: slug }),
      }
    );

    if (!response.ok) {
      console.error(
        "Error al resolver enlace:",
        response.status,
        await response.text()
      );
      return res.status(502).send("No se pudo resolver el enlace");
    }

    const result = await response.json();

    const destination = Array.isArray(result)
      ? result[0]?.destination_url
      : result?.destination_url;

    if (!destination) {
      return res.status(404).send("Enlace no encontrado o eliminado");
    }

    let parsed;

    try {
      parsed = new URL(destination);
    } catch {
      return res.status(404).send("Destino inválido");
    }

    if (!["http:", "https:"].includes(parsed.protocol)) {
      return res.status(404).send("Destino inválido");
    }

    res.setHeader("Cache-Control", "no-store, max-age=0");
    res.setHeader("Referrer-Policy", "no-referrer");
    res.setHeader("Location", parsed.toString());

    return res.status(302).end();
  } catch (error) {
    console.error("Error inesperado al redirigir:", error);
    return res.status(500).send("Servicio temporalmente no disponible");
  }
}
