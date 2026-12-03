import { describe, it, expect } from 'vitest'
import { render, screen, fireEvent, act } from '@testing-library/react'
import { useRef } from 'react'
import useScrollHints from './useScrollHints'

// jsdom no calcula layout: se fijan a mano las medidas del contenedor.
function medir(el, { scrollSize, clientSize, scrollPos }, axis) {
  const [sizeProp, clientProp, posProp] = axis === 'x' ? ['scrollWidth', 'clientWidth', 'scrollLeft'] : ['scrollHeight', 'clientHeight', 'scrollTop']
  Object.defineProperty(el, sizeProp, { configurable: true, value: scrollSize })
  Object.defineProperty(el, clientProp, { configurable: true, value: clientSize })
  Object.defineProperty(el, posProp, { configurable: true, writable: true, value: scrollPos })
}

function Probe({ axis }) {
  const ref = useRef(null)
  const hints = useScrollHints(ref, axis)
  return (
    <div ref={ref} data-testid="box" data-start={String(hints.hasMoreStart)} data-end={String(hints.hasMoreEnd)} />
  )
}

const estado = () => {
  const box = screen.getByTestId('box')
  return { start: box.dataset.start, end: box.dataset.end }
}

describe('useScrollHints', () => {
  it('sin desborde no marca nada', () => {
    render(<Probe />)
    expect(estado()).toEqual({ start: 'false', end: 'false' })
  })

  it('con desborde vertical avisa que hay más abajo y luego más arriba', () => {
    render(<Probe />)
    const box = screen.getByTestId('box')
    medir(box, { scrollSize: 1000, clientSize: 300, scrollPos: 0 }, 'y')
    act(() => { fireEvent.scroll(box) })
    expect(estado()).toEqual({ start: 'false', end: 'true' })

    box.scrollTop = 350
    act(() => { fireEvent.scroll(box) })
    expect(estado()).toEqual({ start: 'true', end: 'true' })

    box.scrollTop = 700
    act(() => { fireEvent.scroll(box) })
    expect(estado()).toEqual({ start: 'true', end: 'false' })
  })

  it('en horizontal usa scrollLeft y el ancho', () => {
    render(<Probe axis="x" />)
    const box = screen.getByTestId('box')
    medir(box, { scrollSize: 800, clientSize: 300, scrollPos: 0 }, 'x')
    act(() => { fireEvent.scroll(box) })
    expect(estado()).toEqual({ start: 'false', end: 'true' })
    box.scrollLeft = 500
    act(() => { fireEvent.scroll(box) })
    expect(estado()).toEqual({ start: 'true', end: 'false' })
  })

  it('tolera una diferencia de subpíxeles en el borde', () => {
    render(<Probe />)
    const box = screen.getByTestId('box')
    medir(box, { scrollSize: 1000, clientSize: 300, scrollPos: 699.5 }, 'y')
    act(() => { fireEvent.scroll(box) })
    expect(estado().end).toBe('false')
  })
})
