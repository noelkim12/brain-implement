import { createOpenAI } from '@ai-sdk/openai'
import { createAnthropic } from '@ai-sdk/anthropic'
import { createGoogleGenerativeAI } from '@ai-sdk/google'
import { createVertex } from '@ai-sdk/google-vertex'
import type { LanguageModelV3 } from '@ai-sdk/provider'

export type LLMProvider = 'openai' | 'anthropic' | 'google' | 'vertex'

export interface ProviderParams {
  provider: LLMProvider
  apiKey: string
  model: string
}

/**
 * Service Account JSON structure for Vertex AI authentication.
 */
interface ServiceAccountCredentials {
  type: string
  project_id: string
  private_key_id: string
  private_key: string
  client_email: string
  client_id: string
  auth_uri: string
  token_uri: string
  auth_provider_x509_cert_url: string
  client_x509_cert_url: string
  universe_domain?: string
}

/**
 * Parses and validates a service account JSON string.
 */
function parseServiceAccountJson(jsonString: string): ServiceAccountCredentials {
  try {
    const parsed = JSON.parse(jsonString)
    if (!parsed.project_id || !parsed.client_email || !parsed.private_key) {
      throw new Error('Invalid service account JSON: missing required fields (project_id, client_email, private_key)')
    }
    return parsed as ServiceAccountCredentials
  } catch (e) {
    if (e instanceof SyntaxError) {
      throw new Error('Invalid service account JSON: not valid JSON format')
    }
    throw e
  }
}

/**
 * Creates a language model instance based on provider/apiKey/model.
 * Used for BYOK: each request carries its own API key.
 *
 * For Vertex AI:
 * - apiKey should be a JSON string containing service account credentials
 * - The JSON must include: project_id, client_email, private_key
 */
export function createModel(params: ProviderParams): LanguageModelV3 {
  const { provider, apiKey, model } = params

  switch (provider) {
    case 'openai':
      return createOpenAI({ apiKey })(model)
    case 'anthropic':
      return createAnthropic({ apiKey })(model)
    case 'google':
      // Google AI Studio uses simple API key
      return createGoogleGenerativeAI({ apiKey })(model)
    case 'vertex': {
      // Vertex AI uses service account JSON for authentication
      const credentials = parseServiceAccountJson(apiKey)
      // Gemini 3 models require global endpoint, others use us-central1
      const isGemini3 = model.startsWith('gemini-3')
      const vertex = createVertex({
        project: credentials.project_id,
        location: isGemini3 ? 'global' : 'us-central1',
        googleAuthOptions: {
          credentials: {
            client_email: credentials.client_email,
            private_key: credentials.private_key,
          },
        },
      })
      return vertex(model)
    }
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
  vertex: 'gemini-2.5-flash',
}

/**
 * Validates that required BYOK parameters are present.
 */
export function validateProviderParams(body: Record<string, unknown>): ProviderParams {
  const provider = body.provider as string | undefined
  const apiKey = body.apiKey as string | undefined
  const model = body.model as string | undefined

  if (!provider || !['openai', 'anthropic', 'google', 'vertex'].includes(provider)) {
    throw new Error('Invalid or missing provider. Must be one of: openai, anthropic, google, vertex')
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
