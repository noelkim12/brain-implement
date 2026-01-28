// ============================================================
// LLM Provider Adapter Registry
// ============================================================

import type { LLMProvider, LLMParams } from '@/types'
import type { FlattenedParams, ProviderAdapter } from '../types'
import { openaiAdapter } from './openaiAdapter'
import { anthropicAdapter } from './anthropicAdapter'
import { googleAdapter } from './googleAdapter'
import { vertexAdapter } from './vertexAdapter'

const SUPPORTED_PROVIDERS: LLMProvider[] = ['openai', 'anthropic', 'google', 'vertex']

const adapterRegistry = new Map<LLMProvider, ProviderAdapter>([
  ['openai', openaiAdapter],
  ['anthropic', anthropicAdapter],
  ['google', googleAdapter],
  ['vertex', vertexAdapter],
])

function createFallbackAdapter(provider: LLMProvider): ProviderAdapter {
  return {
    provider,
    flattenParams: () => ({}),
  }
}

export function getProviderAdapter(provider: LLMProvider): ProviderAdapter {
  return adapterRegistry.get(provider) ?? createFallbackAdapter(provider)
}

export function getFlattenedParams(provider: LLMProvider, params: LLMParams): FlattenedParams {
  return getProviderAdapter(provider).flattenParams(params)
}

export function hasAdapter(provider: LLMProvider): boolean {
  return adapterRegistry.has(provider)
}

export function getSupportedProviders(): readonly LLMProvider[] {
  return SUPPORTED_PROVIDERS
}
