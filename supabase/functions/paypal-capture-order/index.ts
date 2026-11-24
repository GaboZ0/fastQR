import { createClient } from "npm:@supabase/supabase-js@2.119.0";
const URL0=Deno.env.get("SUPABASE_URL")??"", ANON=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??"", SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const cors=(r:Request):HeadersInit=>{const o=r.headers.get("origin")??"",a=["https://fastqr.com.ar","https://www.fastqr.com.ar","http://localhost:5173","http://127.0.0.1:5173"];return {"Access-Control-Allow-Origin":a.includes(o)||/^https:\/\/(?:fast-qr-[a-z0-9-]+|fast-[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(o)?o:"https://www.fastqr.com.ar","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-request-id","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};};
const json=(r:Request,b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors(r),"Content-Type":"application/json","Cache-Control":"no-store"}});
const preflight=(r:Request)=>new Response("ok",{status:200,headers:cors(r)});
async function auth(r:Request){if(!URL0||!ANON||!SERVICE)throw Error("SERVER_CONFIGURATION_ERROR");const t=(r.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!t)throw Error("UNAUTHORIZED");const a=createClient(URL0,ANON,{auth:{persistSession:false,autoRefreshToken:false}});const {data,error}=await a.auth.getUser(t);if(error||!data.user)throw Error("UNAUTHORIZED");const db=createClient(URL0,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});const p=await db.from("profiles").select("is_suspended").eq("id",data.user.id).maybeSingle();if(p.error)throw Error("PROFILE_LOOKUP_FAILED");if(p.data?.is_suspended)throw Error("ACCOUNT_SUSPENDED");return {user:data.user,db};}
async function body(r:Request){const v=await r.json().catch(()=>null);if(!v||typeof v!=="object"||Array.isArray(v))throw Error("INVALID_JSON");return v as Record<string,unknown>;}
function fail(r:Request,e:unknown){const c=e instanceof Error?e.message:"INTERNAL_ERROR";const m:Record<string,[number,string]>={UNAUTHORIZED:[401,"Iniciá sesión para continuar."],ACCOUNT_SUSPENDED:[403,"La cuenta está suspendida."],SERVER_CONFIGURATION_ERROR:[500,"Servicio sin configurar."],PROFILE_LOOKUP_FAILED:[500,"No se pudo validar la cuenta."],INVALID_JSON:[400,"Solicitud inválida."],INVALID_REQUEST:[400,"Faltan datos obligatorios."],PAYPAL_NOT_CONFIGURED_FOR_SANDBOX:[503,"PayPal Sandbox no está configurado."],PAYPAL_AUTH_FAILED:[502,"No se pudo autenticar con PayPal."],ORDER_NOT_FOUND:[404,"No encontramos esa orden."],ORDER_NOT_PAYABLE:[409,"La orden no se puede pagar."],PAYPAL_CAPTURE_NOT_COMPLETED:[409,"PayPal todavía no confirmó el pago."],PAYPAL_CAPTURE_MISMATCH:[409,"No se pudo validar el importe."],PAYMENT_FULFILLMENT_FAILED:[500,"Pago recibido, pendiente de acreditación."]};const [s,msg]=m[c]??[500,"No se pudo completar la operación."];if(s>=500)console.error("PayPal capture:",c,e);return json(r,{success:false,error:msg,code:c},s);}
async function getToken(){const id=Deno.env.get("PAYPAL_CLIENT_ID"),secret=Deno.env.get("PAYPAL_CLIENT_SECRET");if(!id||!secret||Deno.env.get("PAYPAL_ENVIRONMENT")!=="sandbox")throw Error("PAYPAL_NOT_CONFIGURED_FOR_SANDBOX");const r=await fetch("https://api-m.sandbox.paypal.com/v1/oauth2/token",{method:"POST",headers:{Authorization:"Basic "+btoa(id+":"+secret),"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials",signal:AbortSignal.timeout(15000)});const d=await r.json().catch(()=>({}));if(!r.ok||typeof d.access_token!=="string")throw Error("PAYPAL_AUTH_FAILED");return d.access_token as string;}

Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return preflight(req);
 if(req.method!=="POST")return json(req,{success:false,error:"Método no permitido."},405);
 try{
  const {user,db}=await auth(req),b=await body(req),rid=typeof b.recordId==="string"?b.recordId:"",oid=typeof b.paypalOrderId==="string"?b.paypalOrderId:"";
  if(!/^[0-9a-f-]{36}$/i.test(rid)||!/^[A-Z0-9-]{8,64}$/i.test(oid))throw Error("INVALID_REQUEST");
  let row:Record<string,unknown>|null=null,kind:"credits"|"premium"="credits";
  const cr=await db.from("credit_orders").select("id,user_id,provider,status,provider_environment,provider_preference_id,amount_usd,metadata").eq("id",rid).eq("user_id",user.id).maybeSingle();
  if(cr.data)row=cr.data as Record<string,unknown>;else{const pr=await db.from("premium_payments").select("id,user_id,provider,status,provider_preference_id,amount,currency,metadata").eq("id",rid).eq("user_id",user.id).maybeSingle();if(pr.data){row=pr.data as Record<string,unknown>;kind="premium";}}
  if(!row||row.provider!=="paypal"||row.provider_preference_id!==oid)throw Error("ORDER_NOT_FOUND");
  if(row.status==="approved")return json(req,{success:true,alreadyProcessed:true});
  if(row.status!=="pending"||(kind==="credits"&&row.provider_environment!=="test")||(row.metadata as Record<string,unknown>)?.environment!=="sandbox")throw Error("ORDER_NOT_PAYABLE");
  const access=await getToken(),api="https://api-m.sandbox.paypal.com/v2/checkout/orders/"+encodeURIComponent(oid);
  let response=await fetch(api+"/capture",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json",Prefer:"return=representation"},body:"{}",signal:AbortSignal.timeout(20000)});
  let result=await response.json().catch(()=>({}));
  if(!response.ok){response=await fetch(api,{headers:{Authorization:"Bearer "+access,Accept:"application/json"},signal:AbortSignal.timeout(15000)});result=await response.json().catch(()=>({}));}
  if(!response.ok||result.status!=="COMPLETED")throw Error("PAYPAL_CAPTURE_NOT_COMPLETED");
  const pu=Array.isArray(result.purchase_units)?result.purchase_units[0]:null,caps=pu?.payments?.captures,cap=Array.isArray(caps)?caps.find((x:Record<string,unknown>)=>x.status==="COMPLETED"):null;
  const expected=Number(kind==="credits"?row.amount_usd:row.amount),actual=Number(cap?.amount?.value);
  if(pu?.custom_id!==rid||typeof cap?.id!=="string"||cap?.amount?.currency_code!=="USD"||!Number.isFinite(actual)||Math.abs(actual-expected)>0.000001)throw Error("PAYPAL_CAPTURE_MISMATCH");
  const applied=kind==="credits"?await db.rpc("paypal_fulfill_credit_order",{p_order_id:rid,p_provider_payment_id:cap.id,p_amount:actual,p_currency:"USD"}):await db.rpc("paypal_fulfill_premium_payment",{p_payment_id:rid,p_provider_payment_id:cap.id,p_amount:actual,p_currency:"USD"});
  if(applied.error||applied.data!==true)throw Error("PAYMENT_FULFILLMENT_FAILED");
  return json(req,{success:true,status:"approved",productType:kind,providerPaymentId:cap.id});
 }catch(e){return fail(req,e);}
});