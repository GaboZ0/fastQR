const escapar = (valor) => String(valor).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/**
 * @param {{ loc: string, lastmod?: string, alternates?: { hreflang: string, href: string }[] }[]} entradas
 * @returns {string} XML del sitemap con alternates de idioma.
 */
export function buildSitemap(entradas) {
  const vistas = new Set()
  for (const { loc } of entradas) {
    if (vistas.has(loc)) throw new Error(`URL repetida en el sitemap: ${loc}`)
    vistas.add(loc)
  }
  const urls = entradas.map(({ loc, lastmod, alternates = [] }) => {
    const lineas = [`    <loc>${escapar(loc)}</loc>`]
    if (lastmod) lineas.push(`    <lastmod>${lastmod}</lastmod>`)
    for (const a of alternates) {
      lineas.push(`    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${escapar(a.href)}"/>`)
    }
    return `  <url>\n${lineas.join('\n')}\n  </url>`
  })
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">\n${urls.join('\n')}\n</urlset>\n`
}
