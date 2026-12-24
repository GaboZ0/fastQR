import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { rutasBuild } from './scripts/seo/rutas-build.mjs'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), rutasBuild()],
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.js'],
    include: ['src/**/*.test.{js,jsx}', 'scripts/**/*.test.js', 'supabase/functions/_shared/**/*.test.ts', 'supabase/functions/api-v1/**/*.test.ts'],
    // Variables falsas: src/lib/supabase.js lanza un error al importarse si faltan.
    env: {
      VITE_SUPABASE_URL: 'https://test.supabase.invalid',
      VITE_SUPABASE_ANON_KEY: 'test-anon-key',
    },
    coverage: {
      provider: 'v8',
      // Solo texto: un reporte HTML dejaría archivos .js en coverage/ que ESLint intentaría revisar.
      reporter: ['text'],
      // Fase 1: solo los módulos con tests. App.jsx se mide después de dividirlo (Fase 3).
      include: [
        'src/lib/planUsage.js',
        'src/i18n.js',
        'src/utils/friendlyError.js',
        'src/components/BillingPage.jsx',
        // Páginas extraídas de App.jsx en la Fase 3.
        'src/components/HistoryPage.jsx',
        'src/components/AdminPage.jsx',
        'src/components/LegalPages.jsx',
      ],
      thresholds: { lines: 80, statements: 80, functions: 80 },
    },
  },
})
