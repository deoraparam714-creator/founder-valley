import { defineConfig, loadEnv, runnerImport, type Plugin, type PreviewServer, type ViteDevServer } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { fileURLToPath } from 'node:url'

type Handler = (req: Request, env: Record<string, string | undefined>) => Promise<Response>

/** Loaded on first use, through Vite's own module runner (TypeScript, same code Vercel runs). */
function lazy(file: string, name: string): () => Promise<Handler> {
  let loading: Promise<Handler> | null = null
  return () =>
    (loading ??= runnerImport<Record<string, Handler>>(fileURLToPath(new URL(file, import.meta.url))).then(
      (m) => m.module[name],
      (err) => {
        loading = null // try again on the next request
        throw err
      },
    ))
}
const loadAI = lazy('./src/ai/server/handler.ts', 'handleAI')
const loadLive = lazy('./src/live/server/handler.ts', 'handleLive')

/** The variables each handler reads (server-side only, never bundled into the game). */
const AI_KEYS = ['GEMINI_API_KEY', 'GEMINI_MODEL', 'GEMINI_BASE_URL', 'OPENROUTER_API_KEY', 'OPENROUTER_BASE_URL', 'AI_MODEL', 'AI_ALLOWED_ORIGINS', 'AI_IP_PER_MINUTE', 'AI_IP_PER_DAY', 'AI_DAILY_CAP', 'AI_CHAT_PER_MINUTE', 'AI_CHAT_PER_DAY', 'AI_SALT', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN']
const LIVE_KEYS = ['LIVE_ENABLED', 'LIVE_MEMORY', 'LIVE_MAX_ROOM', 'LIVE_MSG_PER_MINUTE', 'LIVE_IP_MSG_PER_MINUTE', 'LIVE_ROOM_MSG_PER_MINUTE', 'LIVE_IP_PER_MINUTE', 'LIVE_PLAYER_PER_MINUTE', 'LIVE_ALLOWED_ORIGINS', 'LIVE_SECRET', 'AI_ALLOWED_ORIGINS', 'AI_SALT', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'KV_REST_API_URL', 'KV_REST_API_TOKEN']

function pick(src: Record<string, string | undefined>, keys: string[]) {
  return Object.fromEntries(keys.filter((k) => src[k] !== undefined).map((k) => [k, src[k]!]))
}

/**
 * Serves an /api/* handler from the Vite dev and preview servers with the same code Vercel runs:
 *  /api/ai   reads GEMINI_API_KEY from .env.local (server-side only)
 *  /api/live keeps rooms in this server's memory unless Upstash Redis is configured, so two tabs can meet
 */
function endpoint(path: string, load: () => Promise<Handler>, env: Record<string, string>, keys: string[]): Plugin {
  const mount = (server: ViteDevServer | PreviewServer) => {
    server.middlewares.use(path, async (req: IncomingMessage, res: ServerResponse) => {
      try {
        const chunks: Buffer[] = []
        for await (const c of req) chunks.push(c as Buffer)
        const headers = new Headers()
        for (const [k, v] of Object.entries(req.headers)) if (typeof v === 'string') headers.set(k, v)
        const q = (req.url ?? '').indexOf('?')
        const search = q >= 0 ? req.url!.slice(q) : ''
        const request = new Request(`http://${req.headers.host ?? 'localhost'}${path}${search}`, {
          method: req.method,
          headers,
          body: req.method === 'GET' || req.method === 'HEAD' ? undefined : Buffer.concat(chunks),
        })
        const handle = await load()
        const out = await handle(request, { ...env, ...pick(process.env, keys) })
        res.statusCode = out.status
        out.headers.forEach((v, k) => res.setHeader(k, v))
        res.end(Buffer.from(await out.arrayBuffer()))
      } catch (err) {
        res.statusCode = 500
        res.end(JSON.stringify({ error: 'dev server' }))
        console.warn(`[${path}] dev endpoint error:`, err)
      }
    })
  }
  return { name: `founder-valley${path.replace(/\//g, '-')}`, configureServer: mount, configurePreviewServer: mount }
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '')
  // The old browser-side key must never be bundled again.
  if (env.VITE_GEMINI_KEY) {
    throw new Error('VITE_GEMINI_KEY would ship your Gemini key to every player. Rename it to GEMINI_API_KEY (server-side only) in .env.local.')
  }
  return {
    base: './', // relative asset paths so the build runs from any folder or static host
    plugins: [
      react(),
      tailwindcss(),
      endpoint('/api/ai', loadAI, pick(env, AI_KEYS), AI_KEYS),
      // This server is one long-running process, so live rooms may live in its memory (LIVE_MEMORY=1).
      endpoint('/api/live', loadLive, { LIVE_MEMORY: '1', ...pick(env, LIVE_KEYS) }, LIVE_KEYS),
    ],
    server: { open: false },
    // several dev servers can run side by side (one per workstream) without fighting over the dep cache
    cacheDir: process.env.VITE_CACHE_DIR || 'node_modules/.vite',
  }
})
