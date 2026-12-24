import { afterEach, describe, expect, it, vi } from 'vitest'
import { getInitialLanguage, translate, translateText, tx } from './i18n'

afterEach(() => {
  vi.restoreAllMocks()
  window.localStorage.clear()
  window.history.replaceState({}, '', '/')
})

describe('getInitialLanguage', () => {
  it('usa español por defecto, sin mirar el idioma del navegador', () => {
    vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(['en-US'])
    expect(getInitialLanguage()).toBe('es')
  })

  it('respeta el idioma guardado e ignora valores desconocidos', () => {
    window.localStorage.setItem('fastqr-language', 'en')
    expect(getInitialLanguage()).toBe('en')
    window.localStorage.setItem('fastqr-language', 'fr')
    expect(getInitialLanguage()).toBe('es')
  })

  it('/en/ abre en inglés y solo recuerda el idioma si no había preferencia', () => {
    window.history.replaceState({}, '', '/en/')
    expect(getInitialLanguage()).toBe('en')
    expect(window.localStorage.getItem('fastqr-language')).toBe('en')
    window.localStorage.setItem('fastqr-language', 'es')
    expect(getInitialLanguage()).toBe('en')
    expect(window.localStorage.getItem('fastqr-language')).toBe('es')
  })

  it('sigue funcionando si localStorage no está disponible', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado') })
    expect(getInitialLanguage()).toBe('es')
  })
})

describe('tx', () => {
  it('devuelve el texto según el idioma', () => {
    expect(tx('es', 'Hola', 'Hello')).toBe('Hola')
    expect(tx('en', 'Hola', 'Hello')).toBe('Hello')
  })
})

describe('translateText', () => {
  it('deja el español tal cual', () => {
    expect(translateText('es', 'Planes y pagos')).toBe('Planes y pagos')
  })

  it('traduce frases conocidas al inglés', () => {
    expect(translateText('en', 'Planes y pagos')).toBe('Plans and payments')
    expect(translateText('en', 'Seguir usando fastqr gratis')).toBe('Keep using fastqr for free')
  })

  it('devuelve la frase original si no tiene traducción', () => {
    expect(translateText('en', 'Frase que no existe en el diccionario')).toBe('Frase que no existe en el diccionario')
  })
})

describe('translate', () => {
  it('devuelve la clave en el idioma pedido', () => {
    expect(translate('es', 'language.label')).toBe('Seleccionar idioma')
    expect(translate('en', 'language.label')).toBe('Select language')
    expect(translate('en', 'nav.generator')).toBe('QR generator')
  })

  it('cae al español y, si no existe, a la clave', () => {
    expect(translate('fr', 'language.label')).toBe('Seleccionar idioma')
    expect(translate('en', 'clave.inexistente')).toBe('clave.inexistente')
  })
})
