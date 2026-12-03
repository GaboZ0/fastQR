// API cerrada de QR estáticos (plan 11). Autenticación propia con `Authorization: Bearer fqr_live_…`
// (verify_jwt = false en config.toml). La lógica vive en handler.ts para poder probarla.
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { manejar } from "./handler.ts";

export { manejar };

const admin = createClient(Deno.env.get("SUPABASE_URL") ?? "", Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", {
  auth: { persistSession: false },
});

Deno.serve((req: Request) => manejar(req, { admin }));
