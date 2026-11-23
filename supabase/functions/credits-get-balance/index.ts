import { errorResponse, json, preflight, requireActiveUser } from "../_shared/credits.ts";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS") return preflight(req);
 if(req.method!=="POST") return json(req,{success:false,error:"Método no permitido."},405);
 try{
  const {user,admin}=await requireActiveUser(req),now=new Date().toISOString();
  const [{data:lots,error:lotsError},{data:transactions,error:txError}]=await Promise.all([
   admin.from("credit_lots").select("id,credit_type,credits_granted,credits_remaining,credited_at,expires_at,status").eq("user_id",user.id).eq("status","active").gt("credits_remaining",0).gt("expires_at",now).order("expires_at",{ascending:true}),
   admin.from("credit_transactions").select("id,credit_type,transaction_type,credits_delta,description,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(30)
  ]);
  if(lotsError||txError) throw new Error("BALANCE_LOOKUP_FAILED");
  const balance={dynamic_qr:0,short_link:0};
  for(const lot of lots??[]) balance[lot.credit_type as keyof typeof balance]+=Number(lot.credits_remaining);
  return json(req,{success:true,balance,lots:lots??[],transactions:transactions??[]});
 }catch(error){return errorResponse(req,error);}
});