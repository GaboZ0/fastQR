import { PAGINAS, SITIO } from './paginas.mjs'

const OG_IMAGE = `${SITIO}/branding/og-image.png`

const escapar = (valor) =>
  String(valor).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// El JSON-LD va dentro de <script>: hay que evitar que un "</script>" lo cierre antes de tiempo.
const jsonSeguro = (objeto) => JSON.stringify(objeto).replace(/</g, '\\u003c')

const prefijo = (lang) => (lang === 'es' ? '' : '/en')

export const rutaPagina = (pagina, lang) => `${lang === 'es' ? '' : 'en/'}${pagina[lang].slug}/index.html`
export const urlPagina = (pagina, lang) => `${SITIO}${prefijo(lang)}/${pagina[lang].slug}/`

const enlaceRelacionado = (id, lang) => {
  const destino = PAGINAS.find((p) => p.id === id)
  if (!destino) throw new Error(`Página relacionada desconocida: ${id}`)
  return { href: `${prefijo(lang)}/${destino[lang].slug}/`, texto: destino[lang].etiqueta ?? destino[lang].titulo }
}

// Mismos tokens que src/styles/refresh.css (portada): paleta cálida con naranja pastel, claro y oscuro.
// Si cambia la paleta de la app, actualizá estos valores y corré npm run seo:generar.
const ESTILOS = `    @font-face{font-family:"Inter";src:url("/fonts/inter-latin.woff2") format("woff2");font-weight:100 900;font-display:swap}
    :root{--radius-sm:6px;--radius-lg:10px;font-family:"Inter","InterVariable",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;font-feature-settings:"cv11","ss01","ss03";-webkit-font-smoothing:antialiased}
    :root[data-theme="light"]{color-scheme:light;--brand:#efa77c;--brand-strong:#e5946a;--brand-ink:#a4562c;--brand-soft:#fbeee5;--on-brand:#3b2416;--page:#f7f6f3;--surface:#ffffff;--surface-hover:#f3f2ee;--text:#22201d;--muted:#6e6a64;--border:#e9e6e1;--border-strong:#dad6cf}
    :root[data-theme="dark"]{color-scheme:dark;--brand:#e9a37b;--brand-strong:#f0b490;--brand-ink:#f0b892;--brand-soft:rgb(233 163 123 / .12);--on-brand:#2b170b;--page:#141413;--surface:#1a1a19;--surface-hover:#222220;--text:#eeece8;--muted:#a6a29b;--border:#2a2a28;--border-strong:#363633}
    *{box-sizing:border-box}html{scroll-behavior:smooth}body{margin:0;background:var(--page);color:var(--text);font-size:16px;line-height:1.6;letter-spacing:-.006em}
    a{color:var(--brand-ink)}h1,h2,h3{text-wrap:balance;letter-spacing:-.022em}p{text-wrap:pretty}
    .skip{position:absolute;left:-999px}.skip:focus{left:12px;top:12px;z-index:9;padding:8px 12px;background:var(--surface);border:1px solid var(--border-strong);border-radius:var(--radius-sm)}
    .header{background:var(--page);border-bottom:1px solid var(--border)}.header-inner{max-width:1100px;margin:0 auto;padding:14px 22px;display:flex;align-items:center;justify-content:space-between;gap:16px}
    .brand{display:inline-flex;text-decoration:none}.brand img{height:38px;width:auto;display:block}.brand .logo-dark{display:none}:root[data-theme="dark"] .brand .logo-light{display:none}:root[data-theme="dark"] .brand .logo-dark{display:block}
    .header-actions{display:flex;align-items:center;gap:10px}
    .open-app{display:inline-flex;align-items:center;padding:8px 14px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);color:var(--text);font-size:14px;font-weight:600;text-decoration:none}.open-app:hover{background:var(--surface-hover);border-color:var(--border-strong)}
    .lang{display:inline-flex;align-items:center;gap:6px;padding:5px 8px;border:1px solid var(--border);border-radius:var(--radius-sm);background:var(--surface);font-size:13px;font-weight:700}.lang span{color:var(--muted)}.lang a{padding:3px 7px;border-radius:4px;color:var(--muted);text-decoration:none}.lang a[aria-current="true"]{background:var(--surface);color:var(--brand-ink);box-shadow:0 0 0 1px var(--border)}.lang a:hover{color:var(--text)}
    main{max-width:880px;margin:0 auto;padding:48px 22px 24px}
    .hero{margin:8px 0 28px}.eyebrow{font-size:12px;font-weight:700;letter-spacing:.14em;color:var(--muted)}.hero h1{font-size:clamp(32px,5.5vw,48px);line-height:1.1;margin:12px 0}.hero p{color:var(--muted);max-width:62ch;margin:0}
    .cta{display:inline-flex;margin-top:22px;padding:12px 20px;border-radius:var(--radius-sm);background:var(--brand);color:var(--on-brand);font-weight:650;text-decoration:none;transition:background-color .2s}.cta:hover{background:var(--brand-strong)}.cta:focus-visible,.open-app:focus-visible,.lang a:focus-visible,summary:focus-visible,footer a:focus-visible{outline:2px solid var(--brand);outline-offset:2px}
    .content{background:var(--surface);border:1px solid var(--border);border-radius:var(--radius-lg);padding:26px;margin-top:20px}.content h2{font-size:22px;margin:0 0 10px}.content p{color:var(--muted);margin:0 0 12px}
    .steps{list-style:none;counter-reset:paso;padding:0;margin:14px 0}.steps li{counter-increment:paso;display:flex;gap:12px;align-items:flex-start;padding:7px 0}.steps li::before{content:counter(paso);flex:0 0 auto;display:inline-grid;place-items:center;width:24px;height:24px;border-radius:50%;background:var(--brand-soft);color:var(--brand-ink);font-size:12px;font-weight:700}
    .notice{background:var(--brand-soft);border:1px solid color-mix(in oklab,var(--brand) 35%,transparent);padding:13px 16px;border-radius:var(--radius-sm);color:var(--text);font-size:15px}
    details{border-top:1px solid var(--border)}details:first-of-type{border-top:0}summary{cursor:pointer;list-style:none;padding:14px 0;font-weight:650;display:flex;justify-content:space-between;gap:14px;align-items:center}summary::-webkit-details-marker{display:none}summary::after{content:"+";color:var(--brand-ink);font-size:20px;line-height:1}details[open] summary::after{content:"–"}details p{margin:0 0 14px}
    footer{max-width:880px;margin:10px auto 0;padding:26px 22px 40px;border-top:1px solid var(--border);color:var(--muted);font-size:14px}.footer-links{display:flex;flex-wrap:wrap;gap:6px 18px;margin-bottom:12px}footer a{color:var(--brand-ink);text-decoration:none;font-weight:600}footer a:hover{text-decoration:underline}.legal{margin:0;font-size:13px}
    @media (max-width:560px){.open-app{display:none}.content{padding:20px}}
    @media (prefers-reduced-motion:reduce){html{scroll-behavior:auto}.cta{transition:none}}`

export function renderPagina(pagina, lang) {
  const t = pagina[lang]
  const url = urlPagina(pagina, lang)
  const esUrl = urlPagina(pagina, 'es')
  const enUrl = urlPagina(pagina, 'en')
  const localeActual = lang === 'es' ? 'es_AR' : 'en_US'
  const localeOtro = lang === 'es' ? 'en_US' : 'es_AR'
  const webPage = {
    '@context': 'https://schema.org',
    '@type': 'WebPage',
    name: t.titulo,
    description: t.descripcion,
    url,
    inLanguage: lang === 'es' ? 'es-AR' : 'en',
    isPartOf: { '@type': 'WebSite', name: 'fastqr', url: `${SITIO}/` },
  }
  const faq = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: t.faqs.map((f) => ({ '@type': 'Question', name: f.p, acceptedAnswer: { '@type': 'Answer', text: f.r } })),
  }
  const relacionadas = t.relacionadas.map((id) => enlaceRelacionado(id, lang))
  const inicio = lang === 'es' ? { href: '/', texto: 'Generador de QR gratis' } : { href: '/en/', texto: 'Free QR code generator' }
  const tituloPreguntas = lang === 'es' ? 'Preguntas frecuentes' : 'Frequently asked questions'
  const aviso = t.avisoEtiqueta ?? (lang === 'es' ? 'Importante' : 'Note')

  const textos = lang === 'es'
    ? { saltar: 'Ir al contenido', abrir: 'Abrir el generador', idioma: 'Idioma', derechos: '© 2026 fastqr. Todos los derechos reservados.' }
    : { saltar: 'Skip to content', abrir: 'Open the generator', idioma: 'Language', derechos: '© 2026 fastqr. All rights reserved.' }

  return `<!doctype html>
<html lang="${lang === 'es' ? 'es-AR' : 'en'}" data-theme="light">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <script>(function(){try{var p=localStorage.getItem('fastqr-theme')||'system';var d=p==='dark'||(p==='system'&&window.matchMedia('(prefers-color-scheme: dark)').matches);document.documentElement.setAttribute('data-theme',d?'dark':'light')}catch(e){}})()</script>
  <title>${escapar(t.seoTitulo)}</title>
  <meta name="description" content="${escapar(t.descripcion)}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="es-AR" href="${esUrl}">
  <link rel="alternate" hreflang="en" href="${enUrl}">
  <link rel="alternate" hreflang="x-default" href="${esUrl}">
  <meta name="theme-color" content="#141413" media="(prefers-color-scheme: dark)">
  <meta name="theme-color" content="#f7f6f3" media="(prefers-color-scheme: light)">
  <link rel="icon" type="image/svg+xml" href="/branding/fastqr-favicon.svg"><link rel="icon" type="image/png" sizes="32x32" href="/branding/favicon-32.png"><link rel="icon" type="image/png" sizes="48x48" href="/branding/favicon-48.png"><link rel="icon" type="image/png" sizes="192x192" href="/branding/icon-192.png"><link rel="shortcut icon" href="/favicon.ico"><link rel="apple-touch-icon" href="/branding/apple-touch-icon.png">
  <link rel="preload" href="/fonts/inter-latin.woff2" as="font" type="font/woff2" crossorigin>
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="fastqr">
  <meta property="og:locale" content="${localeActual}">
  <meta property="og:locale:alternate" content="${localeOtro}">
  <meta property="og:title" content="${escapar(t.titulo)} | fastqr">
  <meta property="og:description" content="${escapar(t.ogDescripcion)}">
  <meta property="og:url" content="${url}">
  <meta property="og:image" content="${OG_IMAGE}">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="fastqr · ${escapar(t.titulo)}">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="${escapar(t.titulo)} | fastqr">
  <meta name="twitter:description" content="${escapar(t.ogDescripcion)}">
  <meta name="twitter:image" content="${OG_IMAGE}">
  <script type="application/ld+json">${jsonSeguro(webPage)}</script>
  <script type="application/ld+json">${jsonSeguro(faq)}</script>
  <style>
${ESTILOS}
  </style>
</head>
<body>
  <a class="skip" href="#contenido">${textos.saltar}</a>
  <header class="header">
    <div class="header-inner">
      <a class="brand" href="${inicio.href}" aria-label="fastqr"><img class="logo-light" src="/branding/fastqr-logo-horizontal.svg" alt="fastqr" width="114" height="38"><img class="logo-dark" src="/branding/fastqr-logo-horizontal-reversed.svg" alt="" width="114" height="38"></a>
      <div class="header-actions">
        <a class="open-app" href="${inicio.href}?tipo=${pagina.tipo}">${textos.abrir}</a>
        <nav class="lang" aria-label="${textos.idioma}">
          <a href="${esUrl}" hreflang="es-AR" lang="es-AR"${lang === 'es' ? ' aria-current="true"' : ''}>ES</a><span aria-hidden="true">|</span><a href="${enUrl}" hreflang="en" lang="en"${lang === 'en' ? ' aria-current="true"' : ''}>EN</a>
        </nav>
      </div>
    </div>
  </header>
  <main id="contenido">
    <section class="hero">
      <div class="eyebrow">${escapar(t.eyebrow)}</div>
      <h1>${escapar(t.titulo)}</h1>
      <p>${escapar(t.intro)}</p>
      <a class="cta" href="${inicio.href}?tipo=${pagina.tipo}">${escapar(t.cta)}</a>
    </section>
    <section class="content">
      <h2>${escapar(t.seccion)}</h2>
${t.explicacion ? `      <p>${escapar(t.explicacion)}</p>\n` : ''}      <ol class="steps">
${t.pasos.map((p) => `        <li>${escapar(p)}</li>`).join('\n')}
      </ol>
${t.aviso ? `      <div class="notice"><strong>${aviso}:</strong> ${escapar(t.aviso)}</div>\n` : ''}
    </section>
    <section class="content">
      <h2>${tituloPreguntas}</h2>
${t.faqs.map((f) => `      <details>\n        <summary>${escapar(f.p)}</summary>\n        <p>${escapar(f.r)}</p>\n      </details>`).join('\n')}
    </section>
  </main>
  <footer>
    <div class="footer-links">
      <a href="${inicio.href}">${inicio.texto}</a>
${relacionadas.map((r) => `      <a href="${r.href}">${escapar(r.texto)}</a>`).join('\n')}
    </div>
    <p class="legal">${textos.derechos}</p>
  </footer>
</body>
</html>
`
}

// Página 404 para direcciones que no existen (Vercel la sirve con el código correcto).
export function render404() {
  const base = renderPagina(PAGINAS[0], 'es')
  const cabecera = base
    .replace(/<title>.*<\/title>/, '<title>Página no encontrada | fastqr</title>')
    .replace(/  <meta name="description".*\n/, '  <meta name="robots" content="noindex">\n')
    .replace(/  <link rel="(?:canonical|alternate)".*\n/g, '')
    .replace(/  <meta (?:property="og|name="twitter):.*\n/g, '')
    .replace(/  <script type="application\/ld\+json">.*\n/g, '')
    .replace(/\?tipo=\w+/g, '')
    .replace(/\n\s*<nav class="lang"[\s\S]*?<\/nav>/, '')
  const [inicio] = cabecera.split('<main id="contenido">')
  return `${inicio}<main id="contenido">
    <section class="hero">
      <div class="eyebrow">ERROR 404</div>
      <h1>No encontramos esta página</h1>
      <p>Puede que el enlace esté mal escrito o que la página ya no exista. Si llegaste escaneando un código QR, avisale a quien lo publicó.</p>
      <p lang="en" style="margin-top:14px">We couldn’t find this page. The link may be mistyped or the page may no longer exist.</p>
      <a class="cta" href="/">Ir al generador de QR</a>
    </section>
  </main>
</body>
</html>
`
}
