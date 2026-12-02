import { supabase } from "./supabase";

// Cupos por plan (deben coincidir con public.plan_limits en la base de datos).
export const PLAN_LIMITS = {
  free: { dynamic: 3, links: 10 },
  premium: { dynamic: 25, links: 100 }, // se muestra como "fastqr Pro"
  pro: { dynamic: 100, links: 500 },    // se muestra como "fastqr Premium"
};

export async function fetchPlanUsage() {
  const { data, error } = await supabase.rpc("get_my_plan_usage");
  if (error) throw error;
  return data;
}

export const USAGE_CHANGED_EVENT = "fastqr:usage-changed";
export const notifyUsageChanged = () => {
  try { window.dispatchEvent(new Event(USAGE_CHANGED_EVENT)); } catch { /* Not in a browser. */ }
};

export const planName = (tier, tr) => ({
  free: tr("Gratis", "Free"),
  premium: "fastqr Pro",
  pro: "fastqr Premium",
  unlimited: tr("Ilimitado", "Unlimited"),
}[tier] || tr("Gratis", "Free"));

// Lee el mensaje de error que devuelve una edge function (aunque responda con 4xx).
export async function functionErrorMessage(invokeError, data, fallback) {
  let detail = data?.error || "";
  try {
    const payload = await invokeError?.context?.clone?.().json();
    if (payload?.error) detail = payload.error;
  } catch { /* Keep the fallback. */ }
  return detail || fallback;
}
