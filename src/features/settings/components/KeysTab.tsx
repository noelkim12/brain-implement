import { useState, useRef } from 'react'
import {
  PlusIcon,
  TrashIcon,
  EyeIcon,
  EyeOffIcon,
  UploadIcon,
  FileJsonIcon,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { useSettingsStore } from '@/stores/settingsStore'
import { PROVIDER_INFO, API_KEY_PROVIDERS } from '../constants'
import type { LLMProvider } from '@/types'

export function KeysTab() {
  const { settings, addProvider, removeProvider, addApiKey, removeApiKey } = useSettingsStore()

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
    </div>
  )
}

// ────────────────────────────────────────────────────────────

/** Provider별 API Key 관리 섹션 */
function ProviderKeySection({
  provider,
  apiKeys,
  onAddKey,
  onRemoveKey,
}: {
  provider: LLMProvider
  apiKeys: string[]
  onAddKey: (key: string) => void
  onRemoveKey: (index: number) => void
}) {
  const [newKey, setNewKey] = useState('')
  const [showKeys, setShowKeys] = useState<Record<number, boolean>>({})
  const info = PROVIDER_INFO[provider]

  const handleAdd = () => {
    if (!newKey.trim()) return
    onAddKey(newKey.trim())
    setNewKey('')
  }

  return (
    <div className="rounded-lg border p-3 space-y-2">
      <div className="flex items-center justify-between">
        <span className="font-medium text-sm">{info.label}</span>
        <span className="text-xs text-muted-foreground">
          {apiKeys.length > 0 ? `${apiKeys.length}개 Key` : '미등록'}
        </span>
      </div>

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
