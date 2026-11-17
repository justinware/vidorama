import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// Port the Bun tRPC server listens on in dev (see src/server/index.ts).
const SERVER_PORT = Number(process.env.PORT ?? 3001);

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      '/trpc': `http://localhost:${SERVER_PORT}`
    }
  }
});
