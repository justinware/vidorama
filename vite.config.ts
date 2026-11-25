import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Same .env / .env.local files the Bun server reads, so the proxy always targets its port.
  // These paths must match the Bun server's routes (src/server/index.ts).
  const { PORT = '3001' } = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],
    server: {
      proxy: {
        '/trpc': `http://localhost:${PORT}`,
        '/download': `http://localhost:${PORT}`,
        // Only the converted files themselves: /files is also the Files page, which Vite serves.
        '^/files/.+\\.mp4$': `http://localhost:${PORT}`
      }
    }
  };
});
