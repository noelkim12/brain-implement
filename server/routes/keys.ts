import { Hono } from 'hono'
import type { LLMProvider } from '../lib/provider.js'

// ============================================================
// BYOK API Key Management Routes
// Keys are stored in-memory on the server process.
// In BYOK architecture, keys are passed per-request from client.
// This endpoint is for optional server-side key storage (convenience).
// ============================================================

interface StoredKey {
  provider: LLMProvider
  apiKey: string
  createdAt: number
}

// In-memory key store (per server process)
const keyStore = new Map<LLMProvider, StoredKey>()

export const keysRouter = new Hono()

/**
 * POST /api/keys — Register an API key for a provider.
 * Body: { provider: string, apiKey: string }
 */
keysRouter.post('/', async (c) => {
  const body = await c.req.json<{ provider?: string; apiKey?: string }>()

  const { provider, apiKey } = body

  if (!provider || !['openai', 'anthropic', 'google', 'vertex'].includes(provider)) {
    return c.json({ error: 'Invalid provider. Must be one of: openai, anthropic, google, vertex' }, 400)
  }

  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    return c.json({ error: 'API key is required' }, 400)
  }

  keyStore.set(provider as LLMProvider, {
    provider: provider as LLMProvider,
    apiKey: apiKey.trim(),
    createdAt: Date.now(),
  })

  return c.json({
    message: `API key registered for ${provider}`,
    provider,
  }, 201)
})

/**
 * GET /api/keys — List registered providers (key values NOT exposed).
 */
keysRouter.get('/', (c) => {
  const providers = Array.from(keyStore.entries()).map(([provider, stored]) => ({
    provider,
    registered: true,
    createdAt: stored.createdAt,
    // Key prefix for identification (first 8 chars masked)
    keyPreview: stored.apiKey.slice(0, 4) + '...' + stored.apiKey.slice(-4),
  }))

  return c.json({ providers })
})

/**
 * DELETE /api/keys/:provider — Remove a registered API key.
 */
keysRouter.delete('/:provider', (c) => {
  const provider = c.req.param('provider') as LLMProvider

  if (!['openai', 'anthropic', 'google', 'vertex'].includes(provider)) {
    return c.json({ error: 'Invalid provider' }, 400)
  }

  if (!keyStore.has(provider)) {
    return c.json({ error: `No key registered for ${provider}` }, 404)
  }

  keyStore.delete(provider)
  return c.json({ message: `API key removed for ${provider}`, provider })
})

/**
 * Helper: Get stored API key for a provider (used internally by other routes).
 */
export function getStoredApiKey(provider: LLMProvider): string | undefined {
  return keyStore.get(provider)?.apiKey
}
