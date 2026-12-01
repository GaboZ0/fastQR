import {createClient} from "npm:@supabase/supabase-js@2.119.0";
const corsHeaders={
 "Access-Control-Allow-Origin":"https://www.fastqr.com.ar",
 "Access-Control-Allow-Headers":"authorization, x-client-info, apikey, content-type",
 "Access-Control-Allow-Methods":"POST, OPTIONS",
 "Vary":"Origin"
};
const json=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{...corsHeaders,"Content-Type":"application/json","Cache-Control":"no-store"}});
Deno.serve(async(req:Request)=>{
 if(req.method==="OPTIONS")return new Response("ok",{headers:corsHeaders});
 if(req.method!=="POST")return json({success:false,error:"METHOD_NOT_ALLOWED"},405);
 const auth=req.headers.get("Authorization");
 if(!auth?.startsWith("Bearer "))return json({success:false,error:"UNAUTHENTICATED"},401);
 const url=Deno.env.get("SUPABASE_URL")??"";
 const anon=Deno.env.get("SUPABASE_ANON_KEY")??"";
 if(!url||!anon)return json({success:false,error:"SERVER_CONFIGURATION_ERROR"},500);
 try{
  const client=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});
  const {data:userData,error:userError}=await client.auth.getUser();
  if(userError||!userData.user)return json({success:false,error:"UNAUTHENTICATED"},401);
  const body=await req.json();
  const qrId=typeof body.qrId==="string"?body.qrId:"";
  const from=typeof body.from==="string"?body.from:"";
  const to=typeof body.to==="string"?body.to:"";
  if(!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(qrId))return json({success:false,error:"INVALID_QR_ID"},400);
  const start=new Date(from),end=new Date(to);
  if(!Number.isFinite(start.getTime())||!Number.isFinite(end.getTime())||end<=start||end.getTime()-start.getTime()>366*86400000)return json({success:false,error:"INVALID_DATE_RANGE"},400);
  const {data,error}=await client.rpc("get_dynamic_qr_analytics",{p_qr_id:qrId,p_from:start.toISOString(),p_to:end.toISOString()});
  if(error){
   const status=error.code==="42501"?403:error.code==="P0002"?404:400;
   return json({success:false,error:status===404?"QR_NOT_FOUND":"ANALYTICS_QUERY_FAILED"},status);
  }
  return json({success:true,analytics:data});
 }catch(error){console.error("Dynamic QR analytics error:",error);return json({success:false,error:"INVALID_REQUEST"},400);}
});
