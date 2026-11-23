import {Heart,ShieldCheck,Sparkles} from "lucide-react";
export default function DonationPage(){
 return <main className="shortener-page">
  <section className="shortener-intro"><span className="eyebrow">APOYO VOLUNTARIO</span><h1>Apoyá el proyecto FastQR.</h1><p>Si FastQR te resulta útil y querés ayudar a que siga creciendo, podés colaborar con una donación voluntaria. No necesitás donar para usar el generador QR gratuito.</p></section>
  <section className="shortener-panel">
   <div className="shortener-panel-heading"><span className="shortener-icon"><Heart size={22}/></span><div><h2>Una ayuda para seguir mejorando</h2><p>Tu aporte contribuye al mantenimiento, infraestructura y nuevas funciones.</p></div></div>
   <div className="shortener-empty"><Sparkles size={34}/><h3>Donaciones voluntarias</h3><p>Estamos preparando el medio de pago. La donación será opcional y no habilitará ventajas, planes ni funciones exclusivas.</p><button type="button" className="shortener-primary" disabled>Donaciones próximamente</button></div>
  </section>
  <p className="shortener-disclaimer"><ShieldCheck size={14}/> Las donaciones y la compra de créditos serán operaciones separadas. Donar no compra créditos ni modifica los límites del sistema.</p>
 </main>;
}