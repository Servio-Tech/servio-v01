import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const aiWaiterDevApi = {
  name: 'servio-ai-waiter-dev-api',
  configureServer(server) {
    const env = loadEnv(server.config.mode, server.config.root, '');
    for (const key of ['SUPABASE_URL', 'SUPABASE_ANON_KEY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_KEY', 'SERVIO_AI_API_KEY', 'SERVIO_AI_BASE_URL', 'SERVIO_AI_MODEL', 'GEMINI_API_KEY', 'GEMINI_MODEL']) {
      if (env[key]) process.env[key] = env[key];
    }
    server.middlewares.use('/api/ai-waiter', async (req, res) => {
      res.status = (code) => { res.statusCode = code; return res; };
      res.json = (data) => { res.setHeader('Content-Type', 'application/json; charset=utf-8'); res.end(JSON.stringify(data)); };
      try {
        let body = '';
        for await (const chunk of req) {
          body += chunk;
          if (Buffer.byteLength(body) > 24000) { res.status(413).json({ error: 'REQUEST_TOO_LARGE' }); return; }
        }
        req.body = body ? JSON.parse(body) : {};
        const { default: handler } = await import('./api/ai-waiter.js');
        await handler(req, res);
      } catch {
        if (!res.writableEnded) res.status(400).json({ error: 'AI_REQUEST_FAILED' });
      }
    });
  },
};

export default defineConfig({
  plugins: [react(), aiWaiterDevApi],
  server: {
    port: 3000,
    allowedHosts: true,
  },
  preview: {
    port: 3000,
  },
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const moduleId = id.replace(/\\/g, '/');
          if (!moduleId.includes('/node_modules/')) return undefined;
          if (moduleId.includes('/@mui/x-charts/') || moduleId.includes('/@mui/x-date-pickers/')) return 'charts';
          if (moduleId.includes('/@mui/icons-material/')) return 'mui-icons';
          if (moduleId.includes('/@mui/') || moduleId.includes('/@emotion/')) return 'mui';
          if (moduleId.includes('/@supabase/')) return 'supabase';
          if (
            moduleId.includes('/react/') ||
            moduleId.includes('/react-dom/') ||
            moduleId.includes('/react-router-dom/')
          ) return 'react-vendor';
          return undefined;
        },
      },
    },
  },
});
