export default async function handler(req,res){
 if(req.method!=="GET"&&req.method!=="HEAD"){res.setHeader("Allow","GET, HEAD");return res.status(405).send("Method not allowed");}
 const slug=String(req.query?.slug||"");
 if(!/^[A-Za-z0-9_-]{5,16}$/.test(slug)) return res.status(404).send("Código QR no encontrado");
 const url=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
 const key=process.env.SUPABASE_ANON_KEY||process.env.VITE_SUPABASE_ANON_KEY;
 if(!url||!key){console.error("Faltan las variables públicas de Supabase en Vercel.");return res.status(500).send("Servicio temporalmente no disponible");}
 try{
  const response=await fetch(`${url.replace(/\/$/,"")}/rest/v1/rpc/resolve_dynamic_qr`,{method:"POST",headers:{"Content-Type":"application/json",apikey:key,Authorization:`Bearer ${key}`},body:JSON.stringify({p_slug:slug})});
  if(!response.ok){console.error("Error al resolver QR dinámico:",response.status);return res.status(502).send("No se pudo resolver el QR");}
  const result=await response.json(),destination=Array.isArray(result)?result[0]?.destination_url:result?.destination_url;
  if(!destination) return res.status(404).send("QR no encontrado o desactivado");
  let parsed;try{parsed=new URL(destination);}catch{return res.status(404).send("Destino inválido");}
  if(!["http:","https:"].includes(parsed.protocol)) return res.status(404).send("Destino inválido");
  res.setHeader("Cache-Control","no-store, max-age=0");res.setHeader("Referrer-Policy","no-referrer");res.setHeader("Location",parsed.toString());return res.status(302).end();
 }catch(error){console.error("Error inesperado al redirigir QR dinámico:",error);return res.status(500).send("Servicio temporalmente no disponible");}
}