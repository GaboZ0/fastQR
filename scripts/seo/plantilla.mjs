import { EXISTENTES, PAGINAS, SITIO } from './paginas.mjs'

const OG_IMAGE = `${SITIO}/branding/og-image.png`

const escapar = (valor) =>
  String(valor).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// El JSON-LD va dentro de <script>: hay que evitar que un "</script>" lo cierre antes de tiempo.
const jsonSeguro = (objeto) => JSON.stringify(objeto).replace(/</g, '\\u003c')

const prefijo = (lang) => (lang === 'es' ? '' : '/en')

export const rutaPagina = (pagina, lang) => `${lang === 'es' ? '' : 'en/'}${pagina[lang].slug}/index.html`
export const urlPagina = (pagina, lang) => `${SITIO}${prefijo(lang)}/${pagina[lang].slug}/`

const enlaceRelacionado = (id, lang) => {
  const generada = PAGINAS.find((p) => p.id === id)
  if (generada) return { href: `${prefijo(lang)}/${generada[lang].slug}/`, texto: generada[lang].titulo }
  const existente = EXISTENTES[id]
  if (!existente) throw new Error(`Página relacionada desconocida: ${id}`)
  return { href: `${prefijo(lang)}/${existente[lang].slug}/`, texto: existente[lang].etiqueta }
}

const ESTILOS = `    :root{color-scheme:light;--ink:#191b1f;--muted:#626873;--orange:#ff7417;--line:#e7e8eb}
    *{box-sizing:border-box}body{margin:0;font:16px/1.65 Inter,system-ui,-apple-system,Segoe UI,sans-serif;color:var(--ink);background:#f7f8fa}
    main{max-width:880px;margin:0 auto;padding:64px 22px}a{color:inherit}.brand{font-weight:850;font-size:24px;text-decoration:none;letter-spacing:-1px}.brand span{color:var(--orange)}
    .hero{margin:48px 0 36px}.eyebrow{font-size:12px;font-weight:800;letter-spacing:.12em;color:#d95d08}.hero h1{font-size:clamp(34px,6vw,54px);line-height:1.08;letter-spacing:-.045em;margin:12px 0}.hero p,.content p{color:var(--muted)}
    .cta{display:inline-flex;margin-top:16px;padding:13px 22px;border-radius:10px;background:var(--orange);color:white;font-weight:750;text-decoration:none}
    .content{background:white;border:1px solid var(--line);border-radius:18px;padding:28px;margin-top:26px}.content h2{font-size:22px;letter-spacing:-.02em}.content h3{font-size:17px;margin:20px 0 4px}.steps{padding-left:22px}.steps li{padding:5px 0}.notice{background:#fff7ed;border-left:3px solid var(--orange);padding:13px 16px;border-radius:8px;color:#754014}
    footer{margin-top:34px;color:var(--muted);font-size:14px}footer a{margin-right:14px}`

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
  const aviso = lang === 'es' ? 'Importante' : 'Note'

  return `<!doctype html>
<html lang="${lang === 'es' ? 'es-AR' : 'en'}">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${escapar(t.seoTitulo)}</title>
  <meta name="description" content="${escapar(t.descripcion)}">
  <link rel="canonical" href="${url}">
  <link rel="alternate" hreflang="es-AR" href="${esUrl}">
  <link rel="alternate" hreflang="en" href="${enUrl}">
  <link rel="alternate" hreflang="x-default" href="${esUrl}">
  <meta name="theme-color" content="#F7F6F3"><link rel="icon" type="image/svg+xml" href="/branding/fastqr-favicon.svg"><link rel="apple-touch-icon" href="/branding/apple-touch-icon.png">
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
  <main>
    <a class="brand" href="${inicio.href}">Fast<span>QR</span></a>
    <section class="hero">
      <div class="eyebrow">${escapar(t.eyebrow)}</div>
      <h1>${escapar(t.titulo)}</h1>
      <p>${escapar(t.intro)}</p>
      <a class="cta" href="/?tipo=${pagina.tipo}">${escapar(t.cta)}</a>
    </section>
    <section class="content">
      <h2>${escapar(t.seccion)}</h2>
      <p>${escapar(t.explicacion)}</p>
      <ol class="steps">
${t.pasos.map((p) => `        <li>${escapar(p)}</li>`).join('\n')}
      </ol>
      <div class="notice"><strong>${aviso}:</strong> ${escapar(t.aviso)}</div>
    </section>
    <section class="content">
      <h2>${tituloPreguntas}</h2>
${t.faqs.map((f) => `      <h3>${escapar(f.p)}</h3>\n      <p>${escapar(f.r)}</p>`).join('\n')}
    </section>
    <footer>
      <a href="${inicio.href}">${inicio.texto}</a>
${relacionadas.map((r) => `      <a href="${r.href}">${escapar(r.texto)}</a>`).join('\n')}
    </footer>
  </main>
</body>
</html>
`
}
