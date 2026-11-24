import { errorResponse, json, preflight, readJson, requireActiveUser } from "../_shared/credits.ts";
const base = "https://api-m.sandbox.paypal.com";
const fmt = (n: number) => n.toFixed(2);
async function getToken() {
  const id = Deno.env.get("PAYPAL_CLIENT_ID"), secret = Deno.env.get("PAYPAL_CLIENT_SECRET");
  if (!id || !secret || Deno.env.get("PAYPAL_ENVIRONMENT") !== "sandbox") throw new Error("PAYPAL_NOT_CONFIGURED_FOR_SANDBOX");
  const r = await fetch(base + "/v1/oauth2/token", { method:"POST", headers:{Authorization:"Basic " + btoa(id + ":" + secret),"Content-Type":"application/x-www-form-urlencoded"}, body:"grant_type=client_credentials", signal:AbortSignal.timeout(15000) });
  const d = await r.json().catch(()=>({}));
  if (!r.ok || typeof d.access_token !== "string") throw new Error("PAYPAL_AUTH_FAILED");
  return d.access_token as string;
}
Deno.serve(async (req:Request) => {
  if(req.method==="OPTIONS") return preflight(req);
  if(req.method!=="POST") return json(req,{success:false,error:"Método no permitido."},405);
  try {
    const {user,admin}=await requireActiveUser(req), body=await readJson(req), access=await getToken();
    const productType=body.productType;
    let recordId="", amount=0, description="", kind:"credits"|"premium"="credits";
    let extra:Record<string,unknown>={};
    if(productType==="credits") {
      const type=body.creditType, quantity=Number(body.packageQuantity??1);
      if(!["dynamic_qr","short_link"].includes(String(type))||!Number.isSafeInteger(quantity)||quantity<1||quantity>100) throw new Error("INVALID_REQUEST");
      const qr=await fetch("https://dolarapi.com/v1/dolares/bolsa",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8000)});
      if(!qr.ok) throw new Error("EXCHANGE_RATE_UNAVAILABLE");
      const q=await qr.json(), rate=Number(q?.venta), updated=q?.fechaActualizacion;
      if(!Number.isFinite(rate)||rate<=0||typeof updated!=="string"||Number.isNaN(Date.parse(updated))||Date.now()-Date.parse(updated)>96*3600000||Date.parse(updated)-Date.now()>300000) throw new Error("EXCHANGE_RATE_UNAVAILABLE");
      const perPack=type==="dynamic_qr"?10:20; amount=quantity;
      const {data,error}=await admin.from("credit_orders").insert({
        user_id:user.id,product_code:type==="dynamic_qr"?"dynamic_qr_10":"short_link_20",
        credit_type:type,package_quantity:quantity,credits_granted:perPack*quantity,
        unit_price_usd:1,amount_usd:amount,currency:"ARS",
        amount_ars:Math.round(amount*rate*100)/100,exchange_rate_ars:rate,
        exchange_rate_source:"DolarAPI · Dólar Bolsa · punta vendedora",exchange_rate_at:updated,
        provider:"paypal",status:"pending",provider_environment:"test",
        metadata:{environment:"sandbox",payment_currency:"USD"}
      }).select("id").single();
      if(error||!data?.id) throw new Error("ORDER_RECORD_FAILED");
      recordId=data.id; description=(type==="dynamic_qr"?"Créditos QR dinámicos: ":"Créditos enlaces cortos: ")+String(perPack*quantity);
      extra={creditType:type,packageQuantity:quantity,credits:perPack*quantity,amountArs:Math.round(amount*rate*100)/100,exchangeRateArs:rate};
    } else if(productType==="premium") {
      const plans:Record<string,{amount:number;months:number;label:string}>={premium_6m:{amount:15,months:6,label:"FastQR Premium · 6 meses"},premium_12m:{amount:25,months:12,label:"FastQR Premium · 12 meses"}};
      const plan=typeof body.planCode==="string"?plans[body.planCode]:undefined;
      if(!plan) throw new Error("INVALID_REQUEST");
      amount=plan.amount; description=plan.label; kind="premium";
      const {data,error}=await admin.from("premium_payments").insert({
        user_id:user.id,provider:"paypal",payment_type:"one_time",status:"pending",
        amount:amount,currency:"USD",reference_amount_usd:amount,
        plan_code:body.planCode,duration_months:plan.months,
        metadata:{environment:"sandbox",product:"premium"}
      }).select("id").single();
      if(error||!data?.id) throw new Error("ORDER_RECORD_FAILED");
      recordId=data.id; extra={planCode:body.planCode,durationMonths:plan.months};
    } else throw new Error("INVALID_REQUEST");

    const payload={intent:"CAPTURE",purchase_units:[{reference_id:"fastqr",custom_id:recordId,invoice_id:"FQ-"+recordId,description,amount:{currency_code:"USD",value:fmt(amount)}}],
      application_context:{brand_name:"FastQR",user_action:"PAY_NOW",return_url:"https://www.fastqr.com.ar/pagos/resultado",cancel_url:"https://www.fastqr.com.ar/pagos/cancelado",shipping_preference:"NO_SHIPPING"}};
    const response=await fetch(base+"/v2/checkout/orders",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json","PayPal-Request-Id":recordId,Prefer:"return=representation"},body:JSON.stringify(payload),signal:AbortSignal.timeout(20000)});
    const result=await response.json().catch(()=>({}));
    if(!response.ok||typeof result.id!=="string") {
      console.error("PayPal create order failed:",response.status,result?.name);
      if(kind==="credits") await admin.from("credit_orders").update({status:"cancelled"}).eq("id",recordId);
      else await admin.from("premium_payments").update({status:"cancelled"}).eq("id",recordId);
      throw new Error("PAYPAL_ORDER_CREATE_FAILED");
    }
    const approval=Array.isArray(result.links)?result.links.find((x:{rel?:string})=>x.rel==="approve")?.href:null;
    if(typeof approval!=="string"||!approval.startsWith("https://www.sandbox.paypal.com/")) throw new Error("PAYPAL_APPROVAL_LINK_MISSING");
    const saved=kind==="credits"
      ? await admin.from("credit_orders").update({provider_preference_id:result.id}).eq("id",recordId)
      : await admin.from("premium_payments").update({provider_preference_id:result.id}).eq("id",recordId);
    if(saved.error) throw new Error("ORDER_RECORD_UPDATE_FAILED");
    return json(req,{success:true,recordId,paypalOrderId:result.id,approvalUrl:approval,amountUsd:amount,currency:"USD",productType,...extra});
  } catch(error) { return errorResponse(req,error); }
});