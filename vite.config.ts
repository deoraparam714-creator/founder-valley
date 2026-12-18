import { defineConfig, loadEnv, runnerImport, type Plugin, type PreviewServer, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'

type Handler = typeof import('./src/ai/server/handler').handleAI
let handler: Promise<Handler> | null = null
/** Loaded on first use, through Vite's own module runner (TypeScript, same code Vercel runs). */
const loadHandler = () =>
  (handler ??= runnerImport<typeof import('./src/ai/server/handler')>(fileURLToPath(new URL('./src/ai/server/handler.ts', import.meta.url))).then(
    (m) => m.module.handleAI,
  ))

/**
 * Serves /api/ai from the Vite dev and preview servers with the same handler
 * Vercel runs, reading GEMINI_API_KEY from .env.local (server-side only).
 */
function aiEndpoint(env: Record<string, string>): Plugin {
  const mount = (server: ViteDevServer | PreviewServer) => {
    server.middlewares.use('/api/ai', async (req: IncomingMessage, res: ServerResponse) => {
      try {
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
        const headers = new Headers()
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
        const q = (req.url ?? '').indexOf('?')
        const search = q >= 0 ? req.url!.slice(q) : ''
        const request = new Request(`http://${req.headers.host ?? 'localhost'}/api/ai${search}`, {
          method: req.method,
          headers,
          body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
        })
        const handleAI = await loadHandler()
        const out = await handleAI(request, { ...env, ...pick(process.env) })
        res.statusCode = out.status
        out.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await out.arrayBuffer()))
      } catch (err) {
        res.statusCode = 500
        res.end(JSON.stringify({ error: 'dev server' }))
        console.warn('[ai] dev endpoint error:', err)
      }
    })
  }
  return { name: 'founder-valley-ai', configureServer: mount, configurePreviewServer: mount }
}

/** Only the variables the AI handler reads. */
function pick(src: Record<string, string | undefined>) {
  const keys = ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_BASE_URL', 'OPENROUTER_API_KEY', 'OPENROUTER_BASE_URL', 'AI_MODEL', 'AI_ALLOWED_ORIGINS', 'AI_IP_PER_MINUTE', 'AI_IP_PER_DAY', 'AI_DAILY_CAP', 'AI_SALT', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN']
  return Object.fromEntries(keys.filter((k) => src[k] !== undefined).map((k) => [k, src[k]!]))
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // The old browser-side key must never be bundled again.
  if (env.VITE_GEMINI_KEY) {
    throw new Error('VITE_GEMINI_KEY would ship your Gemini key to every player. Rename it to GEMINI_API_KEY (server-side only) in .env.local.')
  }
  return {
    base: './', // relative asset paths so the build runs from any folder or static host
    plugins: [react(), tailwindcss(), aiEndpoint(pick(env))],
    server: { open: false },
  }
})
