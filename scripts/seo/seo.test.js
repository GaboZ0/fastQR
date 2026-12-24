import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { PAGINAS, TIPOS_VALIDOS } from './paginas.mjs'
import { renderPagina, rutaPagina, urlPagina } from './plantilla.mjs'
import { buildSitemap } from './sitemap.mjs'
import { ROUTES } from '../../src/lib/routes.js'
import { renderRuta } from './rutas-build.mjs'
import { LANDING_TYPES } from '../../src/lib/landingTypes.js'

const RAIZ = join(import.meta.dirname, '..', '..')
const PUBLIC = join(RAIZ, 'public')

const NUEVAS_DETALLE = [
  ['texto', 'text', 'crear-qr-texto', 'create-text-qr'],
  ['correo', 'email', 'crear-qr-correo', 'create-email-qr'],
  ['sms', 'sms', 'crear-qr-sms', 'create-sms-qr'],
  ['evento', 'event', 'crear-qr-evento', 'create-event-qr'],
  ['ubicacion', 'location', 'crear-qr-ubicacion', 'create-location-qr'],
  ['telegram', 'telegram', 'crear-qr-telegram', 'create-telegram-qr'],
  ['x', 'x', 'crear-qr-x', 'create-x-qr'],
]
const NUEVAS = NUEVAS_DETALLE.map((d) => d[0])

describe('paginas.mjs', () => {
  it('tiene slugs únicos y tipos que el generador soporta', () => {
    const slugs = PAGINAS.flatMap((p) => [p.es.slug, p.en.slug])
    expect(new Set(slugs).size).toBe(slugs.length)
    for (const p of PAGINAS) expect(TIPOS_VALIDOS).toContain(p.tipo)
  })

  it('cada página tiene al menos 3 preguntas y 4 pasos en ambos idiomas', () => {
    for (const p of PAGINAS) {
      for (const lang of ['es', 'en']) {
        expect(p[lang].faqs.length).toBeGreaterThanOrEqual(3)
        expect(p[lang].pasos.length).toBeGreaterThanOrEqual(4)
      }
    }
  })

  it('incluye las 6 landings originales (WhatsApp, enlace, Wi-Fi, Instagram, PDF y contacto)', () => {
    const ids = PAGINAS.map((p) => p.id)
    for (const id of ['whatsapp', 'enlace', 'wifi', 'instagram', 'pdf', 'contacto']) expect(ids).toContain(id)
    expect(PAGINAS).toHaveLength(19)
  })

  it('incluye las 7 landings de los tipos nuevos', () => {
    const ids = PAGINAS.map((p) => p.id)
    for (const id of NUEVAS) expect(ids).toContain(id)
  })

  it('los tipos válidos coinciden con los que acepta App.jsx', () => {
    expect([...TIPOS_VALIDOS].sort()).toEqual([...LANDING_TYPES].sort())
  })

  it('las landings nuevas usan el patrón de URL existente y su propio tipo', () => {
    for (const [id, tipo, es, en] of NUEVAS_DETALLE) {
      const p = PAGINAS.find((x) => x.id === id)
      expect(p.tipo, id).toBe(tipo)
      expect(p.es.slug).toBe(es)
      expect(p.en.slug).toBe(en)
    }
  })

  it('título SEO, description, H1, intro y preguntas no se repiten entre páginas', () => {
    for (const lang of ['es', 'en']) {
      for (const campo of ['seoTitulo', 'descripcion', 'titulo', 'intro', 'explicacion']) {
        const valores = PAGINAS.map((p) => p[lang][campo]).filter(Boolean)
        expect(new Set(valores).size, `${lang}.${campo}`).toBe(valores.length)
      }
      // Las landings viejas comparten algunas preguntas genéricas; las nuevas deben tener las suyas.
      const preguntas = PAGINAS.filter((p) => NUEVAS.includes(p.id)).flatMap((p) => p[lang].faqs.map((f) => f.p))
      expect(new Set(preguntas).size, `${lang} preguntas`).toBe(preguntas.length)
    }
  })

  it('title y description tienen largos razonables para buscadores', () => {
    for (const p of PAGINAS) {
      for (const lang of ['es', 'en']) {
        expect(p[lang].seoTitulo.length, p.id).toBeLessThanOrEqual(70)
        expect(p[lang].descripcion.length, p.id).toBeLessThanOrEqual(165)
        expect(p[lang].descripcion.length, p.id).toBeGreaterThanOrEqual(70)
      }
    }
  })

  it('cada landing nueva tiene 3 relacionadas y recibe enlaces de otras landings', () => {
    for (const id of NUEVAS) {
      const entrantes = PAGINAS.filter((p) => p.id !== id && p.es.relacionadas.includes(id))
      expect(entrantes.length, id).toBeGreaterThanOrEqual(1)
      for (const lang of ['es', 'en']) expect(PAGINAS.find((p) => p.id === id)[lang].relacionadas).toHaveLength(3)
    }
  })

  it('conserva las URLs que ya estaban indexadas', () => {
    const urls = PAGINAS.flatMap((p) => [urlPagina(p, 'es'), urlPagina(p, 'en')])
    for (const slug of ['crear-qr-whatsapp', 'crear-qr-enlace', 'crear-qr-wifi', 'crear-qr-instagram', 'crear-qr-pdf', 'crear-qr-contacto']) {
      expect(urls).toContain(`https://www.fastqr.com.ar/${slug}/`)
    }
    for (const slug of ['create-whatsapp-qr', 'create-link-qr', 'create-wifi-qr', 'create-instagram-qr', 'create-pdf-qr', 'create-contact-qr']) {
      expect(urls).toContain(`https://www.fastqr.com.ar/en/${slug}/`)
    }
  })

  it('las páginas relacionadas existen y no se enlazan a sí mismas', () => {
    const ids = new Set(PAGINAS.map((p) => p.id))
    for (const p of PAGINAS) {
      for (const lang of ['es', 'en']) {
        for (const rel of p[lang].relacionadas) {
          expect(ids.has(rel), `${p.id}/${lang} -> ${rel}`).toBe(true)
          expect(rel).not.toBe(p.id)
        }
      }
    }
  })
})

describe('renderPagina', () => {
  const pagina = PAGINAS[0]

  it('arma canonical, hreflang recíproco y tarjeta grande para redes', () => {
    const es = renderPagina(pagina, 'es')
    const en = renderPagina(pagina, 'en')
    expect(es).toContain('<html lang="es-AR" data-theme="light">')
    expect(en).toContain('<html lang="en" data-theme="light">')
    expect(es).toContain(`<link rel="canonical" href="${urlPagina(pagina, 'es')}">`)
    for (const html of [es, en]) {
      expect(html).toContain(`hreflang="es-AR" href="${urlPagina(pagina, 'es')}"`)
      expect(html).toContain(`hreflang="en" href="${urlPagina(pagina, 'en')}"`)
      expect(html).toContain(`hreflang="x-default" href="${urlPagina(pagina, 'es')}"`)
      expect(html).toContain('twitter:card" content="summary_large_image"')
    }
    expect(es).toContain(`href="/?tipo=${pagina.tipo}"`)
    expect(en).toContain(`href="/en/?tipo=${pagina.tipo}"`)
  })

  it('emite JSON-LD válido con una pregunta por cada FAQ', () => {
    for (const lang of ['es', 'en']) {
      const html = renderPagina(pagina, lang)
      const bloques = [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)]
      const datos = bloques.map((m) => JSON.parse(m[1]))
      const faq = datos.find((d) => d['@type'] === 'FAQPage')
      expect(faq.mainEntity).toHaveLength(pagina[lang].faqs.length)
      expect(datos.some((d) => d['@type'] === 'WebPage')).toBe(true)
    }
  })

  it('escapa HTML en los textos', () => {
    const sucia = { ...pagina, es: { ...pagina.es, titulo: '<img src=x onerror=1>' } }
    const html = renderPagina(sucia, 'es')
    expect(html).not.toContain('<img src=x')
    expect(html).toContain('&lt;img src=x')
  })
})

describe('diseño de la portada', () => {
  const pagina = PAGINAS[0]

  it('usa la paleta pastel y los tokens de la portada, claro y oscuro', () => {
    const html = renderPagina(pagina, 'es')
    for (const token of ['#efa77c', '#f7f6f3', '#141413', '--on-brand', '--brand-soft']) expect(html).toContain(token)
    expect(html).not.toContain('#ff7417')
  })

  it('respeta la preferencia de tema guardada por la app', () => {
    const html = renderPagina(pagina, 'es')
    expect(html).toContain("localStorage.getItem('fastqr-theme')")
    expect(html).toContain('prefers-color-scheme: dark')
    expect(html).toContain('<html lang="es-AR" data-theme="light">')
  })

  it('muestra el logo de la marca en ambos temas y no el viejo wordmark', () => {
    const html = renderPagina(pagina, 'es')
    expect(html).toContain('/branding/fastqr-logo-horizontal.svg')
    expect(html).toContain('/branding/fastqr-logo-horizontal-reversed.svg')
    expect(html).not.toContain('Fast<span>QR</span>')
  })

  it('tiene el selector ES | EN que lleva a la misma página en el otro idioma', () => {
    const es = renderPagina(pagina, 'es')
    const en = renderPagina(pagina, 'en')
    expect(es).toContain(`href="${urlPagina(pagina, 'en')}"`)
    expect(en).toContain(`href="${urlPagina(pagina, 'es')}"`)
    expect(es).toContain('aria-current="true">ES<')
    expect(en).toContain('aria-current="true">EN<')
  })

  it('las preguntas frecuentes van en acordeones y el pie tiene el copyright', () => {
    const html = renderPagina(pagina, 'es')
    expect(html.match(/<details/g)).toHaveLength(pagina.es.faqs.length)
    expect(html).toContain('© 2026 fastqr')
    expect(renderPagina(pagina, 'en')).toContain('All rights reserved')
  })
})

describe('archivos generados', () => {
  it('coinciden con lo que produce la plantilla (corré npm run seo:generar)', () => {
    for (const p of PAGINAS) {
      for (const lang of ['es', 'en']) {
        const archivo = join(PUBLIC, rutaPagina(p, lang))
        expect(existsSync(archivo), archivo).toBe(true)
        // En Windows, git puede convertir los saltos de línea a CRLF al hacer checkout: se comparan normalizados.
        expect(readFileSync(archivo, 'utf8').replace(/\r\n/g, '\n')).toBe(renderPagina(p, lang))
      }
    }
  })
})

describe('buildSitemap', () => {
  const entradas = [
    { loc: 'https://x.test/a/', lastmod: '2026-12-02', alternates: [{ hreflang: 'es-AR', href: 'https://x.test/a/' }, { hreflang: 'en', href: 'https://x.test/en/a/' }] },
    { loc: 'https://x.test/en/a/', lastmod: '2026-12-02', alternates: [] },
  ]

  it('genera urlset con lastmod y alternates xhtml', () => {
    const xml = buildSitemap(entradas)
    expect(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>')).toBe(true)
    expect(xml).toContain('xmlns:xhtml="http://www.w3.org/1999/xhtml"')
    expect(xml).toContain('<lastmod>2026-12-02</lastmod>')
    expect(xml).toContain('<xhtml:link rel="alternate" hreflang="en" href="https://x.test/en/a/"/>')
  })

  it('rechaza URLs repetidas', () => {
    expect(() => buildSitemap([entradas[0], entradas[0]])).toThrow(/repetid/i)
  })

  it('el sitemap del repo lista todas las páginas públicas', () => {
    const xml = readFileSync(join(PUBLIC, 'sitemap.xml'), 'utf8')
    const dirs = []
    const recorrer = (dir) => {
      for (const nombre of readdirSync(dir)) {
        const ruta = join(dir, nombre)
        if (statSync(ruta).isDirectory()) recorrer(ruta)
        else if (nombre === 'index.html') dirs.push(ruta)
      }
    }
    recorrer(PUBLIC)
    expect(dirs.length).toBeGreaterThanOrEqual(PAGINAS.length * 2)
    for (const ruta of ['/', '/en/', '/precios', '/qr-dinamicos', '/acortador']) expect(xml).toContain(`<loc>https://www.fastqr.com.ar${ruta}</loc>`)
    for (const { path } of Object.values(ROUTES).filter((r) => r.private)) expect(xml).not.toContain(`${path}</loc>`)
    for (const archivo of dirs) {
      const html = readFileSync(archivo, 'utf8')
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
      expect(canonical, archivo).toBeTruthy()
      expect(xml, archivo).toContain(`<loc>${canonical}</loc>`)
    }
  })
})

describe('páginas de la app generadas en el build', () => {
  const plantilla = readFileSync(join(RAIZ, 'index.html'), 'utf8')

  it('cada ruta sale con su título, canonical y robots', () => {
    const precios = renderRuta(plantilla, 'billing', 'es')
    expect(precios).toContain(`<title>${ROUTES.billing.es.title}</title>`)
    expect(precios).toContain('<link rel="canonical" href="https://www.fastqr.com.ar/precios"')
    expect(precios).not.toContain('hreflang')
    expect(renderRuta(plantilla, 'profile', 'es')).toContain('content="noindex"')
  })

  it('la portada en inglés conserva los hreflang y su idioma', () => {
    const en = renderRuta(plantilla, 'home', 'en')
    expect(en).toContain('<html lang="en"')
    expect(en).toContain('<link rel="canonical" href="https://www.fastqr.com.ar/en/"')
    expect(en).toContain('hreflang="es-AR"')
  })
})
