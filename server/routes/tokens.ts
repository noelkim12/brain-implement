import { Hono } from 'hono'
import { encodingForModel, type TiktokenModel } from 'js-tiktoken'
import Anthropic from '@anthropic-ai/sdk'
import { GoogleGenerativeAI } from '@google/generative-ai'
import type { LLMProvider } from '../lib/provider.js'
import { getStoredApiKey } from './keys.js'

// ============================================================
// Token Counting Routes
// Provides token count estimates for each LLM provider.
// ============================================================

export const tokensRouter = new Hono()

/**
 * POST /api/count-tokens — Count tokens for given text.
 *
 * Body: {
 *   provider: 'openai' | 'anthropic' | 'google' | 'vertex',
 *   model?: string,
 *   apiKey?: string,
 *   text: string,
 *   messages?: Array<{ role: string; content: string }>,
 * }
 *
 * Returns: { tokens: number, provider: string, model: string, method: string }
 */
tokensRouter.post('/', async (c) => {
  const body = await c.req.json<{
    provider?: string
    model?: string
    apiKey?: string
    text?: string
    messages?: Array<{ role: string; content: string }>
  }>()

  const { provider, model, apiKey, text, messages } = body

  if (!provider || !['openai', 'anthropic', 'google', 'vertex'].includes(provider)) {
    return c.json({ error: 'Invalid provider. Must be one of: openai, anthropic, google, vertex' }, 400)
  }

  if (!text && (!messages || messages.length === 0)) {
    return c.json({ error: 'Either text or messages is required' }, 400)
  }

  // Resolve API key for providers that need it (Anthropic, Google)
  const resolvedApiKey = apiKey?.trim() || getStoredApiKey(provider as LLMProvider) || ''

  try {
    let result: TokenCountResult

    switch (provider) {
      case 'openai':
        result = countOpenAITokens(text, messages, model)
        break
      case 'anthropic':
        result = await countAnthropicTokens(text, messages, resolvedApiKey, model)
        break
      case 'google':
      case 'vertex':
        result = await countGoogleTokens(text, resolvedApiKey, model)
        break
      default:
        return c.json({ error: 'Unsupported provider' }, 400)
    }

    return c.json(result)
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Token counting failed'
    // Fallback to character-based estimate
    const content = text || messages?.map((m) => m.content).join(' ') || ''
    return c.json({
      tokens: Math.ceil(content.length / 4),
      provider,
      model: model || 'unknown',
      method: 'fallback-char-estimate',
      warning: `Could not use precise counting: ${message}`,
    })
  }
})

// --- Types ---
interface TokenCountResult {
  tokens: number
  provider: string
  model: string
  method: string
}

// --- OpenAI: js-tiktoken (local, no API key needed) ---
function countOpenAITokens(
  text: string | undefined,
  messages: Array<{ role: string; content: string }> | undefined,
  model?: string
): TokenCountResult {
  const modelName = model || 'gpt-4o'

  // Try to get encoding for the specific model, fallback to o200k_base
  let encoding
  try {
    encoding = encodingForModel(modelName as TiktokenModel)
  } catch {
    // Model not recognized, use default encoding
    encoding = encodingForModel('gpt-4o' as TiktokenModel)
  }

  let totalTokens = 0

  if (messages && messages.length > 0) {
    // Per-message overhead: ~4 tokens per message
    for (const msg of messages) {
      totalTokens += 4
      totalTokens += encoding.encode(msg.content).length
      totalTokens += encoding.encode(msg.role).length
    }
    // Final assistant message overhead
    totalTokens += 3
  } else if (text) {
    totalTokens = encoding.encode(text).length
  }

  return {
    tokens: totalTokens,
    provider: 'openai',
    model: modelName,
    method: 'js-tiktoken',
  }
}

// --- Anthropic: countTokens API ---
async function countAnthropicTokens(
  text: string | undefined,
  messages: Array<{ role: string; content: string }> | undefined,
  apiKey: string,
  model?: string
): Promise<TokenCountResult> {
  if (!apiKey) {
    throw new Error('Anthropic API key required for precise token counting')
  }

  const modelName = model || 'claude-sonnet-4-20250514'
  const client = new Anthropic({ apiKey })

  // Build messages for countTokens
  const anthropicMessages = messages?.map((m) => ({
    role: m.role as 'user' | 'assistant',
    content: m.content,
  })) || [{ role: 'user' as const, content: text || '' }]

  const result = await client.messages.countTokens({
    model: modelName,
    messages: anthropicMessages,
  })

  return {
    tokens: result.input_tokens,
    provider: 'anthropic',
    model: modelName,
    method: 'anthropic-api',
  }
}

// --- Google Gemini: countTokens API ---
async function countGoogleTokens(
  text: string | undefined,
  apiKey: string,
  model?: string
): Promise<TokenCountResult> {
  if (!apiKey) {
    throw new Error('Google API key required for precise token counting')
  }

  const modelName = model || 'gemini-2.5-flash'
  const genAI = new GoogleGenerativeAI(apiKey)
  const geminiModel = genAI.getGenerativeModel({ model: modelName })

  const content = text || ''
  const result = await geminiModel.countTokens(content)

  return {
    tokens: result.totalTokens,
    provider: 'google',
    model: modelName,
    method: 'gemini-api',
  }
}
