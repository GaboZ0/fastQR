import {adminClient,redirectResponse,validateSlug} from "../_shared/redirect.ts";
Deno.serve(async(req:Request)=>{
 if(req.method!=="GET"&&req.method!=="HEAD")return new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD"}});
 const slug=validateSlug(new URL(req.url).searchParams.get("slug"));if(!slug)return new Response("QR no encontrado",{status:404});
 try{
  const {data,error}=await adminClient().rpc("resolve_dynamic_qr",{p_slug:slug});
  if(error){console.error("Dynamic QR lookup failed:",error.message);return new Response("Servicio temporalmente no disponible",{status:503});}
  const destination=Array.isArray(data)?data[0]?.destination_url:data?.destination_url;
  if(!destination)return new Response("QR no encontrado o desactivado",{status:404});
  return redirectResponse(destination,req.method==="HEAD");
 }catch(error){console.error("Dynamic QR resolver error:",error);return new Response("Servicio temporalmente no disponible",{status:503});}
});