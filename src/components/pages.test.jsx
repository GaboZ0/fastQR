// Páginas extraídas de App.jsx en la Fase 3: HistoryPage, AdminPage y LegalPages.
// Verifican que el contenido y las acciones sean los mismos que tenían dentro de App.
import { describe, it, expect, vi } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
import HistoryPage from './HistoryPage'
import AdminPage from './AdminPage'
import { PrivacyPage, TermsPage, ContactPage } from './LegalPages'

const historyProps = (over = {}) => ({
  language: 'es',
  authUser: null,
  clearHistory: vi.fn(),
  deleteHistoryItem: vi.fn(),
  filteredHistoryItems: [],
  historyBusy: false,
  historyError: '',
  historyFilter: 'all',
  historyItems: [],
  historySearch: '',
  navigateToPage: vi.fn(),
  restoreHistoryItem: vi.fn(),
  setHistoryFilter: vi.fn(),
  setHistorySearch: vi.fn(),
  ...over,
})

const item = { id: 'a1', name: 'Mi web', content: 'https://fastqr.com.ar', qr_type: 'url', created_at: '2026-12-01T10:00:00Z' }

describe('HistoryPage', () => {
  it('sin códigos guardados invita a crear el primero y vuelve al generador', () => {
    const props = historyProps()
    render(<HistoryPage {...props} />)
    expect(screen.getByText('Todavía no tenés códigos guardados')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Crear mi primer QR' }))
    expect(props.navigateToPage).toHaveBeenCalledWith('home')
  })

  it('con códigos permite recuperarlos, borrarlos y vaciar el historial', () => {
    const props = historyProps({ historyItems: [item], filteredHistoryItems: [item] })
    render(<HistoryPage {...props} />)
    expect(screen.getByText('Mi web')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Recuperar diseño/ }))
    expect(props.restoreHistoryItem).toHaveBeenCalledWith(item)
    fireEvent.click(screen.getByRole('button', { name: 'Eliminar Mi web' }))
    expect(props.deleteHistoryItem).toHaveBeenCalledWith('a1')
    fireEvent.click(screen.getByRole('button', { name: /Vaciar historial/ }))
    expect(props.clearHistory).toHaveBeenCalled()
  })

  it('el filtro y la búsqueda avisan a App', () => {
    const props = historyProps({ historyItems: [item], filteredHistoryItems: [item] })
    render(<HistoryPage {...props} />)
    fireEvent.click(screen.getByRole('button', { name: 'WhatsApp' }))
    expect(props.setHistoryFilter).toHaveBeenCalledWith('whatsapp')
    fireEvent.click(screen.getByRole('button', { name: 'Enlaces' }))
    expect(props.setHistoryFilter).toHaveBeenCalledWith('url')
    fireEvent.click(screen.getByRole('button', { name: 'Todos' }))
    expect(props.setHistoryFilter).toHaveBeenCalledWith('all')
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'a' } })
    expect(props.setHistorySearch).toHaveBeenCalledWith('a')
  })

  it('se muestra en inglés cuando corresponde', () => {
    render(<HistoryPage {...historyProps({ language: 'en' })} />)
    expect(screen.getByRole('heading', { name: 'My QR codes' })).toBeInTheDocument()
  })
})

const USERS = {
  regular: { id: 'u1', full_name: 'Ana', email: 'ana@example.com', role: 'user', plan: 'premium', premium_until: '2099-01-01T00:00:00Z', is_suspended: false, created_at: '2026-11-01T00:00:00Z' },
  admin: { id: 'u2', full_name: 'Beto', email: 'beto@example.com', role: 'admin', plan: 'free', is_suspended: true, created_at: '2026-11-02T00:00:00Z' },
  ceo: { id: 'u3', full_name: 'Gabo', email: 'gabo@example.com', role: 'ceo', plan: 'free', is_suspended: false, created_at: '2026-11-03T00:00:00Z' },
}

describe('AdminPage', () => {
  const adminProps = (role) => ({
    language: 'es',
    adjustPremiumDays: vi.fn(),
    adminActionBusy: '',
    adminError: '',
    adminLoading: false,
    adminNotice: '',
    adminOffset: 0,
    adminSearch: '',
    adminStats: null,
    adminTotal: 0,
    adminUsers: [],
    auditError: '',
    auditLoading: false,
    auditLogs: [],
    auditOffset: 0,
    auditTotal: 0,
    authProfile: role ? { role } : null,
    changeUserRole: vi.fn(),
    loadAdminPanel: vi.fn(),
    loadAuditLogs: vi.fn(),
    navigateToPage: vi.fn(),
    setAdminOffset: vi.fn(),
    setAdminSearch: vi.fn(),
    setAuditOffset: vi.fn(),
    setUserSuspension: vi.fn(),
  })

  it('un usuario común ve "Acceso restringido" y puede volver al generador', () => {
    const props = adminProps('user')
    render(<AdminPage {...props} />)
    expect(screen.getByRole('heading', { name: 'Acceso restringido' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Volver al generador' }))
    expect(props.navigateToPage).toHaveBeenCalledWith('home')
  })

  it('sin perfil tampoco entra', () => {
    render(<AdminPage {...adminProps(null)} />)
    expect(screen.getByRole('heading', { name: 'Acceso restringido' })).toBeInTheDocument()
  })

  it('un administrador ve el panel y puede actualizarlo', () => {
    const props = adminProps('admin')
    render(<AdminPage {...props} />)
    expect(screen.getByRole('heading', { name: 'Panel administrativo' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Actualizar/ }))
    expect(props.loadAdminPanel).toHaveBeenCalled()
  })

  const ceoWithUsers = (over = {}) => {
    return {
      ...adminProps('ceo'),
      adminUsers: [USERS.regular, USERS.admin, USERS.ceo],
      adminTotal: 120,
      adminStats: { totalUsers: 120, premiumUsers: 4, standardUsers: 116, totalAdmins: 2, totalQrs: 900 },
      ...over,
    }
  }

  it('el CEO ve estadísticas, cuentas y las acciones de cada una; la cuenta CEO queda protegida', () => {
    const props = ceoWithUsers()
    render(<AdminPage {...props} />)
    expect(screen.getByText('900')).toBeInTheDocument()
    expect(screen.getByText('Ana')).toBeInTheDocument()
    expect(screen.getByText('Protegido')).toBeInTheDocument()

    fireEvent.click(screen.getAllByRole('button', { name: 'Promover a ADMIN' })[0])
    expect(props.changeUserRole).toHaveBeenCalledWith(USERS.regular)
    fireEvent.click(screen.getByRole('button', { name: 'Quitar ADMIN' }))
    expect(props.changeUserRole).toHaveBeenCalledWith(USERS.admin)

    fireEvent.click(screen.getAllByRole('button', { name: '+ Días Premium' })[0])
    expect(props.adjustPremiumDays).toHaveBeenCalledWith(USERS.regular, 'grant_premium_days')
    fireEvent.click(screen.getByRole('button', { name: '− Días Premium' }))
    expect(props.adjustPremiumDays).toHaveBeenCalledWith(USERS.regular, 'remove_premium_days')

    fireEvent.click(screen.getByRole('button', { name: 'Suspender' }))
    expect(props.setUserSuspension).toHaveBeenCalledWith(USERS.regular)
    fireEvent.click(screen.getByRole('button', { name: 'Reactivar' }))
    expect(props.setUserSuspension).toHaveBeenCalledWith(USERS.admin)
  })

  it('la búsqueda y la paginación avisan a App y respetan los límites', () => {
    const props = ceoWithUsers({ adminOffset: 50 })
    render(<AdminPage {...props} />)
    fireEvent.change(screen.getByLabelText('Buscar usuarios por nombre o correo'), { target: { value: 'ana' } })
    expect(props.setAdminSearch).toHaveBeenCalledWith('ana')
    fireEvent.click(screen.getByRole('button', { name: 'Página siguiente' }))
    fireEvent.click(screen.getByRole('button', { name: 'Página anterior' }))
    const updates = props.setAdminOffset.mock.calls.map(([fn]) => fn(50))
    expect(updates).toEqual([100, 0])
  })

  it('el filtro de búsqueda deja solo las cuentas que coinciden', () => {
    const props = ceoWithUsers({ adminSearch: 'beto' })
    render(<AdminPage {...props} />)
    expect(screen.getByText('Beto')).toBeInTheDocument()
    expect(screen.queryByText('Ana')).not.toBeInTheDocument()
  })

  it('el CEO ve el registro de auditoría y puede paginarlo', () => {
    const logs = [
      { id: 'l1', action: 'promote_to_admin', actor: { full_name: 'Gabo', email: 'gabo@example.com' }, target: { full_name: 'Beto', email: 'beto@example.com' }, details: { previous_role: 'user', new_role: 'admin' }, created_at: '2026-12-01T10:00:00Z' },
      { id: 'l2', action: 'otra_accion', actor_user_id: 'x', target_user_id: 'y', created_at: null },
    ]
    const props = ceoWithUsers({ auditLogs: logs, auditTotal: 60 })
    render(<AdminPage {...props} />)
    expect(screen.getByText('Promoción a ADMIN')).toBeInTheDocument()
    expect(screen.getByText('USER → ADMIN')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /Actualizar historial/ }))
    expect(props.loadAuditLogs).toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: /Siguiente/ }))
    expect(props.setAuditOffset.mock.calls[0][0](0)).toBe(25)
  })

  it('muestra los estados de carga y de error', () => {
    const props = ceoWithUsers({ adminLoading: true, auditLoading: true, adminError: 'Falló la carga', auditError: 'Falló la auditoría', adminNotice: 'Listo' })
    render(<AdminPage {...props} />)
    expect(screen.getByText('Falló la carga')).toBeInTheDocument()
    expect(screen.getByText('Falló la auditoría')).toBeInTheDocument()
    expect(screen.getByText('Listo')).toBeInTheDocument()
    expect(screen.getByText(/Cargando información/)).toBeInTheDocument()
    expect(screen.getByText(/Cargando auditoría/)).toBeInTheDocument()
  })
})

describe('Páginas legales', () => {
  it('privacidad y términos se muestran en español e inglés', () => {
    const { unmount } = render(<PrivacyPage language="es" />)
    expect(screen.getByRole('heading', { level: 1, name: 'Política de privacidad' })).toBeInTheDocument()
    unmount()
    render(<TermsPage language="en" navigateToPage={vi.fn()} />)
    expect(screen.getByRole('heading', { level: 1, name: 'Terms and conditions' })).toBeInTheDocument()
  })

  it('los términos enlazan a la política de privacidad', () => {
    const navigateToPage = vi.fn()
    render(<TermsPage language="es" navigateToPage={navigateToPage} />)
    fireEvent.click(screen.getByRole('button', { name: 'Política de privacidad' }))
    expect(navigateToPage).toHaveBeenCalledWith('privacy')
  })

  it('el formulario de contacto avisa cada cambio y se envía por correo', () => {
    const handleContactSubmit = vi.fn((e) => e.preventDefault())
    const setContactName = vi.fn()
    const setContactEmail = vi.fn()
    const setContactSubject = vi.fn()
    const setContactMessage = vi.fn()
    render(
      <ContactPage
        language="es"
        contactName="Ana"
        setContactName={setContactName}
        contactEmail="ana@example.com"
        setContactEmail={setContactEmail}
        contactSubject="Consulta general"
        setContactSubject={setContactSubject}
        contactMessage="Hola, tengo una consulta."
        setContactMessage={setContactMessage}
        handleContactSubmit={handleContactSubmit}
      />,
    )
    fireEvent.change(screen.getByPlaceholderText('Tu nombre'), { target: { value: 'Ana B' } })
    expect(setContactName).toHaveBeenCalledWith('Ana B')
    fireEvent.change(screen.getByPlaceholderText('tu@email.com'), { target: { value: 'otra@example.com' } })
    expect(setContactEmail).toHaveBeenCalledWith('otra@example.com')
    fireEvent.change(screen.getByRole('combobox'), { target: { value: 'Sugerencia' } })
    expect(setContactSubject).toHaveBeenCalledWith('Sugerencia')
    fireEvent.change(screen.getByPlaceholderText('Contanos cómo podemos ayudarte...'), { target: { value: 'Un mensaje largo' } })
    expect(setContactMessage).toHaveBeenCalledWith('Un mensaje largo')
    fireEvent.click(screen.getByRole('button', { name: /Preparar correo/ }))
    expect(handleContactSubmit).toHaveBeenCalled()
  })
})
