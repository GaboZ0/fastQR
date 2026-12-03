import { describe, it, expect } from 'vitest'
import { csvCell, csvRow } from './csvEscape'

describe('csvCell', () => {
  it('deja vacíos los nulos y los textos vacíos', () => {
    expect(csvCell(null)).toBe('')
    expect(csvCell(undefined)).toBe('')
    expect(csvCell('')).toBe('')
  })

  it('no toca los números ni los textos simples', () => {
    expect(csvCell(-5)).toBe('-5')
    expect(csvCell('hola')).toBe('hola')
  })

  it.each(['=1+1', '+54911', '-2', '@SUM(A1)', '\tx', '\rx'])('neutraliza la fórmula %j', (value) => {
    const out = csvCell(value)
    expect(out.replace(/^"/, '').startsWith("'")).toBe(true)
  })

  it('entrecomilla comas, comillas y saltos de línea', () => {
    expect(csvCell('a,b')).toBe('"a,b"')
    expect(csvCell('di "hola"')).toBe('"di ""hola"""')
    expect(csvCell('a\nb')).toBe('"a\nb"')
  })
})

describe('csvRow', () => {
  it('une las celdas con coma', () => {
    expect(csvRow(['a', 'b,c', 3])).toBe('a,"b,c",3')
  })
})
