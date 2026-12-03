import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import BulkQrPage from './BulkQrPage'
import { generateBulkZip, downloadBlob } from '../lib/bulkQr'

// La generación pesada (canvas + jszip) se mockea: acá solo se prueba la interfaz.
vi.mock('../lib/bulkQr', () => ({
  BULK_ZIP_NAME: 'fastqr-qr-masivos.zip',
  generateBulkZip: vi.fn(),
  downloadBlob: vi.fn(),
}))

const pegar = (valor) => fireEvent.change(screen.getByLabelText('Lista de enlaces (CSV)'), { target: { value: valor } })
const boton = () => screen.getByRole('button', { name: 'Descargar ZIP' })

describe('BulkQrPage', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    generateBulkZip.mockImplementation(async (rows, { onProgress }) => {
      onProgress(rows.length, rows.length)
      return new Blob(['zip'])
    })
  })

  it('arranca vacía con el botón deshabilitado y aclara que son QR estáticos sin subir nada', () => {
    render(<BulkQrPage language="es" />)
    expect(boton()).toBeDisabled()
    expect(screen.getByText(/QR estáticos de enlaces/)).toBeInTheDocument()
    expect(screen.getByText(/Nada se sube a ningún servidor/)).toBeInTheDocument()
  })

  it('al pegar texto válido muestra la vista previa y habilita la descarga', () => {
    render(<BulkQrPage language="es" />)
    pegar('nombre,url\nMi web,https://ejemplo.com\nBlog,https://blog.ejemplo.com')
    expect(screen.getByText('Mi web.png')).toBeInTheDocument()
    expect(screen.getByText('https://blog.ejemplo.com/')).toBeInTheDocument()
    expect(boton()).toBeEnabled()
  })

  it('con errores los lista por línea y deshabilita el botón', () => {
    render(<BulkQrPage language="es" />)
    pegar('A,https://a.com\nB,nada')
    expect(screen.getByText(/Línea 2:/)).toBeInTheDocument()
    expect(screen.getByText('A.png')).toBeInTheDocument()
    expect(boton()).toBeDisabled()
  })

  it('descarga el ZIP con los colores elegidos y muestra el resultado', async () => {
    render(<BulkQrPage language="es" notify={vi.fn()} />)
    pegar('https://uno.com\nhttps://dos.com')
    fireEvent.change(screen.getByLabelText('Color del QR'), { target: { value: '#ff0000' } })
    fireEvent.click(boton())
    await waitFor(() => expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'fastqr-qr-masivos.zip'))
    expect(generateBulkZip).toHaveBeenCalledWith(
      [{ name: 'uno.com-1', url: 'https://uno.com/' }, { name: 'dos.com-2', url: 'https://dos.com/' }],
      expect.objectContaining({ color: '#ff0000', background: '#ffffff' }),
    )
    expect(await screen.findByText(/el ZIP se descargó/)).toBeInTheDocument()
  })

  it('muestra el progreso «n de N» mientras genera', async () => {
    let avanzar
    generateBulkZip.mockImplementation((rows, { onProgress }) => new Promise((resolve) => {
      onProgress(1, rows.length)
      avanzar = () => resolve(new Blob(['zip']))
    }))
    render(<BulkQrPage language="es" />)
    pegar('https://uno.com\nhttps://dos.com')
    fireEvent.click(boton())
    expect(await screen.findByText('Generando 1 de 2')).toBeInTheDocument()
    expect(boton()).toBeDisabled()
    avanzar()
    await waitFor(() => expect(boton()).toBeEnabled())
  })

  it('si la generación falla muestra un aviso', async () => {
    generateBulkZip.mockRejectedValue(new Error('boom'))
    render(<BulkQrPage language="es" />)
    pegar('https://uno.com')
    fireEvent.click(boton())
    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos generar los QR')
  })

  it('rechaza archivos de más de 200 KB', async () => {
    render(<BulkQrPage language="es" />)
    const grande = new File(['x'.repeat(200 * 1024 + 1)], 'grande.csv', { type: 'text/csv' })
    fireEvent.change(screen.getByLabelText(/Subir archivo .csv/), { target: { files: [grande] } })
    expect(await screen.findByText('El archivo supera los 200 KB.')).toBeInTheDocument()
  })

  it('lee un .csv subido', async () => {
    render(<BulkQrPage language="es" />)
    const archivo = new File(['A,https://a.com'], 'a.csv', { type: 'text/csv' })
    fireEvent.change(screen.getByLabelText(/Subir archivo .csv/), { target: { files: [archivo] } })
    expect(await screen.findByText('A.png')).toBeInTheDocument()
  })

  it('descarga el ejemplo y se ve en inglés', () => {
    render(<BulkQrPage language="en" />)
    expect(boton).toThrow()
    fireEvent.click(screen.getByRole('button', { name: /Download example/ }))
    expect(downloadBlob).toHaveBeenCalledWith(expect.any(Blob), 'ejemplo-qr-masivos.csv')
    expect(screen.getByRole('button', { name: 'Download ZIP' })).toBeDisabled()
  })
})
