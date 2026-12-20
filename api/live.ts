/**
 * Vercel Edge Function: /api/live (other players, room chat, the live counter).
 * Needs a shared store across Vercel's servers: set UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN
 * (or add Vercel's Upstash integration, which sets KV_REST_API_URL / KV_REST_API_TOKEN). Without one,
 * GET /api/live answers {live:false} and the game falls back to AI keepers only.
 */
import { handleLive } from '../src/live/server/handler'

export const config = { runtime: 'edge' }

export default function handler(req: Request): Promise<Response> {
  return handleLive(req, process.env)
}
