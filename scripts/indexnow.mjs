// Avisa a Bing y otros buscadores con IndexNow qué páginas leer. Correrlo después de publicar: npm run seo:avisar
// La clave es pública a propósito: el archivo con ese nombre en el sitio prueba que el sitio es nuestro.
import { readdirSync } from 'node:fs'
import { SITIO } from './seo/paginas.mjs'

const clave = readdirSync(new URL('../public', import.meta.url)).find((archivo) => /^[0-9a-f]{32}\.txt$/.test(archivo)).slice(0, -4)
const sitemap = await (await fetch(`${SITIO}/sitemap.xml`)).text()
const urlList = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((m) => m[1])
const respuesta = await fetch('https://api.indexnow.org/indexnow', {
  method: 'POST',
  headers: { 'content-type': 'application/json; charset=utf-8' },
  body: JSON.stringify({ host: new URL(SITIO).host, key: clave, keyLocation: `${SITIO}/${clave}.txt`, urlList }),
})
console.log(`${urlList.length} páginas avisadas:`, respuesta.status, await respuesta.text())
process.exitCode = respuesta.ok ? 0 : 1
