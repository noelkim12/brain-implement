import { create } from 'zustand'
import { persist, createJSONStorage } from 'zustand/middleware'
import { indexedDBStorage } from '@/lib/db'
import { DEFAULT_FEATURE_PROMPTS } from '@/features/settings/constants'
import type {
  AntigravityAccount,
  AnthropicOAuthAccount,
  CodexAccount,
  AppSettings,
  LLMProvider,
  ProviderConfig,
  FeatureLLMMapping,
  FeaturePrompts,
  MindmapPromptKey,
  MindmapOperationPresets,
  LLMPreset,
  PresetId,
  OAuthPrefills,
} from '@/types'

// ============================================================
// Settings Store — API Key 관리, LLM Preset 설정
// ============================================================

const DEFAULT_FEATURE_MAPPING: FeatureLLMMapping = {
  mindmap: null,
  scamper: null,
  freewriting: null,
  fiveWhys: null,
  reversebrainstorm: null,
  morphological: null,
  fiveW1H: null,
  mandalArt: null,
  rubberDuck: null,
  mdToMindmap: null,
  inlineAssistant: null,
}

const DEFAULT_MINDMAP_OPERATION_PRESETS: MindmapOperationPresets = {
  brainstorm: null,
  expand: null,
  mdToMindmap: null,
}

const DEFAULT_OAUTH_PREFILLS: OAuthPrefills = {
  anthropicOAuth: '',
  codexOAuth: '',
  antigravityOAuth: '',
}

const DEFAULT_SETTINGS: AppSettings = {
  providers: [],
  presets: [],
  featureLLMMapping: DEFAULT_FEATURE_MAPPING,
  featurePrompts: DEFAULT_FEATURE_PROMPTS,
  mindmapOperationPresets: DEFAULT_MINDMAP_OPERATION_PRESETS,
  antigravityAccounts: [],
  codexAccounts: [],
  oauthPrefills: DEFAULT_OAUTH_PREFILLS,
  theme: 'system',
}

interface SettingsState {
  settings: AppSettings
  /** Key rotation용: provider별 마지막 사용한 key index */
  _keyRotationIndex: Record<LLMProvider, number>
}

interface SettingsActions {
  // Provider management (API Key 복수 관리)
  addProvider: (config: ProviderConfig) => void
  removeProvider: (provider: LLMProvider) => void
  getProvider: (provider: LLMProvider) => ProviderConfig | undefined
  addApiKey: (provider: LLMProvider, apiKey: string) => void
  removeApiKey: (provider: LLMProvider, index: number) => void

  // Preset management
  addPreset: (preset: Omit<LLMPreset, 'id' | 'createdAt'>) => LLMPreset
  updatePreset: (id: PresetId, updates: Partial<Omit<LLMPreset, 'id' | 'createdAt'>>) => void
  removePreset: (id: PresetId) => void
  getPreset: (id: PresetId) => LLMPreset | undefined

  // Feature-Preset mapping
  setFeaturePreset: (feature: keyof FeatureLLMMapping, presetId: PresetId | null) => void
  getFeaturePreset: (feature: keyof FeatureLLMMapping) => LLMPreset | undefined

  // Feature Prompt Templates
  setMindmapPrompt: (key: MindmapPromptKey, template: string) => void
  getMindmapPrompt: (key: MindmapPromptKey) => string
  resetMindmapPrompt: (key: MindmapPromptKey) => void
  getFeaturePrompts: () => FeaturePrompts

  // Mindmap Operation Presets (연산별 프리셋)
  setMindmapOperationPreset: (key: MindmapPromptKey, presetId: PresetId | null) => void
  getMindmapOperationPreset: (key: MindmapPromptKey) => LLMPreset | undefined

  // Antigravity account management
  addAntigravityAccount: (account: AntigravityAccount) => void
  removeAntigravityAccount: (email: string) => void
  getAntigravityAccounts: () => AntigravityAccount[]

  // Codex (OpenAI OAuth) account management
  addCodexAccount: (account: CodexAccount) => void
  removeCodexAccount: (accountId: string) => void
  updateCodexAccount: (accountId: string, updates: Partial<CodexAccount>) => void
  getCodexAccounts: () => CodexAccount[]

  // Anthropic OAuth (Claude Pro/Max) account management
  setAnthropicOAuthAccount: (account: AnthropicOAuthAccount | undefined) => void
  getAnthropicOAuthAccount: () => AnthropicOAuthAccount | undefined
  updateAnthropicOAuthAccount: (updates: Partial<AnthropicOAuthAccount>) => void

  // Key rotation: 다음 사용할 API key 반환 (순차 시도)
  getNextApiKey: (provider: LLMProvider) => string | undefined
  rotateApiKey: (provider: LLMProvider) => void

  // Theme
  setTheme: (theme: AppSettings['theme']) => void

  // OAuth Prefills
  setOAuthPrefill: (key: keyof OAuthPrefills, value: string) => void
  getOAuthPrefills: () => OAuthPrefills

  // Reset
  resetSettings: () => void

  // Helpers
  hasApiKeys: (provider: LLMProvider) => boolean
  getApiKeys: (provider: LLMProvider) => string[]
}

export type SettingsStore = SettingsState & SettingsActions

export const useSettingsStore = create<SettingsStore>()(
  persist(
    (set, get) => ({
      // --- State ---
      settings: DEFAULT_SETTINGS,
      _keyRotationIndex: { openai: 0, anthropic: 0, google: 0, vertex: 0, copilot: 0, antigravity: 0, codex: 0 },

      // --- Provider Management ---
      addProvider: (config: ProviderConfig) => {
        const { settings } = get()
        const existing = settings.providers.findIndex(p => p.provider === config.provider)
        const providers = [...settings.providers]

        if (existing >= 0) {
          providers[existing] = config
        } else {
          providers.push(config)
        }

        set({ settings: { ...settings, providers } })
      },

      removeProvider: (provider: LLMProvider) => {
        const { settings } = get()
        // Provider 삭제 시 관련 preset도 삭제, feature mapping 해제
        const presets = settings.presets.filter(p => p.provider !== provider)
        const removedPresetIds = new Set(
          settings.presets.filter(p => p.provider === provider).map(p => p.id)
        )

        const featureLLMMapping = { ...settings.featureLLMMapping }
        for (const key of Object.keys(featureLLMMapping) as (keyof FeatureLLMMapping)[]) {
          if (featureLLMMapping[key] && removedPresetIds.has(featureLLMMapping[key]!)) {
            featureLLMMapping[key] = null
          }
        }

        set({
          settings: {
            ...settings,
            providers: settings.providers.filter(p => p.provider !== provider),
            presets,
            featureLLMMapping,
          },
        })
      },

      getProvider: (provider: LLMProvider) => {
        return get().settings.providers.find(p => p.provider === provider)
      },

      addApiKey: (provider: LLMProvider, apiKey: string) => {
        const { settings } = get()
        const providerConfig = settings.providers.find(p => p.provider === provider)
        if (!providerConfig) return

        set({
          settings: {
            ...settings,
            providers: settings.providers.map(p =>
              p.provider === provider
                ? { ...p, apiKeys: [...p.apiKeys, apiKey] }
                : p
            ),
          },
        })
      },

      removeApiKey: (provider: LLMProvider, index: number) => {
        const { settings } = get()
        set({
          settings: {
            ...settings,
            providers: settings.providers.map(p =>
              p.provider === provider
                ? { ...p, apiKeys: p.apiKeys.filter((_, i) => i !== index) }
                : p
            ),
          },
        })
      },

      // --- Preset Management ---
      addPreset: (presetData) => {
        const { settings } = get()
        const preset: LLMPreset = {
          ...presetData,
          id: `preset_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`,
          createdAt: Date.now(),
        }

        set({
          settings: {
            ...settings,
            presets: [...settings.presets, preset],
          },
        })

        return preset
      },

      updatePreset: (id: PresetId, updates) => {
        const { settings } = get()
        set({
          settings: {
            ...settings,
            presets: settings.presets.map(p =>
              p.id === id ? { ...p, ...updates } : p
            ),
          },
        })
      },

      removePreset: (id: PresetId) => {
        const { settings } = get()
        // Preset 삭제 시 feature mapping에서도 해제
        const featureLLMMapping = { ...settings.featureLLMMapping }
        for (const key of Object.keys(featureLLMMapping) as (keyof FeatureLLMMapping)[]) {
          if (featureLLMMapping[key] === id) {
            featureLLMMapping[key] = null
          }
        }

        set({
          settings: {
            ...settings,
            presets: settings.presets.filter(p => p.id !== id),
            featureLLMMapping,
          },
        })
      },

      getPreset: (id: PresetId) => {
        return get().settings.presets.find(p => p.id === id)
      },

      // --- Feature-Preset Mapping ---
      setFeaturePreset: (feature, presetId) => {
        const { settings } = get()
        set({
          settings: {
            ...settings,
            featureLLMMapping: {
              ...settings.featureLLMMapping,
              [feature]: presetId,
            },
          },
        })
      },

      getFeaturePreset: (feature) => {
        const { settings } = get()
        const presetId = settings.featureLLMMapping[feature]
        if (!presetId) return undefined
        return settings.presets.find(p => p.id === presetId)
      },

      // --- Feature Prompt Templates ---
      setMindmapPrompt: (key: MindmapPromptKey, template: string) => {
        const { settings } = get()
        const currentPrompts = settings.featurePrompts ?? DEFAULT_FEATURE_PROMPTS
        set({
          settings: {
            ...settings,
            featurePrompts: {
              ...currentPrompts,
              mindmap: {
                ...currentPrompts.mindmap,
                [key]: template,
              },
            },
          },
        })
      },

      getMindmapPrompt: (key: MindmapPromptKey) => {
        const { settings } = get()
        return settings.featurePrompts?.mindmap?.[key] ?? DEFAULT_FEATURE_PROMPTS.mindmap[key]
      },

      resetMindmapPrompt: (key: MindmapPromptKey) => {
        const { settings } = get()
        const currentPrompts = settings.featurePrompts ?? DEFAULT_FEATURE_PROMPTS
        set({
          settings: {
            ...settings,
            featurePrompts: {
              ...currentPrompts,
              mindmap: {
                ...currentPrompts.mindmap,
                [key]: DEFAULT_FEATURE_PROMPTS.mindmap[key],
              },
            },
          },
        })
      },

      getFeaturePrompts: () => {
        return get().settings.featurePrompts
      },

      // --- Mindmap Operation Presets ---
      setMindmapOperationPreset: (key: MindmapPromptKey, presetId: PresetId | null) => {
        const { settings } = get()
        const current = settings.mindmapOperationPresets ?? DEFAULT_MINDMAP_OPERATION_PRESETS
        set({
          settings: {
            ...settings,
            mindmapOperationPresets: {
              ...current,
              [key]: presetId,
            },
          },
        })
      },

      getMindmapOperationPreset: (key: MindmapPromptKey) => {
        const { settings } = get()
        const presetId = settings.mindmapOperationPresets?.[key]
        if (!presetId) {
          // fallback: feature-level mindmap preset
          const featurePresetId = settings.featureLLMMapping.mindmap
          if (!featurePresetId) return undefined
          return settings.presets.find(p => p.id === featurePresetId)
        }
        return settings.presets.find(p => p.id === presetId)
      },

      // --- Antigravity Account Management ---
      addAntigravityAccount: (account: AntigravityAccount) => {
        const { settings } = get()
        // Deduplicate by email
        const existing = settings.antigravityAccounts.find(a => a.email === account.email)
        if (existing) {
          // Update existing account
          set({
            settings: {
              ...settings,
              antigravityAccounts: settings.antigravityAccounts.map(a =>
                a.email === account.email ? { ...account, addedAt: a.addedAt } : a
              ),
            },
          })
        } else {
          set({
            settings: {
              ...settings,
              antigravityAccounts: [...settings.antigravityAccounts, account],
            },
          })
        }
      },

      removeAntigravityAccount: (email: string) => {
        const { settings } = get()
        set({
          settings: {
            ...settings,
            antigravityAccounts: settings.antigravityAccounts.filter(a => a.email !== email),
          },
        })
      },

      getAntigravityAccounts: () => {
        return get().settings.antigravityAccounts
      },

      // --- Codex (OpenAI OAuth) Account Management ---
      addCodexAccount: (account: CodexAccount) => {
        const { settings } = get()
        const existing = settings.codexAccounts.find(a => a.accountId === account.accountId)
        if (existing) {
          set({
            settings: {
              ...settings,
              codexAccounts: settings.codexAccounts.map(a =>
                a.accountId === account.accountId ? { ...account, addedAt: a.addedAt } : a
              ),
            },
          })
        } else {
          set({
            settings: {
              ...settings,
              codexAccounts: [...settings.codexAccounts, account],
            },
          })
        }
      },

      removeCodexAccount: (accountId: string) => {
        const { settings } = get()
        set({
          settings: {
            ...settings,
            codexAccounts: settings.codexAccounts.filter(a => a.accountId !== accountId),
          },
        })
      },

      updateCodexAccount: (accountId: string, updates: Partial<CodexAccount>) => {
        const { settings } = get()
        set({
          settings: {
            ...settings,
            codexAccounts: settings.codexAccounts.map(a =>
              a.accountId === accountId ? { ...a, ...updates } : a
            ),
          },
        })
      },

      getCodexAccounts: () => {
        return get().settings.codexAccounts
      },

      // --- Anthropic OAuth (Claude Pro/Max) Account Management ---
      setAnthropicOAuthAccount: (account: AnthropicOAuthAccount | undefined) => {
        const { settings } = get()
        set({
          settings: {
            ...settings,
            anthropicOAuthAccount: account,
          },
        })
      },

      getAnthropicOAuthAccount: () => {
        return get().settings.anthropicOAuthAccount
      },

      updateAnthropicOAuthAccount: (updates: Partial<AnthropicOAuthAccount>) => {
        const { settings } = get()
        if (!settings.anthropicOAuthAccount) return
        set({
          settings: {
            ...settings,
            anthropicOAuthAccount: { ...settings.anthropicOAuthAccount, ...updates },
          },
        })
      },

      // --- Key Rotation ---
      getNextApiKey: (provider: LLMProvider) => {
        const { settings, _keyRotationIndex } = get()
        const config = settings.providers.find(p => p.provider === provider)
        if (!config || config.apiKeys.length === 0) return undefined

        const index = _keyRotationIndex[provider] % config.apiKeys.length
        return config.apiKeys[index]
      },

      rotateApiKey: (provider: LLMProvider) => {
        const { settings, _keyRotationIndex } = get()
        const config = settings.providers.find(p => p.provider === provider)
        if (!config || config.apiKeys.length <= 1) return

        set({
          _keyRotationIndex: {
            ..._keyRotationIndex,
            [provider]: (_keyRotationIndex[provider] + 1) % config.apiKeys.length,
          },
        })
      },

      // --- Theme ---
      setTheme: (theme) => {
        const { settings } = get()
        set({ settings: { ...settings, theme } })
      },

      // --- OAuth Prefills ---
      setOAuthPrefill: (key: keyof OAuthPrefills, value: string) => {
        const { settings } = get()
        const current = settings.oauthPrefills ?? DEFAULT_OAUTH_PREFILLS
        set({
          settings: {
            ...settings,
            oauthPrefills: {
              ...current,
              [key]: value,
            },
          },
        })
      },

      getOAuthPrefills: () => {
        return get().settings.oauthPrefills ?? DEFAULT_OAUTH_PREFILLS
      },

      // --- Reset ---
      resetSettings: () => {
        set({
          settings: DEFAULT_SETTINGS,
      _keyRotationIndex: { openai: 0, anthropic: 0, google: 0, vertex: 0, copilot: 0, antigravity: 0, codex: 0 },
        })
      },

      // --- API Key Helpers ---
      hasApiKeys: (provider: LLMProvider) => {
        const config = get().settings.providers.find(p => p.provider === provider)
        return !!config && config.apiKeys.length > 0
      },

      getApiKeys: (provider: LLMProvider) => {
        return get().settings.providers.find(p => p.provider === provider)?.apiKeys || []
      },
    }),
    {
      name: 'brain-settings-store',
      storage: createJSONStorage(() => indexedDBStorage),
      partialize: (state) => ({
        settings: state.settings,
        // _keyRotationIndex는 영속하지 않음 (매 세션마다 0부터 시작)
      }),
      merge: (persisted, current) => {
        const persistedState = persisted as Partial<SettingsState> | undefined
        if (!persistedState?.settings) return current
        return {
          ...current,
          settings: {
            ...current.settings,
            ...persistedState.settings,
            // 기존 저장분에 featurePrompts가 없으면 기본값 사용
            featurePrompts: {
              ...DEFAULT_FEATURE_PROMPTS,
              ...persistedState.settings.featurePrompts,
              mindmap: {
                ...DEFAULT_FEATURE_PROMPTS.mindmap,
                ...persistedState.settings.featurePrompts?.mindmap,
              },
            },
            // 연산별 프리셋도 기본값 병합
            mindmapOperationPresets: {
              ...DEFAULT_MINDMAP_OPERATION_PRESETS,
              ...persistedState.settings.mindmapOperationPresets,
            },
            // Antigravity accounts 병합
            antigravityAccounts: persistedState.settings.antigravityAccounts || [],
            // Codex accounts 병합
            codexAccounts: persistedState.settings.codexAccounts || [],
            // OAuth prefills 병합
            oauthPrefills: {
              ...DEFAULT_OAUTH_PREFILLS,
              ...persistedState.settings.oauthPrefills,
            },
          },
        }
      },
    }
  )
)
