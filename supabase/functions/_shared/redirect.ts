import {createClient} from "npm:@supabase/supabase-js@2.119.0";
const url=Deno.env.get("SUPABASE_URL")??"";
const key=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")??"";
export function adminClient(){if(!url||!key)throw new Error("SERVER_CONFIGURATION_ERROR");return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false}});}
export function redirectResponse(destination:string,head=false){
 let parsed:URL;try{parsed=new URL(destination);}catch{return new Response("Destino inválido",{status:404});}
 if(!["http:","https:"].includes(parsed.protocol))return new Response("Destino inválido",{status:404});
 return new Response(null,{status:302,headers:{Location:parsed.toString(),"Cache-Control":"no-store, max-age=0","Referrer-Policy":"no-referrer"}});
}
export function validateSlug(value:string|null){return value&&/^[A-Za-z0-9_-]{5,16}$/.test(value)?value:null;}