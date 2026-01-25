import { useState, useRef, useEffect } from 'react'
import {
  PlusIcon,
  TrashIcon,
  EyeIcon,
  EyeOffIcon,
  UploadIcon,
  FileJsonIcon,
  LinkIcon,
  LogInIcon,
  UserIcon,
  SparklesIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useSettingsStore } from '@/stores/settingsStore'
import { PROVIDER_INFO, API_KEY_PROVIDERS } from '../constants'
import { generateCodeVerifier, generateCodeChallenge, generateState } from '@/lib/pkce'
import type { LLMProvider } from '@/types'

export function KeysTab() {
  const { settings, addProvider, removeProvider, addApiKey, removeApiKey, addAntigravityAccount, removeAntigravityAccount, addCodexAccount, removeCodexAccount, setAnthropicOAuthAccount, getAnthropicOAuthAccount, setOAuthPrefill, getOAuthPrefills } = useSettingsStore()
  const [anthropicOAuthStatus, setAnthropicOAuthStatus] = useState<'loading' | 'enabled' | 'disabled' | 'error'>('loading')
  const oauthPrefills = getOAuthPrefills()

  useEffect(() => {
    let active = true
    const loadConfig = async () => {
      try {
        const res = await fetch('/api/anthropic-oauth/config')
        const data = await res.json().catch(() => null)
        if (!active) return
        if (res.ok && data?.enabled) {
          setAnthropicOAuthStatus('enabled')
          return
        }
        if (res.ok) {
          setAnthropicOAuthStatus('disabled')
          return
        }
        setAnthropicOAuthStatus('error')
      } catch {
        if (active) setAnthropicOAuthStatus('error')
      }
    }

    loadConfig()
    return () => {
      active = false
    }
  }, [])

  return (
    <div className="space-y-4">
      {/* API Key Providers */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">API Key</CardTitle>
          <CardDescription className="text-xs">
            복수 Key 등록 시 자동 Rotation(fallback). 브라우저 IndexedDB에만 저장됩니다.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          {API_KEY_PROVIDERS.map((provider) => {
            const config = settings.providers.find(p => p.provider === provider)
            return (
              <ProviderKeySection
                key={provider}
                provider={provider}
                apiKeys={config?.apiKeys || []}
                oauthStatus={provider === 'anthropic' ? anthropicOAuthStatus : undefined}
                anthropicOAuthAccount={provider === 'anthropic' ? getAnthropicOAuthAccount() : undefined}
                onAddKey={(key) => {
                  if (!config) {
                    addProvider({
                      provider,
                      apiKeys: [key],
                      availableModels: PROVIDER_INFO[provider].models,
                    })
                  } else {
                    addApiKey(provider, key)
                  }
                  toast.success(`${PROVIDER_INFO[provider].label} Key 추가됨`)
                }}
                onRemoveKey={(index) => {
                  removeApiKey(provider, index)
                  const remaining = (config?.apiKeys.length || 0) - 1
                  if (remaining <= 0) {
                    removeProvider(provider)
                  }
                  toast.success('Key 삭제됨')
                }}
                onSetAnthropicOAuth={provider === 'anthropic' ? setAnthropicOAuthAccount : undefined}
                onRemoveAnthropicOAuth={provider === 'anthropic' ? () => {
                  setAnthropicOAuthAccount(undefined)
                  toast.success('Anthropic OAuth 연결 해제됨')
                } : undefined}
              />
            )
          })}
        </CardContent>
      </Card>

      {/* Vertex AI JSON Key */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Vertex AI (Service Account)</CardTitle>
          <CardDescription className="text-xs">
            GCP Service Account JSON Key를 등록합니다. Vertex AI API 사용을 위한 인증에 사용됩니다.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <VertexKeySection
            apiKeys={settings.providers.find(p => p.provider === 'vertex')?.apiKeys || []}
            onAddKey={(jsonKey) => {
              const config = settings.providers.find(p => p.provider === 'vertex')
              if (!config) {
                addProvider({
                  provider: 'vertex',
                  apiKeys: [jsonKey],
                  availableModels: PROVIDER_INFO.vertex.models,
                })
              } else {
                addApiKey('vertex', jsonKey)
              }
              toast.success('Vertex AI Key 등록됨')
            }}
            onRemoveKey={(index) => {
              removeApiKey('vertex', index)
              const config = settings.providers.find(p => p.provider === 'vertex')
              const remaining = (config?.apiKeys.length || 0) - 1
              if (remaining <= 0) {
                removeProvider('vertex')
              }
              toast.success('Vertex AI Key 삭제됨')
            }}
          />
        </CardContent>
      </Card>

      {/* Antigravity (Google OAuth) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Antigravity (Google)</CardTitle>
          <CardDescription className="text-xs">
            Google 계정으로 인증하여 Antigravity API를 통해 Claude/Gemini 모델을 사용합니다.
            복수 계정 등록 시 Rate Limit 자동 전환됩니다.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <AntigravitySection
            accounts={settings.antigravityAccounts}
            onAddAccount={addAntigravityAccount}
            onRemoveAccount={removeAntigravityAccount}
          />
        </CardContent>
      </Card>

      {/* OpenAI Codex (OAuth) */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">OpenAI Codex</CardTitle>
          <CardDescription className="text-xs">
            ChatGPT Plus/Pro 구독으로 GPT-5.x Codex 모델을 사용합니다.
            OAuth 인증을 통해 API Key 없이 사용 가능합니다.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <CodexSection
            accounts={settings.codexAccounts}
            onAddAccount={addCodexAccount}
            onRemoveAccount={removeCodexAccount}
          />
        </CardContent>
      </Card>

      {/* OAuth Prefill Settings */}
      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">OAuth Prefill</CardTitle>
          <CardDescription className="text-xs">
            OAuth 계정 사용 시 어시스턴트 메시지로 추가될 프리필 텍스트를 설정합니다.
            Claude Code 스타일의 응답을 유도하는 데 사용됩니다.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {/* Anthropic OAuth Prefill */}
          <div className="space-y-2">
            <label className="text-sm font-medium flex items-center gap-2">
              Anthropic OAuth
              {!settings.anthropicOAuthAccount && (
                <span className="text-[10px] text-muted-foreground">(계정 미연결)</span>
              )}
            </label>
            <Textarea
              value={oauthPrefills.anthropicOAuth}
              onChange={(e) => setOAuthPrefill('anthropicOAuth', e.target.value)}
              placeholder="어시스턴트 프리필 메시지 (예: I'll help you with...)"
              className="font-mono text-xs min-h-[80px] resize-y"
              disabled={!settings.anthropicOAuthAccount}
            />
            {!settings.anthropicOAuthAccount && (
              <p className="text-[10px] text-muted-foreground">
                Anthropic OAuth 계정을 연결하면 프리필을 설정할 수 있습니다.
              </p>
            )}
          </div>

          {/* Antigravity OAuth Prefill */}
          <div className="space-y-2">
            <label className="text-sm font-medium flex items-center gap-2">
              Antigravity OAuth
              {settings.antigravityAccounts.length === 0 && (
                <span className="text-[10px] text-muted-foreground">(계정 미연결)</span>
              )}
            </label>
            <Textarea
              value={oauthPrefills.antigravityOAuth}
              onChange={(e) => setOAuthPrefill('antigravityOAuth', e.target.value)}
              placeholder="어시스턴트 프리필 메시지"
              className="font-mono text-xs min-h-[80px] resize-y"
              disabled={settings.antigravityAccounts.length === 0}
            />
            {settings.antigravityAccounts.length === 0 && (
              <p className="text-[10px] text-muted-foreground">
                Antigravity 계정을 연결하면 프리필을 설정할 수 있습니다.
              </p>
            )}
          </div>

          {/* Codex OAuth Prefill */}
          <div className="space-y-2">
            <label className="text-sm font-medium flex items-center gap-2">
              Codex OAuth
              {settings.codexAccounts.length === 0 && (
                <span className="text-[10px] text-muted-foreground">(계정 미연결)</span>
              )}
            </label>
            <Textarea
              value={oauthPrefills.codexOAuth}
              onChange={(e) => setOAuthPrefill('codexOAuth', e.target.value)}
              placeholder="어시스턴트 프리필 메시지"
              className="font-mono text-xs min-h-[80px] resize-y"
              disabled={settings.codexAccounts.length === 0}
            />
            {settings.codexAccounts.length === 0 && (
              <p className="text-[10px] text-muted-foreground">
                Codex 계정을 연결하면 프리필을 설정할 수 있습니다.
              </p>
            )}
          </div>
        </CardContent>
      </Card>
    </div>
  )
}

// ────────────────────────────────────────────────────────────

/** Provider별 API Key 관리 섹션 */
function ProviderKeySection({
  provider,
  apiKeys,
  oauthStatus,
  anthropicOAuthAccount,
  onAddKey,
  onRemoveKey,
  onSetAnthropicOAuth,
  onRemoveAnthropicOAuth,
}: {
  provider: LLMProvider
  apiKeys: string[]
  oauthStatus?: 'loading' | 'enabled' | 'disabled' | 'error'
  anthropicOAuthAccount?: import('@/types').AnthropicOAuthAccount
  onAddKey: (key: string) => void
  onRemoveKey: (index: number) => void
  onSetAnthropicOAuth?: (account: import('@/types').AnthropicOAuthAccount) => void
  onRemoveAnthropicOAuth?: () => void
}) {
  const [newKey, setNewKey] = useState('')
  const [showKeys, setShowKeys] = useState<Record<number, boolean>>({})
  const [oauthPending, setOauthPending] = useState<{ verifier: string; code: string } | null>(null)
  const [oauthLoading, setOauthLoading] = useState(false)
  const info = PROVIDER_INFO[provider]
  const oauthLabel = (() => {
    if (!oauthStatus) return null
    switch (oauthStatus) {
      case 'enabled':
        return 'OAuth 활성'
      case 'disabled':
        return 'OAuth 미설정'
      case 'error':
        return 'OAuth 확인 실패'
      default:
        return 'OAuth 확인 중'
    }
  })()

  const handleAdd = () => {
    if (!newKey.trim()) return
    onAddKey(newKey.trim())
    setNewKey('')
  }

  // Step 1: Start OAuth flow
  const handleConnect = async () => {
    try {
      setOauthLoading(true)
      const verifier = generateCodeVerifier()
      const challenge = await generateCodeChallenge(verifier)

      const res = await fetch('/api/anthropic-oauth/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code_challenge: challenge, verifier }),
      })
      
      if (!res.ok) throw new Error('OAuth 시작 실패')
      
      const { url } = await res.json()
      
      // Open auth page and show code input
      window.open(url, '_blank', 'noopener,noreferrer')
      setOauthPending({ verifier, code: '' })
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Anthropic 연결 실패')
      console.error(err)
    } finally {
      setOauthLoading(false)
    }
  }

  // Step 2: Complete OAuth with code
  const handleCompleteOAuth = async () => {
    if (!oauthPending || !oauthPending.code.trim()) {
      toast.error('인증 코드를 입력하세요.')
      return
    }

    try {
      setOauthLoading(true)
      
      // Exchange code for token
      const exchangeRes = await fetch('/api/anthropic-oauth/exchange', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: oauthPending.code.trim(), verifier: oauthPending.verifier }),
      })
      
      if (!exchangeRes.ok) {
        const err = await exchangeRes.json().catch(() => ({}))
        throw new Error(err.error || '토큰 교환 실패')
      }
      
      const { access_token, refresh_token, expires_in } = await exchangeRes.json()
      
      if (!access_token) throw new Error('액세스 토큰을 받지 못했습니다.')
      
      // Save OAuth tokens for Claude Pro/Max direct usage (no API key creation)
      const oauthAccount = {
        accessToken: access_token,
        refreshToken: refresh_token || '',
        expiresAt: expires_in ? Date.now() + expires_in * 1000 : Date.now() + 3600 * 1000,
        addedAt: Date.now(),
        lastUsed: Date.now(),
      }
      
      onSetAnthropicOAuth?.(oauthAccount)
      toast.success('Anthropic OAuth 연결 성공! Claude Pro/Max로 사용 가능합니다.')
      setOauthPending(null)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Anthropic 연결 실패')
      console.error(err)
    } finally {
      setOauthLoading(false)
    }
  }

  return (
    <div className="rounded-lg border p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-medium text-sm">{info.label}</span>
        <div className="flex items-center gap-2 text-xs text-muted-foreground">
          {oauthLabel && <span>{oauthLabel}</span>}
          <span>{apiKeys.length > 0 ? `${apiKeys.length}개 Key` : '미등록'}</span>
        </div>
      </div>

      {/* Anthropic OAuth Connected Account */}
      {provider === 'anthropic' && anthropicOAuthAccount && (
        <div className="rounded border border-green-500/30 bg-green-500/10 p-2 space-y-1">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SparklesIcon className="size-4 text-green-500" />
              <span className="text-sm font-medium text-green-600 dark:text-green-400">
                Claude Pro/Max 연결됨
              </span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 text-destructive"
              onClick={onRemoveAnthropicOAuth}
            >
              <TrashIcon className="size-3" />
            </Button>
          </div>
          <div className="text-[10px] text-muted-foreground pl-6">
            <p>연결: {new Date(anthropicOAuthAccount.addedAt).toLocaleDateString('ko-KR')}</p>
            <p>만료: {new Date(anthropicOAuthAccount.expiresAt).toLocaleString('ko-KR')}</p>
          </div>
        </div>
      )}

      {/* Anthropic OAuth Connect Button (only show if not connected) */}
      {provider === 'anthropic' && !anthropicOAuthAccount && !oauthPending && (
        <Button
          variant="outline"
          size="sm"
          className="w-full h-8 text-xs mb-2"
          onClick={handleConnect}
          disabled={oauthLoading}
        >
          <LinkIcon className="size-3 mr-2" />
          {oauthLoading ? '연결 중...' : 'Anthropic 계정 연결 (Claude Pro/Max)'}
        </Button>
      )}

      {provider === 'anthropic' && oauthPending && (
        <div className="space-y-2 p-2 rounded border border-dashed bg-muted/30">
          <p className="text-xs text-muted-foreground">
            Anthropic 페이지에서 인증 후 표시된 코드를 붙여넣으세요:
          </p>
          <Input
            type="text"
            placeholder="인증 코드 붙여넣기"
            value={oauthPending.code}
            onChange={(e) => setOauthPending({ ...oauthPending, code: e.target.value })}
            className="h-8 text-xs font-mono"
          />
          <div className="flex gap-2">
            <Button
              size="sm"
              className="h-7 text-xs flex-1"
              onClick={handleCompleteOAuth}
              disabled={oauthLoading || !oauthPending.code.trim()}
            >
              {oauthLoading ? '처리 중...' : '완료'}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-7 text-xs"
              onClick={() => setOauthPending(null)}
              disabled={oauthLoading}
            >
              취소
            </Button>
          </div>
        </div>
      )}

      {apiKeys.map((key, index) => {
        const masked = key.slice(0, 6) + '•'.repeat(Math.max(0, key.length - 10)) + key.slice(-4)
        const isVisible = showKeys[index]
        return (
          <div key={index} className="flex items-center gap-2 pl-2">
            <span className="text-xs text-muted-foreground w-5">#{index + 1}</span>
            <code className="text-xs text-muted-foreground font-mono flex-1 truncate">
              {isVisible ? key : masked}
            </code>
            <Button
              variant="ghost"
              size="sm"
              className="h-5 w-5 p-0"
              onClick={() => setShowKeys(prev => ({ ...prev, [index]: !prev[index] }))}
            >
              {isVisible ? <EyeOffIcon className="size-3" /> : <EyeIcon className="size-3" />}
            </Button>
            <Button
              variant="ghost"
              size="sm"
              className="h-5 w-5 p-0 text-destructive"
              onClick={() => onRemoveKey(index)}
            >
              <TrashIcon className="size-3" />
            </Button>
          </div>
        )
      })}

      <div className="flex items-center gap-2">
        <Input
          type="password"
          placeholder={info.placeholder}
          value={newKey}
          onChange={(e) => setNewKey(e.target.value)}
          className="flex-1 h-8 text-xs"
          onKeyDown={(e) => e.key === 'Enter' && handleAdd()}
        />
        <Button size="sm" className="h-8" onClick={handleAdd} disabled={!newKey.trim()}>
          <PlusIcon className="size-3 mr-1" />
          추가
        </Button>
      </div>
    </div>
  )
}

/** Vertex AI JSON Key 관리 섹션 */
function VertexKeySection({
  apiKeys,
  onAddKey,
  onRemoveKey,
}: {
  apiKeys: string[]
  onAddKey: (jsonKey: string) => void
  onRemoveKey: (index: number) => void
}) {
  const [jsonInput, setJsonInput] = useState('')
  const [showKeys, setShowKeys] = useState<Record<number, boolean>>({})
  const fileInputRef = useRef<HTMLInputElement>(null)

  const handleAdd = (rawJson: string) => {
    const trimmed = rawJson.trim()
    if (!trimmed) return

    try {
      const parsed = JSON.parse(trimmed)
      if (!parsed.type || !parsed.project_id || !parsed.private_key) {
        toast.error('유효한 Service Account JSON이 아닙니다. type, project_id, private_key 필드가 필요합니다.')
        return
      }
      onAddKey(trimmed)
      setJsonInput('')
    } catch {
      toast.error('유효한 JSON 형식이 아닙니다.')
    }
  }

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    if (!file.name.endsWith('.json')) {
      toast.error('.json 파일만 업로드 가능합니다.')
      return
    }

    const reader = new FileReader()
    reader.onload = (event) => {
      const content = event.target?.result as string
      handleAdd(content)
    }
    reader.onerror = () => toast.error('파일 읽기에 실패했습니다.')
    reader.readAsText(file)
    e.target.value = ''
  }

  const getKeySummary = (jsonStr: string): { projectId: string; clientEmail: string } | null => {
    try {
      const parsed = JSON.parse(jsonStr)
      return {
        projectId: parsed.project_id || '(unknown)',
        clientEmail: parsed.client_email || '(unknown)',
      }
    } catch {
      return null
    }
  }

  return (
    <div className="space-y-3">
      {apiKeys.map((key, index) => {
        const summary = getKeySummary(key)
        const isVisible = showKeys[index]
        return (
          <div key={index} className="rounded-lg border p-3 space-y-1.5">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FileJsonIcon className="size-4 text-muted-foreground" />
                <span className="text-sm font-medium">#{index + 1}</span>
              </div>
              <div className="flex items-center gap-1">
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0"
                  onClick={() => setShowKeys(prev => ({ ...prev, [index]: !prev[index] }))}
                >
                  {isVisible ? <EyeOffIcon className="size-3" /> : <EyeIcon className="size-3" />}
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  className="h-6 w-6 p-0 text-destructive"
                  onClick={() => onRemoveKey(index)}
                >
                  <TrashIcon className="size-3" />
                </Button>
              </div>
            </div>
            {summary && (
              <div className="text-xs text-muted-foreground space-y-0.5 pl-6">
                <p>Project: <code className="font-mono">{summary.projectId}</code></p>
                <p>Email: <code className="font-mono">{summary.clientEmail}</code></p>
              </div>
            )}
            {isVisible && (
              <pre className="text-[10px] text-muted-foreground font-mono bg-muted/50 rounded p-2 overflow-x-auto max-h-32 mt-1.5">
                {(() => {
                  try { return JSON.stringify(JSON.parse(key), null, 2) } catch { return key }
                })()}
              </pre>
            )}
          </div>
        )
      })}

      <div className="space-y-2">
        <Textarea
          value={jsonInput}
          onChange={(e) => setJsonInput(e.target.value)}
          placeholder={'{\n  "type": "service_account",\n  "project_id": "...",\n  "private_key": "...",\n  ...\n}'}
          className="font-mono text-xs min-h-[100px] resize-y"
        />
        <div className="flex items-center gap-2">
          <Button
            size="sm"
            className="h-8"
            onClick={() => handleAdd(jsonInput)}
            disabled={!jsonInput.trim()}
          >
            <PlusIcon className="size-3 mr-1" />
            등록
          </Button>
          <Button
            variant="outline"
            size="sm"
            className="h-8"
            onClick={() => fileInputRef.current?.click()}
          >
            <UploadIcon className="size-3 mr-1" />
            JSON 파일 업로드
          </Button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json"
            className="hidden"
            onChange={handleFileUpload}
          />
        </div>
      </div>
    </div>
  )
}

/** Antigravity (Google OAuth) 계정 관리 섹션 */
function AntigravitySection({
  accounts,
  onAddAccount,
  onRemoveAccount,
}: {
  accounts: import('@/types').AntigravityAccount[]
  onAddAccount: (account: import('@/types').AntigravityAccount) => void
  onRemoveAccount: (email: string) => void
}) {
  void onAddAccount  // used via OAuth flow (AntigravityCallback)
  const [connecting, setConnecting] = useState(false)

  const handleConnect = async () => {
    setConnecting(true)
    try {
      const verifier = generateCodeVerifier()
      const state = generateState()
      const challenge = await generateCodeChallenge(verifier)

      sessionStorage.setItem('antigravity_code_verifier', verifier)
      sessionStorage.setItem('antigravity_oauth_state', state)

      const res = await fetch('/api/antigravity/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code_challenge: challenge, state }),
      })

      if (!res.ok) throw new Error('OAuth 시작 실패')

      const { url } = await res.json()
      window.location.href = url
    } catch (err) {
      toast.error('Google 인증 시작 실패')
      console.error(err)
      setConnecting(false)
    }
  }

  return (
    <div className="space-y-3">
      {accounts.map((account) => (
        <div key={account.email} className="rounded-lg border p-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <UserIcon className="size-4 text-muted-foreground" />
              <span className="text-sm font-medium">{account.email}</span>
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 text-destructive"
              onClick={() => onRemoveAccount(account.email)}
            >
              <TrashIcon className="size-3" />
            </Button>
          </div>
          <div className="text-xs text-muted-foreground pl-6">
            <p>Project: <code className="font-mono">{account.projectId || '(auto)'}</code></p>
            <p>등록: {new Date(account.addedAt).toLocaleDateString('ko-KR')}</p>
          </div>
        </div>
      ))}

      <Button
        variant="outline"
        size="sm"
        className="w-full h-8 text-xs"
        onClick={handleConnect}
        disabled={connecting}
      >
        <LogInIcon className="size-3 mr-2" />
        {connecting ? '연결 중...' : 'Google 계정 연결'}
      </Button>

      {accounts.length > 0 && (
        <p className="text-[10px] text-muted-foreground">
          {accounts.length}개 계정 연결됨. Rate Limit 시 자동 전환됩니다.
        </p>
      )}
    </div>
  )
}

/** OpenAI Codex (OAuth) 계정 관리 섹션 */
function CodexSection({
  accounts,
  onAddAccount,
  onRemoveAccount,
}: {
  accounts: import('@/types').CodexAccount[]
  onAddAccount: (account: import('@/types').CodexAccount) => void
  onRemoveAccount: (accountId: string) => void
}) {
  const [connecting, setConnecting] = useState(false)
  const [polling, setPolling] = useState(false)

  const handleConnect = async () => {
    setConnecting(true)
    try {
      const verifier = generateCodeVerifier()
      const state = generateState()
      const challenge = await generateCodeChallenge(verifier)

      // Start OAuth flow - backend stores verifier server-side
      const res = await fetch('/api/codex/start', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
          code_challenge: challenge, 
          code_verifier: verifier,  // Send verifier to backend
          state 
        }),
      })

      if (!res.ok) {
        const errData = await res.json().catch(() => ({}))
        throw new Error(errData.error || 'OAuth 시작 실패')
      }

      const { url } = await res.json()
      
      // Open in new window (callback goes to port 1455)
      const authWindow = window.open(url, '_blank', 'width=600,height=700')
      
      // Start polling for result
      setPolling(true)
      const pollInterval = setInterval(async () => {
        try {
          const pollRes = await fetch(`/api/codex/poll?state=${encodeURIComponent(state)}`)
          const pollData = await pollRes.json()
          
          if (pollData.status === 'success') {
            clearInterval(pollInterval)
            setPolling(false)
            setConnecting(false)
            
            // Add account to store
            onAddAccount({
              accountId: pollData.data.accountId,
              accessToken: pollData.data.accessToken,
              refreshToken: pollData.data.refreshToken,
              expiresAt: pollData.data.expiresAt,
              addedAt: Date.now(),
              lastUsed: Date.now(),
            })
            
            toast.success('OpenAI Codex 연결 성공!')
            authWindow?.close()
          } else if (pollData.status === 'error') {
            clearInterval(pollInterval)
            setPolling(false)
            setConnecting(false)
            toast.error(pollData.error || 'OpenAI 인증 실패')
            authWindow?.close()
          }
          // else: still pending, continue polling
        } catch {
          // Polling error, continue
        }
      }, 1500)
      
      // Stop polling after 5 minutes
      setTimeout(() => {
        clearInterval(pollInterval)
        if (polling) {
          setPolling(false)
          setConnecting(false)
          toast.error('인증 시간이 초과되었습니다.')
        }
      }, 5 * 60 * 1000)
      
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'OpenAI 인증 시작 실패')
      console.error(err)
      setConnecting(false)
    }
  }

  const formatAccountId = (accountId: string) => {
    if (accountId.length <= 12) return accountId
    return `${accountId.slice(0, 6)}...${accountId.slice(-4)}`
  }

  const isTokenExpired = (expiresAt: number) => {
    return Date.now() > expiresAt
  }

  return (
    <div className="space-y-3">
      {accounts.map((account) => (
        <div key={account.accountId} className="rounded-lg border p-3 space-y-1.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <SparklesIcon className="size-4 text-muted-foreground" />
              <span className="text-sm font-medium">
                {formatAccountId(account.accountId)}
              </span>
              {isTokenExpired(account.expiresAt) && (
                <span className="text-[10px] text-amber-500 bg-amber-500/10 px-1.5 py-0.5 rounded">
                  만료됨
                </span>
              )}
            </div>
            <Button
              variant="ghost"
              size="sm"
              className="h-6 w-6 p-0 text-destructive"
              onClick={() => onRemoveAccount(account.accountId)}
            >
              <TrashIcon className="size-3" />
            </Button>
          </div>
          <div className="text-xs text-muted-foreground pl-6">
            <p>등록: {new Date(account.addedAt).toLocaleDateString('ko-KR')}</p>
            <p>만료: {new Date(account.expiresAt).toLocaleString('ko-KR')}</p>
          </div>
        </div>
      ))}

      <Button
        variant="outline"
        size="sm"
        className="w-full h-8 text-xs"
        onClick={handleConnect}
        disabled={connecting}
      >
        <LogInIcon className="size-3 mr-2" />
        {connecting ? '연결 중...' : 'OpenAI 계정 연결'}
      </Button>

      {accounts.length > 0 && (
        <p className="text-[10px] text-muted-foreground">
          {accounts.length}개 계정 연결됨. 토큰 만료 시 자동 갱신됩니다.
        </p>
      )}
    </div>
  )
}
