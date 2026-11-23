import {errorResponse,json,preflight,readJson,requireActiveUser} from "../_shared/credits.ts";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return preflight(req);
 if(req.method!=="POST")return json(req,{success:false,error:"Método no permitido."},405);
 try{
  await requireActiveUser(req);
  const body=await readJson(req),type=body.creditType,quantity=Number(body.packageQuantity??1);
  if(!["dynamic_qr","short_link"].includes(String(type))||!Number.isSafeInteger(quantity)||quantity<1||quantity>100)throw new Error("INVALID_REQUEST");
  const response=await fetch("https://dolarapi.com/v1/dolares/bolsa",{headers:{Accept:"application/json"},signal:AbortSignal.timeout(8000)});
  if(!response.ok)throw new Error("EXCHANGE_RATE_UNAVAILABLE");
  const quote=await response.json(),rate=Number(quote?.venta),updatedAt=quote?.fechaActualizacion;
  if(!Number.isFinite(rate)||rate<=0||typeof updatedAt!=="string"||Number.isNaN(Date.parse(updatedAt)))throw new Error("EXCHANGE_RATE_UNAVAILABLE");
  const age=Date.now()-Date.parse(updatedAt);
  if(age < -5*60*1000 || age > 96*60*60*1000)throw new Error("EXCHANGE_RATE_UNAVAILABLE");
  const creditsPerPack=type==="dynamic_qr"?10:20,amountUsd=quantity;
  const amountArs=Math.round(amountUsd*rate*100)/100;
  return json(req,{success:true,creditType:type,packageQuantity:quantity,credits:creditsPerPack*quantity,unitPriceUsd:1,amountUsd,amountArs,currency:"ARS",exchangeRateArs:rate,exchangeRateSource:"DolarAPI · Dólar Bolsa · punta vendedora",exchangeRateAt:updatedAt});
 }catch(error){return errorResponse(req,error);}
});