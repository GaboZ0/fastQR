import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import QrTypePicker from './QrTypePicker'
import { orderTypes, PRIORITY_TYPE_IDS } from './qrTypeOrder'

const Icon = () => <svg />
const ids = ['pdf', 'vcard', 'text', 'email', 'sms', 'url', 'whatsapp', 'wifi', 'instagram', 'phone']
const types = ids.map((id) => ({ id, name: `Tipo ${id}`, icon: Icon }))

describe('orderTypes', () => {
  it('pone primero los más usados y conserva el orden del resto', () => {
    const ordered = orderTypes(types).map((t) => t.id)
    expect(ordered.slice(0, 6)).toEqual(PRIORITY_TYPE_IDS.slice(0, 6))
    expect(ordered.slice(6)).toEqual(['pdf', 'vcard', 'sms', 'phone'])
  })

  it('no pierde ni duplica tipos y no modifica el original', () => {
    const copy = [...types]
    expect(orderTypes(types)).toHaveLength(types.length)
    expect(types).toEqual(copy)
  })

  it('tolera una lista vacía', () => {
    expect(orderTypes([])).toEqual([])
  })
})

describe('QrTypePicker', () => {
  let onChange
  beforeEach(() => {
    onChange = vi.fn()
    Element.prototype.scrollIntoView = vi.fn()
  })

  const renderPicker = (props = {}) => render(<QrTypePicker types={types} qrType="url" onChange={onChange} language="es" {...props} />)

  it('muestra todos los tipos con aria-pressed en el seleccionado', () => {
    renderPicker({ qrType: 'wifi' })
    const group = screen.getByRole('group', { name: 'Elegí qué querés compartir' })
    expect(group.querySelectorAll('button[aria-pressed]')).toHaveLength(types.length)
    expect(screen.getByRole('button', { name: 'Tipo wifi' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('button', { name: 'Tipo url' })).toHaveAttribute('aria-pressed', 'false')
  })

  it('empieza en una sola fila y «Ver todos» la despliega y se vuelve «Ver menos»', () => {
    renderPicker()
    const group = screen.getByRole('group', { name: 'Elegí qué querés compartir' })
    expect(group).not.toHaveClass('is-expanded')
    const toggle = screen.getByRole('button', { name: 'Ver todos' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    fireEvent.click(toggle)
    expect(group).toHaveClass('is-expanded')
    const less = screen.getByRole('button', { name: 'Ver menos' })
    expect(less).toHaveAttribute('aria-expanded', 'true')
    fireEvent.click(less)
    expect(group).not.toHaveClass('is-expanded')
  })

  it('el botón de ver todos no cuenta como tipo (sin aria-pressed)', () => {
    renderPicker()
    expect(screen.getByRole('button', { name: 'Ver todos' })).not.toHaveAttribute('aria-pressed')
  })

  it('al elegir un tipo avisa con su id', () => {
    renderPicker()
    fireEvent.click(screen.getByRole('button', { name: 'Tipo email' }))
    expect(onChange).toHaveBeenCalledWith('email')
  })

  it('deja visible el tipo seleccionado', () => {
    renderPicker({ qrType: 'phone' })
    expect(Element.prototype.scrollIntoView).toHaveBeenCalled()
  })

  it('en inglés traduce el botón', () => {
    renderPicker({ language: 'en' })
    expect(screen.getByRole('button', { name: 'Show all' })).toBeInTheDocument()
  })
})
