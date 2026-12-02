import { createClient } from "npm:@supabase/supabase-js@2.119.0";
const SUPABASE_URL=Deno.env.get("SUPABASE_URL")??"";
const SUPABASE_ANON_KEY=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??"";
const SUPABASE_SERVICE_ROLE_KEY=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const cors=(req:Request):HeadersInit=>{const origin=req.headers.get("origin")??"";const allowed=["https://fastqr.com.ar","https://www.fastqr.com.ar","http://localhost:5173","http://127.0.0.1:5173"];const preview=/^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(origin);return {"Access-Control-Allow-Origin":allowed.includes(origin)||preview?origin:"https://www.fastqr.com.ar","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type, x-request-id","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};};
const json=(req:Request,body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...cors(req),"Content-Type":"application/json; charset=utf-8","Cache-Control":"no-store"}});
const preflight=(req:Request)=>new Response("ok",{status:200,headers:cors(req)});
async function requireActiveUser(req:Request){
 if(!SUPABASE_URL||!SUPABASE_ANON_KEY||!SUPABASE_SERVICE_ROLE_KEY)throw new Error("SERVER_CONFIGURATION_ERROR");
 const bearer=(req.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!bearer)throw new Error("UNAUTHORIZED");
 const auth=createClient(SUPABASE_URL,SUPABASE_ANON_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data,error}=await auth.auth.getUser(bearer);if(error||!data.user)throw new Error("UNAUTHORIZED");
 const admin=createClient(SUPABASE_URL,SUPABASE_SERVICE_ROLE_KEY,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
 const {data:profile,error:pe}=await admin.from("profiles").select("is_suspended").eq("id",data.user.id).maybeSingle();
 if(pe)throw new Error("PROFILE_LOOKUP_FAILED");if(profile?.is_suspended)throw new Error("ACCOUNT_SUSPENDED");
 return {user:data.user,admin};
}
async function readJson(req:Request){const v=await req.json().catch(()=>null);if(!v||typeof v!=="object"||Array.isArray(v))throw new Error("INVALID_JSON");return v as Record<string,unknown>;}
function errorResponse(req:Request,error:unknown){
 const code=error instanceof Error?error.message:"INTERNAL_ERROR";
 const map:Record<string,[number,string]>={UNAUTHORIZED:[401,"Iniciá sesión para continuar."],ACCOUNT_SUSPENDED:[403,"La cuenta está suspendida."],INVALID_JSON:[400,"La solicitud no tiene un formato válido."],INVALID_REQUEST:[400,"Faltan datos obligatorios."],SERVER_CONFIGURATION_ERROR:[500,"El servicio todavía no está configurado."],PROFILE_LOOKUP_FAILED:[500,"No se pudo validar la cuenta."],EXCHANGE_RATE_UNAVAILABLE:[503,"No pudimos obtener la cotización MEP. Intentá más tarde."],PAYPAL_NOT_CONFIGURED:[503,"PayPal no está configurado para el entorno seleccionado."],PAYPAL_AUTH_FAILED:[502,"No se pudo autenticar con PayPal."],ORDER_RECORD_FAILED:[500,"No se pudo registrar la compra."],PROMOTION_LOOKUP_FAILED:[500,"No se pudo validar el beneficio promocional."],TOO_MANY_PENDING_ORDERS:[429,"Tenés demasiadas compras pendientes. Esperá unos minutos antes de crear otra."],PAYPAL_ORDER_CREATE_FAILED:[502,"PayPal no pudo crear la orden."],PAYPAL_APPROVAL_LINK_MISSING:[502,"PayPal no devolvió un enlace de aprobación válido."],ORDER_RECORD_UPDATE_FAILED:[500,"No se pudo actualizar la orden."],ORDER_NOT_FOUND:[404,"No encontramos esa orden."],ORDER_NOT_PAYABLE:[409,"La orden ya no se puede pagar."],PAYPAL_CAPTURE_NOT_COMPLETED:[409,"PayPal todavía no confirmó el pago."],PAYPAL_CAPTURE_MISMATCH:[409,"No se pudo validar el importe del pago."],PAYMENT_FULFILLMENT_FAILED:[500,"El pago se confirmó, pero no se pudo acreditar. Se requiere revisión."]};
 const [status,message]=map[code]??[500,"No se pudo completar la operación. Intentá nuevamente."];
 if(status>=500)console.error("PayPal backend error:",code,error);
 return json(req,{success:false,error:message,code},status);
}

const PAYPAL_ENV = Deno.env.get("PAYPAL_ENVIRONMENT") ?? "";
const PAYPAL_IS_LIVE = PAYPAL_ENV === "live";
const base = PAYPAL_IS_LIVE ? "https://api-m.paypal.com" : "https://api-m.sandbox.paypal.com";
const providerEnvironment = PAYPAL_IS_LIVE ? "production" : "test";
const metadataEnvironment = PAYPAL_IS_LIVE ? "live" : "sandbox";
const fmt = (n: number) => n.toFixed(2);
async function getActiveCoupon(admin: any, userId: string) {
  const now = new Date();
  const { data: coupons, error } = await admin.from("user_promotion_coupons")
    .select("id, campaign_id, expires_at")
    .eq("user_id", userId).gt("expires_at", now.toISOString())
    .order("activated_at", { ascending: false }).limit(5);
  if (error) throw new Error("PROMOTION_LOOKUP_FAILED");
  for (const coupon of coupons ?? []) {
    const { data: campaign, error: campaignError } = await admin.from("promotion_campaigns")
      .select("discount_percent, active, starts_at, ends_at")
      .eq("id", coupon.campaign_id).maybeSingle();
    if (campaignError) throw new Error("PROMOTION_LOOKUP_FAILED");
    if (campaign?.active && (!campaign.starts_at || Date.parse(campaign.starts_at) <= now.getTime()) &&
        (!campaign.ends_at || Date.parse(campaign.ends_at) > now.getTime())) {
      return { id: coupon.id, percent: Number(campaign.discount_percent) };
    }
  }
  return null;
}

async function getToken() {
  const id = Deno.env.get("PAYPAL_CLIENT_ID"), secret = Deno.env.get("PAYPAL_CLIENT_SECRET");
  if (!id || !secret || !["live","sandbox"].includes(PAYPAL_ENV)) throw new Error("PAYPAL_NOT_CONFIGURED");
  const r = await fetch(base + "/v1/oauth2/token", { method:"POST", headers:{Authorization:"Basic " + btoa(id + ":" + secret),"Content-Type":"application/x-www-form-urlencoded"}, body:"grant_type=client_credentials", signal:AbortSignal.timeout(15000) });
  const d = await r.json().catch(()=>({}));
  if (!r.ok || typeof d.access_token !== "string") throw new Error("PAYPAL_AUTH_FAILED");
  return d.access_token as string;
}
function siteOrigin(req:Request){const origin=req.headers.get("origin")??"";const trusted=origin==="https://fastqr.com.ar"||origin==="https://www.fastqr.com.ar"||/^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(origin)||origin==="http://localhost:5173"||origin==="http://127.0.0.1:5173";return trusted?origin:"https://www.fastqr.com.ar";}
Deno.serve(async (req:Request) => {
  if(req.method==="OPTIONS") return preflight(req);
  if(req.method!=="POST") return json(req,{success:false,error:"Método no permitido."},405);
  try {
    const {user,admin}=await requireActiveUser(req), body=await readJson(req), access=await getToken();
    const productType=body.productType;
    const cutoff=new Date(Date.now()-15*60*1000).toISOString();
    const pendingTable=productType==="credits"?"credit_orders":"premium_payments";
    const pending=await admin.from(pendingTable).select("id",{count:"exact",head:true}).eq("user_id",user.id).eq("provider","paypal").eq("status","pending").gte("created_at",cutoff);
    if(pending.error)throw new Error("ORDER_RECORD_FAILED");
    if((pending.count??0)>=(productType==="credits"?5:2))throw new Error("TOO_MANY_PENDING_ORDERS");
    let recordId="", amount=0, description="", kind:"credits"|"premium"="credits";
    let extra:Record<string,unknown>={};
    if(productType==="credits") {
      const packageCode=typeof body.packageCode==="string"?body.packageCode:"";
      // Packs de cupos extra permanentes (credits = cantidad de cupos por pack).
      const packages:Record<string,{credits:number;price:number;type:"dynamic_qr"|"short_link";label:string}>={
        slots_qr_5:{credits:5,price:2.99,type:"dynamic_qr",label:"QR dinámicos extra"},
        slots_qr_15:{credits:15,price:7.99,type:"dynamic_qr",label:"QR dinámicos extra"},
        slots_links_50:{credits:50,price:1.99,type:"short_link",label:"enlaces cortos extra"}
      };
      const selected=packages[packageCode], quantity=Number(body.packageQuantity??1);
      if(!selected||!Number.isSafeInteger(quantity)||quantity<1||quantity>100) throw new Error("INVALID_REQUEST");
      const qr=await fetch("https://dolarapi.com/v1/dolares/bolsa",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8000)});
      if(!qr.ok) throw new Error("EXCHANGE_RATE_UNAVAILABLE");
      const q=await qr.json(),rate=Number(q?.venta),updated=q?.fechaActualizacion;
      if(!Number.isFinite(rate)||rate<=0||typeof updated!=="string"||Number.isNaN(Date.parse(updated))||Date.now()-Date.parse(updated)>96*3600000||Date.parse(updated)-Date.now()>300000) throw new Error("EXCHANGE_RATE_UNAVAILABLE");
      const coupon=await getActiveCoupon(admin,user.id);
      const discountFactor=coupon?1-coupon.percent/100:1;
      amount=Number((selected.price*quantity*discountFactor).toFixed(2));
      const discountedUnitPrice=Number((selected.price*discountFactor).toFixed(4));
      const amountArs=Math.round(amount*rate*100)/100;
      const {data,error}=await admin.from("credit_orders").insert({
        user_id:user.id,product_code:packageCode,credit_type:selected.type,
        package_quantity:quantity,credits_granted:selected.credits*quantity,
        unit_price_usd:discountedUnitPrice,amount_usd:amount,currency:"ARS",
        amount_ars:amountArs,exchange_rate_ars:rate,
        exchange_rate_source:"DolarAPI · Dólar Bolsa · punta vendedora",exchange_rate_at:updated,
        provider:"paypal",status:"pending",provider_environment:providerEnvironment,
        metadata:{environment:metadataEnvironment,payment_currency:"USD",wallet:"slots",package_code:packageCode,original_amount_usd:Number((selected.price*quantity).toFixed(2)),promotion_coupon_id:coupon?.id??null,discount_percent:coupon?.percent??0}
      }).select("id").single();
      if(error||!data?.id) throw new Error("ORDER_RECORD_FAILED");
      recordId=data.id;description="fastqr · +"+String(selected.credits*quantity)+" "+selected.label;
      extra={packageCode,packageQuantity:quantity,credits:selected.credits*quantity,amountArs,exchangeRateArs:rate,discountPercent:coupon?.percent??0};
    } else if(productType==="premium") {
      const plans:Record<string,{amount:number;months:number;label:string}>={premium_6m:{amount:19.99,months:6,label:"fastqr Pro · 6 meses"},premium_12m:{amount:34.99,months:12,label:"fastqr Pro · 12 meses"},pro_1m:{amount:9.99,months:1,label:"fastqr Premium · 1 mes"},pro_6m:{amount:49.99,months:6,label:"fastqr Premium · 6 meses"},pro_12m:{amount:89.99,months:12,label:"fastqr Premium · 12 meses"}};
      const plan=typeof body.planCode==="string"?plans[body.planCode]:undefined;
      if(!plan) throw new Error("INVALID_REQUEST");
      const coupon=await getActiveCoupon(admin,user.id);
      const discountFactor=coupon?1-coupon.percent/100:1;
      amount=Number((plan.amount*discountFactor).toFixed(2)); description=plan.label; kind="premium";
      const {data,error}=await admin.from("premium_payments").insert({
        user_id:user.id,provider:"paypal",payment_type:"one_time",status:"pending",
        amount:amount,currency:"USD",reference_amount_usd:amount,
        plan_code:body.planCode,duration_months:plan.months,
        metadata:{environment:metadataEnvironment,product:String(body.planCode).startsWith("pro_")?"pro":"premium",original_amount_usd:plan.amount,promotion_coupon_id:coupon?.id??null,discount_percent:coupon?.percent??0}
      }).select("id").single();
      if(error||!data?.id) throw new Error("ORDER_RECORD_FAILED");
      recordId=data.id; extra={planCode:body.planCode,durationMonths:plan.months,discountPercent:coupon?.percent??0};
    } else throw new Error("INVALID_REQUEST");

    const origin=siteOrigin(req);
    const payload={intent:"CAPTURE",purchase_units:[{reference_id:"fastqr",custom_id:recordId,invoice_id:"FQ-"+recordId,description,amount:{currency_code:"USD",value:fmt(amount)}}],
      application_context:{brand_name:"FastQR",user_action:"PAY_NOW",return_url:origin+"/pagos/resultado",cancel_url:origin+"/pagos/cancelado",shipping_preference:"NO_SHIPPING"}};
    const response=await fetch(base+"/v2/checkout/orders",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json","PayPal-Request-Id":recordId,Prefer:"return=representation"},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok||typeof result.id!=="string") {
      console.error("PayPal create order failed:",response.status,result?.name);
      if(kind==="credits") await admin.from("credit_orders").update({status:"cancelled"}).eq("id",recordId);
      else await admin.from("premium_payments").update({status:"cancelled"}).eq("id",recordId);
      throw new Error("PAYPAL_ORDER_CREATE_FAILED");
    }
    const approval=Array.isArray(result.links)?result.links.find((x:{rel?:string})=>x.rel==="approve")?.href:null;
    if(typeof approval!=="string"||!approval.startsWith(PAYPAL_IS_LIVE ? "https://www.paypal.com/" : "https://www.sandbox.paypal.com/")) throw new Error("PAYPAL_APPROVAL_LINK_MISSING");
    const saved=kind==="credits"
      ? await admin.from("credit_orders").update({provider_preference_id:result.id}).eq("id",recordId)
      : await admin.from("premium_payments").update({provider_preference_id:result.id}).eq("id",recordId);
    if(saved.error) throw new Error("ORDER_RECORD_UPDATE_FAILED");
    return json(req,{success:true,recordId,paypalOrderId:result.id,approvalUrl:approval,amountUsd:amount,currency:"USD",productType,...extra});
  } catch(error) { return errorResponse(req,error); }
});