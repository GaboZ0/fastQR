import { createClient, type User } from "npm:@supabase/supabase-js@2.119.0";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_ANON_KEY = Deno.env.get("SUPABASE_ANON_KEY") ?? Deno.env.get("SUPABASE_PUBLISHABLE_KEY") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";

const allowedOrigins = new Set(["https://fastqr.com.ar","https://www.fastqr.com.ar","http://localhost:5173","http://127.0.0.1:5173"]);

export function corsHeaders(req: Request): HeadersInit {
  const origin=req.headers.get("origin")??"";
  const preview=/^https:\/\/(?:fast-qr-[a-z0-9-]+|fast-[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(origin);
  return {"Access-Control-Allow-Origin":allowedOrigins.has(origin)||preview?origin:"https://www.fastqr.com.ar","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-request-id","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};
}
export function json(req:Request,body:unknown,status=200):Response {
  return new Response(JSON.stringify(body),{status,headers:{...corsHeaders(req),"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
}
export function preflight(req:Request):Response { return new Response("ok",{status:200,headers:corsHeaders(req)}); }
export function getAdminClient() {
  if(!SUPABASE_URL||!SUPABASE_SERVICE_ROLE_KEY) throw new Error("SERVER_CONFIGURATION_ERROR");
  return createClient(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
}
export async function requireActiveUser(req:Request):Promise<{user:User;admin:ReturnType<typeof getAdminClient>}> {
  if(!SUPABASE_URL||!SUPABASE_ANON_KEY||!SUPABASE_SERVICE_ROLE_KEY) throw new Error("SERVER_CONFIGURATION_ERROR");
  const token=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];
  if(!token) throw new Error("UNAUTHORIZED");
  const authClient=createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data,error}=await authClient.auth.getUser(token);
  if(error||!data.user) throw new Error("UNAUTHORIZED");
  const admin=getAdminClient();
  const {data:profile,error:profileError}=await admin.from("profiles").select("is_suspended").eq("id",data.user.id).maybeSingle();
  if(profileError) throw new Error("PROFILE_LOOKUP_FAILED");
  if(profile?.is_suspended) throw new Error("ACCOUNT_SUSPENDED");
  return {user:data.user,admin};
}
export async function readJson(req:Request):Promise<Record<string,unknown>> {
  const value=await req.json().catch(()=>null);
  if(!value||typeof value!=="object"||Array.isArray(value)) throw new Error("INVALID_JSON");
  return value as Record<string,unknown>;
}
export function normalizeDestination(value:unknown):string {
  if(typeof value!=="string"||value.trim().length<1||value.trim().length>2048) throw new Error("INVALID_DESTINATION_URL");
  const raw=value.trim(); let parsed:URL;
  try { parsed=new URL(/^https?:\/\//i.test(raw)?raw:`https://${raw}`); } catch { throw new Error("INVALID_DESTINATION_URL"); }
  if(!["http:","https:"].includes(parsed.protocol)||!parsed.hostname||parsed.username||parsed.password) throw new Error("INVALID_DESTINATION_URL");
  if(["localhost","localhost.localdomain","127.0.0.1","0.0.0.0","::1"].includes(parsed.hostname.toLowerCase())) throw new Error("LOCAL_DESTINATIONS_NOT_ALLOWED");
  return parsed.toString();
}
export function errorResponse(req:Request,error:unknown):Response {
  const code=error instanceof Error?error.message:"INTERNAL_ERROR";
  const known:Record<string,{status:number;message:string}>={
    UNAUTHORIZED:{status:401,message:"Iniciá sesión para continuar."},
    ACCOUNT_SUSPENDED:{status:403,message:"La cuenta está suspendida."},
    INSUFFICIENT_SHORT_LINK_CREDITS:{status:402,message:"No tenés créditos disponibles."},
    INSUFFICIENT_UNIFIED_CREDITS:{status:402,message:"No tenés créditos disponibles. Esperá la próxima recarga o comprá un paquete de créditos."},
    DAILY_CREDIT_GRANT_FAILED:{status:500,message:"No se pudo actualizar tu recarga diaria."},
    PLAN_LIMIT_REACHED_DYNAMIC_QR:{status:403,message:"Llegaste al máximo de QR dinámicos de tu plan. Borrá uno que no uses, pasate a un plan superior o sumá cupos extra."},
    PLAN_LIMIT_REACHED_SHORT_LINK:{status:403,message:"Llegaste al máximo de enlaces cortos de tu plan. Borrá uno que no uses, pasate a un plan superior o sumá cupos extra."},
    DAILY_LIMIT_REACHED_DYNAMIC_QR:{status:429,message:"Creaste muchos QR dinámicos hoy. Podés volver a crear en unas horas."},
    DAILY_LIMIT_REACHED_SHORT_LINK:{status:429,message:"Creaste muchos enlaces cortos hoy. Podés volver a crear en unas horas."},
    INSUFFICIENT_DYNAMIC_QR_CREDITS:{status:402,message:"No tenés créditos disponibles para crear QR dinámicos."},
    INVALID_DESTINATION_URL:{status:400,message:"Ingresá una URL HTTP o HTTPS válida."},
    LOCAL_DESTINATIONS_NOT_ALLOWED:{status:400,message:"No se permiten direcciones locales."},
    INVALID_JSON:{status:400,message:"La solicitud no tiene un formato válido."},
    INVALID_REQUEST:{status:400,message:"Faltan datos obligatorios."},
    PROFILE_LOOKUP_FAILED:{status:500,message:"No se pudo validar la cuenta."},
    SERVER_CONFIGURATION_ERROR:{status:500,message:"El servicio todavía no está configurado."},
    EXCHANGE_RATE_UNAVAILABLE:{status:503,message:"No pudimos obtener la cotización MEP. Intentá nuevamente más tarde."},
    REFUND_REQUEST_FAILED:{status:500,message:"No se pudo registrar la solicitud de devolución."},
    BALANCE_LOOKUP_FAILED:{status:500,message:"No se pudo consultar el saldo."}
  };
  const result=known[code]??{status:500,message:"No se pudo completar la operación. Intentá nuevamente."};
  if(result.status>=500) console.error("Credits function error:",code,error);
  return json(req,{success:false,error:result.message,code},result.status);
}