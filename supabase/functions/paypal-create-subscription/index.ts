import { readReactivateFlag, reactivationStart } from "../_shared/reactivation.ts";
import { alertDuplicateSubscription, findLiveSubscription } from "../_shared/subscriptions.ts";
import { reportError } from "../_shared/sentry.ts";
import { reserveCoupon } from "../_shared/coupons.ts";
import { releaseCouponByRef } from "../_shared/coupons-release.ts";
import { createClient } from "npm:@supabase/supabase-js@2.119.0";
const SUPABASE_URL=Deno.env.get("SUPABASE_URL")??"",ANON=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??"",SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const cors=(r:Request):HeadersInit=>{const o=r.headers.get("origin")??"",a=["https://fastqr.com.ar","https://www.fastqr.com.ar","http://localhost:5173","http://127.0.0.1:5173"];return {"Access-Control-Allow-Origin":a.includes(o)||/^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(o)?o:"https://www.fastqr.com.ar","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};};
const json=(r:Request,b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors(r),"Content-Type":"application/json","Cache-Control":"no-store"}});
const preflight=(r:Request)=>new Response("ok",{status:200,headers:cors(r)});
async function auth(r:Request){if(!SUPABASE_URL||!ANON||!SERVICE)throw Error("SERVER_CONFIGURATION_ERROR");const t=(r.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!t)throw Error("UNAUTHORIZED");const a=createClient(SUPABASE_URL,ANON,{auth:{persistSession:false,autoRefreshToken:false}});const {data,error}=await a.auth.getUser(t);if(error||!data.user)throw Error("UNAUTHORIZED");const db=createClient(SUPABASE_URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});const p=await db.from("profiles").select("is_suspended,role").eq("id",data.user.id).maybeSingle();if(p.error)throw Error("PROFILE_LOOKUP_FAILED");if(p.data?.is_suspended)throw Error("ACCOUNT_SUSPENDED");return {user:data.user,db};}
const PAYPAL_ENV=Deno.env.get("PAYPAL_ENVIRONMENT")??"";const PAYPAL_LIVE=PAYPAL_ENV==="live";const API=PAYPAL_LIVE?"https://api-m.paypal.com":"https://api-m.sandbox.paypal.com";const providerEnvironment=PAYPAL_LIVE?"production":"test";const metadataEnvironment=PAYPAL_LIVE?"live":"sandbox";
async function token(){const id=Deno.env.get("PAYPAL_CLIENT_ID"),secret=Deno.env.get("PAYPAL_CLIENT_SECRET");if(!id||!secret||!["live","sandbox"].includes(PAYPAL_ENV))throw Error("PAYPAL_NOT_CONFIGURED");const r=await fetch(API+"/v1/oauth2/token",{method:"POST",headers:{Authorization:"Basic "+btoa(id+":"+secret),"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials",signal:AbortSignal.timeout(15000)});const d=await r.json().catch(()=>({}));if(!r.ok||typeof d.access_token!=="string")throw Error("PAYPAL_AUTH_FAILED");return d.access_token as string;}
async function paypal(access:string,path:string,method="GET",body?:unknown,requestId?:string){const headers:Record<string,string>={Authorization:"Bearer "+access,Accept:"application/json","Content-Type":"application/json"};if(requestId)headers["PayPal-Request-Id"]=requestId;const r=await fetch(API+path,{method,headers,body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(20000)});const d=await r.json().catch(()=>({}));if(!r.ok){console.error("PayPal subscription API:",method,path,r.status,d?.name);throw Error("PAYPAL_SUBSCRIPTION_API_FAILED");}return d;}
function fail(r:Request,e:unknown){const c=e instanceof Error?e.message:"INTERNAL_ERROR",m:Record<string,[number,string]>={SUBSCRIPTION_ALREADY_ACTIVE:[409,"Ya tenés una suscripción activa. Cancelá la renovación actual antes de crear otra."],UNAUTHORIZED:[401,"Iniciá sesión para continuar."],ACCOUNT_SUSPENDED:[403,"La cuenta está suspendida."],SERVER_CONFIGURATION_ERROR:[500,"Servicio sin configurar."],PROFILE_LOOKUP_FAILED:[500,"No se pudo validar la cuenta."],PAYPAL_NOT_CONFIGURED:[503,"PayPal no está configurado para el entorno seleccionado."],PAYPAL_AUTH_FAILED:[502,"No se pudo autenticar con PayPal."],PAYPAL_SUBSCRIPTION_API_FAILED:[502,"PayPal no pudo preparar la suscripción."],SUBSCRIPTION_RECORD_FAILED:[500,"No se pudo registrar la suscripción."],INVALID_REQUEST:[400,"Solicitud inválida."]};const [s,msg]=m[c]??[500,"No se pudo iniciar la suscripción."];if(s>=500)console.error("PayPal subscription error:",c,e);return json(r,{success:false,error:msg,code:c},s);}
function siteOrigin(req:Request){const origin=req.headers.get("origin")??"";const trusted=origin==="https://fastqr.com.ar"||origin==="https://www.fastqr.com.ar"||/^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(origin)||origin==="http://localhost:5173"||origin==="http://127.0.0.1:5173";return trusted?origin:"https://www.fastqr.com.ar";}
Deno.serve(async(req:Request)=>{
 const couponRef=crypto.randomUUID();
 if(req.method==="OPTIONS")return preflight(req);if(req.method!=="POST")return json(req,{success:false,error:"Método no permitido."},405);
 let localId:string|undefined;
 try{
  const {user,db}=await auth(req),access=await token(),origin=siteOrigin(req);
  const reactivating=await readReactivateFlag(req);
  const startTime=reactivating?await reactivationStart(db,user.id,"paypal",providerEnvironment):null;
  const {data:existing,error:existingError}=await db.from("premium_subscriptions").select("id,provider_subscription_id,status").eq("user_id",user.id).eq("provider","paypal").eq("provider_environment",providerEnvironment).in("status",["pending","authorized","active","past_due","paused"]).limit(1).maybeSingle();
  if(existingError)throw Error("SUBSCRIPTION_RECORD_FAILED");
  if(existing?.provider_subscription_id)return json(req,{success:true,alreadyExists:true,subscriptionId:existing.provider_subscription_id,status:existing.status});
  const liveElsewhere=await findLiveSubscription(db,user.id,providerEnvironment);
  if(liveElsewhere){if(liveElsewhere.provider!=="paypal")await alertDuplicateSubscription(db,{userId:user.id,provider:"paypal",subscriptionId:String(liveElsewhere.provider_subscription_id??liveElsewhere.id),stage:"create-subscription"},{report:reportError});throw Error("SUBSCRIPTION_ALREADY_ACTIVE");}
  const coupon=reactivating?null:await reserveCoupon(db, user.id, couponRef);
  let {data:catalog,error:catalogError}=await db.from("paypal_catalog").select("product_id,monthly_standard_plan_id,monthly_promo_plan_id").eq("environment",metadataEnvironment).maybeSingle();
  if(catalogError)throw Error("SUBSCRIPTION_RECORD_FAILED");
  if(!catalog){
   const product=await paypal(access,"/v1/catalogs/products","POST",{name:"FastQR Premium",description:"Suscripción mensual a FastQR Premium",type:"SERVICE",category:"SOFTWARE"},crypto.randomUUID());
   if(typeof product.id!=="string")throw Error("PAYPAL_SUBSCRIPTION_API_FAILED");
   const saved=await db.from("paypal_catalog").upsert({environment:metadataEnvironment,product_id:product.id,updated_at:new Date().toISOString()},{onConflict:"environment"});
   if(saved.error)throw Error("SUBSCRIPTION_RECORD_FAILED");
   catalog={product_id:product.id,monthly_standard_plan_id:null,monthly_promo_plan_id:null};
  }
  if(!catalog.monthly_standard_plan_id){
   const standardPlan=await paypal(access,"/v1/billing/plans","POST",{
    product_id:catalog.product_id,name:"FastQR Premium mensual",description:"Acceso Premium con renovación automática mensual",
    billing_cycles:[{frequency:{interval_unit:"MONTH",interval_count:1},tenure_type:"REGULAR",sequence:1,total_cycles:0,pricing_scheme:{fixed_price:{value:"3.99",currency_code:"USD"}}}],
    payment_preferences:{auto_bill_outstanding:true,setup_fee_failure_action:"CONTINUE",payment_failure_threshold:3}
   },crypto.randomUUID());
   if(typeof standardPlan.id!=="string")throw Error("PAYPAL_SUBSCRIPTION_API_FAILED");
   const saved=await db.from("paypal_catalog").update({monthly_standard_plan_id:standardPlan.id,updated_at:new Date().toISOString()}).eq("environment",metadataEnvironment);
   if(saved.error)throw Error("SUBSCRIPTION_RECORD_FAILED");
   catalog.monthly_standard_plan_id=standardPlan.id;
  }
  if(coupon&&!catalog.monthly_promo_plan_id){
   const promoPlan=await paypal(access,"/v1/billing/plans","POST",{
    product_id:catalog.product_id,name:"FastQR Premium mensual · lanzamiento 50%",description:"Primer mes con descuento promocional y luego precio mensual estándar",
    billing_cycles:[
     {frequency:{interval_unit:"MONTH",interval_count:1},tenure_type:"TRIAL",sequence:1,total_cycles:1,pricing_scheme:{fixed_price:{value:"2.00",currency_code:"USD"}}},
     {frequency:{interval_unit:"MONTH",interval_count:1},tenure_type:"REGULAR",sequence:2,total_cycles:0,pricing_scheme:{fixed_price:{value:"3.99",currency_code:"USD"}}}
    ],
    payment_preferences:{auto_bill_outstanding:true,setup_fee_failure_action:"CONTINUE",payment_failure_threshold:3}
   },crypto.randomUUID());
   if(typeof promoPlan.id!=="string")throw Error("PAYPAL_SUBSCRIPTION_API_FAILED");
   const saved=await db.from("paypal_catalog").update({monthly_promo_plan_id:promoPlan.id,updated_at:new Date().toISOString()}).eq("environment",metadataEnvironment);
   if(saved.error)throw Error("SUBSCRIPTION_RECORD_FAILED");
   catalog.monthly_promo_plan_id=promoPlan.id;
  }
  const selectedPlanId=coupon?catalog.monthly_promo_plan_id:catalog.monthly_standard_plan_id;
  if(typeof selectedPlanId!=="string")throw Error("PAYPAL_SUBSCRIPTION_API_FAILED");
  const {data:row,error:insertError}=await db.from("premium_subscriptions").insert({
   user_id:user.id,provider:"paypal",status:"pending",provider_environment:providerEnvironment,
   reference_amount_usd:3.99,plan_code:"premium_monthly",billing_interval:"monthly",
   promotion_coupon_id:coupon?.id??null,cancel_at_period_end:false
  }).select("id").single();
  if(insertError||!row?.id)throw Error("SUBSCRIPTION_RECORD_FAILED");
  localId=row.id;
  const sub=await paypal(access,"/v1/billing/subscriptions","POST",{
   plan_id:selectedPlanId,custom_id:localId,...(startTime?{start_time:startTime}:{}),
   application_context:{brand_name:"FastQR",user_action:"SUBSCRIBE_NOW",return_url:origin+"/pagos/suscripcion/resultado",cancel_url:origin+"/pagos/suscripcion/cancelada"}
  },localId);
  if(typeof sub.id!=="string")throw Error("PAYPAL_SUBSCRIPTION_API_FAILED");
  const saved=await db.from("premium_subscriptions").update({provider_subscription_id:sub.id}).eq("id",localId);
  if(saved.error)throw Error("SUBSCRIPTION_RECORD_FAILED");
  const approval=Array.isArray(sub.links)?sub.links.find((x:{rel?:string})=>x.rel==="approve")?.href:null;
  if(typeof approval!=="string"||!approval.startsWith(PAYPAL_LIVE?"https://www.paypal.com/":"https://www.sandbox.paypal.com/"))throw Error("PAYPAL_SUBSCRIPTION_API_FAILED");
  return json(req,{success:true,subscriptionId:sub.id,approvalUrl:approval,planCode:"premium_monthly",amountUsd:coupon?2:3.99,standardAmountUsd:3.99,discountPercent:coupon?.percent??0,currency:"USD"});
 }catch(e){await releaseCouponByRef(couponRef);if(localId){const {db}=await auth(req).catch(()=>({db:null}));if(db)await db.from("premium_subscriptions").update({status:"cancelled"}).eq("id",localId);}return fail(req,e);}
});