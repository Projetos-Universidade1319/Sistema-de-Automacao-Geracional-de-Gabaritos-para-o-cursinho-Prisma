import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: { '/api': 'http://localhost:3333' },
    // Permite acesso pelo encaminhamento de portas do VS Code (dev tunnels).
    allowedHosts: ['.devtunnels.ms'],
  },
});
