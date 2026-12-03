import { describe, it, expect } from 'vitest'
import { parseBulkCsv, buildIndexCsv, MAX_BULK_ROWS, EXAMPLE_CSV } from './bulkCsv'

describe('parseBulkCsv: formatos de entrada', () => {
  it('texto vacío o solo espacios no da filas ni errores', () => {
    expect(parseBulkCsv('')).toEqual({ rows: [], errors: [] })
    expect(parseBulkCsv('  \n\r\n  ')).toEqual({ rows: [], errors: [] })
    expect(parseBulkCsv(undefined)).toEqual({ rows: [], errors: [] })
  })

  it('lee dos columnas con coma y encabezado nombre,url', () => {
    const r = parseBulkCsv('nombre,url\nMi web,https://ejemplo.com\nBlog,https://blog.ejemplo.com/a')
    expect(r.errors).toEqual([])
    expect(r.rows).toEqual([
      { name: 'Mi web', url: 'https://ejemplo.com/' },
      { name: 'Blog', url: 'https://blog.ejemplo.com/a' },
    ])
  })

  it('acepta encabezado name,url en inglés y punto y coma', () => {
    const r = parseBulkCsv('name;url\nA;https://a.com\nB;https://b.com')
    expect(r.rows.map((x) => x.name)).toEqual(['A', 'B'])
  })

  it('funciona sin encabezado', () => {
    const r = parseBulkCsv('Uno,https://uno.com\nDos,https://dos.com')
    expect(r.rows).toHaveLength(2)
  })

  it('acepta una sola columna con solo URLs (con o sin encabezado)', () => {
    const a = parseBulkCsv('https://uno.com\nhttps://dos.com')
    expect(a.rows).toHaveLength(2)
    const b = parseBulkCsv('url\nhttps://uno.com')
    expect(b.rows).toHaveLength(1)
    expect(b.errors).toEqual([])
  })

  it('soporta CRLF, LF, BOM y líneas vacías', () => {
    const r = parseBulkCsv('﻿nombre,url\r\n\r\nA,https://a.com\r\n\n\nB,https://b.com\r\n')
    expect(r.errors).toEqual([])
    expect(r.rows).toHaveLength(2)
  })

  it('soporta comillas dobles, comas dentro y comillas escapadas', () => {
    const r = parseBulkCsv('nombre,url\n"Hola, mundo ""x""",https://a.com/?q=1')
    expect(r.rows[0].name).toBe('Hola, mundo x')
    const q = parseBulkCsv('"Caro, S.A.","https://a.com/x"')
    expect(q.rows[0]).toEqual({ name: 'Caro, S.A', url: 'https://a.com/x' })
  })

  it('un campo entre comillas puede contener un salto de línea', () => {
    const r = parseBulkCsv('"Dos\nlíneas",https://a.com\nB,https://b.com')
    expect(r.rows).toHaveLength(2)
    expect(r.rows[0].name).toBe('Dos líneas')
  })
})

describe('parseBulkCsv: validación de URLs', () => {
  it('antepone https:// cuando falta el protocolo', () => {
    const r = parseBulkCsv('A,ejemplo.com/ruta')
    expect(r.rows[0].url).toBe('https://ejemplo.com/ruta')
  })

  it('conserva http://', () => {
    expect(parseBulkCsv('A,http://ejemplo.com').rows[0].url).toBe('http://ejemplo.com/')
  })

  it('rechaza javascript:, data: y otros esquemas', () => {
    const r = parseBulkCsv('A,javascript:alert(1)\nB,data:text/html;base64,AAAA\nC,ftp://ejemplo.com\nD,JAVASCRIPT:alert(1)')
    expect(r.rows).toEqual([])
    expect(r.errors.map((e) => e.line)).toEqual([1, 2, 3, 4])
  })

  it('rechaza hosts sin punto y URLs inválidas', () => {
    const r = parseBulkCsv('A,http://localhost\nB,hola\nC,http://')
    expect(r.rows).toEqual([])
    expect(r.errors).toHaveLength(3)
  })

  it('rechaza credenciales dentro de la URL', () => {
    const r = parseBulkCsv('A,https://user:pass@ejemplo.com\nB,https://user@ejemplo.com')
    expect(r.rows).toEqual([])
    expect(r.errors).toHaveLength(2)
  })

  it('rechaza URLs vacías y exageradamente largas', () => {
    const r = parseBulkCsv(`A,\nB,https://a.com/${'x'.repeat(2100)}`)
    expect(r.rows).toEqual([])
    expect(r.errors.map((e) => e.line)).toEqual([1, 2])
  })

  it('informa el número de línea real (incluyendo encabezado) y sigue con las demás', () => {
    const r = parseBulkCsv('nombre,url\nA,https://a.com\nB,nada\nC,https://c.com')
    expect(r.rows.map((x) => x.name)).toEqual(['A', 'C'])
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0].line).toBe(3)
    expect(r.errors[0].message).toMatch(/URL|dominio/i)
  })

  it('los mensajes salen en inglés si se pide', () => {
    const r = parseBulkCsv('A,nada', { language: 'en' })
    expect(r.errors[0].message).toMatch(/URL/)
    expect(r.errors[0].message).not.toMatch(/dominio/)
  })
})

describe('parseBulkCsv: nombres de archivo', () => {
  it('sanea caracteres prohibidos y recorta a 60', () => {
    const r = parseBulkCsv(`"a/b\\c:d*e?f""g<h>i|j",https://a.com\n${'x'.repeat(100)},https://b.com`)
    expect(r.rows[0].name).toBe('abcdefghij')
    expect(r.rows[1].name).toHaveLength(60)
  })

  it('sin nombre usa el host más un índice', () => {
    const r = parseBulkCsv('https://uno.com\nhttps://dos.com')
    expect(r.rows[0].name).toBe('uno.com-1')
    expect(r.rows[1].name).toBe('dos.com-2')
  })

  it('nombre que queda vacío tras sanear usa el valor por defecto', () => {
    const r = parseBulkCsv('"///",https://uno.com')
    expect(r.rows[0].name).toBe('uno.com-1')
  })

  it('evita nombres repetidos agregando -2, -3 (sin distinguir mayúsculas)', () => {
    const r = parseBulkCsv('Web,https://a.com\nweb,https://b.com\nWEB,https://c.com')
    expect(r.rows.map((x) => x.name)).toEqual(['Web', 'web-2', 'WEB-3'])
  })

  it('el sufijo de duplicado respeta el máximo de 60 caracteres', () => {
    const largo = 'y'.repeat(70)
    const r = parseBulkCsv(`${largo},https://a.com\n${largo},https://b.com`)
    expect(r.rows[1].name).toHaveLength(60)
    expect(r.rows[1].name.endsWith('-2')).toBe(true)
    expect(r.rows[0].name).not.toBe(r.rows[1].name)
  })
})

describe('parseBulkCsv: tope de filas', () => {
  const armar = (n) => Array.from({ length: n }, (_, i) => `Q${i},https://sitio${i}.com`).join('\n')

  it('acepta exactamente 200 filas', () => {
    const r = parseBulkCsv(armar(MAX_BULK_ROWS))
    expect(r.rows).toHaveLength(200)
    expect(r.errors).toEqual([])
  })

  it('con 201 devuelve un error claro y no genera filas', () => {
    const r = parseBulkCsv(armar(MAX_BULK_ROWS + 1))
    expect(r.rows).toEqual([])
    expect(r.errors).toHaveLength(1)
    expect(r.errors[0].message).toMatch(/200/)
  })
})

describe('buildIndexCsv y ejemplo', () => {
  it('arma el índice con encabezado y escapa comas y comillas', () => {
    const csv = buildIndexCsv([
      { file: 'a.png', url: 'https://a.com/' },
      { file: 'b, "c".png', url: 'https://b.com/?x=1,2' },
    ])
    expect(csv.split('\n')[0]).toBe('archivo,url')
    expect(csv).toContain('"b, ""c"".png","https://b.com/?x=1,2"')
  })

  it('el CSV de ejemplo es válido', () => {
    const r = parseBulkCsv(EXAMPLE_CSV)
    expect(r.errors).toEqual([])
    expect(r.rows.length).toBeGreaterThanOrEqual(3)
  })
})
