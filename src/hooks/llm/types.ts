// ============================================================
// LLM Provider Adapters - Type Definitions
// ============================================================

import type { LLMProvider, LLMParams } from '@/types'

/**
 * Flattened parameters ready for API request body
 * Maps from internal LLMParams to provider-specific API parameter names
 */
export interface FlattenedParams extends Record<string, unknown> {
  temperature?: number
  topP?: number
  topK?: number
  maxOutputTokens?: number
  frequencyPenalty?: number
  presencePenalty?: number
}

export type StreamMode = 'rotation' | 'anthropic-oauth'

/**
 * Provider adapter interface
 * Each adapter handles provider-specific parameter flattening logic
 */
export interface ProviderAdapter {
  /** Provider this adapter handles */
  provider: LLMProvider

  /** Flatten provider-specific params to API-ready format */
  flattenParams(params: LLMParams): FlattenedParams

  /** Resolve streaming mode for provider-specific flows */
  resolveStreamMode?: (context: { hasOAuthAccount: boolean }) => StreamMode
}
