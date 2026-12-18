import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

// `npm run dev` runs the Worker (worker/index.ts, /api/*) alongside the app,
// with bindings from wrangler.toml and secrets from .dev.vars.
export default defineConfig({
  plugins: [react(), cloudflare()],
  // Always http://localhost:5179: that address is the one allowed for Google sign-in in the Cloud console,
  // so signing in to the admin works locally. strictPort: fail rather than quietly use another port.
  server: { port: 5179, strictPort: true },
});
