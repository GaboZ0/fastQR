import {adminClient,redirectResponse,validateSlug} from "../_shared/redirect.ts";

function classifyAgent(ua:string){
 const value=ua.toLowerCase();
 const isBot=/bot|crawler|spider|preview|facebookexternalhit|whatsapp|telegrambot|slackbot|discordbot|bingpreview|google-inspectiontool|headless|lighthouse|curl|wget|python-requests/i.test(value);
 const device=isBot?"bot":/ipad|tablet|kindle|silk/i.test(value)?"tablet":/mobi|iphone|ipod|android/i.test(value)?"mobile":ua?"desktop":"unknown";
 const browser=/edg\//i.test(ua)?"Edge":/opr\//i.test(ua)?"Opera":/chrome\//i.test(ua)?"Chrome":/firefox\//i.test(ua)?"Firefox":/safari\//i.test(ua)?"Safari":/msie|trident/i.test(ua)?"Internet Explorer":"Other";
 const os=/windows/i.test(ua)?"Windows":/android/i.test(ua)?"Android":/iphone|ipad|ios/i.test(ua)?"iOS":/mac os|macintosh/i.test(ua)?"macOS":/linux/i.test(ua)?"Linux":"Other";
 return {isBot,device,browser,os};
}
function safeReferrer(value:string|null){
 if(!value)return null;
 try{const url=new URL(value);return url.hostname.toLowerCase().replace(/^www\./,"").slice(0,253)||null;}catch{return null;}
}
Deno.serve(async(req:Request)=>{
 if(req.method!=="GET"&&req.method!=="HEAD")return new Response("Method not allowed",{status:405,headers:{Allow:"GET, HEAD"}});
 const slug=validateSlug(new URL(req.url).searchParams.get("slug"));if(!slug)return new Response("QR no encontrado",{status:404});
 try{
  const ua=req.headers.get("user-agent")??"";
  const agent=classifyAgent(ua);
  const country=(req.headers.get("cf-ipcountry")??"").toUpperCase();
  const {data,error}=await adminClient().rpc("resolve_dynamic_qr",{
   p_slug:slug,p_device:agent.device,p_browser:agent.browser,p_os:agent.os,
   p_country:/^[A-Z]{2}$/.test(country)?country:null,
   p_referrer:safeReferrer(req.headers.get("referer")),
   p_is_bot:agent.isBot,p_method:req.method
  });
  if(error){console.error("Dynamic QR lookup failed:",error.message);return new Response("Servicio temporalmente no disponible",{status:503});}
  const destination=Array.isArray(data)?data[0]?.destination_url:data?.destination_url;
  if(!destination)return new Response("QR no encontrado o desactivado",{status:404});
  return redirectResponse(destination,req.method==="HEAD");
 }catch(error){console.error("Dynamic QR resolver error:",error);return new Response("Servicio temporalmente no disponible",{status:503});}
});
