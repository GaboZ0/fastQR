import { describe, expect, it } from 'vitest'
import friendlyError from './friendlyError'

const DEFAULT = 'No pudimos completar la operación. Intentá nuevamente.'

describe('friendlyError', () => {
  it.each([
    ['insufficient credits', /Mis créditos/],
    ['Not enough credits', /Mis créditos/],
    ['JWT expired', /sesión venció/],
    ['not authenticated', /sesión venció/],
    ['row-level security violation', /permisos/],
    ['permission denied', /permisos/],
    ['invalid url', /dirección ingresada no es válida/],
    ['duplicate key value', /Ya existe/],
    ['unique constraint', /Ya existe/],
    ['rate limit exceeded', /demasiadas solicitudes/],
    ['Failed to fetch', /conectar con fastqr/],
    ['request timed out', /conectar con fastqr/],
    ['quote expired', /cotización venció/],
    ['credit expired', /créditos disponibles vencieron/],
    ['row not found', /No encontramos/],
    ['payer is associated with a different site', /Buyer de prueba/],
    ['payer_email_required', /MP_TEST_PAYER_EMAIL/],
  ])('traduce "%s"', (raw, expected) => {
    expect(friendlyError(new Error(raw))).toMatch(expected)
  })

  it('acepta strings y objetos con error', () => {
    expect(friendlyError('JWT expired')).toMatch(/sesión venció/)
    expect(friendlyError({ error: 'rate limit' })).toMatch(/demasiadas solicitudes/)
  })

  it('devuelve el texto por defecto o el fallback indicado', () => {
    expect(friendlyError(new Error('algo raro'))).toBe(DEFAULT)
    expect(friendlyError(undefined)).toBe(DEFAULT)
    expect(friendlyError(new Error('algo raro'), 'mi fallback')).toBe('mi fallback')
  })
})
