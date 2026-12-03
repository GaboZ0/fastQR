import { createClient } from "npm:@supabase/supabase-js@2.119.0";
import { reportError } from "../_shared/sentry.ts";
import { alertDuplicateSubscription, isDuplicateSubscriptionError } from "../_shared/subscriptions.ts";
type Obj=Record<string,unknown>;
const URL0=Deno.env.get("SUPABASE_URL")??"",SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const json=(b:Obj,s=200)=>Response.json(b,{status:s,headers:{"Cache-Control":"no-store"}});
const PAYPAL_ENV=Deno.env.get("PAYPAL_ENVIRONMENT")??"";
const PAYPAL_LIVE=PAYPAL_ENV==="live";
const base=PAYPAL_LIVE?"https://api-m.paypal.com":"https://api-m.sandbox.paypal.com";
const providerEnvironment=PAYPAL_LIVE?"production":"test";
async function token(){const id=Deno.env.get("PAYPAL_CLIENT_ID"),secret=Deno.env.get("PAYPAL_CLIENT_SECRET");if(!id||!secret||!["live","sandbox"].includes(PAYPAL_ENV))throw Error("PAYPAL_NOT_CONFIGURED");const r=await fetch(base+"/v1/oauth2/token",{method:"POST",headers:{Authorization:"Basic "+btoa(id+":"+secret),"Content-Type":"application/x-www-form-urlencoded"},body:"grant_type=client_credentials",signal:AbortSignal.timeout(15000)});const d=await r.json().catch(()=>({}));if(!r.ok||typeof d.access_token!=="string")throw Error("PAYPAL_AUTH_FAILED");return d.access_token as string;}
async function verify(access:string,webhookId:string,h:Headers,event:Obj){
 const transmissionId=h.get("paypal-transmission-id"),transmissionTime=h.get("paypal-transmission-time"),certUrl=h.get("paypal-cert-url"),authAlgo=h.get("paypal-auth-algo"),sig=h.get("paypal-transmission-sig");
 if(!transmissionId||!transmissionTime||!certUrl||!authAlgo||!sig)return false;
 let cert:URL;try{cert=new URL(certUrl);}catch{return false;}
 const certHosts=PAYPAL_LIVE?["api.paypal.com","api-m.paypal.com"]:["api.sandbox.paypal.com","api-m.sandbox.paypal.com"];
 if(cert.protocol!=="https:"||!certHosts.includes(cert.hostname))return false;
 const r=await fetch(base+"/v1/notifications/verify-webhook-signature",{method:"POST",headers:{Authorization:"Bearer "+access,"Content-Type":"application/json"},body:JSON.stringify({auth_algo:authAlgo,cert_url:certUrl,transmission_id:transmissionId,transmission_sig:sig,transmission_time:transmissionTime,webhook_id:webhookId,webhook_event:event}),signal:AbortSignal.timeout(15000)});
 const d=await r.json().catch(()=>({}));if(!r.ok)throw Error("WEBHOOK_VERIFY_FAILED");return d.verification_status==="SUCCESS";
}
Deno.serve(async(req:Request)=>{
 if(req.method==="GET")return json({ok:true,service:"FastQR PayPal webhook",mode:PAYPAL_LIVE?"live-processor":"sandbox-processor"});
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
      const upd=await db.from("premium_subscriptions").update({status:"active",updated_at:new Date().toISOString()}).eq("provider","paypal").eq("provider_environment",providerEnvironment).eq("provider_subscription_id",subscriptionId).in("status",["pending","authorized","active","past_due"]);
      if(upd.error)throw Error("SUBSCRIPTION_STATUS_UPDATE_FAILED");handled=true;
    }
  }else if(eventType==="BILLING.SUBSCRIPTION.CANCELLED"||eventType==="BILLING.SUBSCRIPTION.EXPIRED"||eventType==="BILLING.SUBSCRIPTION.SUSPENDED"){
    if(subscriptionId){
      const status=eventType==="BILLING.SUBSCRIPTION.SUSPENDED"?"paused":eventType==="BILLING.SUBSCRIPTION.EXPIRED"?"expired":"cancelled";
      const upd=await db.from("premium_subscriptions").update({status,cancelled_at:eventType==="BILLING.SUBSCRIPTION.CANCELLED"?new Date().toISOString():undefined,updated_at:new Date().toISOString()}).eq("provider","paypal").eq("provider_environment",providerEnvironment).eq("provider_subscription_id",subscriptionId);
      if(upd.error)throw Error("SUBSCRIPTION_STATUS_UPDATE_FAILED");handled=true;
    }
  }else if(eventType==="PAYMENT.SALE.COMPLETED"){
    const saleId=typeof resource.id==="string"?resource.id:"";
    const amount=resource.amount&&typeof resource.amount==="object"?resource.amount as Obj:{};
    const rawAmount=typeof amount.value==="string"||typeof amount.value==="number"?amount.value:amount.total;
    const value=Number(rawAmount),currency=typeof amount.currency==="string"?amount.currency:typeof amount.currency_code==="string"?amount.currency_code:"";
    const paidAt=typeof resource.create_time==="string"?resource.create_time:typeof event.create_time==="string"?event.create_time:new Date().toISOString();
    if(agreementId&&saleId&&Number.isFinite(value)){
      const sub=await db.from("premium_subscriptions").select("id").eq("provider","paypal").eq("provider_environment",providerEnvironment).eq("provider_subscription_id",agreementId).maybeSingle();
      if(sub.error)throw Error("SUBSCRIPTION_LOOKUP_FAILED");
      if(sub.data){
        const result=await db.rpc("paypal_fulfill_subscription_payment",{p_subscription_id:sub.data.id,p_provider_payment_id:saleId,p_amount:value,p_currency:currency,p_paid_at:paidAt});
        if(result.error&&isDuplicateSubscriptionError(result.error)){try{const owner=await db.from("premium_subscriptions").select("user_id").eq("id",sub.data.id).maybeSingle();if(owner.data?.user_id)await alertDuplicateSubscription(db,{userId:owner.data.user_id,provider:"paypal",subscriptionId:agreementId,stage:"webhook"},{report:reportError});}catch(alertError){console.error("No se pudo avisar de la suscripción duplicada:",alertError);}}
        if(result.error||result.data!==true)throw Error("SUBSCRIPTION_PAYMENT_REJECTED");
        handled=true;
      }
    }
  }else if(eventType==="PAYMENT.CAPTURE.COMPLETED"){
    const captureId=typeof resource.id==="string"?resource.id:"";
    const supplementary=resource.supplementary_data&&typeof resource.supplementary_data==="object"?resource.supplementary_data as Obj:{};
    const related=supplementary.related_ids&&typeof supplementary.related_ids==="object"?supplementary.related_ids as Obj:{};
    const orderId=typeof related.order_id==="string"?related.order_id:"";
    if(captureId&&orderId){
      const orderResponse=await fetch(base+"/v2/checkout/orders/"+encodeURIComponent(orderId),{headers:{Authorization:"Bearer "+access,Accept:"application/json"},signal:AbortSignal.timeout(15000)});
      const order=await orderResponse.json().catch(()=>({}));
      if(!orderResponse.ok||order.status!=="COMPLETED")throw Error("CAPTURE_ORDER_LOOKUP_FAILED");
      const units=Array.isArray(order.purchase_units)?order.purchase_units as Obj[]:[];
      const unit=units.find(x=>typeof x.custom_id==="string");
      const customId=typeof unit?.custom_id==="string"?unit.custom_id:"";
      const captures=unit?.payments&&typeof unit.payments==="object"?(unit.payments as Obj).captures:[];
      const capture=Array.isArray(captures)?(captures as Obj[]).find(x=>x.id===captureId&&x.status==="COMPLETED"):null;
      const amountObj=capture?.amount&&typeof capture.amount==="object"?capture.amount as Obj:{};
      const amount=Number(amountObj.value),currency=typeof amountObj.currency_code==="string"?amountObj.currency_code:"";
      if(!customId||!Number.isFinite(amount)||currency!=="USD")throw Error("CAPTURE_DETAILS_INVALID");
      const credit=await db.from("credit_orders").select("id,status,amount_usd,provider_environment,metadata").eq("id",customId).eq("provider","paypal").eq("provider_preference_id",orderId).maybeSingle();
      if(credit.error)throw Error("CAPTURE_ORDER_LOOKUP_FAILED");
      if(credit.data){
        const expected=providerEnvironment==="production"?"live":"sandbox";
        if(credit.data.provider_environment!==providerEnvironment||(credit.data.metadata as Obj)?.environment!==expected||Number(credit.data.amount_usd)!==amount)throw Error("CAPTURE_ORDER_MISMATCH");
        const result=await db.rpc("paypal_fulfill_credit_order",{p_order_id:customId,p_provider_payment_id:captureId,p_amount:amount,p_currency:"USD"});
        if(result.error||result.data!==true)throw Error("CREDIT_CAPTURE_FULFILLMENT_FAILED");
        handled=true;
      }else{
        const premium=await db.from("premium_payments").select("id,status,amount,currency,metadata").eq("id",customId).eq("provider","paypal").eq("provider_preference_id",orderId).maybeSingle();
        if(premium.error)throw Error("CAPTURE_ORDER_LOOKUP_FAILED");
        const expected=providerEnvironment==="production"?"live":"sandbox";
        if(premium.data&&(premium.data.metadata as Obj)?.environment===expected&&premium.data.currency==="USD"&&Number(premium.data.amount)===amount){
          const result=await db.rpc("paypal_fulfill_premium_payment",{p_payment_id:customId,p_provider_payment_id:captureId,p_amount:amount,p_currency:"USD"});
          if(result.error||result.data!==true)throw Error("PREMIUM_CAPTURE_FULFILLMENT_FAILED");
          handled=true;
        }else{
          const donation=await db.from("donation_orders").select("id,status,amount_ars,provider_environment,provider_preference_id,metadata").eq("id",customId).eq("provider","paypal").eq("provider_preference_id",orderId).maybeSingle();
          if(donation.error)throw Error("DONATION_LOOKUP_FAILED");
          if(donation.data){
            const expectedUsd=Number((donation.data.metadata as Obj)?.amount_usd);
            if(donation.data.provider_environment!==providerEnvironment||(donation.data.metadata as Obj)?.environment!==expected||!Number.isFinite(expectedUsd)||Math.abs(expectedUsd-amount)>0.001)throw Error("DONATION_CAPTURE_MISMATCH");
            const upd=await db.from("donation_orders").update({status:"approved",provider_payment_id:captureId,approved_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq("id",customId).eq("status","pending");
            if(upd.error)throw Error("DONATION_UPDATE_FAILED");
            handled=true;
          }
        }
      }
    }
  }else if(eventType==="PAYMENT.SALE.REFUNDED"||eventType==="PAYMENT.SALE.REVERSED"){
    if(agreementId){
      const upd=await db.from("premium_subscriptions").update({status:"past_due",updated_at:new Date().toISOString()}).eq("provider","paypal").eq("provider_environment",providerEnvironment).eq("provider_subscription_id",agreementId);
      if(upd.error)throw Error("SUBSCRIPTION_REVIEW_UPDATE_FAILED");
      // The event is acknowledged, but the monetary reversal needs manual reconciliation.
      handled=false;
    }
  }else if(eventType==="BILLING.SUBSCRIPTION.PAYMENT.FAILED"){
    if(subscriptionId){
      const upd=await db.from("premium_subscriptions").update({status:"past_due",updated_at:new Date().toISOString()}).eq("provider","paypal").eq("provider_environment",providerEnvironment).eq("provider_subscription_id",subscriptionId);
      if(upd.error)throw Error("SUBSCRIPTION_STATUS_UPDATE_FAILED");handled=true;
    }
  }
  const mark=await db.from("payment_webhook_events").update({processed:handled,processed_at:handled?new Date().toISOString():null,processing_error:handled?null:"Evento verificado, pero no aplicado automáticamente; queda disponible para conciliación."}).eq("provider","paypal").eq("provider_event_id",eventId);
  if(mark.error)throw Error("EVENT_MARK_FAILED");
  return json({ok:true,received:true,event_type:eventType,processed:handled});
  }catch(e){console.error("PayPal webhook processing failed:",e);reportError(e,{function:"paypal-webhook"});return json({ok:false,error:"No se pudo procesar el evento."},500);}
});