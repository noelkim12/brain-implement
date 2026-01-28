// ============================================================
// Anthropic Provider Adapter
// ============================================================

import type { LLMParams } from '@/types'
import type { ProviderAdapter } from '../types'

export const anthropicAdapter: ProviderAdapter = {
  provider: 'anthropic',

  flattenParams(params: LLMParams) {
    const flattened: Record<string, unknown> = {}

    const p = params as Record<string, unknown>

    if (p.temperature !== undefined) flattened.temperature = p.temperature
    if (p.top_p !== undefined) flattened.topP = p.top_p
    if (p.top_k !== undefined) flattened.topK = p.top_k
    if (p.max_tokens !== undefined) flattened.maxOutputTokens = p.max_tokens

    return flattened
  },
  resolveStreamMode: ({ hasOAuthAccount }) => (hasOAuthAccount ? 'anthropic-oauth' : 'rotation'),
}
