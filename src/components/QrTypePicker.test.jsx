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
    Element.prototype.scrollTo = vi.fn()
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

  it('al cambiar de tipo desliza solo la fila (no la página) para dejarlo visible', () => {
    const { rerender } = renderPicker({ qrType: 'url' })
    expect(Element.prototype.scrollTo).not.toHaveBeenCalled()
    rerender(<QrTypePicker types={types} qrType="phone" onChange={onChange} language="es" />)
    expect(Element.prototype.scrollTo).toHaveBeenCalled()
  })

  it('el botón «Ver todos» va antes de la fila y la controla', () => {
    renderPicker()
    const toggle = screen.getByRole('button', { name: 'Ver todos' })
    const group = screen.getByRole('group', { name: 'Elegí qué querés compartir' })
    expect(toggle.compareDocumentPosition(group) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(toggle).toHaveAttribute('aria-controls', group.id)
  })

  it('en inglés traduce el botón', () => {
    renderPicker({ language: 'en' })
    expect(screen.getByRole('button', { name: 'Show all' })).toBeInTheDocument()
  })
})
