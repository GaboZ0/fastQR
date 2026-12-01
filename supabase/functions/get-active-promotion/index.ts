import { createClient } from "npm:@supabase/supabase-js@2.119.0";
const URL=Deno.env.get("SUPABASE_URL")??"";
const ANON=Deno.env.get("SUPABASE_ANON_KEY")??Deno.env.get("SUPABASE_PUBLISHABLE_KEY")??"";
const SERVICE=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
const cors=(r:Request):HeadersInit=>{const o=r.headers.get("origin")??"",a=["https://fastqr.com.ar","https://www.fastqr.com.ar","http://localhost:5173","http://127.0.0.1:5173"];return {"Access-Control-Allow-Origin":a.includes(o)||/^https:\/\/(?:fast-qr-[a-z0-9-]+|[a-z0-9-]+-fast-qr)\.vercel\.app$/i.test(o)?o:"https://www.fastqr.com.ar","Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type","Access-Control-Allow-Methods":"POST, OPTIONS","Vary":"Origin"};};
const json=(r:Request,b:unknown,s=200)=>new Response(JSON.stringify(b),{status:s,headers:{...cors(r),"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(r:Request)=>{if(r.method==="OPTIONS")return new Response("ok",{headers:cors(r)});if(r.method!=="POST")return json(r,{success:false,error:"Método no permitido."},405);
try{const token=(r.headers.get("authorization")??"").match(/^Bearer\s+(.+)$/i)?.[1];if(!URL||!ANON||!SERVICE||!token)return json(r,{success:false,error:"Iniciá sesión."},401);
const auth=createClient(URL,ANON,{auth:{persistSession:false,autoRefreshToken:false}});const {data,error}=await auth.auth.getUser(token);if(error||!data.user)return json(r,{success:false,error:"Sesión inválida."},401);
const admin=createClient(URL,SERVICE,{auth:{persistSession:false,autoRefreshToken:false}});const now=new Date();
const {data:coupons,error:lookupError}=await admin.from("user_promotion_coupons").select("id,activated_at,expires_at,campaign_id").eq("user_id",data.user.id).gt("expires_at",now.toISOString()).order("activated_at",{ascending:false}).limit(5);
if(lookupError)throw lookupError;
for(const coupon of coupons??[]){const {data:campaign,error:campaignError}=await admin.from("promotion_campaigns").select("code,discount_percent,active,starts_at,ends_at").eq("id",coupon.campaign_id).maybeSingle();if(campaignError)throw campaignError;
if(campaign?.active&&(!campaign.starts_at||Date.parse(campaign.starts_at)<=now.getTime())&&(!campaign.ends_at||Date.parse(campaign.ends_at)>now.getTime()))return json(r,{success:true,active:true,code:campaign.code,discountPercent:Number(campaign.discount_percent),activatedAt:coupon.activated_at,expiresAt:coupon.expires_at});}
return json(r,{success:true,active:false});
}catch(e){console.error("get-active-promotion failed:",e);return json(r,{success:false,error:"No se pudo consultar el beneficio promocional."},500);}});
