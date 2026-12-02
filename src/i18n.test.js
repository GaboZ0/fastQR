import { afterEach, describe, expect, it, vi } from 'vitest'
import { getInitialLanguage, translate, translateText, tx } from './i18n'

const setNavigatorLanguages = (languages, language = '') => {
  vi.spyOn(window.navigator, 'languages', 'get').mockReturnValue(languages)
  vi.spyOn(window.navigator, 'language', 'get').mockReturnValue(language)
}

afterEach(() => vi.restoreAllMocks())

describe('getInitialLanguage', () => {
  it('respeta el idioma guardado en localStorage', () => {
    window.localStorage.setItem('fastqr-language', 'en')
    setNavigatorLanguages(['es-AR'])
    expect(getInitialLanguage()).toBe('en')
  })

  it('ignora valores guardados que no sean es o en', () => {
    window.localStorage.setItem('fastqr-language', 'fr')
    setNavigatorLanguages(['es-AR'])
    expect(getInitialLanguage()).toBe('es')
  })

  it('usa español si el navegador lo pide (es y es-XX)', () => {
    setNavigatorLanguages(['en-US', 'es'])
    expect(getInitialLanguage()).toBe('es')
    setNavigatorLanguages(['es-AR'])
    expect(getInitialLanguage()).toBe('es')
  })

  it('cae a inglés si el navegador no pide español', () => {
    setNavigatorLanguages(['en-US', 'fr-FR'], 'en-US')
    expect(getInitialLanguage()).toBe('en')
  })

  it('no confunde idiomas que solo empiezan con "es" (ej. est)', () => {
    setNavigatorLanguages(['est'], 'est')
    expect(getInitialLanguage()).toBe('en')
  })

  it('sigue funcionando si localStorage no está disponible', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('bloqueado') })
    setNavigatorLanguages(['es-AR'])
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
