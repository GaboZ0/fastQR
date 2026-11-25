import { createClient } from "npm:@supabase/supabase-js@2.119.0";
const U=Deno.env.get("SUPABASE_URL")??"",A=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??"",S=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const cors=(r:Request):HeadersInit=>{const o=r.headers.get("origin")??"",a=["https://fastqr.com.ar","https://www.fastqr.com.ar","http://localhost:5173","http://127.0.0.1:5173"];return {"Access-Control-Allow-Origin":a.includes(o)||/^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(o)?o:"https://www.fastqr.com.ar","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};};
const json=(r:Request,b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors(r),"Content-Type":"application/json","Cache-Control":"no-store"}});
const pre=(r:Request)=>new Response("ok",{status:200,headers:cors(r)});
async function getUser(r:Request){if(!U||!A||!S)throw Error("SERVER_CONFIGURATION_ERROR");const t=(r.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!t)throw Error("UNAUTHORIZED");const c=createClient(U,A,{auth:{persistSession:false,autoRefreshToken:false}});const x=await c.auth.getUser(t);if(x.error||!x.data.user)throw Error("UNAUTHORIZED");const db=createClient(U,S,{auth:{persistSession:false,autoRefreshToken:false}});const p=await db.from("profiles").select("is_suspended").eq("id",x.data.user.id).maybeSingle();if(p.error)throw Error("PROFILE_LOOKUP_FAILED");if(p.data?.is_suspended)throw Error("ACCOUNT_SUSPENDED");return {user:x.data.user,db};}
const PAYPAL_ENV=Deno.env.get("PAYPAL_ENVIRONMENT")??"";const PAYPAL_LIVE=PAYPAL_ENV==="live";const API=PAYPAL_LIVE?"https://api-m.paypal.com":"https://api-m.sandbox.paypal.com";const providerEnvironment=PAYPAL_LIVE?"production":"test";
async function getToken(){const id=Deno.env.get("PAYPAL_CLIENT_ID"),secret=Deno.env.get("PAYPAL_CLIENT_SECRET");if(!id||!secret||!["live","sandbox"].includes(PAYPAL_ENV))throw Error("PAYPAL_NOT_CONFIGURED");const r=await fetch(API+"/v1/oauth2/token",{method:"POST",headers:{Authorization:"Basic "+btoa(id+":"+secret),"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials",signal:AbortSignal.timeout(15000)});const d=await r.json().catch(()=>({}));if(!r.ok||typeof d.access_token!=="string")throw Error("PAYPAL_AUTH_FAILED");return d.access_token as string;}
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return pre(req);if(req.method!=="POST")return json(req,{success:false,error:"Método no permitido."},405);
 try{
  const {user,db}=await getUser(req),b=await req.json().catch(()=>null),action=b?.action==="status"?"status":"cancel";
  if(action==="status"){
   const {data:subscription,error}=await db.from("premium_subscriptions").select("status,provider_subscription_id,current_period_start,current_period_end,next_payment_date,cancel_at_period_end,created_at").eq("user_id",user.id).eq("provider","paypal").eq("provider_environment",providerEnvironment).order("created_at",{ascending:false}).limit(1).maybeSingle();
   if(error)throw Error("SUBSCRIPTION_LOOKUP_FAILED");
   return json(req,{success:true,subscription:subscription??null});
  }
  const id=typeof b?.subscriptionId==="string"?b.subscriptionId:"";
  if(!/^I-[A-Z0-9]+$/i.test(id))throw Error("INVALID_REQUEST");
  const {data:sub,error}=await db.from("premium_subscriptions").select("id,status,provider_subscription_id").eq("user_id",user.id).eq("provider","paypal").eq("provider_environment",providerEnvironment).eq("provider_subscription_id",id).maybeSingle();
  if(error||!sub)throw Error("SUBSCRIPTION_NOT_FOUND");
  if(["cancelled","expired"].includes(sub.status))return json(req,{success:true,alreadyCancelled:true});
  const access=await getToken(),r=await fetch(API+"/v1/billing/subscriptions/"+encodeURIComponent(id)+"/cancel",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({reason:"El usuario canceló la renovación automática de FastQR Premium."}),signal:AbortSignal.timeout(20000)});
  if(!r.ok&&r.status!==204){console.error("PayPal cancellation failed:",r.status);throw Error("PAYPAL_CANCEL_FAILED");}
  const saved=await db.from("premium_subscriptions").update({status:"cancelled",cancel_at_period_end:true,cancelled_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",sub.id);
  if(saved.error)throw Error("SUBSCRIPTION_UPDATE_FAILED");
  return json(req,{success:true,cancelled:true,accessUntilPreserved:true});
 }catch(e){const c=e instanceof Error?e.message:"INTERNAL_ERROR",m:Record<string,[number,string]>={UNAUTHORIZED:[401,"Iniciá sesión para continuar."],SERVER_CONFIGURATION_ERROR:[500,"Servicio sin configurar."],PROFILE_LOOKUP_FAILED:[500,"No se pudo validar la cuenta."],ACCOUNT_SUSPENDED:[403,"La cuenta está suspendida."],INVALID_REQUEST:[400,"Solicitud inválida."],SUBSCRIPTION_NOT_FOUND:[404,"No encontramos esa suscripción."],PAYPAL_NOT_CONFIGURED:[503,"PayPal Sandbox no está configurado."],PAYPAL_AUTH_FAILED:[502,"No se pudo autenticar con PayPal."],PAYPAL_CANCEL_FAILED:[502,"PayPal no pudo cancelar la renovación."],SUBSCRIPTION_UPDATE_FAILED:[500,"No se pudo actualizar el estado de la suscripción."]};const [s,msg]=m[c]??[500,"No se pudo cancelar la renovación."];if(s>=500)console.error("PayPal cancel:",c,e);return json(req,{success:false,error:msg,code:c},s);}
});