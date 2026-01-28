// ============================================================
// Google Provider Adapter
// ============================================================

import type { LLMParams } from '@/types'
import type { ProviderAdapter } from '../types'

export const googleAdapter: ProviderAdapter = {
  provider: 'google',

  flattenParams(params: LLMParams) {
    const flattened: Record<string, unknown> = {}

    const p = params as Record<string, unknown>

    if (p.temperature !== undefined) flattened.temperature = p.temperature
    if (p.top_p !== undefined) flattened.topP = p.top_p
    if (p.top_k !== undefined) flattened.topK = p.top_k
    if (p.max_output_tokens !== undefined) flattened.maxOutputTokens = p.max_output_tokens

    return flattened
  },
}
