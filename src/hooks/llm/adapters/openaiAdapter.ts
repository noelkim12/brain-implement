// ============================================================
// OpenAI Provider Adapter
// ============================================================

import type { LLMParams } from '@/types'
import type { ProviderAdapter } from '../types'

export const openaiAdapter: ProviderAdapter = {
  provider: 'openai',

  flattenParams(params: LLMParams) {
    const flattened: Record<string, unknown> = {}

    const p = params as Record<string, unknown>

    if (p.temperature !== undefined) flattened.temperature = p.temperature
    if (p.top_p !== undefined) flattened.topP = p.top_p
    if (p.max_tokens !== undefined) flattened.maxOutputTokens = p.max_tokens
    if (p.frequency_penalty !== undefined) flattened.frequencyPenalty = p.frequency_penalty
    if (p.presence_penalty !== undefined) flattened.presencePenalty = p.presence_penalty

    return flattened
  },
}
