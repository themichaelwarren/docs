import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { cloudflare } from '@cloudflare/vite-plugin';

// `npm run dev` runs the Worker (worker/index.ts, /api/*) alongside the app,
// with bindings from wrangler.toml and secrets from .dev.vars.
export default defineConfig({
  plugins: [react(), cloudflare()],
});
