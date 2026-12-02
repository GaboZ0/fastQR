import { errorResponse,json,normalizeDestination,preflight,readJson,requireActiveUser } from "../_shared/credits.ts";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS") return preflight(req);
 if(req.method!=="POST") return json(req,{success:false,error:"Método no permitido."},405);
 try{
  const {user,admin}=await requireActiveUser(req),body=await readJson(req),destination=normalizeDestination(body.destinationUrl);
  const requestId=typeof body.requestId==="string"?body.requestId:crypto.randomUUID();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(requestId)) throw new Error("INVALID_REQUEST");
  const title=typeof body.title==="string"?body.title.trim().slice(0,160):"";
  const {data,error}=await admin.rpc("create_dynamic_qr_with_credit",{p_user_id:user.id,p_destination_url:destination,p_title:title,p_request_id:requestId});
  if(error) throw new Error(error.message.includes("PLAN_LIMIT_REACHED_DYNAMIC_QR")?"PLAN_LIMIT_REACHED_DYNAMIC_QR":error.message.includes("DAILY_LIMIT_REACHED_DYNAMIC_QR")?"DAILY_LIMIT_REACHED_DYNAMIC_QR":"DYNAMIC_QR_CREATE_FAILED");
  return json(req,{success:true,qr:data,url:`https://www.fastqr.com.ar/d/${data.slug}`});
 }catch(error){return errorResponse(req,error);}
});