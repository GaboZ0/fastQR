import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const invoke = vi.fn()
vi.mock('../lib/supabase', () => ({
  supabase: {
    functions: { invoke: (...args) => invoke(...args) },
    rpc: vi.fn().mockResolvedValue({ data: null, error: null }),
  },
}))

const { default: BillingPage } = await import('./BillingPage')

const PENDING_KEY = 'fastqr_pending_promo'
const user = { id: 'u1', email: 'test@example.com' }

const renderBilling = (props = {}) => {
  const handlers = { notify: vi.fn(), onBack: vi.fn(), onRequireAuth: vi.fn() }
  render(<BillingPage language="es" user={null} {...handlers} {...props} />)
  return handlers
}

const promoInput = () => document.getElementById('promo-code-input')
const typeCode = (value) => fireEvent.change(promoInput(), { target: { value } })
const submitPromo = () => fireEvent.submit(promoInput().closest('form'))

beforeEach(() => {
  invoke.mockReset()
  invoke.mockImplementation(async (name) => (
    name === 'get-active-promotion' ? { data: { success: true, active: false }, error: null } : { data: null, error: null }
  ))
})

describe('BillingPage — código promocional sin sesión', () => {
  it('guarda el código, avisa y pide iniciar sesión sin llamar al servidor', () => {
    const { onRequireAuth } = renderBilling()
    typeCode('lanzamiento50')
    submitPromo()

    expect(window.sessionStorage.getItem(PENDING_KEY)).toBe('LANZAMIENTO50')
    expect(screen.getByText(/Guardamos tu código/)).toBeInTheDocument()
    expect(onRequireAuth).toHaveBeenCalledTimes(1)
    expect(invoke).not.toHaveBeenCalledWith('claim-promotion', expect.anything())
  })

  it('muestra el aviso en inglés cuando el idioma es EN', () => {
    renderBilling({ language: 'en' })
    typeCode('LANZAMIENTO50')
    submitPromo()
    expect(screen.getByText(/We saved your code/)).toBeInTheDocument()
  })

  it('rechaza códigos inválidos sin guardar nada', () => {
    const { onRequireAuth } = renderBilling()
    typeCode('ab')
    submitPromo()

    expect(screen.getByText('Ingresá un código promocional válido.')).toBeInTheDocument()
    expect(window.sessionStorage.getItem(PENDING_KEY)).toBeNull()
    expect(onRequireAuth).not.toHaveBeenCalled()
  })

  it('muestra el error de código inválido en inglés', () => {
    renderBilling({ language: 'en' })
    typeCode('x!')
    submitPromo()
    expect(screen.getByText('Enter a valid promo code.')).toBeInTheDocument()
  })

  it('precarga el código pendiente guardado en la sesión', () => {
    window.sessionStorage.setItem(PENDING_KEY, 'LANZAMIENTO50')
    renderBilling()
    expect(promoInput()).toHaveValue('LANZAMIENTO50')
  })

  it('normaliza el texto: mayúsculas y sin espacios', () => {
    renderBilling()
    typeCode(' lanza miento ')
    expect(promoInput()).toHaveValue('LANZAMIENTO')
  })
})

describe('BillingPage — código promocional con sesión', () => {
  it('activa el código en el servidor y avisa el descuento', async () => {
    window.sessionStorage.setItem(PENDING_KEY, 'LANZAMIENTO50')
    const { notify } = renderBilling({ user })
    invoke.mockImplementation(async (name) => (
      name === 'claim-promotion'
        ? { data: { success: true, discountPercent: 50, expiresAt: '2030-01-15T12:00:00Z' }, error: null }
        : { data: { success: true, active: false }, error: null }
    ))
    submitPromo()

    await waitFor(() => expect(screen.getByText(/¡Código activado! Tenés 50% de descuento/)).toBeInTheDocument())
    expect(invoke).toHaveBeenCalledWith('claim-promotion', { body: { code: 'LANZAMIENTO50' } })
    expect(window.sessionStorage.getItem(PENDING_KEY)).toBeNull()
    expect(notify).toHaveBeenCalledWith(expect.stringContaining('50%'), 'success', 7000)
  })

  it('muestra el error que devuelve el servidor', async () => {
    renderBilling({ user })
    invoke.mockImplementation(async (name) => (
      name === 'claim-promotion'
        ? { data: { success: false, error: 'Este código ya fue usado.' }, error: null }
        : { data: { success: true, active: false }, error: null }
    ))
    typeCode('USADO123')
    submitPromo()

    expect(await screen.findByText('Este código ya fue usado.')).toBeInTheDocument()
  })

  it('muestra un mensaje genérico si la llamada se rompe', async () => {
    renderBilling({ user })
    invoke.mockImplementation(async (name) => {
      if (name === 'claim-promotion') throw new Error('red caída')
      return { data: { success: true, active: false }, error: null }
    })
    typeCode('LANZAMIENTO50')
    submitPromo()

    expect(await screen.findByText('No pudimos activar el código. Intentá nuevamente.')).toBeInTheDocument()
  })
})

describe('BillingPage — inicio de pago', () => {
  const assign = vi.fn()
  const clickButton = (name, index = 0) => fireEvent.click(screen.getAllByRole('button', { name })[index])
  const chooseProvider = (name) => fireEvent.click(screen.getByRole('button', { name }))
  const mockCreate = (fnName, response) => invoke.mockImplementation(async (name) => {
    if (name === fnName) return response
    return { data: { success: true, active: false }, error: null }
  })

  beforeEach(() => {
    assign.mockReset()
    vi.stubGlobal('location', { ...window.location, assign })
  })
  afterEach(() => vi.unstubAllGlobals())

  it('sin sesión pide iniciar sesión y no abre el selector de pago', () => {
    const { notify, onRequireAuth } = renderBilling()
    clickButton(/6 meses/)

    expect(notify).toHaveBeenCalledWith('Iniciá sesión para continuar.', 'warning')
    expect(onRequireAuth).toHaveBeenCalledTimes(1)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  })

  it('PayPal: crea la orden del plan elegido y redirige a la URL de aprobación', async () => {
    mockCreate('paypal-create-order', { data: { success: true, approvalUrl: 'https://www.paypal.com/checkoutnow?token=abc' }, error: null })
    renderBilling({ user })
    clickButton(/6 meses/, 0)
    chooseProvider(/PayPal/)

    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://www.paypal.com/checkoutnow?token=abc'))
    expect(invoke).toHaveBeenCalledWith('paypal-create-order', { body: { productType: 'premium', planCode: 'premium_6m' } })
    expect(JSON.parse(window.sessionStorage.getItem('fastqr_pending_order'))).toMatchObject({ provider: 'paypal' })
  })

  it('Mercado Pago: compra un pack de cupos y redirige al enlace de pago', async () => {
    mockCreate('mp-create-payment', { data: { success: true, initPoint: 'https://www.mercadopago.com.ar/checkout/v1/redirect?pref=1' }, error: null })
    renderBilling({ user })
    clickButton(/Sumar cupos/, 0)
    chooseProvider(/Mercado Pago/)

    await waitFor(() => expect(assign).toHaveBeenCalledWith('https://www.mercadopago.com.ar/checkout/v1/redirect?pref=1'))
    expect(invoke).toHaveBeenCalledWith('mp-create-payment', { body: { productType: 'credits', packageCode: 'slots_qr_5', packageQuantity: 1 } })
    expect(window.sessionStorage.getItem('fastqr_pending_mp_payment')).not.toBeNull()
  })

  it('suscripción mensual con PayPal usa paypal-create-subscription sin cuerpo', async () => {
    mockCreate('paypal-create-subscription', { data: { success: true, approvalUrl: 'https://www.sandbox.paypal.com/webapps/billing/subscriptions?ba_token=1' }, error: null })
    renderBilling({ user })
    clickButton(/Mensual/)
    chooseProvider(/PayPal/)

    await waitFor(() => expect(assign).toHaveBeenCalled())
    expect(invoke).toHaveBeenCalledWith('paypal-create-subscription', { body: {} })
  })

  it.each([
    ['dominio ajeno', 'https://evil.example.com/pay'],
    ['dominio que imita a PayPal', 'https://www.paypal.com.evil.com/pay'],
    ['URL inválida', 'no-es-una-url'],
  ])('PayPal: rechaza una URL de aprobación con %s', async (_label, approvalUrl) => {
    mockCreate('paypal-create-order', { data: { success: true, approvalUrl }, error: null })
    renderBilling({ user })
    clickButton(/12 meses/, 0)
    chooseProvider(/PayPal/)

    expect(await screen.findByRole('alert')).toHaveTextContent('PayPal no devolvió un enlace de aprobación válido.')
    expect(assign).not.toHaveBeenCalled()
    expect(window.sessionStorage.getItem('fastqr_pending_order')).toBeNull()
  })

  it('Mercado Pago: rechaza un enlace de otro dominio', async () => {
    mockCreate('mp-create-payment', { data: { success: true, initPoint: 'https://mercadopago.com.evil.com/x' }, error: null })
    renderBilling({ user })
    clickButton(/Sumar cupos/, 0)
    chooseProvider(/Mercado Pago/)

    expect(await screen.findByRole('alert')).toHaveTextContent('Mercado Pago no devolvió un enlace de pago válido.')
    expect(assign).not.toHaveBeenCalled()
  })

  it('muestra un error amigable si el servidor responde sin éxito', async () => {
    mockCreate('paypal-create-order', { data: { success: false, error: 'rate limit' }, error: null })
    renderBilling({ user })
    clickButton(/6 meses/, 0)
    chooseProvider(/PayPal/)

    expect(await screen.findByRole('alert')).toHaveTextContent('demasiadas solicitudes')
    expect(assign).not.toHaveBeenCalled()
  })

  it('lee el error JSON de una respuesta 4xx de la edge function', async () => {
    const context = { clone: () => ({ json: async () => ({ error: 'Tu sesión venció (jwt expired)' }) }) }
    mockCreate('paypal-create-order', { data: null, error: { message: 'Edge Function returned a non-2xx status code', context } })
    renderBilling({ user })
    clickButton(/6 meses/, 0)
    chooseProvider(/PayPal/)

    expect(await screen.findByRole('alert')).toHaveTextContent('Tu sesión venció')
  })

  it('no inicia otro cobro si ya hay una suscripción de Mercado Pago activa', async () => {
    mockCreate('mp-create-subscription', { data: { success: true, alreadyExists: true, status: 'authorized' }, error: null })
    const { notify } = renderBilling({ user })
    clickButton(/Mensual/)
    chooseProvider(/Mercado Pago/)

    await waitFor(() => expect(notify).toHaveBeenCalledWith(expect.stringContaining('suscripción de prueba activa'), 'info'))
    expect(assign).not.toHaveBeenCalled()
  })

  it('cerrar el selector no inicia ningún pago', () => {
    renderBilling({ user })
    clickButton(/6 meses/, 0)
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }))

    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(invoke).not.toHaveBeenCalledWith(expect.stringMatching(/create/), expect.anything())
  })
})

describe('BillingPage — precios de los cupos extra', () => {
  // Alarma: deben coincidir con las edge functions de pago (paquetes permanentes).
  it.each(['USD 2,99', 'USD 7,99', 'USD 1,99'])('muestra %s', (price) => {
    renderBilling()
    expect(screen.getByText(price)).toBeInTheDocument()
  })
})
