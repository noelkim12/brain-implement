import { createOpenAI } from '@ai-sdk/openai'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import type { LanguageModelV3 } from '@ai-sdk/provider'

export type LLMProvider = 'openai' | 'anthropic' | 'google'

export interface ProviderParams {
  provider: LLMProvider
  apiKey: string
  model: string
}

/**
 * Creates a language model instance based on provider/apiKey/model.
 * Used for BYOK: each request carries its own API key.
 */
export function createModel(params: ProviderParams): LanguageModelV3 {
  const { provider, apiKey, model } = params

  switch (provider) {
    case 'openai':
      return createOpenAI({ apiKey })(model)
    case 'anthropic':
      return createAnthropic({ apiKey })(model)
    case 'google':
      return createGoogleGenerativeAI({ apiKey })(model)
    default:
      throw new Error(`Unsupported provider: ${provider}`)
  }
}

/**
 * Default models per provider (used when model is not specified).
 */
export const DEFAULT_MODELS: Record<LLMProvider, string> = {
  openai: 'gpt-4o',
  anthropic: 'claude-sonnet-4-20250514',
  google: 'gemini-2.5-flash',
}

/**
 * Validates that required BYOK parameters are present.
 */
export function validateProviderParams(body: Record<string, unknown>): ProviderParams {
  const provider = body.provider as string | undefined
  const apiKey = body.apiKey as string | undefined
  const model = body.model as string | undefined

  if (!provider || !['openai', 'anthropic', 'google'].includes(provider)) {
    throw new Error('Invalid or missing provider. Must be one of: openai, anthropic, google')
  }

  if (!apiKey || typeof apiKey !== 'string' || apiKey.trim().length === 0) {
    throw new Error('API key is required')
  }

  return {
    provider: provider as LLMProvider,
    apiKey: apiKey.trim(),
    model: model || DEFAULT_MODELS[provider as LLMProvider],
  }
}
