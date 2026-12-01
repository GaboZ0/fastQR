import { useMemo, useState } from "react";
import { Check, Sparkles, Lock, Palette, Instagram, MessageCircle, Facebook, Youtube, Music2, Globe, Mail, MapPin, Wifi } from "lucide-react";

const presets = [
 {id:"brand",name:"Marca moderna",color:"#171717",background:"#ffffff",dots:"rounded",corners:"extra-rounded",cornerDots:"dot"},
 {id:"sunset",name:"Atardecer",color:"#EA580C",background:"#FFF7ED",dots:"dots",corners:"extra-rounded",cornerDots:"dot"},
 {id:"ocean",name:"Azul océano",color:"#075985",background:"#F0F9FF",dots:"classy-rounded",corners:"extra-rounded",cornerDots:"dot"},
 {id:"forest",name:"Verde natural",color:"#166534",background:"#F0FDF4",dots:"rounded",corners:"square",cornerDots:"square"},
 {id:"violet",name:"Violeta creativo",color:"#6D28D9",background:"#FAF5FF",dots:"classy",corners:"extra-rounded",cornerDots:"dot"},
 {id:"rose",name:"Rosa elegante",color:"#BE185D",background:"#FFF1F2",dots:"dots",corners:"dot",cornerDots:"dot"},
 {id:"midnight",name:"Negro premium",color:"#111827",background:"#F9FAFB",dots:"extra-rounded",corners:"square",cornerDots:"square"},
 {id:"citrus",name:"Cítrico",color:"#365314",background:"#F7FEE7",dots:"classy-rounded",corners:"extra-rounded",cornerDots:"dot"}
];
const logoItems = [
 {id:"instagram",name:"Instagram",Icon:Instagram,color:"#C13584",mark:"◎"},
 {id:"whatsapp",name:"WhatsApp",Icon:MessageCircle,color:"#16A34A",mark:"WA"},
 {id:"facebook",name:"Facebook",Icon:Facebook,color:"#1877F2",mark:"f"},
 {id:"youtube",name:"YouTube",Icon:Youtube,color:"#DC2626",mark:"▶"},
 {id:"tiktok",name:"TikTok",Icon:Music2,color:"#111827",mark:"♪"},
 {id:"website",name:"Sitio web",Icon:Globe,color:"#2563EB",mark:"www"},
 {id:"email",name:"Correo",Icon:Mail,color:"#64748B",mark:"@"},
 {id:"location",name:"Ubicación",Icon:MapPin,color:"#EA580C",mark:"⌖"},
 {id:"wifi",name:"Wi-Fi",Icon:Wifi,color:"#0F766E",mark:"Wi"}
];
function logoData(logo){
 const mark=logo.mark.replace(/&/g,"&amp;").replace(/</g,"&lt;");
 const size=mark.length>2?54:94;
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256"><rect x="8" y="8" width="240" height="240" rx="58" fill="#fff"/><circle cx="128" cy="128" r="91" fill="'+logo.color+'"/><text x="128" y="151" text-anchor="middle" font-family="Arial,sans-serif" font-size="'+size+'" font-weight="700" fill="#fff">'+mark+'</text></svg>';
 return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
}
export default function QrPresetGallery({onApplyPreset,onSelectLogo,isPremiumActive}){
 const [activePreset,setActivePreset]=useState("brand");
 const [activeTab,setActiveTab]=useState("templates");
 const prepared=useMemo(()=>logoItems.map(item=>({...item,data:logoData(item)})),[]);
 return <section className="qr-studio-gallery" aria-label="Plantillas y logotipos para códigos QR">
  <div className="qr-studio-heading"><div><span className="qr-studio-eyebrow"><Sparkles size={13}/> FASTQR STUDIO</span><h4>Empezá con un diseño</h4><p>Elegí una plantilla o agregá un símbolo al centro de tu QR.</p></div></div>
  <div className="qr-studio-tabs" role="tablist" aria-label="Recursos de diseño">
   <button type="button" role="tab" aria-selected={activeTab==="templates"} className={activeTab==="templates"?"active":""} onClick={()=>setActiveTab("templates")}><Palette size={15}/> Plantillas</button>
   <button type="button" role="tab" aria-selected={activeTab==="logos"} className={activeTab==="logos"?"active":""} onClick={()=>setActiveTab("logos")}><Sparkles size={15}/> Logotipos</button>
  </div>
  {activeTab==="templates"?<div className="qr-template-grid">{presets.map(p=><button key={p.id} type="button" className={"qr-template-card "+(activePreset===p.id?"selected":"")} onClick={()=>{setActivePreset(p.id);onApplyPreset(p);}} aria-pressed={activePreset===p.id}><span className="qr-template-art" style={{background:p.background}}><span className="qr-template-code" style={{color:p.color}}>{[1,2,3,4,5,6,7,8,9].map(n=><i key={n}/>)}<b style={{borderColor:p.color}}/></span></span><span className="qr-template-meta"><strong>{p.name}</strong>{activePreset===p.id?<Check size={14}/>:null}</span></button>)}</div>
  :<div className="qr-logo-gallery-wrap">{!isPremiumActive?<div className="qr-logo-premium-note"><span><Lock size={17}/></span><div><strong>Logotipos integrados</strong><small>Elegí entre símbolos listos para usar o subí tu propio logo con Premium.</small></div><span className="qr-logo-premium-label">Premium</span></div>:<div className="qr-logo-grid">{prepared.map(({id,name,Icon,color,data})=><button type="button" className="qr-logo-option" key={id} onClick={()=>onSelectLogo({id,name,data})} title={"Agregar "+name+" al centro del QR"}><span className="qr-logo-symbol" style={{"--logo-accent":color}}><Icon size={21}/></span><span>{name}</span></button>)}</div>}<p className="qr-logo-helper">Los símbolos se agregan al centro del código. Comprobá siempre que el QR pueda escanearse correctamente.</p></div>}
 </section>;
}
