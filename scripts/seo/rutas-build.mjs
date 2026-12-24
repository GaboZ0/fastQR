// Plugin de Vite: después del build escribe un HTML por página de la app, con sus propios
// metadatos, para que cada dirección responda 200 y las inexistentes caigan en 404.html.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { ROUTES, SITE_URL, pathForPage } from '../../src/lib/routes.js'

const escapar = (valor) => valor.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

// Falla el build si index.html cambia de forma y un reemplazo deja de aplicarse.
function reemplazar(html, patron, valor) {
  if (!patron.test(html)) throw new Error(`rutas-build: no se encontró ${patron} en index.html`)
  return html.replace(patron, valor)
}

const contenido = (patron, valor) => [patron, (_, antes, despues) => antes + escapar(valor) + despues]

export function renderRuta(plantilla, pagina, lang) {
  const ruta = ROUTES[pagina]
  const texto = ruta[lang]
  const url = SITE_URL + pathForPage(pagina, lang)
  const descripcion = texto.description ?? texto.title
  const cambios = [
    [/<html lang="[^"]*"/, `<html lang="${lang === 'en' ? 'en' : 'es-AR'}"`],
    contenido(/(<title>)[^<]*(<\/title>)/, texto.title),
    contenido(/(<meta name="description" content=")[^"]*(")/, descripcion),
    contenido(/(<meta name="robots" content=")[^"]*(")/, ruta.private ? 'noindex' : 'index, follow, max-image-preview:large'),
    contenido(/(<link rel="canonical" href=")[^"]*(")/, url),
    contenido(/(<meta property="og:title" content=")[^"]*(")/, texto.title),
    contenido(/(<meta\s+property="og:description"\s+content=")[^"]*(")/, descripcion),
    contenido(/(<meta property="og:url" content=")[^"]*(")/, url),
    contenido(/(<meta property="og:locale" content=")[^"]*(")/, lang === 'en' ? 'en_US' : 'es_AR'),
    contenido(/(<meta name="twitter:title" content=")[^"]*(")/, texto.title),
    contenido(/(<meta\s+name="twitter:description"\s+content=")[^"]*(")/, descripcion),
    // Contenido visible hasta que carga la app (y para buscadores que no ejecutan JavaScript).
    [/<!-- inicio:respaldo -->[\s\S]*?<!-- fin:respaldo -->/, `<main class="main"><h1>${escapar(texto.title.replace(/ \| fastqr$/, ''))}</h1><p>${escapar(descripcion)}</p><p><a href="${lang === 'en' ? '/en/' : '/'}">fastqr</a></p></main>`],
  ]
  let html = cambios.reduce((acumulado, [patron, valor]) => reemplazar(acumulado, patron, valor), plantilla)
  // Solo la portada existe en dos direcciones; el JSON-LD describe la portada en español.
  if (pagina !== 'home') html = html.replace(/\s*<link rel="alternate" hreflang="[^"]*" href="[^"]*" \/>/g, '')
  return html.replace(/\s*<script type="application\/ld\+json">[\s\S]*?<\/script>/, '')
}

export function rutasBuild() {
  let salida
  return {
    name: 'fastqr-rutas',
    apply: 'build',
    configResolved(config) { salida = join(config.root, config.build.outDir) },
    closeBundle() {
      const plantilla = readFileSync(join(salida, 'index.html'), 'utf8')
      const escribir = (ruta, html) => {
        const destino = join(salida, ruta, 'index.html')
        mkdirSync(dirname(destino), { recursive: true })
        writeFileSync(destino, html)
      }
      for (const pagina of Object.keys(ROUTES)) if (pagina !== 'home') escribir(ROUTES[pagina].path, renderRuta(plantilla, pagina, 'es'))
      escribir('/en', renderRuta(plantilla, 'home', 'en'))
    },
  }
}
