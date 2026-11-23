import { errorResponse,json,normalizeDestination,preflight,readJson,requireActiveUser } from "../_shared/credits.ts";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS") return preflight(req);
 if(req.method!=="POST") return json(req,{success:false,error:"Método no permitido."},405);
 try{
  const {user,admin}=await requireActiveUser(req),body=await readJson(req),type=body.resourceType,id=body.resourceId;
  if(!["short_link","dynamic_qr"].includes(String(type))||typeof id!=="string") throw new Error("INVALID_REQUEST");
  const destination=normalizeDestination(body.destinationUrl);
  const {data,error}=await admin.rpc("update_credit_resource_destination",{p_user_id:user.id,p_resource_type:type,p_resource_id:id,p_destination_url:destination});
  if(error) throw new Error("RESOURCE_UPDATE_FAILED");
  if(!data) return json(req,{success:false,error:"No se encontró el recurso o no tenés permiso para modificarlo."},404);
  return json(req,{success:true});
 }catch(error){return errorResponse(req,error);}
});