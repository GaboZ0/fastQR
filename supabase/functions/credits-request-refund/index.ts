import {errorResponse,json,preflight,readJson,requireActiveUser} from "../_shared/credits.ts";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return preflight(req);
 if(req.method!=="POST")return json(req,{success:false,error:"Método no permitido."},405);
 try{
  const {user,admin}=await requireActiveUser(req),body=await readJson(req),orderId=String(body.orderId??""),reason=String(body.reason??"").trim();
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(orderId)||reason.length<10||reason.length>1000)throw new Error("INVALID_REQUEST");
  const {data:order,error:orderError}=await admin.from("credit_orders").select("id,status").eq("id",orderId).eq("user_id",user.id).maybeSingle();
  if(orderError||!order) return json(req,{success:false,error:"No encontramos esa compra en tu cuenta."},404);
  if(order.status!=="approved")return json(req,{success:false,error:"Solo se pueden solicitar devoluciones de compras aprobadas."},409);
  const {data,error}=await admin.from("credit_refund_requests").insert({order_id:orderId,user_id:user.id,reason}).select("id,status,created_at").single();
  if(error){if(error.code==="23505")return json(req,{success:false,error:"Ya existe una solicitud pendiente para esta compra."},409);throw new Error("REFUND_REQUEST_FAILED");}
  return json(req,{success:true,request:data,message:"La solicitud quedó pendiente de revisión administrativa. No se realizó ningún reembolso automático."});
 }catch(error){return errorResponse(req,error);}
});