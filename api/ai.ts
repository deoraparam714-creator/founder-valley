/**
 * Vercel Edge Function: POST /api/ai (and GET /api/ai for "is live AI on?").
 * Set GEMINI_API_KEY in the Vercel project's Environment Variables. Never prefix it with VITE_.
 */
import { handleAI } from '../src/ai/server/handler'

export const config = { runtime: 'edge' }

export default function handler(req: Request): Promise<Response> {
  return handleAI(req, process.env)
}
