import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

export default defineConfig(({ mode }) => {
  // Same .env / .env.local files the Bun server reads, so the proxy always targets its port.
  // These paths must match the Bun server's routes (src/server/index.ts).
  const { PORT = '3001' } = loadEnv(mode, process.cwd(), '');

  return {
    plugins: [react()],
    build: {
      // Vite's default (Safari 16.4+) leaves syntax such as class static blocks (in Radix) that
      // older Safari can't parse, and a parse error is a blank white page with no message. Safari
      // 15 keeps iOS 15 devices (e.g. the iPad Air 2, which stops at iOS 15.8) working.
      target: ['chrome111', 'edge111', 'firefox114', 'safari15']
    },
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
