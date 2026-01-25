import { useCallback } from 'react'
import { useLLMRequestStore } from '@/stores/llmRequestStore'
import { useSettingsStore } from '@/stores/settingsStore'
import { useNotification } from '@/hooks/useNotification'
import type { LLMProvider, LLMRequestItem, FeatureLLMMapping, SessionId, LLMParams, PresetId, AnthropicOAuthAccount } from '@/types'

// ============================================================
// useLLMRequest — 공용 LLM 요청 훅
// 비동기/논블로킹: 요청 발행 → 즉시 리턴, 스트리밍 수신 및 상태 업데이트
// Preset 기반 provider/model/params 해석 + API Key rotation
// ============================================================

export interface LLMChatOptions {
  /** 요청을 보낼 세션 ID */
  sessionId: SessionId
  /** 프리셋 ID (직접 지정) */
  presetId?: PresetId
  /** LLM Provider (프리셋 미사용 시 직접 지정) */
  provider?: LLMProvider
  /** 모델명 (프리셋 미사용 시 직접 지정) */
  model?: string
  /** 사용자 프롬프트 (messages 대신 단순 텍스트) */
  prompt?: string
  /** 전체 메시지 배열 (chat 형식) */
  messages?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
  /** 시스템 프롬프트 */
  system?: string
  /** 온도 (프리셋 설정 오버라이드) */
  temperature?: number
  /** 최대 출력 토큰 (프리셋 설정 오버라이드) */
  maxOutputTokens?: number
  /** 기법 키 (feature-preset 매핑용) */
  feature?: keyof FeatureLLMMapping
  /** 요청 완료 후 콜백 */
  onComplete?: (response: string, requestItem: LLMRequestItem) => void
  /** 에러 발생 시 콜백 */
  onError?: (error: string, requestItem: LLMRequestItem) => void
}

export interface LLMGenerateObjectOptions {
  sessionId: SessionId
  presetId?: PresetId
  provider?: LLMProvider
  model?: string
  prompt?: string
  messages?: Array<{ role: 'user' | 'assistant' | 'system'; content: string }>
  system?: string
  schemaName: string
  temperature?: number
  maxOutputTokens?: number
  feature?: keyof FeatureLLMMapping
  onComplete?: (result: { object: unknown; usage: unknown }, requestItem: LLMRequestItem) => void
  onError?: (error: string, requestItem: LLMRequestItem) => void
}

interface ResolvedConfig {
  provider: LLMProvider
  model: string
  params: LLMParams
}

/** 최대 key rotation 재시도 횟수 */
const MAX_KEY_RETRIES = 3

export function useLLMRequest() {
  const { enqueue, updateStatus, appendStream, completeRequest, failRequest } = useLLMRequestStore()
  const { getProvider, getFeaturePreset, getPreset, getNextApiKey, rotateApiKey, hasApiKeys, getAnthropicOAuthAccount, updateAnthropicOAuthAccount, getOAuthPrefills } = useSettingsStore()
  const { notifyLLMComplete, notifyLLMError } = useNotification()

  /**
   * Provider/Model/Params 해석:
   * 1. presetId 직접 지정
   * 2. feature 매핑에서 프리셋 자동 선택
   * 3. provider/model 직접 지정 (레거시 호환)
   * 4. 모두 없으면 에러
   */
  const resolveConfig = useCallback((
    options: {
      presetId?: PresetId
      provider?: LLMProvider
      model?: string
      feature?: keyof FeatureLLMMapping
      temperature?: number
      maxOutputTokens?: number
    }
  ): ResolvedConfig => {
    // 1. 프리셋 ID로 직접 해석
    if (options.presetId) {
      const preset = getPreset(options.presetId)
      if (!preset) {
        throw new Error(`프리셋 "${options.presetId}"를 찾을 수 없습니다.`)
      }
      return {
        provider: preset.provider,
        model: preset.model,
        params: mergeParams(preset.params, options),
      }
    }

    // 2. feature 매핑에서 프리셋 해석
    if (options.feature) {
      const preset = getFeaturePreset(options.feature)
      if (preset) {
        return {
          provider: preset.provider,
          model: preset.model,
          params: mergeParams(preset.params, options),
        }
      }
    }

    // 3. provider/model 직접 지정 (레거시 호환)
    if (options.provider) {
      const providerConfig = getProvider(options.provider)
      if (!providerConfig) {
        throw new Error(`Provider "${options.provider}"가 설정에 등록되어 있지 않습니다.`)
      }
      return {
        provider: options.provider,
        model: options.model || providerConfig.availableModels[0],
        params: buildParamsFromOptions(options),
      }
    }

    throw new Error('LLM 프리셋을 지정하거나 기법별 프리셋 매핑을 설정해주세요.')
  }, [getPreset, getFeaturePreset, getProvider])

  /**
   * 스트리밍 채팅 요청 — 즉시 리턴, 백그라운드에서 스트리밍 수신
   */
  const sendChat = useCallback(async (options: LLMChatOptions): Promise<LLMRequestItem> => {
    const config = resolveConfig(options)

    // Check for Anthropic OAuth account first
    const anthropicOAuthAccount = config.provider === 'anthropic' ? getAnthropicOAuthAccount() : undefined

    // Allow request if has API keys OR has OAuth account (for Anthropic)
    if (!hasApiKeys(config.provider) && !anthropicOAuthAccount) {
      throw new Error(`Provider "${config.provider}"의 API Key 또는 OAuth 계정이 등록되어 있지 않습니다.`)
    }

    const messages = options.messages || [
      { role: 'user' as const, content: options.prompt || '' },
    ]

    const requestItem = enqueue({
      sessionId: options.sessionId,
      provider: config.provider,
      model: config.model,
      prompt: options.prompt || messages[messages.length - 1]?.content || '',
    })

    // Use OAuth proxy for Anthropic if OAuth account exists
    if (anthropicOAuthAccount) {
      // Append assistant prefill message if configured
      const oauthPrefills = getOAuthPrefills()
      const prefillText = oauthPrefills.anthropicOAuth?.trim()
      const messagesWithPrefill = prefillText
        ? [...messages, { role: 'assistant' as const, content: prefillText }]
        : messages

      streamWithAnthropicOAuth(requestItem, {
        ...config,
        messages: messagesWithPrefill,
        system: options.system,
        oauthAccount: anthropicOAuthAccount,
      }, options.onComplete, options.onError)
    } else {
      // 비동기 스트리밍 시작 (key rotation 포함)
      streamWithRotation(requestItem, {
        ...config,
        messages,
        system: options.system,
      }, options.onComplete, options.onError)
    }

    return requestItem
  }, [resolveConfig, enqueue, hasApiKeys, getAnthropicOAuthAccount, getOAuthPrefills])

  /**
   * 구조화 객체 생성 요청 (non-streaming)
   */
  const generateObject = useCallback(async (options: LLMGenerateObjectOptions): Promise<LLMRequestItem> => {
    const config = resolveConfig(options)

    if (!hasApiKeys(config.provider)) {
      throw new Error(`Provider "${config.provider}"의 API Key가 등록되어 있지 않습니다.`)
    }

    const requestItem = enqueue({
      sessionId: options.sessionId,
      provider: config.provider,
      model: config.model,
      prompt: options.prompt || '',
    })

    fetchGenerateObjectWithRotation(requestItem, {
      ...config,
      prompt: options.prompt,
      messages: options.messages,
      system: options.system,
      schemaName: options.schemaName,
    }, options.onComplete, options.onError)

    return requestItem
  }, [resolveConfig, enqueue, hasApiKeys])

  /**
   * Key Rotation 포함 스트리밍 요청
   * 401/429 에러 시 다음 key로 재시도
   */
  const streamWithRotation = useCallback(async (
    requestItem: LLMRequestItem,
    params: ResolvedConfig & {
      messages: Array<{ role: string; content: string }>
      system?: string
    },
    onComplete?: (response: string, item: LLMRequestItem) => void,
    onError?: (error: string, item: LLMRequestItem) => void,
  ) => {
    let lastError = ''

    for (let attempt = 0; attempt < MAX_KEY_RETRIES; attempt++) {
      const apiKey = getNextApiKey(params.provider)
      if (!apiKey) {
        lastError = `Provider "${params.provider}"의 유효한 API Key가 없습니다.`
        break
      }

      try {
        updateStatus(requestItem.requestId, 'streaming')

        const response = await fetch('/api/llm/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: params.provider,
            model: params.model,
            apiKey,
            messages: params.messages,
            system: params.system,
            ...flattenParams(params.provider, params.params),
          }),
        })

        if (!response.ok) {
          const errorBody = await response.text()
          // 인증/레이트리밋 에러 시 key rotation
          if (response.status === 401 || response.status === 429) {
            rotateApiKey(params.provider)
            lastError = `Key rotation (${response.status}): ${errorBody}`
            continue
          }
          throw new Error(`LLM 요청 실패 (${response.status}): ${errorBody}`)
        }

        if (!response.body) {
          throw new Error('스트리밍 응답 body가 없습니다.')
        }

        const reader = response.body.getReader()
        const decoder = new TextDecoder()
        let fullContent = ''

        while (true) {
          const { done, value } = await reader.read()
          if (done) break

          const chunk = decoder.decode(value, { stream: true })
          fullContent += chunk
          appendStream(requestItem.requestId, chunk)
        }

        await completeRequest(requestItem.requestId, fullContent)
        notifyLLMComplete(requestItem)
        onComplete?.(fullContent, requestItem)
        return // 성공 시 종료
      } catch (error) {
        lastError = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.'
        // non-rotation 에러면 바로 실패 처리
        if (!lastError.includes('Key rotation')) {
          break
        }
      }
    }

    // 모든 시도 실패
    failRequest(requestItem.requestId, lastError)
    notifyLLMError(requestItem, lastError)
    onError?.(lastError, requestItem)
  }, [updateStatus, appendStream, completeRequest, failRequest, getNextApiKey, rotateApiKey, notifyLLMComplete, notifyLLMError])

  /**
   * Anthropic OAuth 프록시를 통한 스트리밍 요청
   * Claude Pro/Max 구독자용 - API Key 없이 OAuth 토큰으로 직접 요청
   */
  const streamWithAnthropicOAuth = useCallback(async (
    requestItem: LLMRequestItem,
    params: ResolvedConfig & {
      messages: Array<{ role: string; content: string }>
      system?: string
      oauthAccount: AnthropicOAuthAccount
    },
    onComplete?: (response: string, item: LLMRequestItem) => void,
    onError?: (error: string, item: LLMRequestItem) => void,
  ) => {
    try {
      updateStatus(requestItem.requestId, 'streaming')

      const response = await fetch('/api/anthropic-oauth/proxy', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          accessToken: params.oauthAccount.accessToken,
          refreshToken: params.oauthAccount.refreshToken,
          model: params.model,
          messages: params.messages,
          system: params.system,
          stream: true,
          ...flattenParams(params.provider, params.params),
        }),
      })

      if (!response.ok) {
        const errorBody = await response.text()
        throw new Error(`Anthropic OAuth 요청 실패 (${response.status}): ${errorBody}`)
      }

      // Handle token refresh from headers
      const tokenRefreshed = response.headers.get('X-Token-Refreshed')
      if (tokenRefreshed === 'true') {
        const newAccessToken = response.headers.get('X-New-Access-Token')
        const newRefreshToken = response.headers.get('X-New-Refresh-Token')
        const newExpiresIn = response.headers.get('X-New-Expires-In')
        
        if (newAccessToken) {
          updateAnthropicOAuthAccount({
            accessToken: newAccessToken,
            refreshToken: newRefreshToken || params.oauthAccount.refreshToken,
            expiresAt: newExpiresIn ? Date.now() + parseInt(newExpiresIn) * 1000 : params.oauthAccount.expiresAt,
            lastUsed: Date.now(),
          })
        }
      }

      if (!response.body) {
        throw new Error('스트리밍 응답 body가 없습니다.')
      }

      const reader = response.body.getReader()
      const decoder = new TextDecoder()
      let fullContent = ''

      while (true) {
        const { done, value } = await reader.read()
        if (done) break

        const chunk = decoder.decode(value, { stream: true })
        
        // Parse SSE events and extract text content
        const lines = chunk.split('\n')
        for (const line of lines) {
          if (line.startsWith('data: ')) {
            const data = line.slice(6)
            if (data === '[DONE]') continue
            
            try {
              const parsed = JSON.parse(data)
              // Handle content_block_delta events
              if (parsed.type === 'content_block_delta' && parsed.delta?.text) {
                fullContent += parsed.delta.text
                appendStream(requestItem.requestId, parsed.delta.text)
              }
              // Handle token_refresh event
              if (parsed.type === 'token_refresh' || parsed.access_token) {
                updateAnthropicOAuthAccount({
                  accessToken: parsed.access_token,
                  refreshToken: parsed.refresh_token || params.oauthAccount.refreshToken,
                  expiresAt: parsed.expires_in ? Date.now() + parsed.expires_in * 1000 : params.oauthAccount.expiresAt,
                  lastUsed: Date.now(),
                })
              }
            } catch {
              // Not JSON, might be raw text chunk
              fullContent += data
              appendStream(requestItem.requestId, data)
            }
          }
        }
      }

      // Update last used timestamp
      updateAnthropicOAuthAccount({ lastUsed: Date.now() })

      await completeRequest(requestItem.requestId, fullContent)
      notifyLLMComplete(requestItem)
      onComplete?.(fullContent, requestItem)
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.'
      failRequest(requestItem.requestId, errorMessage)
      notifyLLMError(requestItem, errorMessage)
      onError?.(errorMessage, requestItem)
    }
  }, [updateStatus, appendStream, completeRequest, failRequest, updateAnthropicOAuthAccount, notifyLLMComplete, notifyLLMError])

  /**
   * Key Rotation 포함 구조화 객체 생성 요청
   */
  const fetchGenerateObjectWithRotation = useCallback(async (
    requestItem: LLMRequestItem,
    params: ResolvedConfig & {
      prompt?: string
      messages?: Array<{ role: string; content: string }>
      system?: string
      schemaName: string
    },
    onComplete?: (result: { object: unknown; usage: unknown }, item: LLMRequestItem) => void,
    onError?: (error: string, item: LLMRequestItem) => void,
  ) => {
    let lastError = ''

    for (let attempt = 0; attempt < MAX_KEY_RETRIES; attempt++) {
      const apiKey = getNextApiKey(params.provider)
      if (!apiKey) {
        lastError = `Provider "${params.provider}"의 유효한 API Key가 없습니다.`
        break
      }

      try {
        updateStatus(requestItem.requestId, 'streaming')

        const response = await fetch('/api/llm/generate-object', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            provider: params.provider,
            model: params.model,
            apiKey,
            prompt: params.prompt,
            messages: params.messages,
            system: params.system,
            schemaName: params.schemaName,
            ...flattenParams(params.provider, params.params),
          }),
        })

        if (!response.ok) {
          const errorBody = await response.text()
          if (response.status === 401 || response.status === 429) {
            rotateApiKey(params.provider)
            lastError = `Key rotation (${response.status}): ${errorBody}`
            continue
          }
          throw new Error(`구조화 응답 요청 실패 (${response.status}): ${errorBody}`)
        }

        const result = await response.json() as { object: unknown; usage: unknown }
        const responseStr = JSON.stringify(result.object)
        await completeRequest(requestItem.requestId, responseStr)
        notifyLLMComplete(requestItem)
        onComplete?.(result, requestItem)
        return
      } catch (error) {
        lastError = error instanceof Error ? error.message : '알 수 없는 오류가 발생했습니다.'
        if (!lastError.includes('Key rotation')) {
          break
        }
      }
    }

    failRequest(requestItem.requestId, lastError)
    notifyLLMError(requestItem, lastError)
    onError?.(lastError, requestItem)
  }, [updateStatus, completeRequest, failRequest, getNextApiKey, rotateApiKey, notifyLLMComplete, notifyLLMError])

  return {
    sendChat,
    generateObject,
  }
}

// ============================================================
// Utility functions
// ============================================================

/** 프리셋 params에 옵션으로 전달된 값을 오버라이드 */
function mergeParams(
  presetParams: LLMParams,
  options: { temperature?: number; maxOutputTokens?: number }
): LLMParams {
  const merged = { ...presetParams }

  if (options.temperature !== undefined) {
    (merged as Record<string, unknown>).temperature = options.temperature
  }
  if (options.maxOutputTokens !== undefined) {
    // provider별 키 이름이 다르므로 가능한 모든 키에 적용
    if ('max_tokens' in merged) {
      (merged as Record<string, unknown>).max_tokens = options.maxOutputTokens
    } else if ('max_output_tokens' in merged) {
      (merged as Record<string, unknown>).max_output_tokens = options.maxOutputTokens
    } else {
      (merged as Record<string, unknown>).max_tokens = options.maxOutputTokens
    }
  }

  return merged
}

/** 옵션에서 직접 params 빌드 (레거시 호환) */
function buildParamsFromOptions(
  options: { temperature?: number; maxOutputTokens?: number }
): LLMParams {
  const params: Record<string, unknown> = {}
  if (options.temperature !== undefined) params.temperature = options.temperature
  if (options.maxOutputTokens !== undefined) params.max_tokens = options.maxOutputTokens
  return params as LLMParams
}

/** LLMParams를 API 요청 body에 flat하게 전개 */
function flattenParams(provider: LLMProvider, params: LLMParams): Record<string, unknown> {
  const flat: Record<string, unknown> = {}

  if ('temperature' in params && params.temperature !== undefined) {
    flat.temperature = params.temperature
  }

  switch (provider) {
    case 'openai':
    case 'copilot': {
      const p = params as Record<string, unknown>
      if (p.top_p !== undefined) flat.topP = p.top_p
      if (p.max_tokens !== undefined) flat.maxOutputTokens = p.max_tokens
      if (p.frequency_penalty !== undefined) flat.frequencyPenalty = p.frequency_penalty
      if (p.presence_penalty !== undefined) flat.presencePenalty = p.presence_penalty
      break
    }
    case 'anthropic': {
      const p = params as Record<string, unknown>
      if (p.top_p !== undefined) flat.topP = p.top_p
      if (p.top_k !== undefined) flat.topK = p.top_k
      if (p.max_tokens !== undefined) flat.maxOutputTokens = p.max_tokens
      break
    }
    case 'google':
    case 'vertex': {
      const p = params as Record<string, unknown>
      if (p.top_p !== undefined) flat.topP = p.top_p
      if (p.top_k !== undefined) flat.topK = p.top_k
      if (p.max_output_tokens !== undefined) flat.maxOutputTokens = p.max_output_tokens
      break
    }
  }

  return flat
}
