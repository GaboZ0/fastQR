import { createClient } from "npm:@supabase/supabase-js@2.119.0";
type Obj=Record<string,unknown>;
const URL0=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const json=(b:Obj,s=200)=>Response.json(b,{status:s,headers:{"Cache-Control":"no-store"}});
const base="https://api-m.sandbox.paypal.com";
async function token(){const id=Deno.env.get("PAYPAL_CLIENT_ID"),secret=Deno.env.get("PAYPAL_CLIENT_SECRET");if(!id||!secret||Deno.env.get("PAYPAL_ENVIRONMENT")!=="sandbox")throw Error("PAYPAL_NOT_CONFIGURED");const r=await fetch(base+"/v1/oauth2/token",{method:"POST",headers:{Authorization:"Basic "+btoa(id+":"+secret),"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials",signal:AbortSignal.timeout(15000)});const d=await r.json().catch(()=>({}));if(!r.ok||typeof d.access_token!=="string")throw Error("PAYPAL_AUTH_FAILED");return d.access_token as string;}
async function verify(access:string,webhookId:string,h:Headers,event:Obj){
 const transmissionId=h.get("paypal-transmission-id"),transmissionTime=h.get("paypal-transmission-time"),certUrl=h.get("paypal-cert-url"),authAlgo=h.get("paypal-auth-algo"),sig=h.get("paypal-transmission-sig");
 if(!transmissionId||!transmissionTime||!certUrl||!authAlgo||!sig)return false;
 let cert:URL;try{cert=new URL(certUrl);}catch{return false;}
 if(cert.protocol!=="https:"||!["api.paypal.com","api-m.paypal.com","api.sandbox.paypal.com","api-m.sandbox.paypal.com"].includes(cert.hostname))return false;
 const r=await fetch(base+"/v1/notifications/verify-webhook-signature",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({auth_algo:authAlgo,cert_url:certUrl,transmission_id:transmissionId,transmission_sig:sig,transmission_time:transmissionTime,webhook_id:webhookId,webhook_event:event}),signal:AbortSignal.timeout(15000)});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Error("WEBHOOK_VERIFY_FAILED");return d.verification_status==="SUCCESS";
}
Deno.serve(async(req:Request)=>{
 if(req.method==="GET")return json({ok:true,service:"FastQR PayPal webhook",mode:"sandbox-processor"});
 if(req.method!=="POST")return json({ok:false,error:"Método no permitido."},405);
 if(!URL0||!SERVICE)return json({ok:false,error:"Webhook no configurado."},503);
 const webhookId=Deno.env.get("PAYPAL_WEBHOOK_ID");if(!webhookId)return json({ok:false,error:"Webhook no configurado."},503);
 try{
  const raw=await req.text();if(raw.length>1024*1024)return json({ok:false,error:"Notificación demasiado grande."},413);
  let event:Obj;try{event=JSON.parse(raw);}catch{return json({ok:false,error:"JSON inválido."},400);}
  const eventId=typeof event.id==="string"?event.id:"",eventType=typeof event.event_type==="string"?event.event_type:"";
  if(!eventId||!eventType)return json({ok:false,error:"Evento sin identificadores."},400);
  const access=await token();if(!await verify(access,webhookId,req.headers,event))return json({ok:false,error:"Firma inválida."},401);
  const db=createClient(URL0,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});
  const resource=event.resource&&typeof event.resource==="object"?event.resource as Obj:{};
  const safe={id:eventId,event_type:eventType,create_time:typeof event.create_time==="string"?event.create_time:null,resource:{id:typeof resource.id==="string"?resource.id:null,status:typeof resource.status==="string"?resource.status:null,billing_agreement_id:typeof resource.billing_agreement_id==="string"?resource.billing_agreement_id:null,amount:resource.amount&&typeof resource.amount==="object"?resource.amount:null}};
  const ins=await db.from("payment_webhook_events").upsert({provider:"paypal",provider_event_id:eventId,event_type:eventType,payload:safe,processed:false},{onConflict:"provider,provider_event_id",ignoreDuplicates:true});
  if(ins.error)throw Error("EVENT_STORE_FAILED");
  const stored=await db.from("payment_webhook_events").select("processed").eq("provider","paypal").eq("provider_event_id",eventId).maybeSingle();
  if(stored.data?.processed)return json({ok:true,duplicate:true,processed:true});
  let handled=false;
  const subscriptionId=typeof resource.id==="string"?resource.id:"";
  const agreementId=typeof resource.billing_agreement_id==="string"?resource.billing_agreement_id:subscriptionId;
  if(eventType==="BILLING.SUBSCRIPTION.ACTIVATED"||eventType==="BILLING.SUBSCRIPTION.UPDATED"){
    if(subscriptionId){
      const upd=await db.from("premium_subscriptions").update({status:"active",updated_at:new Date().toISOString()}).eq("provider","paypal").eq("provider_environment","test").eq("provider_subscription_id",subscriptionId).in("status",["pending","authorized","active","past_due"]);
      if(upd.error)throw Error("SUBSCRIPTION_STATUS_UPDATE_FAILED");handled=true;
    }
  }else if(eventType==="BILLING.SUBSCRIPTION.CANCELLED"||eventType==="BILLING.SUBSCRIPTION.EXPIRED"||eventType==="BILLING.SUBSCRIPTION.SUSPENDED"){
    if(subscriptionId){
      const status=eventType==="BILLING.SUBSCRIPTION.SUSPENDED"?"paused":eventType==="BILLING.SUBSCRIPTION.EXPIRED"?"expired":"cancelled";
      const upd=await db.from("premium_subscriptions").update({status,cancelled_at:eventType==="BILLING.SUBSCRIPTION.CANCELLED"?new Date().toISOString():undefined,updated_at:new Date().toISOString()}).eq("provider","paypal").eq("provider_environment","test").eq("provider_subscription_id",subscriptionId);
      if(upd.error)throw Error("SUBSCRIPTION_STATUS_UPDATE_FAILED");handled=true;
    }
  }else if(eventType==="PAYMENT.SALE.COMPLETED"){
    const saleId=typeof resource.id==="string"?resource.id:"";
    const amount=resource.amount&&typeof resource.amount==="object"?resource.amount as Obj:{};
    const rawAmount=typeof amount.value==="string"||typeof amount.value==="number"?amount.value:amount.total;
    const value=Number(rawAmount),currency=typeof amount.currency==="string"?amount.currency:typeof amount.currency_code==="string"?amount.currency_code:"";
    const paidAt=typeof resource.create_time==="string"?resource.create_time:typeof event.create_time==="string"?event.create_time:new Date().toISOString();
    if(agreementId&&saleId&&Number.isFinite(value)){
      const sub=await db.from("premium_subscriptions").select("id").eq("provider","paypal").eq("provider_environment","test").eq("provider_subscription_id",agreementId).maybeSingle();
      if(sub.error)throw Error("SUBSCRIPTION_LOOKUP_FAILED");
      if(sub.data){
        const result=await db.rpc("paypal_fulfill_subscription_payment",{p_subscription_id:sub.data.id,p_provider_payment_id:saleId,p_amount:value,p_currency:currency,p_paid_at:paidAt});
        if(result.error||result.data!==true)throw Error("SUBSCRIPTION_PAYMENT_REJECTED");
        handled=true;
      }
    }
  }else if(eventType==="PAYMENT.SALE.REFUNDED"||eventType==="PAYMENT.SALE.REVERSED"){
    if(agreementId){
      const upd=await db.from("premium_subscriptions").update({status:"past_due",updated_at:new Date().toISOString()}).eq("provider","paypal").eq("provider_environment","test").eq("provider_subscription_id",agreementId);
      if(upd.error)throw Error("SUBSCRIPTION_REVIEW_UPDATE_FAILED");
      // The event is acknowledged, but the monetary reversal needs manual reconciliation.
      handled=false;
    }
  }else if(eventType==="BILLING.SUBSCRIPTION.PAYMENT.FAILED"){
    if(subscriptionId){
      const upd=await db.from("premium_subscriptions").update({status:"past_due",updated_at:new Date().toISOString()}).eq("provider","paypal").eq("provider_environment","test").eq("provider_subscription_id",subscriptionId);
      if(upd.error)throw Error("SUBSCRIPTION_STATUS_UPDATE_FAILED");handled=true;
    }
  }
  const mark=await db.from("payment_webhook_events").update({processed:true,processed_at:new Date().toISOString(),processing_error:handled?null:"Evento verificado; requiere revisión o no aplica a este flujo."}).eq("provider","paypal").eq("provider_event_id",eventId);
  if(mark.error)throw Error("EVENT_MARK_FAILED");
  return json({ok:true,received:true,event_type:eventType,processed:handled});
 }catch(e){console.error("PayPal webhook processing failed:",e);return json({ok:false,error:"No se pudo procesar el evento."},500);}
});