import { errorResponse, json, preflight, requireActiveUser } from "../_shared/credits.ts";
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS") return preflight(req);
 if(req.method!=="POST") return json(req,{success:false,error:"Método no permitido."},405);
 try{
  const {user,admin}=await requireActiveUser(req);
  const today=new Date().toISOString().slice(0,10);
  const {error:grantError}=await admin.rpc("grant_daily_credits_for_user",{p_user_id:user.id,p_for_date:today});
  if(grantError) throw new Error("DAILY_CREDIT_GRANT_FAILED");
  const [{data:profile,error:profileError},{data:lots,error:lotsError},{data:transactions,error:txError}]=await Promise.all([
   admin.from("profiles").select("role,premium_until").eq("id",user.id).maybeSingle(),
   admin.from("credit_lots").select("id,credit_type,credit_bucket,credits_granted,credits_remaining,credited_at,expires_at,status,grant_date").eq("user_id",user.id).eq("status","active").gt("credits_remaining",0).order("credited_at",{ascending:true}),
   admin.from("credit_transactions").select("id,credit_type,credit_bucket,transaction_type,credits_delta,description,created_at").eq("user_id",user.id).order("created_at",{ascending:false}).limit(40)
  ]);
  if(profileError||lotsError||txError) throw new Error("BALANCE_LOOKUP_FAILED");
  const unlimited=profile?.role==="ceo";
  const dailyBalance=(lots??[]).filter(l=>l.credit_bucket==="daily").reduce((sum,l)=>sum+Number(l.credits_remaining),0);
  const purchasedBalance=(lots??[]).filter(l=>l.credit_bucket==="purchased").reduce((sum,l)=>sum+Number(l.credits_remaining),0);
  const premium=Boolean(profile?.premium_until&&new Date(profile.premium_until).getTime()>Date.now());
  const dailyCap=unlimited?null:(premium?5000:500);
  const dailyAllowance=unlimited?null:(premium?500:50);
  const totalBalance=dailyBalance+purchasedBalance;
  return json(req,{success:true,balance:{unified:totalBalance,daily:dailyBalance,purchased:purchasedBalance,dynamic_qr:totalBalance,short_link:totalBalance},
   dailyBalance,purchasedBalance,totalBalance,dailyCap,dailyAllowance,premium,unlimited,
   lots:lots??[],transactions:transactions??[],unlimitedTypes:unlimited?["dynamic_qr","short_link"]:[]});
 }catch(error){return errorResponse(req,error);}
});
