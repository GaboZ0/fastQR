import {errorResponse,json,preflight,readJson,requireActiveUser} from "../_shared/credits.ts";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return preflight(req);
 if(req.method!=="POST")return json(req,{success:false,error:"Método no permitido."},405);
 try{
  const {user,admin}=await requireActiveUser(req);
  const {data:profile,error:profileError}=await admin.from("profiles").select("role").eq("id",user.id).maybeSingle();
  if(profileError||!profile||!["ceo","admin"].includes(profile.role))return json(req,{success:false,error:"No tenés permisos para esta operación."},403);
  const body=await readJson(req),action=body.action;
  if(action==="list_refund_requests"){
   const status=["pending","approved","rejected","cancelled"].includes(String(body.status))?String(body.status):"pending";
   const {data:requests,error}=await admin.from("credit_refund_requests").select("id,order_id,user_id,reason,status,admin_note,created_at,reviewed_at").eq("status",status).order("created_at",{ascending:true}).limit(100);
   if(error)throw new Error("REFUND_LIST_FAILED");
   const userIds=[...new Set((requests??[]).map(x=>x.user_id))];
   const [{data:profiles},{data:orders}]=await Promise.all([
    userIds.length?admin.from("profiles").select("id,email,full_name").in("id",userIds):Promise.resolve({data:[]}),
    requests?.length?admin.from("credit_orders").select("id,product_code,credits_granted,amount_usd,amount_ars,status").in("id",requests.map(x=>x.order_id)):Promise.resolve({data:[]})
   ]);
   const pmap=new Map((profiles??[]).map(x=>[x.id,x])),omap=new Map((orders??[]).map(x=>[x.id,x]));
   return json(req,{success:true,requests:(requests??[]).map(x=>({...x,user:pmap.get(x.user_id)??null,order:omap.get(x.order_id)??null}))});
  }
  if(action==="review_refund_request"){
   const id=String(body.requestId??""),decision=String(body.decision??""),note=String(body.adminNote??"").trim().slice(0,1000);
   if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(id)||!["approved","rejected"].includes(decision))throw new Error("INVALID_REQUEST");
   const {data:request,error:requestError}=await admin.from("credit_refund_requests").select("id,user_id,order_id,status").eq("id",id).maybeSingle();
   if(requestError||!request)return json(req,{success:false,error:"No encontramos la solicitud."},404);
   if(request.status!=="pending")return json(req,{success:false,error:"La solicitud ya fue revisada."},409);
   const {data:updated,error:updateError}=await admin.from("credit_refund_requests").update({status:decision,reviewed_by:user.id,reviewed_at:new Date().toISOString(),admin_note:note||null}).eq("id",id).eq("status","pending").select("id,status,reviewed_at").maybeSingle();
   if(updateError||!updated)throw new Error("REFUND_REVIEW_FAILED");
   const {error:auditError}=await admin.from("admin_audit_logs").insert({actor_user_id:user.id,target_user_id:request.user_id,action:"credit_refund_request_"+decision,details:{refund_request_id:id,order_id:request.order_id,admin_note:note,provider_refund_processed:false}});
   return json(req,{success:true,request:updated,providerRefundProcessed:false,auditLogged:!auditError,message:decision==="approved"?"Solicitud aprobada administrativamente. El reembolso monetario todavía debe procesarse y confirmarse en Mercado Pago.":"Solicitud rechazada. No se realizó ningún movimiento monetario."});
  }
  return json(req,{success:false,error:"Acción no reconocida."},400);
 }catch(error){return errorResponse(req,error);}
});