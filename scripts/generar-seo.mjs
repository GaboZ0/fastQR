// Genera las landings nuevas de public/ y el sitemap. Uso: npm run seo:generar
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'
import { PAGINAS, SITIO } from './seo/paginas.mjs'
import { renderPagina, rutaPagina } from './seo/plantilla.mjs'
import { buildSitemap } from './seo/sitemap.mjs'

const RAIZ = join(dirname(fileURLToPath(import.meta.url)), '..')
const PUBLIC = join(RAIZ, 'public')

function archivosIndex(dir) {
  return readdirSync(dir).flatMap((nombre) => {
    const ruta = join(dir, nombre)
    if (statSync(ruta).isDirectory()) return archivosIndex(ruta)
    return nombre === 'index.html' ? [ruta] : []
  })
}

// Fecha del último commit que tocó el archivo; si todavía no está commiteado, la de hoy.
function ultimaModificacion(archivo) {
  try {
    const fecha = execFileSync('git', ['log', '-1', '--format=%cs', '--', archivo], { cwd: RAIZ, encoding: 'utf8' }).trim()
    if (fecha) return fecha
  } catch {
    // Sin git disponible: se usa la fecha de hoy.
  }
  return new Date().toISOString().slice(0, 10)
}

function leerEntrada(archivo) {
  const html = readFileSync(archivo, 'utf8')
  const loc = html.match(/<link rel="canonical" href="([^"]+)"/)?.[1]
  if (!loc) throw new Error(`Falta canonical en ${relative(RAIZ, archivo)}`)
  const alternates = [...html.matchAll(/<link rel="alternate" hreflang="([^"]+)" href="([^"]+)"/g)].map((m) => ({ hreflang: m[1], href: m[2] }))
  return { loc, lastmod: ultimaModificacion(archivo), alternates }
}

for (const pagina of PAGINAS) {
  for (const lang of ['es', 'en']) {
    const destino = join(PUBLIC, rutaPagina(pagina, lang))
    mkdirSync(dirname(destino), { recursive: true })
    writeFileSync(destino, renderPagina(pagina, lang))
  }
}

const inicio = { loc: `${SITIO}/`, lastmod: ultimaModificacion(join(RAIZ, 'index.html')), alternates: [] }
const entradas = [inicio, ...archivosIndex(PUBLIC).map(leerEntrada)].sort((a, b) => a.loc.localeCompare(b.loc))
writeFileSync(join(PUBLIC, 'sitemap.xml'), buildSitemap(entradas))
console.log(`Landings generadas: ${PAGINAS.length * 2}. URLs en el sitemap: ${entradas.length}.`)
