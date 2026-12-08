import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('./supabase', () => ({ supabase: { rpc: (...args) => rpc(...args) } }))

const {
  PLAN_LIMITS,
  USAGE_CHANGED_EVENT,
  fetchPlanUsage,
  functionErrorMessage,
  notifyUsageChanged,
  planName,
} = await import('./planUsage')

const tr = (es, en) => ({ es, en })

beforeEach(() => rpc.mockReset())

describe('PLAN_LIMITS', () => {
  // Alarma: si cambia un límite, hay que cambiar también public.plan_limits en SQL.
  it('mantiene los cupos vigentes de cada plan', () => {
    expect(PLAN_LIMITS).toEqual({
      free: { dynamic: 6, links: 20 },
      premium: { dynamic: 50, links: 200 },
      pro: { dynamic: 200, links: 1000 },
    })
  })
})

describe('planName', () => {
  it('muestra los nombres cruzados: premium = fastqr Pro, pro = fastqr Premium', () => {
    expect(planName('premium', tr)).toBe('fastqr Pro')
    expect(planName('pro', tr)).toBe('fastqr Premium')
  })

  it('traduce Gratis e Ilimitado', () => {
    expect(planName('free', tr)).toEqual({ es: 'Gratis', en: 'Free' })
    expect(planName('unlimited', tr)).toEqual({ es: 'Ilimitado', en: 'Unlimited' })
  })

  it('cae a Gratis con un tier desconocido o vacío', () => {
    expect(planName('otro', tr)).toEqual({ es: 'Gratis', en: 'Free' })
    expect(planName(undefined, tr)).toEqual({ es: 'Gratis', en: 'Free' })
  })
})

describe('fetchPlanUsage', () => {
  it('devuelve los datos del RPC get_my_plan_usage', async () => {
    rpc.mockResolvedValue({ data: { tier: 'free' }, error: null })
    await expect(fetchPlanUsage()).resolves.toEqual({ tier: 'free' })
    expect(rpc).toHaveBeenCalledWith('get_my_plan_usage')
  })

  it('lanza el error si el RPC falla', async () => {
    const error = new Error('boom')
    rpc.mockResolvedValue({ data: null, error })
    await expect(fetchPlanUsage()).rejects.toBe(error)
  })
})

describe('notifyUsageChanged', () => {
  it('emite el evento fastqr:usage-changed en window', () => {
    const listener = vi.fn()
    window.addEventListener(USAGE_CHANGED_EVENT, listener)
    notifyUsageChanged()
    window.removeEventListener(USAGE_CHANGED_EVENT, listener)
    expect(USAGE_CHANGED_EVENT).toBe('fastqr:usage-changed')
    expect(listener).toHaveBeenCalledTimes(1)
  })

  it('no lanza si dispatchEvent falla', () => {
    const spy = vi.spyOn(window, 'dispatchEvent').mockImplementation(() => { throw new Error('x') })
    expect(() => notifyUsageChanged()).not.toThrow()
    spy.mockRestore()
  })
})

describe('functionErrorMessage', () => {
  it('prioriza el error del cuerpo JSON de la respuesta', async () => {
    const invokeError = { context: { clone: () => ({ json: async () => ({ error: 'Cupo agotado' }) }) } }
    await expect(functionErrorMessage(invokeError, { error: 'otro' }, 'fallback')).resolves.toBe('Cupo agotado')
  })

  it('usa data.error si la respuesta no trae JSON', async () => {
    const invokeError = { context: { clone: () => ({ json: async () => { throw new Error('sin json') } }) } }
    await expect(functionErrorMessage(invokeError, { error: 'Desde data' }, 'fallback')).resolves.toBe('Desde data')
  })

  it('cae al texto por defecto si no hay nada', async () => {
    await expect(functionErrorMessage(null, null, 'fallback')).resolves.toBe('fallback')
  })
})
