import { fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { EditorSectionNav } from './EditorTools'

// jsdom no calcula layout: se simulan las medidas de la pista de scroll.
const medidas = { scrollWidth: 0, clientWidth: 0 }
const scrollBy = vi.fn()

beforeEach(() => {
  medidas.scrollWidth = 0
  medidas.clientWidth = 0
  scrollBy.mockReset()
  Object.defineProperty(HTMLElement.prototype, 'scrollWidth', { configurable: true, get: () => medidas.scrollWidth })
  Object.defineProperty(HTMLElement.prototype, 'clientWidth', { configurable: true, get: () => medidas.clientWidth })
  HTMLElement.prototype.scrollBy = scrollBy
})

afterEach(() => {
  delete HTMLElement.prototype.scrollWidth
  delete HTMLElement.prototype.clientWidth
  delete HTMLElement.prototype.scrollBy
})

const pista = () => document.querySelector('.editor-section-track')
const izquierda = () => screen.getByRole('button', { name: /Desplazar secciones a la izquierda|Scroll sections left/ })
const derecha = () => screen.getByRole('button', { name: /Desplazar secciones a la derecha|Scroll sections right/ })

function conDesborde(scrollLeft = 0) {
  medidas.scrollWidth = 600
  medidas.clientWidth = 300
  render(<EditorSectionNav language="es" />)
  pista().scrollLeft = scrollLeft
  fireEvent.scroll(pista())
}

describe('EditorSectionNav: flechas', () => {
  it('no muestra flechas si todas las secciones entran', () => {
    medidas.scrollWidth = 300
    medidas.clientWidth = 300
    render(<EditorSectionNav language="es" />)
    expect(screen.queryByRole('button', { name: /Desplazar secciones/ })).toBeNull()
  })

  it('al inicio, la flecha izquierda está desactivada y la derecha activa', () => {
    conDesborde(0)
    expect(izquierda()).toBeDisabled()
    expect(derecha()).toBeEnabled()
  })

  it('en el medio, ambas flechas están activas', () => {
    conDesborde(100)
    expect(izquierda()).toBeEnabled()
    expect(derecha()).toBeEnabled()
  })

  it('al final, la flecha derecha se desactiva', () => {
    conDesborde(300)
    expect(izquierda()).toBeEnabled()
    expect(derecha()).toBeDisabled()
  })

  it('cada flecha desplaza la pista hacia su lado', () => {
    conDesborde(100)
    fireEvent.click(derecha())
    expect(scrollBy).toHaveBeenLastCalledWith(expect.objectContaining({ left: expect.any(Number) }))
    expect(scrollBy.mock.calls.at(-1)[0].left).toBeGreaterThan(0)
    fireEvent.click(izquierda())
    expect(scrollBy.mock.calls.at(-1)[0].left).toBeLessThan(0)
  })

  it('los textos de las flechas se traducen al inglés', () => {
    medidas.scrollWidth = 600
    medidas.clientWidth = 300
    render(<EditorSectionNav language="en" />)
    expect(screen.getByRole('button', { name: 'Scroll sections left' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Scroll sections right' })).toBeInTheDocument()
  })
})

describe('EditorSectionNav: rueda del mouse', () => {
  const rueda = (deltaY, deltaX = 0) => {
    const evento = new WheelEvent('wheel', { deltaY, deltaX, bubbles: true, cancelable: true })
    pista().dispatchEvent(evento)
    return evento
  }

  it('convierte la rueda vertical en scroll horizontal cuando hay desborde', () => {
    conDesborde(0)
    const evento = rueda(80)
    expect(evento.defaultPrevented).toBe(true)
    expect(pista().scrollLeft).toBe(80)
  })

  it('deja pasar la rueda al borde para que la página siga haciendo scroll', () => {
    conDesborde(300)
    expect(rueda(80).defaultPrevented).toBe(false)
    expect(rueda(-80).defaultPrevented).toBe(true)
  })

  it('no interviene si no hay desborde ni si el gesto ya es horizontal', () => {
    medidas.scrollWidth = 300
    medidas.clientWidth = 300
    render(<EditorSectionNav language="es" />)
    expect(rueda(80).defaultPrevented).toBe(false)
  })

  it('respeta el gesto horizontal del touchpad', () => {
    conDesborde(0)
    expect(rueda(5, 40).defaultPrevented).toBe(false)
  })
})
