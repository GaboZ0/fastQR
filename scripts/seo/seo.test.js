import { describe, expect, it } from 'vitest'
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs'
import { join } from 'node:path'
import { PAGINAS, TIPOS_VALIDOS } from './paginas.mjs'
import { renderPagina, rutaPagina, urlPagina } from './plantilla.mjs'
import { buildSitemap } from './sitemap.mjs'

const RAIZ = join(import.meta.dirname, '..', '..')
const PUBLIC = join(RAIZ, 'public')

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
    expect(PAGINAS).toHaveLength(12)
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
    expect(es).toContain('<html lang="es-AR">')
    expect(en).toContain('<html lang="en">')
    expect(es).toContain(`<link rel="canonical" href="${urlPagina(pagina, 'es')}">`)
    for (const html of [es, en]) {
      expect(html).toContain(`hreflang="es-AR" href="${urlPagina(pagina, 'es')}"`)
      expect(html).toContain(`hreflang="en" href="${urlPagina(pagina, 'en')}"`)
      expect(html).toContain(`hreflang="x-default" href="${urlPagina(pagina, 'es')}"`)
      expect(html).toContain('twitter:card" content="summary_large_image"')
      expect(html).toContain(`href="/?tipo=${pagina.tipo}"`)
    }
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
    // Una por idioma y página, más la portada en inglés (public/en/index.html).
    expect(dirs.length).toBeGreaterThanOrEqual(PAGINAS.length * 2 + 1)
    for (const archivo of dirs) {
      const html = readFileSync(archivo, 'utf8')
      const canonical = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
      expect(canonical, archivo).toBeTruthy()
      expect(xml, archivo).toContain(`<loc>${canonical}</loc>`)
    }
  })
})
