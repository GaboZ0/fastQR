import { createClient } from "npm:@supabase/supabase-js@2.119.0";

const URL = Deno.env.get("SUPABASE_URL") ?? "";
const ANON = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const SERVICE = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const cors = (req: Request): HeadersInit => {
  const origin = req.headers.get("origin") ?? "";
  const allowed = ["https://fastqr.com.ar", "https://www.fastqr.com.ar", "http://localhost:5173", "http://127.0.0.1:5173"];
  const preview = /^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(origin);
  return {
    "Access-Control-Allow-Origin": allowed.includes(origin) || preview ? origin : "https://www.fastqr.com.ar",
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
};
const json = (req: Request, body: unknown, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { ...cors(req), "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
});

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors(req) });
  if (req.method !== "POST") return json(req, { success: false, error: "Método no permitido." }, 405);

  try {
    if (!URL || !ANON || !SERVICE) return json(req, { success: false, error: "Servicio no configurado." }, 500);
    const token = (req.headers.get("authorization") ?? "").match(/^Bearer\s+(.+)$/i)?.[1];
    if (!token) return json(req, { success: false, error: "Iniciá sesión para activar el beneficio." }, 401);

    const auth = createClient(URL, ANON, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: authData, error: authError } = await auth.auth.getUser(token);
    if (authError || !authData.user) return json(req, { success: false, error: "La sesión no es válida." }, 401);

    const body = await req.json().catch(() => null);
    const code = typeof body?.code === "string" ? body.code.trim().toUpperCase() : "";
    if (!/^[A-Z0-9_-]{3,40}$/.test(code)) return json(req, { success: false, error: "Código promocional inválido." }, 400);

    const admin = createClient(URL, SERVICE, { auth: { persistSession: false, autoRefreshToken: false } });
    const { data: campaign, error: campaignError } = await admin
      .from("promotion_campaigns")
      .select("id, code, discount_percent, duration_days, starts_at, ends_at, active")
      .eq("code", code)
      .maybeSingle();
    if (campaignError) throw campaignError;
    const now = Date.now();
    if (!campaign || !campaign.active ||
        (campaign.starts_at && Date.parse(campaign.starts_at) > now) ||
        (campaign.ends_at && Date.parse(campaign.ends_at) <= now)) {
      return json(req, { success: false, error: "Este código promocional no existe o ya no está disponible." }, 404);
    }

    const { data: existing, error: existingError } = await admin
      .from("user_promotion_coupons")
      .select("id, activated_at, expires_at, redeemed_at")
      .eq("user_id", authData.user.id)
      .eq("campaign_id", campaign.id)
      .maybeSingle();
    if (existingError) throw existingError;
    // Single use: once the discount was applied to a purchase (or the coupon expired) it can't be claimed again.
    if (existing && (existing.redeemed_at || Date.parse(existing.expires_at) <= now)) {
      return json(req, { success: false, code: "already_used", error: "Ya usaste este código promocional. Cada código se puede usar una sola vez por cuenta." }, 409);
    }
    if (existing) {
      return json(req, {
        success: true, alreadyClaimed: true, discountPercent: campaign.discount_percent,
        activatedAt: existing.activated_at, expiresAt: existing.expires_at,
      });
    }

    const activatedAt = new Date();
    const expiresAt = new Date(activatedAt.getTime() + Number(campaign.duration_days) * 86400000);
    const { data: claimed, error: claimError } = await admin
      .from("user_promotion_coupons")
      .insert({ user_id: authData.user.id, campaign_id: campaign.id, activated_at: activatedAt.toISOString(), expires_at: expiresAt.toISOString() })
      .select("id, activated_at, expires_at")
      .single();

    if (claimError) {
      if (claimError.code === "23505") {
        const { data: raced } = await admin.from("user_promotion_coupons")
          .select("id, activated_at, expires_at").eq("user_id", authData.user.id).eq("campaign_id", campaign.id).maybeSingle();
        if (raced) return json(req, { success: true, alreadyClaimed: true, discountPercent: campaign.discount_percent, activatedAt: raced.activated_at, expiresAt: raced.expires_at });
      }
      throw claimError;
    }

    return json(req, {
      success: true, alreadyClaimed: false, discountPercent: campaign.discount_percent,
      activatedAt: claimed.activated_at, expiresAt: claimed.expires_at,
    });
  } catch (error) {
    console.error("claim-promotion failed:", error);
    return json(req, { success: false, error: "No pudimos activar el beneficio. Intentá nuevamente." }, 500);
  }
});
