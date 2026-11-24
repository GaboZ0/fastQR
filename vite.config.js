import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'

// GitHub Pages publica este repositorio bajo /fastQR/.
// En Vercel y en el dominio principal se conserva la raíz /.
const isGitHubPages = process.env.GITHUB_PAGES === 'true'

export default defineConfig({
  base: isGitHubPages ? '/fastQR/' : '/',
  plugins: [react()],
})
